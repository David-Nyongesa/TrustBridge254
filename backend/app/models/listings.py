from sqlalchemy import func, text

from app.extensions import db
from app.models.base import Money, TimestampMixin, in_list

CATEGORIES = ("property", "car", "motorcycle")
LISTING_STATUSES = ("draft", "pending_review", "active", "paused", "rejected", "archived")
UNIT_TYPES = (
    "single_room", "bedsitter", "studio", "1br", "2br", "3br", "4br_plus",
    "maisonette", "bungalow", "office", "shop", "warehouse", "other",
)  # fmt: skip
UNIT_STATUSES = ("vacant", "reserved", "occupied", "unavailable")


class County(db.Model):
    __tablename__ = "counties"

    id = db.Column(db.SmallInteger, primary_key=True, autoincrement=False)
    name = db.Column(db.String(40), nullable=False, unique=True)


class Listing(TimestampMixin, db.Model):
    __tablename__ = "listings"
    __table_args__ = (
        in_list("category", CATEGORIES, "category_valid"),
        in_list("status", LISTING_STATUSES, "status_valid"),
        db.CheckConstraint("char_length(title) BETWEEN 5 AND 140", name="title_length"),
        db.Index("ix_listings_browse", "category", "status", "county_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    agent_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    category = db.Column(db.String(12), nullable=False)
    title = db.Column(db.String(140), nullable=False)
    description = db.Column(db.Text)
    county_id = db.Column(
        db.SmallInteger, db.ForeignKey("counties.id", ondelete="RESTRICT"), nullable=False
    )
    town = db.Column(db.String(80), nullable=False)
    neighbourhood = db.Column(db.String(80))
    latitude = db.Column(db.Numeric(9, 6))
    longitude = db.Column(db.Numeric(9, 6))
    property_use = db.Column(db.String(12))  # residential / commercial (properties only)
    status = db.Column(db.String(16), nullable=False, server_default="draft")
    review_note = db.Column(db.Text)  # reason shown to the owner when rejected
    reviewed_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"))
    published_at = db.Column(db.DateTime(timezone=True))

    owner = db.relationship("User", foreign_keys=[owner_id])
    agent = db.relationship("User", foreign_keys=[agent_id])
    county = db.relationship("County")
    units = db.relationship("Unit", back_populates="listing", cascade="all, delete-orphan")
    vehicle = db.relationship(
        "Vehicle", back_populates="listing", uselist=False, cascade="all, delete-orphan"
    )
    photos = db.relationship(
        "ListingPhoto",
        back_populates="listing",
        cascade="all, delete-orphan",
        order_by="ListingPhoto.sort_order",
    )


class Unit(TimestampMixin, db.Model):
    __tablename__ = "units"
    __table_args__ = (
        db.UniqueConstraint("listing_id", "code", name="uq_units_listing_code"),
        in_list("unit_type", UNIT_TYPES, "unit_type_valid"),
        in_list("status", UNIT_STATUSES, "status_valid"),
        db.CheckConstraint("monthly_rent > 0", name="rent_positive"),
        db.CheckConstraint("deposit >= 0", name="deposit_not_negative"),
        db.CheckConstraint("service_charge >= 0", name="service_charge_not_negative"),
    )

    id = db.Column(db.Integer, primary_key=True)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code = db.Column(db.String(20), nullable=False)
    unit_type = db.Column(db.String(12), nullable=False)
    bedrooms = db.Column(db.SmallInteger)
    bathrooms = db.Column(db.SmallInteger)
    monthly_rent = db.Column(Money, nullable=False)
    deposit = db.Column(Money, nullable=False, server_default="0")
    service_charge = db.Column(Money, nullable=False, server_default="0")
    status = db.Column(db.String(12), nullable=False, server_default="vacant", index=True)
    paybill_ref = db.Column(
        db.String(10),
        nullable=False,
        unique=True,
        server_default=text("'U' || upper(substr(md5(random()::text), 1, 7))"),
    )

    listing = db.relationship("Listing", back_populates="units")


class Vehicle(db.Model):
    __tablename__ = "vehicles"
    __table_args__ = (
        db.CheckConstraint("registration_no = upper(registration_no)", name="registration_upper"),
        db.CheckConstraint("year BETWEEN 1980 AND 2100", name="year_range"),
        db.CheckConstraint("daily_rate > 0", name="daily_rate_positive"),
        db.CheckConstraint("weekly_rate IS NULL OR weekly_rate > 0", name="weekly_rate_positive"),
        db.CheckConstraint("deposit >= 0", name="deposit_not_negative"),
        db.CheckConstraint("min_driver_age >= 18", name="min_driver_age_adult"),
        db.CheckConstraint("self_drive OR with_driver", name="some_way_to_hire"),
        in_list("transmission", ("manual", "automatic"), "transmission_valid"),
        in_list("fuel_type", ("petrol", "diesel", "hybrid", "electric"), "fuel_type_valid"),
        in_list("insurance_type", ("third_party", "comprehensive"), "insurance_type_valid"),
    )

    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="CASCADE"), primary_key=True
    )
    registration_no = db.Column(db.String(12), nullable=False, unique=True)
    make = db.Column(db.String(40), nullable=False)
    model = db.Column(db.String(60), nullable=False)
    year = db.Column(db.SmallInteger, nullable=False)
    transmission = db.Column(db.String(10))
    fuel_type = db.Column(db.String(10))
    seats = db.Column(db.SmallInteger)
    daily_rate = db.Column(Money, nullable=False)
    weekly_rate = db.Column(Money)
    deposit = db.Column(Money, nullable=False, server_default="0")
    self_drive = db.Column(db.Boolean, nullable=False, server_default=db.true())
    with_driver = db.Column(db.Boolean, nullable=False, server_default=db.false())
    driver_daily_rate = db.Column(Money)
    min_driver_age = db.Column(db.SmallInteger, nullable=False, server_default="23")
    insurance_type = db.Column(db.String(14), nullable=False)
    insurance_policy_no = db.Column(db.String(60), nullable=False)
    insurance_expires_on = db.Column(db.Date, nullable=False, index=True)
    insurance_doc_url = db.Column(db.String(500), nullable=False)

    listing = db.relationship("Listing", back_populates="vehicle")


class ListingPhoto(db.Model):
    __tablename__ = "listing_photos"
    __table_args__ = (
        db.Index(
            "uq_listing_photos_one_cover",
            "listing_id",
            unique=True,
            postgresql_where=text("is_cover"),
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    url = db.Column(db.String(500), nullable=False)
    public_id = db.Column(db.String(200), nullable=False)  # Cloudinary id, used to delete
    is_cover = db.Column(db.Boolean, nullable=False, server_default=db.false())
    sort_order = db.Column(db.SmallInteger, nullable=False, server_default="0")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=func.now())

    listing = db.relationship("Listing", back_populates="photos")
