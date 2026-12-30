"""store per-user appearance preferences

Revision ID: j2c3d4e5f6a7
Revises: i1a2b3c4d5e6
Create Date: 2026-12-31 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "j2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "i1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user_settings",
        sa.Column(
            "font_scale",
            sa.Float(),
            server_default=sa.text("1.0"),
            nullable=False,
        ),
    )
    op.add_column(
        "user_settings",
        sa.Column("text_color", sa.String(7), nullable=True),
    )
    op.execute(
        sa.text(
            "UPDATE user_settings SET theme = 'midnight' "
            "WHERE theme NOT IN "
            "('midnight', 'dawn', 'ocean', 'forest', 'ember', 'aurora', 'orchid')"
        )
    )
    op.alter_column(
        "user_settings",
        "theme",
        existing_type=sa.String(50),
        server_default="midnight",
        existing_nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "user_settings",
        "theme",
        existing_type=sa.String(50),
        server_default="dark",
        existing_nullable=False,
    )
    op.drop_column("user_settings", "text_color")
    op.drop_column("user_settings", "font_scale")
