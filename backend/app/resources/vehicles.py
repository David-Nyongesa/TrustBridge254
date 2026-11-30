from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import select

from app.extensions import db
from app.models import Listing, Vehicle
from app.permissions import managed_listing, permission_required
from app.schemas.vehicles import (
    VEHICLE_CATEGORIES,
    VehicleInputSchema,
    VehicleListingSchema,
    VehicleUpdateSchema,
)
from app.services.listings import ensure_county, ensure_editable

blp = Blueprint(
    "vehicles", __name__, url_prefix="/api/vehicles", description="Cars and motorcycles"
)


def _ensure_registration_free(registration_no: str, listing_id: int | None = None) -> None:
    query = select(Vehicle.listing_id).where(Vehicle.registration_no == registration_no)
    if listing_id is not None:
        query = query.where(Vehicle.listing_id != listing_id)
    if db.session.scalar(query):
        abort(409, message=f"A vehicle with registration {registration_no} is already listed.")


@blp.route("", methods=["GET"])
@permission_required("can_list_vehicles")
@blp.response(200, VehicleListingSchema(many=True))
def list_vehicles():
    """Vehicles the user owns."""
    query = (
        select(Listing)
        .where(Listing.category.in_(VEHICLE_CATEGORIES), Listing.owner_id == current_user.id)
        .order_by(Listing.created_at.desc())
    )
    return db.session.scalars(query).all()


@blp.route("", methods=["POST"])
@permission_required("can_list_vehicles")
@blp.arguments(VehicleInputSchema)
@blp.response(201, VehicleListingSchema)
def create_vehicle(data):
    """Create a draft car or motorcycle listing."""
    ensure_county(data["county_id"])
    details = data.pop("vehicle")
    _ensure_registration_free(details["registration_no"])
    listing = Listing(owner_id=current_user.id, vehicle=Vehicle(**details), **data)
    db.session.add(listing)
    db.session.commit()
    return listing


@blp.route("/<int:listing_id>", methods=["GET"])
@permission_required("can_list_vehicles")
@blp.response(200, VehicleListingSchema)
def get_vehicle(listing_id):
    return managed_listing(listing_id, VEHICLE_CATEGORIES)


@blp.route("/<int:listing_id>", methods=["PATCH"])
@permission_required("can_list_vehicles")
@blp.arguments(VehicleUpdateSchema(partial=True))
@blp.response(200, VehicleListingSchema)
def update_vehicle(data, listing_id):
    listing = managed_listing(listing_id, VEHICLE_CATEGORIES)
    ensure_editable(listing)
    if "county_id" in data:
        ensure_county(data["county_id"])
    details = data.pop("vehicle", {})
    if "registration_no" in details:
        _ensure_registration_free(details["registration_no"], listing.id)
    for field, value in data.items():
        setattr(listing, field, value)
    for field, value in details.items():
        setattr(listing.vehicle, field, value)
    if not (listing.vehicle.self_drive or listing.vehicle.with_driver):
        abort(
            422,
            messages={
                "json": {"vehicle": {"with_driver": ["Offer self-drive, a driver, or both."]}}
            },
        )
    db.session.commit()
    return listing
