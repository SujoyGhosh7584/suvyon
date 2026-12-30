"""track guest activity to clear data after a session ends

Revision ID: i1a2b3c4d5e6
Revises: h1a2b3c4d5e6
Create Date: 2026-12-30 23:10:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "i1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = "h1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("guest_last_active_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        sa.text(
            "UPDATE users SET guest_last_active_at = CURRENT_TIMESTAMP "
            "WHERE is_guest IS TRUE"
        )
    )


def downgrade() -> None:
    op.drop_column("users", "guest_last_active_at")
