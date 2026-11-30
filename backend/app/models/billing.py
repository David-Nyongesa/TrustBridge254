from sqlalchemy import text
from sqlalchemy.dialects.postgresql import JSONB

from app.extensions import db
from app.models.base import Money, TimestampMixin, in_list

INVOICE_KINDS = ("rent", "booking", "deposit", "adhoc")
INVOICE_STATUSES = ("issued", "partly_paid", "paid", "overdue", "void")
LINE_TYPES = (
    "rent", "vehicle_hire", "deposit", "service_charge", "utility", "late_fee", "damage",
    "excess_mileage", "driver", "delivery", "platform_fee", "discount", "other",
)  # fmt: skip
PAYMENT_METHODS = ("mpesa_stk", "mpesa_paybill", "cash", "bank")
PAYMENT_STATUSES = ("pending", "completed", "failed", "cancelled")
CALLBACK_KINDS = ("stk", "c2b_validation", "c2b_confirmation", "b2c_result", "b2c_timeout")
LEDGER_ACCOUNTS = (
    "platform_cash", "owner_payable", "platform_revenue", "renter_credit", "renter_deposit",
)  # fmt: skip
PAYOUT_STATUSES = ("requested", "approved", "paid", "failed", "rejected")
RATE_CODES = ("commission_property", "commission_vehicle", "mri")


