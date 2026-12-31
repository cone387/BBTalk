import pytest
from sqlalchemy import func, select

from cli import commands
from cli.demo import expand_demo, scenario_uid
from cli.demo_scenarios import scenarios
from models import Attachment, BBTalk, Comment, Identity, StorageConfig, Tag, User


def test_seed_existing_account_preserves_edits_and_is_idempotent(app, monkeypatch):
    monkeypatch.setenv('AWS_ACCESS_KEY_ID', 'must-not-use-global-s3')
    with app.state.sessions() as db:
        from services.security import create_user

        user = create_user(db, 'demo@example.com', 'existing-personal-password', username='demo')
        existing = BBTalk(user_id=user.id, content='personal record')
        db.add(existing)
        db.commit()
        password = db.scalar(select(Identity.credential).where(Identity.user_id == user.id))
        assert expand_demo(db, app.state.settings, user) == 230
        db.commit()
        guide = db.scalar(select(BBTalk).where(BBTalk.uid == scenario_uid(user.id, 'guide')))
        guide.content = 'my edited guide'
        db.commit()
        counts = [
            db.scalar(select(func.count()).select_from(model))
            for model in (BBTalk, Tag, Comment, Attachment)
        ]
        assert expand_demo(db, app.state.settings, user) == 0
        db.commit()
        assert counts == [
            db.scalar(select(func.count()).select_from(model))
            for model in (BBTalk, Tag, Comment, Attachment)
        ]
        assert guide.content == 'my edited guide' and existing.content == 'personal record'
        assert db.scalar(select(Identity.credential).where(Identity.user_id == user.id)) == password
        assert not db.scalar(select(BBTalk.id).where(BBTalk.user_id == app.state.owner_id))
        # Explicit reseeding can restore a deleted preset without rewriting another preset.
        deleted = db.scalar(select(BBTalk).where(BBTalk.uid == scenario_uid(user.id, 'gallery-1')))
        db.delete(deleted)
        db.commit()
        assert expand_demo(db, app.state.settings, user) == 1
        db.commit()
        assert db.scalar(select(func.count()).select_from(Attachment)) == counts[3]


def test_demo_login_filters_pagination_and_real_media_permissions(app, client):
    with app.state.sessions() as db:
        user = commands.initialize_demo(db, app.state.settings)
        user_id = user.id
        files = list(db.scalars(select(Attachment).where(Attachment.owner_id == str(user_id))))
        assert len(files) == 18
        assert {item.mime_type.split('/')[0] for item in files} >= {
            'image',
            'video',
            'audio',
            'application',
            'text',
        }
        assert all(item.storage_config_id for item in files)
        assert len(scenarios()) == 230
    client.headers.pop('Authorization')
    for item in files:
        response = client.get(f'/api/v1/attachments/files/{item.id}/preview')
        assert response.status_code == (200 if item.is_public else 404)
        if item.is_public:
            assert len(response.content) == item.size > 0
    login = client.post(
        '/api/v1/bbtalk/auth/token', json={'email': 'demo@example.com', 'password': 'demo123'}
    )
    assert login.status_code == 200
    client.headers['Authorization'] = 'Bearer ' + login.json()['access']
    listing = client.get('/api/v1/bbtalk').json()
    assert listing['total'] == 240 and listing['has_more']
    first = {item['uid'] for item in listing['items']}
    second = client.get('/api/v1/bbtalk', params={'page': 2}).json()
    assert not first.intersection(item['uid'] for item in second['items'])
    for params in (
        {'visibility': 'private'},
        {'has_attachments': 'true'},
        {'search': '咖啡'},
        {'tags': 'Markdown'},
        {'search': '时间线'},
    ):
        assert client.get('/api/v1/bbtalk', params=params).json()['total'] > 0
    assert client.get('/api/v1/bbtalk', params={'tags': '暂未使用'}).json()['total'] == 0
    for item in files:
        response = client.get(f'/api/v1/attachments/files/{item.id}/content')
        assert response.status_code == 200 and len(response.content) == item.size
    image = next(item for item in files if item.mime_type == 'image/png')
    assert client.get(f'/api/v1/attachments/files/{image.id}/preview').content.startswith(
        b'\x89PNG'
    )
    video = next(item for item in files if item.mime_type == 'video/mp4')
    response = client.get(
        f'/api/v1/attachments/files/{video.id}/preview', headers={'Range': 'bytes=0-99'}
    )
    assert response.status_code == 206 and len(response.content) == 100


