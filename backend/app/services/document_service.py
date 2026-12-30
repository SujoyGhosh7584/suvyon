import asyncio
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

from fastapi import UploadFile
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.constants import ALLOWED_DOCUMENT_TYPES, MAX_FILE_SIZE_MB
from app.core.logger import logger
from app.models.document import Document, DocumentStatus
from app.rag.pipeline import process_document
from app.repositories.document_repository import DocumentRepository

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

MIME_TYPE_BY_EXTENSION = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
}
GENERIC_UPLOAD_TYPES = {"", "application/octet-stream", "binary/octet-stream"}
MIME_TYPE_ALIASES = {"application/x-pdf": "application/pdf"}


def _resolve_mime_type(filename: str, supplied_type: str | None, content: bytes) -> str:
    """Use the file extension when a browser sends a generic upload MIME type."""
    extension = Path(filename).suffix.lower()
    extension_type = MIME_TYPE_BY_EXTENSION.get(extension)
    declared_type = (supplied_type or "").split(";", 1)[0].strip().lower()
    declared_type = MIME_TYPE_ALIASES.get(declared_type, declared_type)

    if extension_type is None and declared_type not in ALLOWED_DOCUMENT_TYPES:
        raise ValueError(
            f"Unsupported file type: {declared_type or extension or 'unknown'}. "
            "Allowed: PDF, DOCX, TXT, Markdown, or CSV."
        )

    mime_type = extension_type or declared_type
    if declared_type not in GENERIC_UPLOAD_TYPES and declared_type not in ALLOWED_DOCUMENT_TYPES:
        raise ValueError(
            f"Unsupported file type: {declared_type}. "
            "Allowed: PDF, DOCX, TXT, Markdown, or CSV."
        )

    if mime_type == "application/pdf" and b"%PDF-" not in content[:1024]:
        raise ValueError("The selected file does not appear to be a valid PDF.")

    return mime_type


class DocumentService:
    def __init__(self, document_repository: DocumentRepository) -> None:
        self._repo = document_repository

    def list_documents(self, *, workspace_id) -> list[Document]:
        return self._repo.get_by_workspace(workspace_id)

    def list_conversation_documents(
        self, *, conversation_id, workspace_id
    ) -> list[Document]:
        return self._repo.get_by_conversation(conversation_id, workspace_id)

    def get_document(self, *, document_id, workspace_id) -> Document | None:
        return self._repo.get_by_id_and_workspace(document_id, workspace_id)

    def upload(
        self,
        *,
        workspace_id,
        knowledge_base_id,
        file: UploadFile,
        conversation_id=None,
    ) -> Document:
        # Read and validate size
        content = file.file.read()
        size_bytes = len(content)

        if not content:
            raise ValueError("The selected file is empty.")

        if size_bytes > MAX_FILE_SIZE_MB * 1024 * 1024:
            raise ValueError(f"File exceeds {MAX_FILE_SIZE_MB}MB limit.")

        safe_original_name = Path(file.filename or "document").name
        mime_type = _resolve_mime_type(safe_original_name, file.content_type, content)

        # Save to disk
        dest_dir = UPLOAD_DIR / str(workspace_id)
        dest_dir.mkdir(parents=True, exist_ok=True)
        file_name = f"{uuid.uuid4()}_{safe_original_name}"
        file_path = dest_dir / file_name

        file_path.write_bytes(content)

        # Create document record
        document = Document(
            workspace_id=workspace_id,
            conversation_id=conversation_id,
            knowledge_base_id=knowledge_base_id,
            name=safe_original_name,
            file_path=str(file_path),
            mime_type=mime_type,
            size_bytes=size_bytes,
            status=DocumentStatus.PENDING.value,
        )

        try:
            self._repo.create(document)
            self._repo.commit()
            self._repo.refresh(document)
        except SQLAlchemyError:
            self._repo.rollback()
            file_path.unlink(missing_ok=True)
            raise

        return document

    def retry(self, *, document: Document) -> Document:
        if not Path(document.file_path).is_file():
            raise ValueError("The original file is no longer available. Upload it again.")

        if not self._repo.queue_retry(document):
            raise ValueError("This document is no longer failed and cannot be retried.")
        return document

    def delete_document(self, *, document: Document) -> None:
        file_path = Path(document.file_path)
        try:
            self._repo.delete(document)
            self._repo.commit()
            file_path.unlink(missing_ok=True)
        except SQLAlchemyError:
            self._repo.rollback()
            raise


def process_document_in_background(document_id: UUID) -> None:
    from app.core.database import SessionLocal

    with SessionLocal() as session:
        result = session.execute(
            update(Document)
            .where(
                Document.id == document_id,
                Document.status == DocumentStatus.PENDING,
            )
            .values(
                status=DocumentStatus.PROCESSING,
                updated_at=datetime.now(timezone.utc),
            )
        )
        if result.rowcount != 1:
            session.rollback()
            return
        session.commit()
        document = session.get(Document, document_id)
        if document is None:
            return
        file_path = Path(document.file_path)
        if document.knowledge_base_id is None:
            document.status = DocumentStatus.FAILED.value
            document.error_message = "This document is not associated with a knowledge base. Upload it again."
            session.commit()
            return
        try:
            process_document(session, document, document.knowledge_base_id)
        except Exception:
            logger.exception(
                "Background document processing failed",
                document_id=str(document_id),
            )
            return
        file_path.unlink(missing_ok=True)


def recover_interrupted_document_processing() -> None:
    from app.core.database import SessionLocal

    cutoff = datetime.now(timezone.utc) - timedelta(minutes=15)
    with SessionLocal() as session:
        result = session.execute(
            update(Document)
            .where(
                Document.status == DocumentStatus.PROCESSING,
                Document.updated_at < cutoff,
            )
            .values(
                status=DocumentStatus.PENDING,
                error_message=None,
                updated_at=datetime.now(timezone.utc),
            )
        )
        session.commit()
        if result.rowcount:
            logger.warning(
                "Requeued interrupted document processing",
                document_count=result.rowcount,
            )


def _pending_document_ids(session: Session) -> list[UUID]:
    return list(
        session.scalars(
            select(Document.id)
            .where(Document.status == DocumentStatus.PENDING)
            .order_by(Document.created_at)
            .limit(10)
        )
    )


async def run_document_worker() -> None:
    from app.core.database import SessionLocal

    last_recovery = time.monotonic()
    while True:
        if time.monotonic() - last_recovery >= 30:
            try:
                await asyncio.to_thread(recover_interrupted_document_processing)
            except SQLAlchemyError:
                logger.exception("Could not recover interrupted documents")
            last_recovery = time.monotonic()

        try:
            with SessionLocal() as session:
                document_ids = _pending_document_ids(session)
        except SQLAlchemyError:
            logger.exception("Could not read queued documents")
            await asyncio.sleep(2)
            continue

        if not document_ids:
            await asyncio.sleep(1)
            continue

        for document_id in document_ids:
            try:
                await asyncio.to_thread(process_document_in_background, document_id)
            except Exception:
                logger.exception(
                    "Document worker failed unexpectedly",
                    document_id=str(document_id),
                )
                await asyncio.sleep(1)
