from types import SimpleNamespace
from datetime import datetime, timezone
from uuid import uuid4

import pytest

from app.exceptions.auth import InactiveUserError
from app.services import auth_service as auth_module
from app.services.auth_service import AuthService


def test_login_normalizes_email_and_rejects_inactive_user(monkeypatch):
    observed = {}
    user = SimpleNamespace(hashed_password="hash", is_active=False)

    class Repository:
        def get_by_email(self, email):
            observed["email"] = email
            return user

    monkeypatch.setattr(auth_module, "verify_password", lambda password, hashed: True)
    service = AuthService(Repository(), SimpleNamespace())

    with pytest.raises(InactiveUserError):
        service.login(email="  USER@Example.COM ", password="password")

    assert observed["email"] == "user@example.com"


class _RegistrationRepository:
    def __init__(self):
        self.user = None

    def get_by_email(self, _email):
        return None

    def create(self, user):
        user.id = uuid4()
        self.user = user
        return user

    def commit(self):
        pass

    def refresh(self, _user):
        pass

    def rollback(self):
        pass


def test_registration_can_skip_otp_without_smtp(monkeypatch):
    monkeypatch.setattr(auth_module, "hash_password", lambda _password: "hashed")
    repository = _RegistrationRepository()
    otp = SimpleNamespace(
        send_verification=lambda *_args, **_kwargs: pytest.fail("OTP should be optional")
    )
    service = AuthService(repository, otp)

    user = service.register(
        full_name="Guest Choice",
        email=" User@Example.com ",
        password="long-password",
        email_verification_required=False,
    )

    assert user.email == "user@example.com"
    assert user.is_verified is False
    assert user.email_verification_required is False


def test_registration_sends_otp_only_when_requested(monkeypatch):
    monkeypatch.setattr(auth_module, "hash_password", lambda _password: "hashed")
    repository = _RegistrationRepository()
    sent = []
    otp = SimpleNamespace(
        send_verification=lambda email, **kwargs: sent.append((email, kwargs))
    )
    service = AuthService(repository, otp)

    service.register(
        full_name="Verified User",
        email="person@example.com",
        password="long-password",
        email_verification_required=True,
    )

    assert sent == [("person@example.com", {"commit": False})]


def test_guest_trial_creates_private_workspace_with_24_hour_expiry(monkeypatch):
    monkeypatch.setattr(auth_module, "hash_password", lambda _password: "hashed")
    repository = _RegistrationRepository()
    service = AuthService(repository, SimpleNamespace())
    service.issue_tokens = lambda _user: "guest-tokens"
    before = datetime.now(timezone.utc)

    result = service.create_guest_trial(ip_hash="hashed-network-id")

    guest = repository.user
    assert result == "guest-tokens"
    assert guest.is_guest is True
    assert guest.email_verification_required is False
    assert guest.email.endswith("@example.com")
    assert guest.guest_ip_hash == "hashed-network-id"
    assert guest.guest_last_active_at is not None
    assert 23 * 3600 < (guest.guest_expires_at - before).total_seconds() <= 24 * 3600
    assert len(guest.workspaces) == 1
    assert guest.workspaces[0].name == "Your guest workspace"


def test_ending_guest_trial_closes_account_and_removes_workspace_files(monkeypatch):
    from app.services import auth_service as auth_module

    workspace_id = uuid4()
    guest = SimpleNamespace(
        id=uuid4(),
        email="trial@example.com",
        is_guest=True,
        is_active=True,
        workspaces=[SimpleNamespace(id=workspace_id)],
    )
    removed = []
    removed_workspaces = []

    class Repository(_RegistrationRepository):
        def get_guest_document_paths(self, user_id):
            assert user_id == guest.id
            return ["uploads/guest-document.txt"]

        def clear_guest_credentials(self, user_id, email):
            assert user_id == guest.id
            assert email == guest.email

    def record_removed(paths, workspace_ids):
        removed.extend(paths)
        removed_workspaces.extend(workspace_ids)

    monkeypatch.setattr(
        auth_module,
        "remove_guest_upload_files",
        record_removed,
    )
    repository = Repository()
    service = AuthService(repository, SimpleNamespace())

    service.end_guest_trial(guest)

    assert guest.is_active is False
    assert guest.full_name == "Guest session ended"
    assert guest.avatar_url is None
    assert guest.workspaces == []
    assert removed == ["uploads/guest-document.txt"]
    assert removed_workspaces == [workspace_id]


def test_guest_heartbeat_updates_last_active_time():
    guest = SimpleNamespace(is_guest=True, guest_last_active_at=None)

    class Repository:
        committed = False

        def commit(self):
            self.committed = True

        def rollback(self):
            pytest.fail("A successful heartbeat must not roll back")

    repository = Repository()
    service = AuthService(repository, SimpleNamespace())

    service.touch_guest_session(guest)

    assert guest.guest_last_active_at is not None
    assert repository.committed is True


def test_unverified_user_can_access_workspace_only_when_otp_was_optional():
    from app.api.security import get_current_verified_user
    from fastapi import HTTPException

    optional_user = SimpleNamespace(
        is_active=True,
        is_guest=False,
        is_verified=False,
        email_verification_required=False,
    )
    assert get_current_verified_user(optional_user) is optional_user

    guest_user = SimpleNamespace(
        is_active=True,
        is_guest=True,
        is_verified=False,
        email_verification_required=True,
    )
    assert get_current_verified_user(guest_user) is guest_user

    required_user = SimpleNamespace(
        is_active=True,
        is_guest=False,
        is_verified=False,
        email_verification_required=True,
    )
    with pytest.raises(HTTPException) as exc:
        get_current_verified_user(required_user)
    assert exc.value.status_code == 403
