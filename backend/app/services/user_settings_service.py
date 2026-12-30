from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError

from app.models.user_settings import UserSettings
from app.repositories.user_settings_repository import UserSettingsRepository
from app.schemas.user_settings import UserAppearanceResponse, UserAppearanceUpdate


class UserSettingsService:
    def __init__(self, repository: UserSettingsRepository) -> None:
        self._repository = repository

    def get_appearance(self, user_id: UUID) -> UserAppearanceResponse:
        settings = self._repository.get_by_user_id(user_id)
        if settings is None:
            return UserAppearanceResponse()
        return UserAppearanceResponse.model_validate(settings)

    def update_appearance(
        self,
        user_id: UUID,
        data: UserAppearanceUpdate,
    ) -> UserAppearanceResponse:
        settings = self._repository.get_by_user_id(user_id)
        if settings is None:
            settings = UserSettings(user_id=user_id)

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(settings, field, value)

        try:
            self._repository.session.add(settings)
            self._repository.commit()
            self._repository.refresh(settings)
        except SQLAlchemyError:
            self._repository.rollback()
            raise

        return UserAppearanceResponse.model_validate(settings)
