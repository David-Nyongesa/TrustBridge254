import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("otp_purpose", sa.String(length=12), nullable=True))
    op.add_column("users", sa.Column("otp_sent_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("users", "otp_sent_at")
    op.drop_column("users", "otp_purpose")
