from sqlalchemy import text
from sqlalchemy.dialects.postgresql import JSONB, TSTZRANGE, ExcludeConstraint

from app.extensions import db
from app.models.base import Money, TimestampMixin, in_list

KINDS = ("tenancy", "vehicle_hire")
REQUEST_STATUSES = ("pending", "approved", "rejected", "withdrawn", "expired")
AGREEMENT_STATUSES = (
    "awaiting_signature", "awaiting_payment", "active", "notice_given",
    "ended", "cancelled", "expired",
)  # fmt: skip
HOLDING_STATUSES = ("awaiting_signature", "awaiting_payment", "active", "notice_given")
BILLING_CYCLES = ("monthly", "daily", "weekly")
BLOCK_KINDS = ("tenancy", "booking", "owner_block", "maintenance")
HANDOVER_STAGES = ("move_in", "move_out", "pickup", "return")


class RentalRequest(TimestampMixin, db.Model):
    __tablename__ = "rental_requests"
    __table_args__ = (
        in_list("kind", KINDS, "kind_valid"),
        in_list("status", REQUEST_STATUSES, "status_valid"),
        db.CheckConstraint("(kind = 'tenancy') = (unit_id IS NOT NULL)", name="unit_iff_tenancy"),
        db.CheckConstraint("kind = 'tenancy' OR end_at IS NOT NULL", name="hire_has_end"),
        db.CheckConstraint("end_at IS NULL OR end_at > start_at", name="end_after_start"),
        db.Index(
            "uq_rental_requests_one_pending",
            "renter_id",
            "listing_id",
            "unit_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
            postgresql_nulls_not_distinct=True,
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    kind = db.Column(db.String(12), nullable=False)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    unit_id = db.Column(db.Integer, db.ForeignKey("units.id", ondelete="RESTRICT"))
    renter_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    start_at = db.Column(db.DateTime(timezone=True), nullable=False)
    end_at = db.Column(db.DateTime(timezone=True))
    occupants = db.Column(db.SmallInteger)
    with_driver = db.Column(db.Boolean, nullable=False, server_default=db.false())
    licence_url = db.Column(db.String(500))
    licence_expires_on = db.Column(db.Date)
    driver_birth_date = db.Column(db.Date)
    message = db.Column(db.Text)
    quoted_total = db.Column(Money)
    status = db.Column(db.String(10), nullable=False, server_default="pending", index=True)
    decided_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    decided_at = db.Column(db.DateTime(timezone=True))
    decision_note = db.Column(db.Text)
    expires_at = db.Column(db.DateTime(timezone=True))

    listing = db.relationship("Listing")
    unit = db.relationship("Unit")
    renter = db.relationship("User", foreign_keys=[renter_id])


class Agreement(TimestampMixin, db.Model):
    __tablename__ = "agreements"
    __table_args__ = (
        in_list("kind", KINDS, "kind_valid"),
        in_list("status", AGREEMENT_STATUSES, "status_valid"),
        in_list("billing_cycle", BILLING_CYCLES, "billing_cycle_valid"),
        db.CheckConstraint("(kind = 'tenancy') = (unit_id IS NOT NULL)", name="unit_iff_tenancy"),
        db.CheckConstraint("kind = 'tenancy' OR end_at IS NOT NULL", name="hire_has_end"),
        db.CheckConstraint("end_at IS NULL OR end_at > start_at", name="end_after_start"),
        db.CheckConstraint(
            "(kind = 'tenancy' AND billing_cycle = 'monthly' AND due_day BETWEEN 1 AND 28)"
            " OR (kind = 'vehicle_hire' AND billing_cycle IN ('daily', 'weekly'))",
            name="billing_fits_kind",
        ),
        db.CheckConstraint("owner_id <> renter_id", name="owner_is_not_renter"),
        db.CheckConstraint("rate > 0", name="rate_positive"),
        db.CheckConstraint("deposit >= 0", name="deposit_not_negative"),
        db.CheckConstraint(
            "status NOT IN ('active', 'notice_given', 'ended')"
            " OR (owner_signed_at IS NOT NULL AND renter_signed_at IS NOT NULL)",
            name="active_needs_both_signatures",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    number = db.Column(db.String(20), nullable=False, unique=True)
    kind = db.Column(db.String(12), nullable=False)
    request_id = db.Column(db.Integer, db.ForeignKey("rental_requests.id"), unique=True)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    unit_id = db.Column(db.Integer, db.ForeignKey("units.id", ondelete="RESTRICT"))
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    renter_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    start_at = db.Column(db.DateTime(timezone=True), nullable=False)
    end_at = db.Column(db.DateTime(timezone=True))
    billing_cycle = db.Column(db.String(8), nullable=False)
    rate = db.Column(Money, nullable=False)
    deposit = db.Column(Money, nullable=False, server_default="0")
    due_day = db.Column(db.SmallInteger)
    grace_days = db.Column(db.SmallInteger, nullable=False, server_default="5")
    late_fee = db.Column(Money, nullable=False, server_default="0")
    notice_days = db.Column(db.SmallInteger, nullable=False, server_default="30")
    cancellation_policy = db.Column(db.Text)
    status = db.Column(
        db.String(18), nullable=False, server_default="awaiting_signature", index=True
    )
    owner_signed_name = db.Column(db.String(120))
    owner_signed_at = db.Column(db.DateTime(timezone=True))
    renter_signed_name = db.Column(db.String(120))
    renter_signed_at = db.Column(db.DateTime(timezone=True))
    terms = db.Column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    pdf_url = db.Column(db.String(500))
    ended_at = db.Column(db.DateTime(timezone=True))
    end_reason = db.Column(db.Text)

    listing = db.relationship("Listing")
    unit = db.relationship("Unit")
    owner = db.relationship("User", foreign_keys=[owner_id])
    renter = db.relationship("User", foreign_keys=[renter_id])


class AvailabilityBlock(db.Model):
    __tablename__ = "availability_blocks"
    __table_args__ = (
        in_list("kind", BLOCK_KINDS, "kind_valid"),
        db.CheckConstraint("NOT isempty(period)", name="period_not_empty"),
        db.CheckConstraint(
            "(kind IN ('tenancy', 'booking')) = (agreement_id IS NOT NULL)",
            name="agreement_iff_rental",
        ),
        ExcludeConstraint(
            ("listing_id", "="),
            ("period", "&&"),
            using="gist",
            where=text("is_active AND unit_id IS NULL"),
            name="no_double_booking_vehicle",
        ),
        ExcludeConstraint(
            ("unit_id", "="),
            ("period", "&&"),
            using="gist",
            where=text("is_active AND unit_id IS NOT NULL"),
            name="no_double_booking_unit",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    unit_id = db.Column(db.Integer, db.ForeignKey("units.id", ondelete="CASCADE"))
    kind = db.Column(db.String(12), nullable=False)
    agreement_id = db.Column(
        db.Integer, db.ForeignKey("agreements.id", ondelete="CASCADE"), unique=True
    )
    period = db.Column(TSTZRANGE, nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, server_default=db.true())
    note = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())


class Handover(db.Model):
    __tablename__ = "handovers"
    __table_args__ = (
        in_list("stage", HANDOVER_STAGES, "stage_valid"),
        db.UniqueConstraint("agreement_id", "stage", name="uq_handovers_agreement_stage"),
        db.CheckConstraint("fuel_level_pct BETWEEN 0 AND 100", name="fuel_level_range"),
        db.CheckConstraint("odometer_km >= 0", name="odometer_not_negative"),
        db.CheckConstraint("deductions >= 0", name="deductions_not_negative"),
    )

    id = db.Column(db.Integer, primary_key=True)
    agreement_id = db.Column(
        db.Integer, db.ForeignKey("agreements.id", ondelete="CASCADE"), nullable=False
    )
    stage = db.Column(db.String(10), nullable=False)
    odometer_km = db.Column(db.Integer)
    fuel_level_pct = db.Column(db.SmallInteger)
    notes = db.Column(db.Text)
    photo_urls = db.Column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    deductions = db.Column(Money, nullable=False, server_default="0")
    recorded_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    renter_confirmed_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
