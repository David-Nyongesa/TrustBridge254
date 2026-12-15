import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("rental_requests", sa.Column("licence_expires_on", sa.Date(), nullable=True))
    op.add_column("rental_requests", sa.Column("driver_birth_date", sa.Date(), nullable=True))


def downgrade():
    op.drop_column("rental_requests", "driver_birth_date")
    op.drop_column("rental_requests", "licence_expires_on")
