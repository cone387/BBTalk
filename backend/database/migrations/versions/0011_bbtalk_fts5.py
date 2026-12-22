"""SQLite FTS5 trigram full-text index for BBTalk content."""

from alembic import op
import sqlalchemy as sa

revision = '0011_bbtalk_fts5'
down_revision = '0010_api_tokens'
branch_labels = depends_on = None


def upgrade():
    bind = op.get_bind()
    if bind.dialect.name != 'sqlite':
        return
    op.execute(
        sa.text(
            "CREATE VIRTUAL TABLE IF NOT EXISTS cb_bbtalks_fts "
            "USING fts5(content, content='cb_bbtalks', content_rowid='id', tokenize='trigram')"
        )
    )
    op.execute(
        sa.text(
            'CREATE TRIGGER IF NOT EXISTS cb_bbtalks_fts_ai AFTER INSERT ON cb_bbtalks BEGIN '
            'INSERT INTO cb_bbtalks_fts(rowid, content) VALUES (new.id, new.content); '
            'END;'
        )
    )
    op.execute(
        sa.text(
            'CREATE TRIGGER IF NOT EXISTS cb_bbtalks_fts_ad AFTER DELETE ON cb_bbtalks BEGIN '
            "INSERT INTO cb_bbtalks_fts(cb_bbtalks_fts, rowid, content) "
            "VALUES ('delete', old.id, old.content); "
            'END;'
        )
    )
    op.execute(
        sa.text(
            'CREATE TRIGGER IF NOT EXISTS cb_bbtalks_fts_au AFTER UPDATE OF content ON cb_bbtalks BEGIN '
            "INSERT INTO cb_bbtalks_fts(cb_bbtalks_fts, rowid, content) "
            "VALUES ('delete', old.id, old.content); "
            'INSERT INTO cb_bbtalks_fts(rowid, content) VALUES (new.id, new.content); '
            'END;'
        )
    )
    op.execute(sa.text("INSERT INTO cb_bbtalks_fts(cb_bbtalks_fts) VALUES('rebuild')"))


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name != 'sqlite':
        return
    op.execute(sa.text('DROP TRIGGER IF EXISTS cb_bbtalks_fts_au'))
    op.execute(sa.text('DROP TRIGGER IF EXISTS cb_bbtalks_fts_ad'))
    op.execute(sa.text('DROP TRIGGER IF EXISTS cb_bbtalks_fts_ai'))
    op.execute(sa.text('DROP TABLE IF EXISTS cb_bbtalks_fts'))
