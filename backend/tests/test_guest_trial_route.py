from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.v1.routes.auth import start_guest_trial
from app.schemas.auth import TokenResponse


class _Users:
    def __init__(self, recent_count):
        self.recent_count = recent_count
        self.observed = None

    def count_recent_guest_trials(self, ip_hash, since):
        self.observed = (ip_hash, since)
        return self.recent_count


class _Auth:
    def __init__(self):
        self.ip_hash = None

    def create_guest_trial(self, *, ip_hash):
        self.ip_hash = ip_hash
        return TokenResponse(access_token="access", refresh_token="refresh")


def test_guest_trial_hashes_ip_and_creates_session(monkeypatch):
    from app.api.v1.routes import auth

    monkeypatch.setattr(auth.settings, "SECRET_KEY", "test-secret")
    users = _Users(recent_count=0)
    service = _Auth()

    result = start_guest_trial(
        SimpleNamespace(client=SimpleNamespace(host="192.0.2.4")),
        service,
        users,
    )

    assert result.access_token == "access"
    assert users.observed[0] != "192.0.2.4"
    assert users.observed[0] == service.ip_hash


def test_guest_trial_rate_limits_before_creating_a_user():
    users = _Users(recent_count=50)
    service = _Auth()

    with pytest.raises(HTTPException) as exc:
        start_guest_trial(
            SimpleNamespace(client=SimpleNamespace(host="192.0.2.4")),
            service,
            users,
        )

    assert exc.value.status_code == 429
    assert service.ip_hash is None
