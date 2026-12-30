from types import SimpleNamespace
from uuid import uuid4

from app.services import guest_trial_service


class _Rows:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows


class _Session:
    def __init__(self, query_results):
        self._query_results = iter(query_results)
        self.committed = False
        self.closed = False
        self.executed = []

    def scalars(self, _statement):
        return _Rows(next(self._query_results))

    def commit(self):
        self.committed = True

    def execute(self, statement):
        self.executed.append(statement)

    def rollback(self):
        raise AssertionError("Cleanup should not roll back")

    def close(self):
        self.closed = True


def test_inactive_guest_trial_is_closed_and_workspace_data_is_removed(monkeypatch):
    guest = SimpleNamespace(
        id=uuid4(),
        email="trial@example.com",
        is_active=True,
        workspaces=[object()],
    )
    file_paths = ["uploads/guest/workspace.txt"]
    session = _Session([[], [guest], [], file_paths])
    removed_paths = []

    monkeypatch.setattr(guest_trial_service, "SessionLocal", lambda: session)
    monkeypatch.setattr(
        guest_trial_service,
        "remove_guest_upload_files",
        lambda paths, _workspace_ids: removed_paths.extend(paths),
    )

    assert guest_trial_service.purge_expired_guest_trials() == 1

    assert guest.is_active is False
    assert guest.workspaces == []
    assert removed_paths == file_paths
    assert session.committed is True
    assert session.closed is True
    assert len(session.executed) == 3
