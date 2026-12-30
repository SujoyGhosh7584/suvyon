"""add temporary guest trials and optional email verification

Revision ID: h1a2b3c4d5e6
Revises: g1b2c3d4e5f6
Create Date: 2026-12-30 22:45:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "h1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = "g1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "email_verification_required",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
    )
    op.add_column(
        "users",
        sa.Column("is_guest", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "users",
        sa.Column("guest_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("guest_ip_hash", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "ix_users_guest_ip_hash_created_at",
        "users",
        ["guest_ip_hash", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_users_guest_ip_hash_created_at", table_name="users")
    op.drop_column("users", "guest_ip_hash")
    op.drop_column("users", "guest_expires_at")
    op.drop_column("users", "is_guest")
    op.drop_column("users", "email_verification_required")
