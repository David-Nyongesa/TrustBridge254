"""Rental requests: who may ask, what a request costs, when it lapses and how it is decided."""

from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from flask_smorest import abort
from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import TSTZRANGE
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Agreement, AvailabilityBlock, Listing, RentalRequest, Unit
from app.services.notify import notify
from app.services.search import NAIROBI, today_in_nairobi

HIRE_REQUEST_HOURS = 24
MAX_HIRE_DAYS = 90
MAX_LEAD_DAYS = 180
DAYS_IN_WEEK = 7


def nairobi_midnight(day: date) -> datetime:
    return datetime.combine(day, time(), NAIROBI)


def nairobi_date(moment: datetime) -> date:
    return moment.astimezone(NAIROBI).date()


def age_on(day: date, birth_date: date) -> int:
    return day.year - birth_date.year - ((day.month, day.day) < (birth_date.month, birth_date.day))


def invalid(field: str, message: str):
    abort(422, messages={"json": {field: [message]}})


def kes(amount) -> str:
    return f"KES {Decimal(amount):,.0f}"


def describe_day(day: date) -> str:
    return f"{day.day} {day:%b %Y}"


def hire_quote(vehicle, days: int, with_driver: bool) -> dict:
    """Whole weeks at the weekly rate when one is set, the rest by the day, plus the deposit."""
    weeks = days // DAYS_IN_WEEK if vehicle.weekly_rate else 0
    rest = days - weeks * DAYS_IN_WEEK
    lines = []
    if weeks:
        lines.append(
            {
                "label": f"{weeks} week{'s' if weeks != 1 else ''}",
                "amount": weeks * vehicle.weekly_rate,
            }
        )
    if rest:
        lines.append(
            {"label": f"{rest} day{'s' if rest != 1 else ''}", "amount": rest * vehicle.daily_rate}
        )
    if with_driver and vehicle.driver_daily_rate:
        lines.append(
            {
                "label": f"Driver, {days} day{'s' if days != 1 else ''}",
                "amount": days * vehicle.driver_daily_rate,
            }
        )
    hire = sum((line["amount"] for line in lines), Decimal(0))
    return {
        "lines": lines,
        "hire": hire,
        "deposit": vehicle.deposit,
        "total": hire + vehicle.deposit,
    }


def move_in_total(unit: Unit) -> Decimal:
    return unit.monthly_rent + unit.service_charge + unit.deposit


def is_booked(
    listing_id: int, unit_id: int | None, start_at: datetime, end_at: datetime | None
) -> bool:
    """True when an active hold on the vehicle or unit overlaps the period."""
    window = cast(func.tstzrange(start_at, end_at), TSTZRANGE)
    query = select(AvailabilityBlock.id).where(
        AvailabilityBlock.is_active,
        AvailabilityBlock.period.op("&&")(window),
        AvailabilityBlock.unit_id == unit_id
        if unit_id is not None
        else (AvailabilityBlock.listing_id == listing_id) & AvailabilityBlock.unit_id.is_(None),
    )
    return db.session.scalar(query.limit(1)) is not None


def expire_stale() -> int:
    """Close pending bookings that went unanswered past their deadline; returns how many."""
    now = datetime.now(UTC)
    stale = db.session.scalars(
        select(RentalRequest)
        .where(
            RentalRequest.status == "pending",
            RentalRequest.expires_at.is_not(None),
            RentalRequest.expires_at <= now,
        )
        .with_for_update(skip_locked=True)
    ).all()
    for request in stale:
        request.status = "expired"
        notify(
            request.renter,
            "request_expired",
            "Booking request expired",
            f"The owner did not answer your request for {request.listing.title} within "
            f"{HIRE_REQUEST_HOURS} hours, so it was closed. You can search again or ask "
            "for other dates.",
            "/account/rentals",
        )
    if stale:
        db.session.commit()
    return len(stale)


def _tenancy_fields(renter, listing: Listing, data: dict) -> dict:
    if listing.category != "property":
        invalid("listing_id", "Book a vehicle with a start and an end date instead.")
    if data["unit_id"] is None:
        invalid("unit_id", "Choose the unit you want to apply for.")
    unit = db.session.get(Unit, data["unit_id"])
    if unit is None or unit.listing_id != listing.id:
        abort(404, message="Unit not found.")
    if data["end_date"] is not None:
        invalid("end_date", "A tenancy application has a move-in date only.")
    today = today_in_nairobi()
    move_in = data["start_date"]
    if move_in < today or move_in > today + timedelta(days=MAX_LEAD_DAYS):
        invalid("start_date", f"Choose a move-in date within the next {MAX_LEAD_DAYS} days.")
    start_at = nairobi_midnight(move_in)
    if unit.status != "vacant" or is_booked(listing.id, unit.id, start_at, None):
        abort(409, message="That unit is no longer available.")
    return {
        "kind": "tenancy",
        "unit_id": unit.id,
        "start_at": start_at,
        "occupants": data["occupants"],
        "quoted_total": move_in_total(unit),
        "expires_at": None,
    }


