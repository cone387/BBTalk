from datetime import timedelta

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select

from api.dependencies import DB, CurrentUser
from core.errors import APIError
from models import ApiToken, now
from services.accounts import ensure_not_demo_user
from services.security import generate_api_token

router = APIRouter(prefix='/api/v1/bbtalk/auth/tokens', tags=['API Tokens'])
MAX_ACTIVE_TOKENS = 20


class CreateApiTokenInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=80)
    expires_in_days: int | None = Field(default=None, ge=1, le=3650)

    @field_validator('name')
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError('名称不能为空')
        return cleaned


def serialize_token(row: ApiToken, raw_token: str | None = None) -> dict:
    payload = {
        'id': row.id,
        'name': row.name,
        'token_prefix': row.token_prefix,
        'created_at': row.created_at.isoformat() if row.created_at else None,
        'last_used_at': row.last_used_at.isoformat() if row.last_used_at else None,
        'expires_at': row.expires_at.isoformat() if row.expires_at else None,
    }
    if raw_token is not None:
        payload['token'] = raw_token
    return payload


@router.get('')
def list_tokens(db: DB, user: CurrentUser):
    rows = db.scalars(
        select(ApiToken)
        .where(ApiToken.user_id == user.id, ApiToken.revoked_at.is_(None))
        .order_by(ApiToken.created_at.desc(), ApiToken.id.desc())
    ).all()
    return {'items': [serialize_token(row) for row in rows]}


@router.post('', status_code=201)
def create_token(data: CreateApiTokenInput, request: Request, db: DB, user: CurrentUser):
    ensure_not_demo_user(user, request.app.state.settings, '演示账号不支持创建个人访问令牌')
    active_count = db.scalar(
        select(func.count())
        .select_from(ApiToken)
        .where(ApiToken.user_id == user.id, ApiToken.revoked_at.is_(None))
    )
    if (active_count or 0) >= MAX_ACTIVE_TOKENS:
        raise APIError(
            400,
            {'detail': f'最多同时创建 {MAX_ACTIVE_TOKENS} 个个人令牌，请先撤销不再使用的令牌'},
        )
    raw, prefix, hashed = generate_api_token()
    created = now()
    expires = created + timedelta(days=data.expires_in_days) if data.expires_in_days else None
    row = ApiToken(
        user_id=user.id,
        name=data.name,
        token_prefix=prefix,
        token_hash=hashed,
        created_at=created,
        expires_at=expires,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_token(row, raw_token=raw)


@router.delete('/{token_id}')
def revoke_token(token_id: int, db: DB, user: CurrentUser):
    row = db.scalar(
        select(ApiToken).where(
            ApiToken.id == token_id,
            ApiToken.user_id == user.id,
            ApiToken.revoked_at.is_(None),
        )
    )
    if not row:
        raise APIError(404, {'detail': '令牌不存在或已撤销'})
    row.revoked_at = now()
    db.commit()
    return {'revoked': True, 'id': token_id}