def test_seed_command_and_changed_storage_guard(app, monkeypatch):
    monkeypatch.setattr(commands, 'Settings', lambda: app.state.settings)
    monkeypatch.setattr(
        commands, 'database', lambda settings: (app.state.engine, app.state.sessions)
    )
    commands.main(['seed-demo'])
    commands.main(['seed-demo'])
    with app.state.sessions() as db:
        user = db.scalar(select(User).where(User.username == 'demo'))
        config = db.scalar(select(StorageConfig).where(StorageConfig.user_id == user.id))
        config.storage_type = 's3'
        db.delete(db.scalar(select(BBTalk).where(BBTalk.uid == scenario_uid(user.id, 'short'))))
        db.commit()
        with pytest.raises(ValueError, match='local'):
            expand_demo(db, app.state.settings, user)


def test_one_click_demo_login_policy_guardrails_and_reset(app, client):
    from fastapi.testclient import TestClient

    base = '/api/v1/bbtalk'
    with TestClient(app) as anon:
        # Disabled by default
        app.state.settings.demo_login_enabled = False
        assert anon.get(base + '/auth/policy').json()['demo_login_enabled'] is False
        disabled = anon.post(base + '/auth/demo')
        assert disabled.status_code == 403
        assert disabled.json()['code'] == 'demo_login_disabled'

        # Enabled before demo account exists
        app.state.settings.demo_login_enabled = True
        assert anon.get(base + '/auth/policy').json()['demo_login_enabled'] is False
        missing = anon.post(base + '/auth/demo')
        assert missing.status_code == 404
        assert missing.json()['code'] == 'demo_user_not_found'

        # Seed demo account -> policy exposes demo_login_enabled=True
        with app.state.sessions() as db:
            commands.initialize_demo(db, app.state.settings)
            owner_note = BBTalk(user_id=app.state.owner_id, content='owner private note')
            db.add(owner_note)
            db.commit()

        assert anon.get(base + '/auth/policy').json()['demo_login_enabled'] is True
        res = anon.post(base + '/auth/demo')
        assert res.status_code == 200
        assert res.headers['cache-control'] == 'no-store'
        payload = res.json()
        assert payload['access'] and payload['refresh']
        assert payload['user']['email'] == 'demo@example.com'
        assert payload['user']['is_demo'] is True

        demo_headers = {'Authorization': 'Bearer ' + payload['access']}
        me = anon.get(base + '/user/me', headers=demo_headers)
        assert me.status_code == 200
        assert me.json()['is_demo'] is True

        # Interactive note publishing works in demo mode
        created = anon.post(
            base,
            headers=demo_headers,
            json={'content': 'visitor demo test note', 'visibility': 'private'},
        )
        assert created.status_code == 201
        assert anon.get(base, headers=demo_headers).json()['total'] == 241

        # Protected account/system endpoints are blocked for demo user
        for method, path, body in (
            ('patch', '/user/me', {'display_name': 'Hacked'}),
            ('post', '/user/change-password', {'old_password': 'demo123', 'new_password': 'NewPassword9!'}),
            ('post', '/user/email/send-code', {'password': 'demo123', 'new_email': 'evil@example.com'}),
            ('post', '/user/email/confirm', {'password': 'demo123', 'new_email': 'evil@example.com'}),
            ('post', '/user/delete-account', {'password': 'demo123'}),
            ('post', '/auth/tokens', {'name': 'demo-script'}),
            ('post', '/settings/storage', {'name': 'evil-s3', 'storage_type': 's3', 'is_active': True}),
            ('post', '/data/backups', {}),
        ):
            blocked = getattr(anon, method)(base + path, headers=demo_headers, json=body)
            assert blocked.status_code == 403, f'{method} {path} -> {blocked.status_code}'
            assert blocked.json()['code'] == 'demo_account_protected'

        app.state.settings.recovery_enabled = True
        reset_blocked = anon.post(
            base + '/auth/password/reset',
            json={'email': 'demo@example.com', 'code': '123456', 'new_password': 'NewPassword9!'},
        )
        assert reset_blocked.status_code == 403
        assert reset_blocked.json()['code'] == 'demo_account_protected'

        # Reset demo restores 240 preset records and never touches owner data
        with app.state.sessions() as db:
            commands.reset_demo(db, app.state.settings)

        relogin = anon.post(base + '/auth/demo')
        assert relogin.status_code == 200
        fresh_headers = {'Authorization': 'Bearer ' + relogin.json()['access']}
        assert anon.get(base, headers=fresh_headers).json()['total'] == 240
        with app.state.sessions() as db:
            owner_notes = list(
                db.scalars(select(BBTalk.content).where(BBTalk.user_id == app.state.owner_id))
            )
            assert 'owner private note' in owner_notes
