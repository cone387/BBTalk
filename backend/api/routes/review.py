import random
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Query
from sqlalchemy import select

from api.dependencies import DB, CurrentUser
from core.errors import APIError
from models import BBTalk, now
from services.records import record_data

router = APIRouter(prefix='/api/v1/bbtalk/review', tags=['Review'])


def _resolve_tz(tz_name: str | None) -> tuple[str, ZoneInfo]:
    name = (tz_name or 'UTC').strip() or 'UTC'
    try:
        return name, ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise APIError(422, {'detail': '无效的时区'})


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.get('/on-this-day')
def on_this_day(
    db: DB,
    user: CurrentUser,
    tz: str = Query(default='UTC', max_length=80),
    limit: int = Query(default=20, ge=1, le=50),
):
    tz_name, tz_info = _resolve_tz(tz)
    local_today = now().astimezone(tz_info)
    target_month = local_today.month
    target_day = local_today.day
    current_year = local_today.year

    # Scan only (id, create_time) first to keep memory light, then hydrate matched rows.
    candidates = db.execute(
        select(BBTalk.id, BBTalk.create_time)
        .where(BBTalk.user_id == user.id)
        .order_by(BBTalk.create_time.desc(), BBTalk.id.desc())
    ).all()

    matched_ids: list[int] = []
    for record_id, created in candidates:
        if created is None:
            continue
        local_created = _as_utc(created).astimezone(tz_info)
        if (
            local_created.year < current_year
            and local_created.month == target_month
            and local_created.day == target_day
        ):
            matched_ids.append(record_id)
            if len(matched_ids) >= limit:
                break

    if not matched_ids:
        return {
            'date': f'{target_month:02d}-{target_day:02d}',
            'timezone': tz_name,
            'items': [],
        }

    rows = db.scalars(
        select(BBTalk)
        .where(BBTalk.id.in_(matched_ids))
        .order_by(BBTalk.create_time.desc(), BBTalk.id.desc())
    ).all()
    return {
        'date': f'{target_month:02d}-{target_day:02d}',
        'timezone': tz_name,
        'items': record_data(db, rows),
    }


@router.get('/random')
def random_walk(
    db: DB,
    user: CurrentUser,
    limit: int = Query(default=1, ge=1, le=10),
    exclude_uid: str | None = Query(default=None, max_length=64),
):
    all_ids = db.scalars(select(BBTalk.id).where(BBTalk.user_id == user.id)).all()
    total = len(all_ids)
    if total == 0:
        return {'items': [], 'total': 0}

    pool = list(all_ids)
    if exclude_uid and total > 1:
        excluded_id = db.scalar(
            select(BBTalk.id).where(BBTalk.user_id == user.id, BBTalk.uid == exclude_uid)
        )
        if excluded_id in pool:
            pool.remove(excluded_id)

    chosen_ids = random.sample(pool, min(limit, len(pool)))
    rows_by_id = {
        row.id: row
        for row in db.scalars(select(BBTalk).where(BBTalk.id.in_(chosen_ids))).all()
    }
    ordered = [rows_by_id[rid] for rid in chosen_ids if rid in rows_by_id]
    return {
        'items': record_data(db, ordered),
        'total': total,
    }
