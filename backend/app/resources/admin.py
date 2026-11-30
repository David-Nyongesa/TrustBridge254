from datetime import UTC, datetime

from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import or_, select

from app.extensions import db
from app.models import IdentityCheck, Listing, User
from app.permissions import permission_required
from app.schemas.admin import (
    AdminUserSchema,
    IdentityFilterSchema,
    IdentityReviewSchema,
    ListingFilterSchema,
    ListingReviewSchema,
    UserFilterSchema,
    UserPageSchema,
)
from app.schemas.common import ReasonSchema
from app.security import end_all_sessions
from app.services import audit
from app.services.listings import review_checks
from app.services.notify import notify
from app.services.pagination import paginate

blp = Blueprint("admin", __name__, url_prefix="/api/admin", description="Administration")

USERS_PER_PAGE = 20


def _get_or_404(model, item_id: int, name: str):
    item = db.session.get(model, item_id)
    if item is None:
        abort(404, message=f"{name} not found.")
    return item


@blp.route("/users", methods=["GET"])
@permission_required("can_manage_users")
@blp.arguments(UserFilterSchema, location="query")
@blp.response(200, UserPageSchema)
def list_users(args):
    """Search users by name, email or phone; filter by role and status."""
    query = select(User).order_by(User.created_at.desc(), User.id.desc())
    if args["q"]:
        term = f"%{args['q'].strip()}%"
        query = query.where(
            or_(User.full_name.ilike(term), User.email.ilike(term), User.phone.ilike(term))
        )
    if args["role"]:
        query = query.where(User.role == args["role"])
    if args["status"]:
        query = query.where(User.is_active.is_(args["status"] == "active"))
    return paginate(query, args["page"], USERS_PER_PAGE)


def _suspendable(user_id: int) -> User:
    user = _get_or_404(User, user_id, "User")
    if user.id == current_user.id or user.can_manage_users:
        abort(403, message="Administrators cannot be suspended here.")
    return user


@blp.route("/users/<int:user_id>/suspend", methods=["POST"])
@permission_required("can_manage_users")
@blp.arguments(ReasonSchema)
@blp.response(200, AdminUserSchema)
def suspend_user(data, user_id):
    """Block sign-in and end every session of the user."""
    user = _suspendable(user_id)
    if not user.is_active:
        abort(409, message="This user is already suspended.")
    user.is_active = False
    end_all_sessions(user)
    audit.record("user.suspend", "user", user.id, {"is_active": True}, {"is_active": False, **data})
    db.session.commit()
    return user


@blp.route("/users/<int:user_id>/reinstate", methods=["POST"])
@permission_required("can_manage_users")
@blp.arguments(ReasonSchema)
@blp.response(200, AdminUserSchema)
def reinstate_user(data, user_id):
    user = _suspendable(user_id)
    if user.is_active:
        abort(409, message="This user is not suspended.")
    user.is_active = True
    audit.record(
        "user.reinstate", "user", user.id, {"is_active": False}, {"is_active": True, **data}
    )
    db.session.commit()
    return user


@blp.route("/identity-checks", methods=["GET"])
@permission_required("can_manage_users")
@blp.arguments(IdentityFilterSchema, location="query")
@blp.response(200, IdentityReviewSchema(many=True))
def list_identity_checks(args):
    """Identity checks with the given status, oldest first."""
    query = (
        select(IdentityCheck)
        .where(IdentityCheck.status == args["status"])
        .order_by(IdentityCheck.created_at, IdentityCheck.id)
    )
    return db.session.scalars(query).all()


def _pending_check(check_id: int) -> IdentityCheck:
    check = _get_or_404(IdentityCheck, check_id, "Identity check")
    if check.status != "pending":
        abort(409, message=f"This check is already {check.status}.")
    return check


def _decide_identity(check: IdentityCheck, status: str, reason: str | None) -> IdentityCheck:
    check.status = status
    check.reason = reason
    check.reviewed_by = current_user.id
    check.reviewed_at = datetime.now(UTC)
    check.user.kyc_status = status
    audit.record(
        f"identity.{'approve' if status == 'verified' else 'reject'}",
        "identity_check",
        check.id,
        {"status": "pending"},
        {"status": status, "reason": reason},
    )
    return check


@blp.route("/identity-checks/<int:check_id>/approve", methods=["POST"])
@permission_required("can_manage_users")
@blp.response(200, IdentityReviewSchema)
def approve_identity(check_id):
    check = _decide_identity(_pending_check(check_id), "verified", None)
    notify(
        check.user,
        "identity.verified",
        "Your identity is verified",
        "Thank you. Your TrustBridge254 identity check is approved.",
        "/account",
    )
    db.session.commit()
    return check


@blp.route("/identity-checks/<int:check_id>/reject", methods=["POST"])
@permission_required("can_manage_users")
@blp.arguments(ReasonSchema)
@blp.response(200, IdentityReviewSchema)
def reject_identity(data, check_id):
    check = _decide_identity(_pending_check(check_id), "rejected", data["reason"])
    notify(
        check.user,
        "identity.rejected",
        "Your identity check needs attention",
        f"We could not verify your identity: {data['reason']} Please upload your documents again.",
        "/account/identity",
    )
    db.session.commit()
    return check


@blp.route("/listings", methods=["GET"])
@permission_required("can_review_listings")
@blp.arguments(ListingFilterSchema, location="query")
@blp.response(200, ListingReviewSchema(many=True))
def list_listings_for_review(args):
    """Listings with the given status, oldest first (the review queue by default)."""
    query = (
        select(Listing)
        .where(Listing.status == args["status"])
        .order_by(Listing.updated_at, Listing.id)
    )
    return db.session.scalars(query).all()


def _pending_listing(listing_id: int) -> Listing:
    listing = _get_or_404(Listing, listing_id, "Listing")
    if listing.status != "pending_review":
        abort(409, message="This listing is not waiting for review.")
    return listing


@blp.route("/listings/<int:listing_id>/approve", methods=["POST"])
@permission_required("can_review_listings")
@blp.response(200, ListingReviewSchema)
def approve_listing(listing_id):
    """Publish a listing. Every review check must pass."""
    listing = _pending_listing(listing_id)
    failed = [check["label"] for check in review_checks(listing) if not check["passed"]]
    if failed:
        abort(409, message="Cannot publish: " + "; ".join(failed) + ".")
    listing.status = "active"
    listing.review_note = None
    listing.reviewed_by = current_user.id
    listing.published_at = listing.published_at or datetime.now(UTC)
    audit.record(
        "listing.approve", "listing", listing.id, {"status": "pending_review"}, {"status": "active"}
    )
    notify(
        listing.owner,
        "listing.approved",
        "Your listing is live",
        f"“{listing.title}” is now visible to renters.",
        f"/listings/{listing.id}",
    )
    db.session.commit()
    return listing


@blp.route("/listings/<int:listing_id>/reject", methods=["POST"])
@permission_required("can_review_listings")
@blp.arguments(ReasonSchema)
@blp.response(200, ListingReviewSchema)
def reject_listing(data, listing_id):
    """Send a listing back to its owner with the reason."""
    listing = _pending_listing(listing_id)
    listing.status = "rejected"
    listing.review_note = data["reason"]
    listing.reviewed_by = current_user.id
    audit.record(
        "listing.reject",
        "listing",
        listing.id,
        {"status": "pending_review"},
        {"status": "rejected", "reason": data["reason"]},
    )
    notify(
        listing.owner,
        "listing.rejected",
        "Your listing needs changes",
        f"“{listing.title}” was not published: {data['reason']}",
        "/account/listings",
    )
    db.session.commit()
    return listing
