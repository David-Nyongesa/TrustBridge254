from datetime import UTC, date, datetime

from flask_smorest import abort
from sqlalchemy import exists, select

from app.extensions import db
from app.models import Agreement, County, Listing
from app.models.rentals import HOLDING_STATUSES

PAST_TENSE = {
    "submit": "submitted",
    "pause": "paused",
    "resume": "resumed",
    "archive": "archived",
}
TRANSITIONS = {
    "submit": ({"draft", "rejected"}, "pending_review"),
    "pause": ({"active"}, "paused"),
    "resume": ({"paused"}, "active"),
    "archive": ({"draft", "pending_review", "active", "paused", "rejected"}, "archived"),
}


def ensure_county(county_id: int) -> None:
    if db.session.get(County, county_id) is None:
        abort(422, messages={"json": {"county_id": ["Choose one of the 47 counties."]}})


def ensure_editable(listing: Listing) -> None:
    if listing.status == "archived":
        abort(409, message="Archived listings cannot be changed.")


def submission_problems(listing: Listing) -> list[str]:
    problems = []
    if listing.owner.kyc_status != "verified":
        problems.append("The owner's identity must be verified first.")
    if not listing.photos:
        problems.append("Add at least one photo.")
    if listing.category == "property" and not listing.units:
        problems.append("Add at least one unit.")
    if listing.vehicle is not None and listing.vehicle.insurance_expires_on <= date.today():
        problems.append("The vehicle's insurance has expired.")
    return problems


def review_checks(listing: Listing) -> list[dict]:
    """What an administrator confirms before publishing a listing."""
    photos = len(listing.photos)
    checks = [
        {"label": "Owner's identity is verified", "passed": listing.owner.kyc_status == "verified"},
        {"label": f"{photos} photo{'s' if photos != 1 else ''} uploaded", "passed": photos > 0},
    ]
    if listing.category == "property":
        units = len(listing.units)
        checks.append(
            {"label": f"{units} unit{'s' if units != 1 else ''} with rent set", "passed": units > 0}
        )
    elif listing.vehicle is not None:
        expires = listing.vehicle.insurance_expires_on
        checks.append(
            {
                "label": f"Insurance valid until {expires:%d %b %Y}",
                "passed": expires > date.today(),
            }
        )
    return checks


def has_open_agreement(listing: Listing) -> bool:
    return db.session.scalar(
        select(
            exists().where(
                Agreement.listing_id == listing.id, Agreement.status.in_(HOLDING_STATUSES)
            )
        )
    )


def change_status(listing: Listing, action: str) -> None:
    allowed_from, target = TRANSITIONS[action]
    if listing.status not in allowed_from:
        state = listing.status.replace("_", " ")
        abort(409, message=f"A listing that is {state} cannot be {PAST_TENSE[action]}.")
    if action == "submit":
        problems = submission_problems(listing)
        if problems:
            abort(409, message=" ".join(problems))
    if action == "archive" and has_open_agreement(listing):
        abort(409, message="This listing has an active agreement. Archive it after it ends.")
    listing.status = target
    if target == "pending_review":
        listing.review_note = None
    if target == "active" and listing.published_at is None:
        listing.published_at = datetime.now(UTC)
