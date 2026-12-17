from fastapi.testclient import TestClient


def test_preferences_defaults_and_partial_patch(client):
    res = client.get('/api/v1/bbtalk/settings/preferences')
    assert res.status_code == 200
    assert res.json() == {
        'privacy_enabled': True,
        'privacy_timeout_minutes': 5,
        'show_privacy_countdown': True,
        'theme_mode': 'system',
        'theme_accent': 'blue',
    }

    patch = client.patch(
        '/api/v1/bbtalk/settings/preferences',
        json={
            'privacy_timeout_minutes': 15,
            'theme_mode': 'dark',
            'theme_accent': 'rose',
        },
    )
    assert patch.status_code == 200
    assert patch.json() == {
        'privacy_enabled': True,
        'privacy_timeout_minutes': 15,
        'show_privacy_countdown': True,
        'theme_mode': 'dark',
        'theme_accent': 'rose',
    }

    reread = client.get('/api/v1/bbtalk/settings/preferences')
    assert reread.status_code == 200
    assert reread.json() == patch.json()


def test_preferences_requires_auth(app):
    with TestClient(app) as anon:
        res = anon.get('/api/v1/bbtalk/settings/preferences')
        assert res.status_code == 401
