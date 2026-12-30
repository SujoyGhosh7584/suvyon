import pytest
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from app.models.document import DocumentStatus
from app.services import document_service
from app.services.document_service import DocumentService, _resolve_mime_type


def test_pdf_with_generic_browser_mime_type_is_accepted():
    content = b"%PDF-1.7\nexample"

    assert (
        _resolve_mime_type("report.pdf", "application/octet-stream", content)
        == "application/pdf"
    )


def test_pdf_mime_type_is_inferred_when_browser_supplies_none():
    content = b"%PDF-1.4\nexample"

    assert _resolve_mime_type("report.PDF", None, content) == "application/pdf"


def test_alternate_pdf_mime_type_is_normalized():
    content = b"%PDF-1.4\nexample"

    assert _resolve_mime_type("report.pdf", "application/x-pdf", content) == "application/pdf"


def test_fake_pdf_is_rejected():
    with pytest.raises(ValueError, match="does not appear to be a valid PDF"):
        _resolve_mime_type("report.pdf", "application/pdf", b"not a pdf")


def test_unsupported_extension_and_mime_type_are_rejected():
    with pytest.raises(ValueError, match="Unsupported file type"):
        _resolve_mime_type("archive.zip", "application/zip", b"PK")


def test_upload_persists_pending_document_without_blocking_on_processing(tmp_path, monkeypatch):
    workspace_id, knowledge_base_id = uuid4(), uuid4()
    monkeypatch.setattr(document_service, "UPLOAD_DIR", tmp_path)
    monkeypatch.setattr(
        document_service,
        "process_document",
        lambda *_args, **_kwargs: pytest.fail("Upload processing must be queued separately"),
    )

    class Repository:
        def create(self, document):
            document.id = uuid4()

        def commit(self):
            pass

        def refresh(self, _document):
            pass

        def rollback(self):
            pass

    service = DocumentService(Repository())
    uploaded = service.upload(
        workspace_id=workspace_id,
        knowledge_base_id=knowledge_base_id,
        file=SimpleNamespace(
            file=BytesIO(b"plain text"), filename="notes.txt", content_type="text/plain"
        ),
    )

    assert uploaded.status == DocumentStatus.PENDING.value
    assert uploaded.knowledge_base_id == knowledge_base_id
    assert Path(uploaded.file_path).is_file()


def test_failed_upload_can_be_retried_from_the_saved_file(tmp_path):
    file_path = tmp_path / "failed.txt"
    file_path.write_text("retry me", encoding="utf-8")
    document = SimpleNamespace(
        id=uuid4(),
        status=DocumentStatus.FAILED.value,
        file_path=str(file_path),
    )

    class Repository:
        def queue_retry(self, item):
            item.status = DocumentStatus.PENDING.value
            item.error_message = None
            return True

    service = DocumentService(Repository())

    assert service.retry(document=document) is document
    assert document.status == DocumentStatus.PENDING.value
    assert file_path.is_file()
