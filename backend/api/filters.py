import shlex
from datetime import datetime, time, timedelta

from sqlalchemy import JSON, literal_column, or_, select, text

from models import BBTalk, Tag


def _fts5_enabled(db) -> bool:
    if db is None:
        return False
    bind = db.get_bind()
    if bind is None or bind.dialect.name != 'sqlite':
        return False
    found = db.execute(
        text("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cb_bbtalks_fts' LIMIT 1")
    ).scalar()
    return bool(found)


def _fts_phrase(term: str) -> str:
    return '"' + term.replace('"', '""') + '"'


def filter_records(query, params, settings, db=None):
    for tag_name in params.tags:
        query = query.where(BBTalk.tags.any(Tag.name == tag_name))
    if visibility := params.visibility:
        query = query.where(BBTalk.visibility == visibility)
    if search := params.search:
        try:
            terms = shlex.split(search.replace(',', ' '))
        except ValueError:
            terms = search.split()
        use_fts = _fts5_enabled(db)
        for index, term in enumerate(terms):
            if use_fts and len(term) >= 3:
                param_name = f'fts_term_{index}'
                fts_subquery = (
                    select(literal_column('rowid'))
                    .select_from(text('cb_bbtalks_fts'))
                    .where(text(f'cb_bbtalks_fts MATCH :{param_name}'))
                    .params(**{param_name: _fts_phrase(term)})
                )
                content_cond = BBTalk.id.in_(fts_subquery)
            else:
                content_cond = BBTalk.content.contains(term, autoescape=True)
            query = query.where(
                or_(
                    content_cond,
                    BBTalk.tags.any(Tag.name.contains(term, autoescape=True)),
                )
            )
    for key, operation in [
        ('created_from', 'gte'),
        ('created_to', 'lte'),
        ('created_date_from', 'gte'),
        ('created_date_to', 'date_lte'),
        ('created_on', 'day'),
    ]:
        if raw := getattr(params, key):
            stamp = raw if isinstance(raw, datetime) else datetime.combine(raw, time.min)
            if stamp.tzinfo is None:
                stamp = stamp.replace(tzinfo=settings.timezone)
            if operation in ('gte', 'day'):
                query = query.where(BBTalk.create_time >= stamp)
            if operation == 'lte':
                query = query.where(BBTalk.create_time <= stamp)
            if operation in ('date_lte', 'day'):
                query = query.where(BBTalk.create_time < stamp + timedelta(days=1))
    if params.has_attachments is not None:
        empty = or_(
            BBTalk.attachments == [], BBTalk.attachments == JSON.NULL, BBTalk.attachments.is_(None)
        )
        query = query.where(~empty if params.has_attachments else empty)
    return query
