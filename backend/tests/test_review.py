from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from models import BBTalk, now


def test_on_this_day_returns_only_prior_years_matching_local_month_day(app, client):
    tz = ZoneInfo('Asia/Shanghai')
    today_local = now().astimezone(tz)
    last_year = today_local.replace(year=today_local.year - 1).astimezone(timezone.utc)
    two_years_ago = today_local.replace(year=today_local.year - 2).astimezone(timezone.utc)
    other_day = (
        today_local.replace(year=today_local.year - 1, day=1 if today_local.day != 1 else 2)
        .astimezone(timezone.utc)
    )

    with app.state.sessions() as db:
        db.add_all(
            [
                BBTalk(
                    user_id=app.state.owner_id,
                    content='今天的记录不应出现在那年今日',
                    create_time=now(),
                    update_time=now(),
                ),
                BBTalk(
                    user_id=app.state.owner_id,
                    content='去年的今天',
                    create_time=last_year,
                    update_time=last_year,
                ),
                BBTalk(
                    user_id=app.state.owner_id,
                    content='前年的今天',
                    create_time=two_years_ago,
                    update_time=two_years_ago,
                ),
                BBTalk(
                    user_id=app.state.owner_id,
                    content='去年另一天',
                    create_time=other_day,
                    update_time=other_day,
                ),
            ]
        )
        db.commit()

    resp = client.get('/api/v1/bbtalk/review/on-this-day', params={'tz': 'Asia/Shanghai'})
    assert resp.status_code == 200
    body = resp.json()
    assert body['timezone'] == 'Asia/Shanghai'
    assert [item['content'] for item in body['items']] == ['去年的今天', '前年的今天']


def test_on_this_day_rejects_invalid_timezone(client):
    resp = client.get('/api/v1/bbtalk/review/on-this-day', params={'tz': 'Mars/Olympus'})
    assert resp.status_code == 422


def test_random_walk_empty_and_exclude_uid(app, client):
    empty = client.get('/api/v1/bbtalk/review/random')
    assert empty.status_code == 200
    assert empty.json() == {'items': [], 'total': 0}

    r1 = client.post('/api/v1/bbtalk', json={'content': '第一条回忆'}).json()
    r2 = client.post('/api/v1/bbtalk', json={'content': '第二条回忆'}).json()

    picked = client.get('/api/v1/bbtalk/review/random', params={'exclude_uid': r1['uid']})
    assert picked.status_code == 200
    data = picked.json()
    assert data['total'] == 2
    assert len(data['items']) == 1
    assert data['items'][0]['uid'] == r2['uid']
