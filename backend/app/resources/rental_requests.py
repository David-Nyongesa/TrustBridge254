from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import or_, select

from app.extensions import db
from app.models import Listing, RentalRequest
from app.permissions import FORBIDDEN, can_manage_listing, permission_required
from app.schemas.common import ReasonSchema
from app.schemas.rentals import (
    DecisionNoteSchema,
    RentalRequestInputSchema,
    RentalRequestPageSchema,
    RentalRequestSchema,
    RequestListQuerySchema,
)
from app.services import rentals
from app.services.pagination import paginate

blp = Blueprint(
    "rental_requests",
    __name__,
    url_prefix="/api",
    description="Applications for a unit and bookings of a vehicle",
)

PER_PAGE = 12
MANAGERS = ("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")


def _page_of(query, args) -> dict:
    if args.get("status"):
        query = query.where(RentalRequest.status == args["status"])
    result = paginate(query.order_by(RentalRequest.created_at.desc()), args["page"], PER_PAGE)
    result["items"] = [rentals.view(request) for request in result["items"]]
    return result


def _managed(request: RentalRequest) -> RentalRequest:
    if not can_manage_listing(current_user, request.listing):
        abort(403, message=FORBIDDEN)
    return request


@blp.route("/rental-requests", methods=["POST"])
@permission_required("can_rent")
@blp.arguments(RentalRequestInputSchema)
@blp.response(201, RentalRequestSchema)
def create_request(data):
    """Apply for a unit or book a vehicle.

    Needs a verified identity. A booking for a vehicle that is not answered within 24 hours
    expires. A self-drive hire also needs the driver's licence (uploaded first through
    `POST /api/uploads/licence`), its expiry date, and a date of birth that meets the
    vehicle's minimum driver age on the pick-up day.
    """
    return rentals.view(rentals.create_request(current_user, data))


@blp.route("/me/rental-requests", methods=["GET"])
@permission_required("can_rent")
@blp.arguments(RequestListQuerySchema, location="query")
@blp.response(200, RentalRequestPageSchema)
def my_requests(args):
    """Requests the signed-in user has made, newest first."""
    rentals.expire_stale()
    return _page_of(select(RentalRequest).where(RentalRequest.renter_id == current_user.id), args)


@blp.route("/owner/rental-requests", methods=["GET"])
@permission_required(*MANAGERS)
@blp.arguments(RequestListQuerySchema, location="query")
@blp.response(200, RentalRequestPageSchema)
def incoming_requests(args):
    """Requests on listings the user owns, or manages as the assigned agent."""
    rentals.expire_stale()
    query = (
        select(RentalRequest)
        .join(Listing, Listing.id == RentalRequest.listing_id)
        .where(or_(Listing.owner_id == current_user.id, Listing.agent_id == current_user.id))
    )
    return _page_of(query, args)


@blp.route("/rental-requests/<int:request_id>", methods=["GET"])
@permission_required("can_rent", *MANAGERS)
@blp.response(200, RentalRequestSchema)
def get_request(request_id):
    """One request, for the renter who made it or the owner or agent it was sent to."""
    rentals.expire_stale()
    request = db.session.get(RentalRequest, request_id)
    if request is None:
        abort(404, message="Request not found.")
    if request.renter_id != current_user.id and not can_manage_listing(
        current_user, request.listing
    ):
        abort(403, message=FORBIDDEN)
    return rentals.view(request)


@blp.route("/rental-requests/<int:request_id>/approve", methods=["POST"])
@permission_required(*MANAGERS)
@blp.arguments(DecisionNoteSchema)
@blp.response(200, RentalRequestSchema)
def approve_request(data, request_id):
    """Approve a pending request. The unit or the dates must still be free."""
    request = _managed(rentals.load_for_decision(request_id))
    return rentals.view(rentals.approve(request, current_user, data["note"]))


@blp.route("/rental-requests/<int:request_id>/reject", methods=["POST"])
@permission_required(*MANAGERS)
@blp.arguments(ReasonSchema)
@blp.response(200, RentalRequestSchema)
def reject_request(data, request_id):
    """Decline a pending request. The reason is shown to the renter."""
    request = _managed(rentals.load_for_decision(request_id))
    return rentals.view(rentals.reject(request, current_user, data["reason"]))


@blp.route("/rental-requests/<int:request_id>/withdraw", methods=["POST"])
@permission_required("can_rent")
@blp.response(200, RentalRequestSchema)
def withdraw_request(request_id):
    """Withdraw your own pending request."""
    request = rentals.load_for_decision(request_id)
    if request.renter_id != current_user.id:
        abort(403, message=FORBIDDEN)
    return rentals.view(rentals.withdraw(request))
