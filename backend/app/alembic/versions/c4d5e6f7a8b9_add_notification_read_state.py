"""Add per-account read state for the notification bell.

Revision ID: c4d5e6f7a8b9
Revises: 0992c5f9916a

Two small tables; the notices are still read from ``audit_logs``, which is not
touched. Every existing account starts with everything recorded so far counted
as read, so nobody opens the bell to a pile of old notices after the upgrade.
"""

import sqlalchemy as sa
from alembic import op

revision = "c4d5e6f7a8b9"
down_revision = "0992c5f9916a"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notification_state",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("read_upto", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_table(
        "notification_reads",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("audit_id", sa.Uuid(), nullable=False),
        sa.Column(
            "read_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["audit_id"], ["audit_logs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "audit_id"),
    )
    op.execute(
        'INSERT INTO notification_state (user_id, read_upto) SELECT id, now() FROM "user"'
    )


def downgrade() -> None:
    op.drop_table("notification_reads")
    op.drop_table("notification_state")
