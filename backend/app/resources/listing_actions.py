from flask_smorest import Blueprint

from app.extensions import db
from app.permissions import managed_listing, permission_required
from app.schemas.listings import ListingSchema
from app.services.listings import change_status

blp = Blueprint(
    "listing-actions",
    __name__,
    url_prefix="/api/listings",
    description="Owner actions on any listing",
)

OWNERS = ("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")


def _act(listing_id: int, action: str):
    listing = managed_listing(listing_id)
    change_status(listing, action)
    db.session.commit()
    return listing


@blp.route("/<int:listing_id>/submit", methods=["POST"])
@permission_required(*OWNERS)
@blp.response(200, ListingSchema)
def submit(listing_id):
    """Send a draft or rejected listing for review."""
    return _act(listing_id, "submit")


@blp.route("/<int:listing_id>/pause", methods=["POST"])
@permission_required(*OWNERS)
@blp.response(200, ListingSchema)
def pause(listing_id):
    """Hide an active listing from search."""
    return _act(listing_id, "pause")


@blp.route("/<int:listing_id>/resume", methods=["POST"])
@permission_required(*OWNERS)
@blp.response(200, ListingSchema)
def resume(listing_id):
    """Show a paused listing in search again."""
    return _act(listing_id, "resume")


@blp.route("/<int:listing_id>/archive", methods=["POST"])
@permission_required(*OWNERS)
@blp.response(200, ListingSchema)
def archive(listing_id):
    """Retire a listing for good. Not allowed while an agreement is open."""
    return _act(listing_id, "archive")
