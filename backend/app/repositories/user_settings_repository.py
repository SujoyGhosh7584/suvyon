from uuid import UUID

from sqlalchemy import select

from app.models.user_settings import UserSettings
from app.repositories.base_repository import BaseRepository


class UserSettingsRepository(BaseRepository[UserSettings]):
    model = UserSettings

    def get_by_user_id(self, user_id: UUID) -> UserSettings | None:
        statement = select(UserSettings).where(UserSettings.user_id == user_id)
        return self.session.execute(statement).scalar_one_or_none()
