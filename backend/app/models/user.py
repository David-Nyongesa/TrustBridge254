from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models.base import TimestampMixin, in_list

ROLES = ("admin", "landlord", "vehicle_owner", "agent", "renter")
SELF_SERVICE_ROLES = ("landlord", "vehicle_owner", "agent", "renter")  # never "admin"
KYC_STATUSES = ("not_started", "pending", "verified", "rejected")


class User(TimestampMixin, db.Model):
    __tablename__ = "users"
    __table_args__ = (
        in_list("role", ROLES, "role_valid"),
        in_list("kyc_status", KYC_STATUSES, "kyc_status_valid"),
        db.CheckConstraint("phone ~ '^254[17][0-9]{8}$'", name="phone_kenyan"),
    )

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    phone = db.Column(db.String(12), nullable=False, unique=True)  # 2547XXXXXXXX or 2541XXXXXXXX
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, index=True)
    is_active = db.Column(db.Boolean, nullable=False, server_default=db.true())
    email_verified_at = db.Column(db.DateTime(timezone=True))
    phone_verified_at = db.Column(db.DateTime(timezone=True))
    kyc_status = db.Column(db.String(12), nullable=False, server_default="not_started")

    privacy_version = db.Column(db.String(20))
    privacy_accepted_at = db.Column(db.DateTime(timezone=True))
    marketing_opt_in = db.Column(db.Boolean, nullable=False, server_default=db.false())

    payout_phone = db.Column(db.String(12))

    earb_number = db.Column(db.String(40))
    earb_certificate_expires_on = db.Column(db.Date)

    otp_hash = db.Column(db.String(255))
    otp_expires_at = db.Column(db.DateTime(timezone=True))
    otp_attempts = db.Column(db.SmallInteger, nullable=False, server_default="0")
    otp_purpose = db.Column(db.String(12))
    otp_sent_at = db.Column(db.DateTime(timezone=True))
    session_version = db.Column(db.Integer, nullable=False, server_default="0")

    __mapper_args__ = {"polymorphic_on": role, "polymorphic_identity": "user"}

    can_manage_users = False
    can_review_listings = False
    can_list_properties = False
    can_list_vehicles = False
    can_manage_for_landlords = False
    can_rent = False
    can_submit_identity = True

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    @property
    def contacts_verified(self) -> bool:
        return self.email_verified_at is not None and self.phone_verified_at is not None

    @property
    def is_verified(self) -> bool:
        return self.kyc_status == "verified"

    def __repr__(self) -> str:
        return f"<{type(self).__name__} {self.email}>"


class Admin(User):
    __mapper_args__ = {"polymorphic_identity": "admin"}
    can_manage_users = True
    can_review_listings = True
    can_submit_identity = False


class Landlord(User):
    __mapper_args__ = {"polymorphic_identity": "landlord"}
    can_list_properties = True
    can_rent = True


class VehicleOwner(User):
    __mapper_args__ = {"polymorphic_identity": "vehicle_owner"}
    can_list_vehicles = True
    can_rent = True


class Agent(User):
    __mapper_args__ = {"polymorphic_identity": "agent"}
    can_manage_for_landlords = True


class Renter(User):
    __mapper_args__ = {"polymorphic_identity": "renter"}
    can_rent = True


ROLE_CLASSES = {
    "admin": Admin,
    "landlord": Landlord,
    "vehicle_owner": VehicleOwner,
    "agent": Agent,
    "renter": Renter,
}


class IdentityCheck(db.Model):
    __tablename__ = "identity_checks"
    __table_args__ = (in_list("status", ("pending", "verified", "rejected"), "status_valid"),)

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    id_front_url = db.Column(db.String(500), nullable=False)
    id_back_url = db.Column(db.String(500), nullable=False)
    selfie_url = db.Column(db.String(500), nullable=False)
    status = db.Column(db.String(10), nullable=False, server_default="pending", index=True)
    reason = db.Column(db.Text)  # required when rejected (checked by the API)
    reviewed_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    reviewed_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())

    user = db.relationship("User", foreign_keys=[user_id])


class RevokedToken(db.Model):
    __tablename__ = "revoked_tokens"

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(36), nullable=False, unique=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
