import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("listings", sa.Column("agent_id", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_listings_agent_id"), "listings", ["agent_id"])
    op.create_foreign_key(
        op.f("fk_listings_agent_id_users"),
        "listings",
        "users",
        ["agent_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade():
    op.drop_constraint(op.f("fk_listings_agent_id_users"), "listings", type_="foreignkey")
    op.drop_index(op.f("ix_listings_agent_id"), table_name="listings")
    op.drop_column("listings", "agent_id")
