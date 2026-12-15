"""Add privacy_visible flag to cb_tags for cross-device privacy quick-capture tags."""

from alembic import op
import sqlalchemy as sa

revision = '0008_tag_privacy_visible'
down_revision = '0007_email_only_auth'
branch_labels = depends_on = None


def upgrade():
    op.add_column(
        'cb_tags',
        sa.Column(
            'privacy_visible',
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade():
    op.drop_column('cb_tags', 'privacy_visible')
