from functools import wraps

from flask_jwt_extended import current_user, verify_jwt_in_request
from flask_smorest import abort

from app.extensions import db
from app.models import Listing

FORBIDDEN = "You do not have permission to do this."


def permission_required(*flags: str):
    """Allow the request only if the signed-in user's role class sets one of `flags`."""

    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            if not any(getattr(current_user, flag, False) for flag in flags):
                abort(403, message=FORBIDDEN)
            return view(*args, **kwargs)

        return wrapper

    return decorator


def can_manage_listing(user, listing: Listing) -> bool:
    if listing.owner_id == user.id:
        return True
    return (
        listing.category == "property"
        and user.can_manage_for_landlords
        and listing.agent_id == user.id
    )


def managed_listing(listing_id: int, categories: tuple[str, ...] | None = None) -> Listing:
    # Load a listing the signed-in user may manage: 404 if missing, 403 if not theirs.
    listing = db.session.get(Listing, listing_id)
    if listing is None or (categories and listing.category not in categories):
        abort(404, message="Listing not found.")
    if not can_manage_listing(current_user, listing):
        abort(403, message=FORBIDDEN)
    return listing
