from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Listing, Unit
from app.permissions import managed_listing, permission_required
from app.schemas.properties import (
    PropertyInputSchema,
    PropertySchema,
    PropertyUpdateSchema,
    UnitInputSchema,
    UnitSchema,
    UnitUpdateSchema,
)
from app.services.listings import ensure_county, ensure_editable

blp = Blueprint(
    "properties", __name__, url_prefix="/api/properties", description="Houses, flats and units"
)

MANAGERS = ("can_list_properties", "can_manage_for_landlords")


def _unit_code_taken(listing: Listing, code: str, except_id: int | None = None) -> bool:
    return any(unit.code == code and unit.id != except_id for unit in listing.units)


@blp.route("", methods=["GET"])
@permission_required(*MANAGERS)
@blp.response(200, PropertySchema(many=True))
def list_properties():
    """Properties the user owns or manages as the assigned agent."""
    query = (
        select(Listing)
        .where(
            Listing.category == "property",
            or_(Listing.owner_id == current_user.id, Listing.agent_id == current_user.id),
        )
        .order_by(Listing.created_at.desc())
    )
    return db.session.scalars(query).all()


@blp.route("", methods=["POST"])
@permission_required("can_list_properties")
@blp.arguments(PropertyInputSchema)
@blp.response(201, PropertySchema)
def create_property(data):
    """Create a draft property, optionally with its units."""
    ensure_county(data["county_id"])
    codes = [unit["code"] for unit in data["units"]]
    if len(codes) != len(set(codes)):
        abort(409, message="Each unit code must be unique within the property.")
    units = [Unit(**unit) for unit in data.pop("units")]
    listing = Listing(category="property", owner_id=current_user.id, units=units, **data)
    db.session.add(listing)
    db.session.commit()
    return listing


@blp.route("/<int:listing_id>", methods=["GET"])
@permission_required(*MANAGERS)
@blp.response(200, PropertySchema)
def get_property(listing_id):
    return managed_listing(listing_id, ("property",))


@blp.route("/<int:listing_id>", methods=["PATCH"])
@permission_required(*MANAGERS)
@blp.arguments(PropertyUpdateSchema(partial=True))
@blp.response(200, PropertySchema)
def update_property(data, listing_id):
    listing = managed_listing(listing_id, ("property",))
    ensure_editable(listing)
    if "county_id" in data:
        ensure_county(data["county_id"])
    for field, value in data.items():
        setattr(listing, field, value)
    db.session.commit()
    return listing


@blp.route("/<int:listing_id>/units", methods=["POST"])
@permission_required(*MANAGERS)
@blp.arguments(UnitInputSchema)
@blp.response(201, UnitSchema)
def add_unit(data, listing_id):
    listing = managed_listing(listing_id, ("property",))
    ensure_editable(listing)
    if _unit_code_taken(listing, data["code"]):
        abort(409, message=f"Unit {data['code']} already exists in this property.")
    unit = Unit(**data)
    listing.units.append(unit)
    db.session.commit()
    return unit


def _managed_unit(listing_id: int, unit_id: int) -> Unit:
    listing = managed_listing(listing_id, ("property",))
    ensure_editable(listing)
    unit = db.session.get(Unit, unit_id)
    if unit is None or unit.listing_id != listing.id:
        abort(404, message="Unit not found.")
    return unit


@blp.route("/<int:listing_id>/units/<int:unit_id>", methods=["PATCH"])
@permission_required(*MANAGERS)
@blp.arguments(UnitUpdateSchema(partial=True))
@blp.response(200, UnitSchema)
def update_unit(data, listing_id, unit_id):
    unit = _managed_unit(listing_id, unit_id)
    if "code" in data and _unit_code_taken(unit.listing, data["code"], except_id=unit.id):
        abort(409, message=f"Unit {data['code']} already exists in this property.")
    if "status" in data and unit.status in ("reserved", "occupied"):
        abort(409, message=f"This unit is {unit.status}; its status changes with its agreement.")
    for field, value in data.items():
        setattr(unit, field, value)
    db.session.commit()
    return unit


@blp.route("/<int:listing_id>/units/<int:unit_id>", methods=["DELETE"])
@permission_required(*MANAGERS)
@blp.response(204)
def delete_unit(listing_id, unit_id):
    unit = _managed_unit(listing_id, unit_id)
    db.session.delete(unit)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        abort(409, message="This unit has rental history. Mark it unavailable instead.")