class Invoice(TimestampMixin, db.Model):
    __tablename__ = "invoices"
    __table_args__ = (
        in_list("kind", INVOICE_KINDS, "kind_valid"),
        in_list("status", INVOICE_STATUSES, "status_valid"),
        db.CheckConstraint("amount_paid >= 0 AND amount_paid <= total", name="paid_within_total"),
        db.CheckConstraint("period_end >= period_start", name="period_order"),
        db.Index(
            "uq_invoices_one_rent_per_period",
            "agreement_id",
            "period_start",
            unique=True,
            postgresql_where=text("kind = 'rent' AND status <> 'void'"),
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    number = db.Column(db.String(24), nullable=False, unique=True)  # INV-202612-000001
    agreement_id = db.Column(
        db.Integer, db.ForeignKey("agreements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    renter_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    kind = db.Column(db.String(8), nullable=False)
    period_start = db.Column(db.Date, nullable=False)
    period_end = db.Column(db.Date, nullable=False)
    due_date = db.Column(db.Date, nullable=False, index=True)
    status = db.Column(db.String(12), nullable=False, server_default="issued", index=True)
    total = db.Column(Money, nullable=False, server_default="0")  # sum of lines, set by the API
    amount_paid = db.Column(Money, nullable=False, server_default="0")

    lines = db.relationship("InvoiceLine", back_populates="invoice", cascade="all, delete-orphan")


class InvoiceLine(db.Model):
    __tablename__ = "invoice_lines"
    __table_args__ = (
        in_list("line_type", LINE_TYPES, "line_type_valid"),
        db.CheckConstraint("quantity > 0", name="quantity_positive"),
        db.CheckConstraint(
            "unit_amount >= 0 OR line_type = 'discount'", name="only_discounts_negative"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    invoice_id = db.Column(
        db.Integer, db.ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    line_type = db.Column(db.String(16), nullable=False)
    description = db.Column(db.String(200), nullable=False)
    quantity = db.Column(db.Numeric(10, 2), nullable=False, server_default="1")
    unit_amount = db.Column(Money, nullable=False)
    amount = db.Column(Money, db.Computed("round(quantity * unit_amount, 2)", persisted=True))

    invoice = db.relationship("Invoice", back_populates="lines")


class Payment(db.Model):

    __tablename__ = "payments"
    __table_args__ = (
        in_list("method", PAYMENT_METHODS, "method_valid"),
        in_list("status", PAYMENT_STATUSES, "status_valid"),
        db.CheckConstraint("amount > 0", name="amount_positive"),
        db.CheckConstraint(
            "status <> 'completed' OR completed_at IS NOT NULL", name="completed_has_time"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    renter_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    agreement_id = db.Column(
        db.Integer, db.ForeignKey("agreements.id", ondelete="RESTRICT"), index=True
    )
    method = db.Column(db.String(14), nullable=False)
    amount = db.Column(Money, nullable=False)
    status = db.Column(db.String(10), nullable=False, server_default="pending", index=True)
    mpesa_receipt = db.Column(db.String(20), unique=True)  
    checkout_request_id = db.Column(db.String(60), unique=True)  
    phone = db.Column(db.String(12))
    account_ref = db.Column(db.String(20), index=True) 
    reference = db.Column(db.String(60))
    recorded_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    completed_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())

    allocations = db.relationship("PaymentAllocation", back_populates="payment")


class PaymentAllocation(db.Model):

    __tablename__ = "payment_allocations"
    __table_args__ = (
        db.UniqueConstraint("payment_id", "invoice_id", name="uq_payment_allocations_pair"),
        db.CheckConstraint("amount > 0", name="amount_positive"),
    )

    id = db.Column(db.Integer, primary_key=True)
    payment_id = db.Column(
        db.Integer, db.ForeignKey("payments.id", ondelete="CASCADE"), nullable=False
    )
    invoice_id = db.Column(
        db.Integer, db.ForeignKey("invoices.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    amount = db.Column(Money, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())

    payment = db.relationship("Payment", back_populates="allocations")
    invoice = db.relationship("Invoice")


class MpesaCallback(db.Model):

    __tablename__ = "mpesa_callbacks"
    __table_args__ = (
        in_list("kind", CALLBACK_KINDS, "kind_valid"),
        db.Index(
            "uq_mpesa_callbacks_stk_once",
            "checkout_request_id",
            unique=True,
            postgresql_where=text("kind = 'stk'"),
        ),
        db.Index(
            "uq_mpesa_callbacks_c2b_once",
            "mpesa_receipt",
            unique=True,
            postgresql_where=text("kind = 'c2b_confirmation'"),
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    kind = db.Column(db.String(16), nullable=False)
    checkout_request_id = db.Column(db.String(60))
    mpesa_receipt = db.Column(db.String(20))
    payload = db.Column(JSONB, nullable=False)
    payment_id = db.Column(db.Integer, db.ForeignKey("payments.id", ondelete="SET NULL"))
    received_at = db.Column(
        db.DateTime(timezone=True), nullable=False, server_default=db.func.now()
    )
    processed_at = db.Column(db.DateTime(timezone=True))


class LedgerEntry(db.Model):

    __tablename__ = "ledger_entries"
    __table_args__ = (
        in_list("account", LEDGER_ACCOUNTS, "account_valid"),
        db.CheckConstraint("debit >= 0 AND credit >= 0", name="amounts_not_negative"),
        db.CheckConstraint("(debit = 0) <> (credit = 0)", name="one_side_only"),
        db.CheckConstraint(
            "(account IN ('owner_payable', 'renter_credit', 'renter_deposit'))"
            " = (user_id IS NOT NULL)",
            name="user_iff_personal_account",
        ),
        db.Index("ix_ledger_entries_account_user", "account", "user_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    journal_id = db.Column(db.String(36), nullable=False, index=True)
    account = db.Column(db.String(16), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    payment_id = db.Column(db.Integer, db.ForeignKey("payments.id", ondelete="RESTRICT"))
    payout_id = db.Column(db.Integer, db.ForeignKey("payouts.id", ondelete="RESTRICT"))
    debit = db.Column(Money, nullable=False, server_default="0")
    credit = db.Column(Money, nullable=False, server_default="0")
    memo = db.Column(db.String(200))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())


class Payout(db.Model):
    __tablename__ = "payouts"
    __table_args__ = (
        in_list("status", PAYOUT_STATUSES, "status_valid"),
        db.CheckConstraint("amount > 0", name="amount_positive"),
    )

    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    amount = db.Column(Money, nullable=False)
    phone = db.Column(db.String(12), nullable=False)
    status = db.Column(db.String(10), nullable=False, server_default="requested", index=True)
    mpesa_receipt = db.Column(db.String(20), unique=True)
    approved_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    failure_reason = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
    paid_at = db.Column(db.DateTime(timezone=True))


class Rate(db.Model):

    __tablename__ = "rates"
    __table_args__ = (
        in_list("code", RATE_CODES, "code_valid"),
        db.UniqueConstraint("code", "effective_from", name="uq_rates_code_effective_from"),
        db.CheckConstraint("percent BETWEEN 0 AND 100", name="percent_range"),
    )

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(24), nullable=False)
    percent = db.Column(db.Numeric(5, 2), nullable=False)
    effective_from = db.Column(db.Date, nullable=False)