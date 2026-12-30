from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, func, select

from app.models.document import Document
from app.models.oauth_account import OAuthAccount
from app.models.otp_code import OtpCode
from app.models.user import User
from app.models.user_api_key import UserApiKey
from app.models.workspace import Workspace
from app.repositories.base_repository import BaseRepository


class UserRepository(BaseRepository[User]):
    """
    Repository for user-specific database operations.
    """

    model = User

    def get_by_email(
        self,
        email: str,
    ) -> User | None:
        """
        Retrieve a user by email address.
        """

        statement = select(User).where(func.lower(User.email) == email.strip().lower())

        result = self.session.execute(statement)

        return result.scalar_one_or_none()

    def count_recent_guest_trials(self, ip_hash: str, since: datetime) -> int:
        statement = select(func.count()).where(
            User.is_guest.is_(True),
            User.guest_ip_hash == ip_hash,
            User.created_at >= since,
        )
        return int(self.session.scalar(statement) or 0)

    def get_guest_document_paths(self, user_id: UUID) -> list[str]:
        statement = (
            select(Document.file_path)
            .join(Workspace, Workspace.id == Document.workspace_id)
            .where(Workspace.owner_id == user_id)
        )
        return list(self.session.scalars(statement).all())

    def clear_guest_credentials(self, user_id: UUID, email: str) -> None:
        self.session.execute(delete(UserApiKey).where(UserApiKey.user_id == user_id))
        self.session.execute(delete(OAuthAccount).where(OAuthAccount.user_id == user_id))
        self.session.execute(delete(OtpCode).where(OtpCode.email == email))
