"""Cross-device user preferences (privacy and appearance theme)."""

from alembic import op
import sqlalchemy as sa

revision = '0009_user_preferences'
down_revision = '0008_tag_privacy_visible'
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        'cb_user_preferences',
        sa.Column(
            'user_id',
            sa.BigInteger().with_variant(sa.Integer(), 'sqlite'),
            sa.ForeignKey('cb_users.id', ondelete='CASCADE'),
            primary_key=True,
        ),
        sa.Column('privacy_enabled', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('privacy_timeout_minutes', sa.Integer(), nullable=False, server_default='5'),
        sa.Column('show_privacy_countdown', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('theme_mode', sa.String(16), nullable=False, server_default='system'),
        sa.Column('theme_accent', sa.String(16), nullable=False, server_default='blue'),
        sa.Column('update_time', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade():
    op.drop_table('cb_user_preferences')
