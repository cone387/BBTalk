"""Personal API tokens for external integrations (Shortcuts, scripts, bots)."""

from alembic import op
import sqlalchemy as sa

revision = '0010_api_tokens'
down_revision = '0009_user_preferences'
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        'cb_api_tokens',
        sa.Column('id', sa.BigInteger().with_variant(sa.Integer(), 'sqlite'), primary_key=True),
        sa.Column(
            'user_id',
            sa.BigInteger().with_variant(sa.Integer(), 'sqlite'),
            sa.ForeignKey('cb_users.id', ondelete='CASCADE'),
            nullable=False,
        ),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('token_prefix', sa.String(16), nullable=False),
        sa.Column('token_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_cb_api_tokens_user_id', 'cb_api_tokens', ['user_id'])
    op.create_index('ix_cb_api_tokens_user_created', 'cb_api_tokens', ['user_id', 'created_at'])


def downgrade():
    op.drop_index('ix_cb_api_tokens_user_created', table_name='cb_api_tokens')
    op.drop_index('ix_cb_api_tokens_user_id', table_name='cb_api_tokens')
    op.drop_table('cb_api_tokens')
