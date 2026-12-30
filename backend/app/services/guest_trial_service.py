import asyncio
import shutil
from collections.abc import Iterable
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

from sqlalchemy import and_, delete, or_, select

from app.core.database import SessionLocal
from app.core.logger import logger
from app.models.document import Document
from app.models.oauth_account import OAuthAccount
from app.models.otp_code import OtpCode
from app.models.user import User
from app.models.user_api_key import UserApiKey
from app.models.workspace import Workspace

GUEST_IDLE_TIMEOUT = timedelta(minutes=10)


def remove_guest_upload_files(
    file_paths: Iterable[str],
    workspace_ids: Iterable[UUID] = (),
) -> None:
    upload_root = Path("uploads").resolve()
    for workspace_id in workspace_ids:
        workspace_path = (upload_root / str(workspace_id)).resolve()
        if workspace_path.parent != upload_root:
            logger.warning(
                "Skipped guest workspace cleanup outside upload root",
                path=str(workspace_path),
            )
            continue
        try:
            shutil.rmtree(workspace_path)
        except FileNotFoundError:
            pass
        except OSError:
            logger.exception("Could not remove guest workspace uploads", path=str(workspace_path))

    for raw_path in file_paths:
        path = Path(raw_path).resolve()
        if upload_root not in path.parents:
            logger.warning("Skipped guest upload cleanup outside upload root", path=str(path))
            continue
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not remove expired guest upload", path=str(path))


def purge_expired_guest_trials() -> int:
    session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        expired_users = session.scalars(
            select(User).where(
                User.is_guest.is_(True),
                User.guest_expires_at <= now,
            )
        ).all()
        inactive_users = session.scalars(
            select(User).where(
                User.is_guest.is_(True),
                User.is_active.is_(True),
                User.guest_expires_at > now,
                or_(
                    User.guest_last_active_at <= now - GUEST_IDLE_TIMEOUT,
                    and_(
                        User.guest_last_active_at.is_(None),
                        User.created_at <= now - GUEST_IDLE_TIMEOUT,
                    ),
                ),
            )
        ).all()
        if not expired_users and not inactive_users:
            return 0

        user_ids = {user.id for user in expired_users + inactive_users}
        guest_emails = {user.email for user in expired_users + inactive_users}
        inactive_ids = {user.id for user in inactive_users}
        session.execute(
            delete(UserApiKey).where(UserApiKey.user_id.in_(inactive_ids))
        )
        session.execute(
            delete(OAuthAccount).where(OAuthAccount.user_id.in_(inactive_ids))
        )
        session.execute(delete(OtpCode).where(OtpCode.email.in_(guest_emails)))
        workspace_ids = session.scalars(
            select(Workspace.id).where(Workspace.owner_id.in_(user_ids))
        ).all()
        file_paths = session.scalars(
            select(Document.file_path)
            .join(Workspace, Workspace.id == Document.workspace_id)
            .where(Workspace.owner_id.in_(user_ids))
        ).all()
        for user in inactive_users:
            user.is_active = False
            user.full_name = "Guest session ended"
            user.avatar_url = None
            user.guest_last_active_at = None
            user.workspaces.clear()
        for user in expired_users:
            session.delete(user)
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()

    remove_guest_upload_files(file_paths, workspace_ids)
    return len(expired_users) + len(inactive_users)


async def run_guest_trial_cleanup() -> None:
    while True:
        await asyncio.sleep(60)
        try:
            await asyncio.to_thread(purge_expired_guest_trials)
        except Exception:
            logger.exception("Guest trial cleanup failed")
