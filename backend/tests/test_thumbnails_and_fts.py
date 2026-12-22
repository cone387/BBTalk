from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

from storage.thumbnails import thumbnail_path


def _make_png(width=1600, height=1200, color=(40, 120, 220)) -> bytes:
    buf = BytesIO()
    Image.new('RGB', (width, height), color).save(buf, format='PNG')
    return buf.getvalue()


def test_thumbnail_generation_caching_auth_and_cleanup(app, client):
    raw = _make_png(1600, 1200)
    uploaded = client.post(
        '/api/v1/attachments/files',
        files={'file': ('photo.png', raw, 'image/png')},
        data={'is_public': 'false'},
    )
    assert uploaded.status_code == 201
    pk = uploaded.json()['id']

    # Private attachment thumbnail requires authentication
    with TestClient(app) as anon:
        denied = anon.get(f'/api/v1/attachments/files/{pk}/thumbnail?w=600')
        assert denied.status_code == 404

    # Authenticated request generates and caches WebP thumbnail snapped to 640 bucket
    resp = client.get(f'/api/v1/attachments/files/{pk}/thumbnail?w=600')
    assert resp.status_code == 200
    assert resp.headers['content-type'] == 'image/webp'
    thumb_img = Image.open(BytesIO(resp.content))
    assert thumb_img.width == 640
    assert thumb_img.height == 480

    cached_file = thumbnail_path(app.state.settings.media_root, pk, 600)
    assert cached_file.is_file()

    # Deleting attachment removes cached thumbnails
    deleted = client.delete(f'/api/v1/attachments/files/{pk}')
    assert deleted.status_code == 204
    assert not cached_file.exists()


def test_thumbnail_falls_back_for_gif(client):
    buf = BytesIO()
    Image.new('RGB', (16, 16), (255, 0, 0)).save(buf, format='GIF')
    uploaded = client.post(
        '/api/v1/attachments/files',
        files={'file': ('anim.gif', buf.getvalue(), 'image/gif')},
    )
    assert uploaded.status_code == 201
    pk = uploaded.json()['id']

    resp = client.get(f'/api/v1/attachments/files/{pk}/thumbnail?w=320')
    assert resp.status_code == 200
    assert resp.headers['content-type'] == 'image/gif'


def test_fts5_search_chinese_english_updates_deletes_and_special_chars(client):
    r1 = client.post(
        '/api/v1/bbtalk',
        json={'content': '今天在西湖公园里看了一场绝美日落，心情极佳', 'tags': ['旅行']},
    ).json()
    r2 = client.post(
        '/api/v1/bbtalk',
        json={'content': 'Fix bug: foo-bar (alpha OR beta) in FastAPI', 'tags': ['dev']},
    ).json()

    # 3+ char Chinese trigram FTS5 match
    res_zh = client.get('/api/v1/bbtalk', params={'search': '西湖公园'})
    assert res_zh.status_code == 200
    assert [item['uid'] for item in res_zh.json()['items']] == [r1['uid']]

    # 1-2 char fallback still works
    res_short = client.get('/api/v1/bbtalk', params={'search': '日落'})
    assert [item['uid'] for item in res_short.json()['items']] == [r1['uid']]

    # Special FTS5 characters are safely quoted and never error
    res_special = client.get('/api/v1/bbtalk', params={'search': 'foo-bar'})
    assert res_special.status_code == 200
    assert [item['uid'] for item in res_special.json()['items']] == [r2['uid']]

    # Updating content syncs FTS5 trigger
    client.patch(f"/api/v1/bbtalk/{r1['uid']}", json={'content': '改成了去灵隐寺喝茶'})
    assert client.get('/api/v1/bbtalk', params={'search': '西湖公园'}).json()['items'] == []
    assert [
        item['uid'] for item in client.get('/api/v1/bbtalk', params={'search': '灵隐寺'}).json()['items']
    ] == [r1['uid']]

    # Deleting record syncs FTS5 trigger
    client.delete(f"/api/v1/bbtalk/{r1['uid']}")
    assert client.get('/api/v1/bbtalk', params={'search': '灵隐寺'}).json()['items'] == []
