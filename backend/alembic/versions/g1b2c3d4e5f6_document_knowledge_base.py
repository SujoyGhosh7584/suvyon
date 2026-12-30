"""associate documents with their knowledge base for retryable processing

Revision ID: g1b2c3d4e5f6
Revises: a8b9c0d1e2f3
Create Date: 2026-12-30 22:07:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "g1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "a8b9c0d1e2f3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("knowledge_base_id", sa.UUID(), nullable=True))
    op.execute(
        """
        UPDATE documents AS d
        SET knowledge_base_id = (
            SELECT dc.knowledge_base_id
            FROM document_chunks AS dc
            WHERE dc.document_id = d.id
            GROUP BY dc.knowledge_base_id
            ORDER BY COUNT(*) DESC
            LIMIT 1
        )
        WHERE EXISTS (SELECT 1 FROM document_chunks AS dc WHERE dc.document_id = d.id)
        """
    )
    op.execute(
        """
        UPDATE documents AS d
        SET knowledge_base_id = (
            SELECT kb.id
            FROM knowledge_bases AS kb
            WHERE kb.workspace_id = d.workspace_id
              AND (
                (d.conversation_id IS NOT NULL AND kb.conversation_id = d.conversation_id)
                OR (d.conversation_id IS NULL AND kb.conversation_id IS NULL)
              )
            ORDER BY kb.created_at
            LIMIT 1
        )
        WHERE d.knowledge_base_id IS NULL
        """
    )
    op.create_foreign_key(
        "fk_documents_knowledge_base_id_knowledge_bases",
        "documents",
        "knowledge_bases",
        ["knowledge_base_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_documents_knowledge_base_id", "documents", ["knowledge_base_id"])
    op.execute(
        "CREATE INDEX ix_document_chunks_content_fts ON document_chunks "
        "USING gin (to_tsvector('simple', content))"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_document_chunks_content_fts")
    op.drop_index("ix_documents_knowledge_base_id", table_name="documents")
    op.drop_constraint(
        "fk_documents_knowledge_base_id_knowledge_bases", "documents", type_="foreignkey"
    )
    op.drop_column("documents", "knowledge_base_id")