def _check_driver(vehicle, data: dict, renter, start: date, end: date) -> None:
    if not data["with_driver"]:
        if not vehicle.self_drive:
            invalid("with_driver", "This vehicle is only hired out with a driver.")
        if not data["licence_url"] or f"/licences/{renter.id}/" not in data["licence_url"]:
            invalid("licence_url", "Upload your driving licence first.")
        if data["licence_expires_on"] is None:
            invalid("licence_expires_on", "Enter the date your licence expires.")
        if data["licence_expires_on"] < end:
            invalid(
                "licence_expires_on", "Your licence must stay valid until the vehicle is returned."
            )
        if data["driver_birth_date"] is None:
            invalid("driver_birth_date", "Enter your date of birth.")
        if age_on(start, data["driver_birth_date"]) < vehicle.min_driver_age:
            invalid(
                "driver_birth_date",
                f"The driver must be at least {vehicle.min_driver_age} years old "
                "on the pick-up day.",
            )
    elif not vehicle.with_driver:
        invalid("with_driver", "This vehicle is not offered with a driver.")


def _hire_fields(renter, listing: Listing, data: dict) -> dict:
    if listing.category == "property":
        invalid("listing_id", "Apply for a unit instead.")
    if data["unit_id"] is not None:
        invalid("unit_id", "A vehicle has no units.")
    start, end = data["start_date"], data["end_date"]
    if end is None:
        invalid("end_date", "Choose the day you will return the vehicle.")
    days = (end - start).days
    today = today_in_nairobi()
    if start < today or start > today + timedelta(days=MAX_LEAD_DAYS):
        invalid("start_date", f"Choose a pick-up day within the next {MAX_LEAD_DAYS} days.")
    if not 1 <= days <= MAX_HIRE_DAYS:
        invalid("end_date", f"A hire lasts between 1 and {MAX_HIRE_DAYS} days.")
    vehicle = listing.vehicle
    if vehicle.insurance_expires_on < end:
        abort(409, message="This vehicle's insurance runs out before your hire would end.")
    _check_driver(vehicle, data, renter, start, end)
    start_at, end_at = nairobi_midnight(start), nairobi_midnight(end)
    if is_booked(listing.id, None, start_at, end_at):
        abort(409, message="Those dates are already booked.")
    quote = hire_quote(vehicle, days, data["with_driver"])
    return {
        "kind": "vehicle_hire",
        "start_at": start_at,
        "end_at": end_at,
        "with_driver": data["with_driver"],
        "licence_url": None if data["with_driver"] else data["licence_url"],
        "licence_expires_on": None if data["with_driver"] else data["licence_expires_on"],
        "driver_birth_date": None if data["with_driver"] else data["driver_birth_date"],
        "quoted_total": quote["total"],
        "expires_at": datetime.now(UTC) + timedelta(hours=HIRE_REQUEST_HOURS),
    }


def _already_pending(renter_id: int, listing_id: int, unit_id: int | None) -> bool:
    return (
        db.session.scalar(
            select(RentalRequest.id)
            .where(
                RentalRequest.renter_id == renter_id,
                RentalRequest.listing_id == listing_id,
                RentalRequest.unit_id.is_not_distinct_from(unit_id),
                RentalRequest.status == "pending",
            )
            .limit(1)
        )
        is not None
    )


def recipients(listing: Listing) -> list:
    """The owner, and the assigned agent of a property."""
    people = [listing.owner]
    if listing.agent is not None and listing.agent_id != listing.owner_id:
        people.append(listing.agent)
    return people


def create_request(renter, data: dict) -> RentalRequest:
    if not renter.is_verified:
        abort(403, message="Verify your identity before you apply or book.")
    listing = db.session.get(Listing, data["listing_id"])
    if listing is None or listing.status != "active":
        abort(404, message="Listing not found.")
    if listing.owner_id == renter.id:
        abort(403, message="You cannot rent your own listing.")
    expire_stale()

    fields = (_tenancy_fields if listing.category == "property" else _hire_fields)(
        renter, listing, data
    )
    if _already_pending(renter.id, listing.id, fields.get("unit_id")):
        abort(409, message="You already have a pending request for this listing.")

    request = RentalRequest(
        listing_id=listing.id, renter_id=renter.id, message=data["message"], **fields
    )
    db.session.add(request)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        abort(409, message="You already have a pending request for this listing.")

    action = "rental application" if request.kind == "tenancy" else "booking request"
    for person in recipients(listing):
        notify(
            person,
            "request_received",
            f"New {action}",
            f"{renter.full_name} sent a {action} for {listing.title}, "
            f"from {describe_day(nairobi_date(request.start_at))}.",
            f"/owner/requests/{request.id}",
        )
    db.session.commit()
    return request


def load_for_decision(request_id: int) -> RentalRequest:
    """Load a request locked for update, so two people cannot decide it at once."""
    expire_stale()
    request = db.session.scalar(
        select(RentalRequest).where(RentalRequest.id == request_id).with_for_update()
    )
    if request is None:
        abort(404, message="Request not found.")
    return request


