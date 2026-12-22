from datetime import timedelta

from fastapi.testclient import TestClient

from models import ApiToken, now


def test_create_list_use_and_revoke_api_token(app, client):
    created = client.post(
        '/api/v1/bbtalk/auth/tokens',
        json={'name': 'iOS 快捷指令', 'expires_in_days': 30},
    )
    assert created.status_code == 201
    data = created.json()
    raw_token = data['token']
    assert raw_token.startswith('bbt_')
    assert data['token_prefix'] == raw_token[:12]
    assert data['name'] == 'iOS 快捷指令'
    assert data['expires_at'] is not None

    # Listing does not expose raw plaintext token
    listed = client.get('/api/v1/bbtalk/auth/tokens')
    assert listed.status_code == 200
    items = listed.json()['items']
    assert len(items) == 1
    assert items[0]['id'] == data['id']
    assert 'token' not in items[0]

    # Use PAT directly as Bearer token to create and read a BBTalk
    with TestClient(app) as pat_client:
        pat_client.headers['Authorization'] = f'Bearer {raw_token}'
        me = pat_client.get('/api/v1/bbtalk/user/me')
        assert me.status_code == 200
        assert me.json()['email'] == 'owner@example.com'

        posted = pat_client.post(
            '/api/v1/bbtalk',
            json={'content': '来自快捷指令的记录', 'visibility': 'private', 'tags': ['快捷']},
        )
        assert posted.status_code == 201
        assert posted.json()['content'] == '来自快捷指令的记录'

    # last_used_at should be recorded
    after_use = client.get('/api/v1/bbtalk/auth/tokens').json()['items']
    assert after_use[0]['last_used_at'] is not None

    # Revoke token and confirm immediate rejection
    revoked = client.delete(f"/api/v1/bbtalk/auth/tokens/{data['id']}")
    assert revoked.status_code == 200
    assert revoked.json()['revoked'] is True

    with TestClient(app) as pat_client:
        pat_client.headers['Authorization'] = f'Bearer {raw_token}'
        rejected = pat_client.get('/api/v1/bbtalk/user/me')
        assert rejected.status_code == 401

    assert client.get('/api/v1/bbtalk/auth/tokens').json()['items'] == []


def test_expired_api_token_is_rejected(app, client):
    created = client.post('/api/v1/bbtalk/auth/tokens', json={'name': '短期脚本'}).json()
    with app.state.sessions() as db:
        row = db.get(ApiToken, created['id'])
        row.expires_at = now() - timedelta(minutes=1)
        db.commit()

    with TestClient(app) as pat_client:
        pat_client.headers['Authorization'] = f"Bearer {created['token']}"
        resp = pat_client.get('/api/v1/bbtalk/user/me')
        assert resp.status_code == 401


def test_api_token_validation_and_not_found(client):
    bad = client.post('/api/v1/bbtalk/auth/tokens', json={'name': '   '})
    assert bad.status_code == 422

    missing = client.delete('/api/v1/bbtalk/auth/tokens/999999')
    assert missing.status_code == 404
