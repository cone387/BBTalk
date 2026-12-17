from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from api.dependencies import DB, CurrentUser
from models import UserPreferences

router = APIRouter(prefix='/api/v1/bbtalk/settings/preferences', tags=['Preferences'])

ThemeMode = Literal['system', 'light', 'dark']
ThemeAccent = Literal['blue', 'green', 'rose', 'orange']


class PreferencesOutput(BaseModel):
    privacy_enabled: bool = True
    privacy_timeout_minutes: int = 5
    show_privacy_countdown: bool = True
    theme_mode: ThemeMode = 'system'
    theme_accent: ThemeAccent = 'blue'


class PreferencesPatch(BaseModel):
    privacy_enabled: bool | None = None
    privacy_timeout_minutes: int | None = Field(default=None, ge=1, le=60)
    show_privacy_countdown: bool | None = None
    theme_mode: ThemeMode | None = None
    theme_accent: ThemeAccent | None = None


def _serialize(row: UserPreferences | None) -> PreferencesOutput:
    if row is None:
        return PreferencesOutput()
    mode = row.theme_mode if row.theme_mode in ('system', 'light', 'dark') else 'system'
    accent = row.theme_accent if row.theme_accent in ('blue', 'green', 'rose', 'orange') else 'blue'
    timeout = row.privacy_timeout_minutes if 1 <= (row.privacy_timeout_minutes or 5) <= 60 else 5
    return PreferencesOutput(
        privacy_enabled=bool(row.privacy_enabled),
        privacy_timeout_minutes=timeout,
        show_privacy_countdown=bool(row.show_privacy_countdown),
        theme_mode=mode,
        theme_accent=accent,
    )


@router.get('', response_model=PreferencesOutput)
def get_preferences(response: Response, db: DB, user: CurrentUser):
    response.headers['Cache-Control'] = 'no-store'
    return _serialize(db.get(UserPreferences, user.id))


@router.patch('', response_model=PreferencesOutput)
def patch_preferences(data: PreferencesPatch, response: Response, db: DB, user: CurrentUser):
    row = db.get(UserPreferences, user.id)
    if row is None:
        row = UserPreferences(user_id=user.id)
        db.add(row)
    if data.privacy_enabled is not None:
        row.privacy_enabled = data.privacy_enabled
    if data.privacy_timeout_minutes is not None:
        row.privacy_timeout_minutes = data.privacy_timeout_minutes
    if data.show_privacy_countdown is not None:
        row.show_privacy_countdown = data.show_privacy_countdown
    if data.theme_mode is not None:
        row.theme_mode = data.theme_mode
    if data.theme_accent is not None:
        row.theme_accent = data.theme_accent
    db.commit()
    db.refresh(row)
    response.headers['Cache-Control'] = 'no-store'
    return _serialize(row)