def ensure_pending(request: RentalRequest) -> None:
    if request.status != "pending":
        abort(409, message=f"This request is already {request.status}.")


def _decide(request: RentalRequest, status: str, decider, note: str | None) -> None:
    request.status = status
    request.decided_by = decider.id
    request.decided_at = datetime.now(UTC)
    request.decision_note = note


def approve(request: RentalRequest, manager, note: str | None) -> RentalRequest:
    ensure_pending(request)
    if request.unit is not None and request.unit.status != "vacant":
        abort(409, message="That unit is no longer available.")
    if is_booked(request.listing_id, request.unit_id, request.start_at, request.end_at):
        abort(409, message="Those dates are no longer available.")
    _decide(request, "approved", manager, note)
    notify(
        request.renter,
        "request_approved",
        "Request approved",
        f"{request.listing.title}: your request was approved. The owner will now prepare "
        "the agreement for you to sign.",
        f"/account/rentals/requests/{request.id}",
    )
    db.session.commit()
    return request


def reject(request: RentalRequest, manager, reason: str) -> RentalRequest:
    ensure_pending(request)
    _decide(request, "rejected", manager, reason)
    notify(
        request.renter,
        "request_rejected",
        "Request declined",
        f"{request.listing.title}: your request was declined. Reason: {reason}",
        f"/account/rentals/requests/{request.id}",
    )
    db.session.commit()
    return request


def withdraw(request: RentalRequest) -> RentalRequest:
    ensure_pending(request)
    request.status = "withdrawn"
    for person in recipients(request.listing):
        notify(
            person,
            "request_withdrawn",
            "Request withdrawn",
            f"{request.renter.full_name} withdrew their request for {request.listing.title}.",
            f"/owner/requests/{request.id}",
        )
    db.session.commit()
    return request


def view(request: RentalRequest) -> dict:
    """The API shape of a request. The licence file itself is never exposed."""
    listing = request.listing
    cover = next((photo for photo in listing.photos if photo.is_cover), None)
    start, end = (
        nairobi_date(request.start_at),
        (nairobi_date(request.end_at) if request.end_at else None),
    )
    driver_age = (
        age_on(start, request.driver_birth_date) if request.driver_birth_date is not None else None
    )
    agreement_id = db.session.scalar(select(Agreement.id).where(Agreement.request_id == request.id))
    return {
        "id": request.id,
        "kind": request.kind,
        "status": request.status,
        "agreement_id": agreement_id,
        "listing": {
            "id": listing.id,
            "category": listing.category,
            "title": listing.title,
            "town": listing.town,
            "cover_url": cover.url if cover else None,
        },
        "unit": request.unit,
        "renter": {
            "id": request.renter.id,
            "full_name": request.renter.full_name,
            "is_verified": request.renter.is_verified,
        },
        "start_date": start,
        "end_date": end,
        "days": (end - start).days if end else None,
        "occupants": request.occupants,
        "with_driver": request.with_driver,
        "message": request.message,
        "quoted_total": request.quoted_total,
        "licence_on_file": request.licence_url is not None,
        "licence_expires_on": request.licence_expires_on,
        "driver_age": driver_age,
        "decision_note": request.decision_note,
        "decided_at": request.decided_at,
        "expires_at": request.expires_at,
        "created_at": request.created_at,
    }


def quote(listing: Listing, args: dict) -> dict:
    """What a rental costs for the chosen unit or dates, and whether they are free."""
    today = today_in_nairobi()
    if listing.category == "property":
        unit = db.session.get(Unit, args["unit_id"]) if args["unit_id"] else None
        if unit is None or unit.listing_id != listing.id:
            invalid("unit_id", "Choose a unit of this property.")
        start = args["start_date"] or today
        free = unit.status == "vacant" and not is_booked(
            listing.id, unit.id, nairobi_midnight(start), None
        )
        lines = [
            {"label": "First month's rent", "amount": unit.monthly_rent},
            {"label": "Service charge", "amount": unit.service_charge},
        ]
        return {
            "category": "property",
            "days": None,
            "lines": lines,
            "deposit": unit.deposit,
            "total": move_in_total(unit),
            "available": free,
        }
    start, end = args["start_date"], args["end_date"]
    if start is None or end is None:
        invalid("end_date", "Choose pick-up and return days.")
    days = (end - start).days
    if not 1 <= days <= MAX_HIRE_DAYS:
        invalid("end_date", f"A hire lasts between 1 and {MAX_HIRE_DAYS} days.")
    vehicle = listing.vehicle
    if args["with_driver"] and not vehicle.with_driver:
        invalid("with_driver", "This vehicle is not offered with a driver.")
    result = hire_quote(vehicle, days, args["with_driver"])
    free = vehicle.insurance_expires_on >= end and not is_booked(
        listing.id, None, nairobi_midnight(start), nairobi_midnight(end)
    )
    return {
        "category": listing.category,
        "days": days,
        "lines": result["lines"],
        "deposit": result["deposit"],
        "total": result["total"],
        "available": free,
    }
