from sqlalchemy import text
from sqlalchemy.dialects.postgresql import JSONB

from app.extensions import db
from app.models.base import Money, TimestampMixin, in_list

TICKET_KINDS = ("maintenance", "complaint", "dispute")
TICKET_CATEGORIES = (
    "plumbing", "electrical", "water_supply", "security", "structural", "appliance",
    "pest_control", "noise", "vehicle_breakdown", "vehicle_accident", "billing", "deposit",
    "harassment", "listing_fraud", "other",
)  # fmt: skip
TICKET_STATUSES = ("open", "acknowledged", "in_progress", "resolved", "closed", "rejected")
PRIORITIES = ("low", "normal", "high", "urgent")


class Ticket(TimestampMixin, db.Model):
    __tablename__ = "tickets"
    __table_args__ = (
        in_list("kind", TICKET_KINDS, "kind_valid"),
        in_list("category", TICKET_CATEGORIES, "category_valid"),
        in_list("status", TICKET_STATUSES, "status_valid"),
        in_list("priority", PRIORITIES, "priority_valid"),
        in_list("cost_paid_by", ("owner", "renter", "insurer", "platform"), "cost_paid_by_valid"),
        db.CheckConstraint("kind <> 'maintenance' OR listing_id IS NOT NULL", name="maint_listing"),
        db.CheckConstraint("cost IS NULL OR cost >= 0", name="cost_not_negative"),
    )

    id = db.Column(db.Integer, primary_key=True)
    number = db.Column(db.String(12), nullable=False, unique=True) 
    kind = db.Column(db.String(12), nullable=False)
    category = db.Column(db.String(20), nullable=False)
    listing_id = db.Column(db.Integer, db.ForeignKey("listings.id", ondelete="RESTRICT"))
    agreement_id = db.Column(db.Integer, db.ForeignKey("agreements.id", ondelete="RESTRICT"))
    raised_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    against_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    assigned_to = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    title = db.Column(db.String(140), nullable=False)
    description = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(8), nullable=False, server_default="normal")
    status = db.Column(db.String(12), nullable=False, server_default="open", index=True)
    photo_urls = db.Column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    cost = db.Column(Money)
    cost_paid_by = db.Column(db.String(8))
    resolution = db.Column(db.Text)
    resolved_at = db.Column(db.DateTime(timezone=True))

    updates = db.relationship(
        "TicketUpdate", back_populates="ticket", order_by="TicketUpdate.created_at"
    )


class TicketUpdate(db.Model):

    __tablename__ = "ticket_updates"
    __table_args__ = (in_list("kind", ("comment", "status_change"), "kind_valid"),)

    id = db.Column(db.Integer, primary_key=True)
    ticket_id = db.Column(
        db.Integer, db.ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    kind = db.Column(db.String(14), nullable=False)
    from_status = db.Column(db.String(12))
    to_status = db.Column(db.String(12))
    body = db.Column(db.Text)
    is_internal = db.Column(db.Boolean, nullable=False, server_default=db.false())
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())

    ticket = db.relationship("Ticket", back_populates="updates")


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind = db.Column(db.String(40), nullable=False)  
    title = db.Column(db.String(140), nullable=False)
    body = db.Column(db.Text, nullable=False)
    link = db.Column(db.String(200))  
    is_read = db.Column(db.Boolean, nullable=False, server_default=db.false())
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())


class AuditLog(db.Model):

    __tablename__ = "audit_logs"
    __table_args__ = (db.Index("ix_audit_logs_entity", "entity", "entity_id"),)

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action = db.Column(db.String(60), nullable=False)
    entity = db.Column(db.String(40), nullable=False)
    entity_id = db.Column(db.Integer)
    before = db.Column(JSONB)
    after = db.Column(JSONB)
    ip_address = db.Column(db.String(45))
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, server_default=db.func.now(), index=True
    )