from flask_smorest import Blueprint, abort

from app.extensions import db
from app.models import Listing
from app.schemas.agreements import QuoteArgsSchema, QuoteSchema
from app.schemas.search import (
    AvailabilityArgsSchema,
    AvailabilitySchema,
    ListingDetailSchema,
    ListingPageSchema,
    SearchArgsSchema,
)
from app.services import rentals, search

blp = Blueprint("listings", __name__, url_prefix="/api/listings", description="Public search")


def _live_listing(listing_id: int) -> Listing:
    listing = db.session.get(Listing, listing_id)
    if listing is None or listing.status != "active":
        abort(404, message="Listing not found.")
    return listing


@blp.route("", methods=["GET"])
@blp.arguments(SearchArgsSchema, location="query")
@blp.response(200, ListingPageSchema)
def search_listings(args):
    return search.search(args)


@blp.route("/<int:listing_id>", methods=["GET"])
@blp.response(200, ListingDetailSchema)
def get_listing(listing_id):
    return search.public_detail(_live_listing(listing_id))


@blp.route("/<int:listing_id>/availability", methods=["GET"])
@blp.arguments(AvailabilityArgsSchema, location="query")
@blp.response(200, AvailabilitySchema)
def get_availability(args, listing_id):
    listing = _live_listing(listing_id)
    return search.booked_days(listing, args["start"] or search.today_in_nairobi())


@blp.route("/<int:listing_id>/quote", methods=["GET"])
@blp.arguments(QuoteArgsSchema, location="query")
@blp.response(200, QuoteSchema)
def get_quote(args, listing_id):
    """Price a rental before applying.

    For a property, pass `unit_id` (and optionally a move-in `start_date`). For a vehicle, pass
    `start_date` and `end_date`, and `with_driver` if you want the driver. `available` says
    whether the unit or those dates are still free.
    """
    return rentals.quote(_live_listing(listing_id), args)
