"""Agreements: drafting from an approved request, signing, holds on the calendar and expiry."""

import logging
from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import uuid4

from flask_smorest import abort
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Agreement, AvailabilityBlock, RentalRequest
from app.permissions import can_manage_listing
from app.services import agreement_pdf, agreement_terms, audit, storage
from app.services.notify import notify
from app.services.policies import DEFAULT_POLICY, POLICIES
from app.services.rentals import invalid, nairobi_date

SIGN_HOURS = 72
HOLD_KINDS = {"tenancy": "tenancy", "vehicle_hire": "booking"}
log = logging.getLogger(__name__)


def sign_deadline(agreement: Agreement) -> datetime:
    return agreement.created_at + timedelta(hours=SIGN_HOURS)


def side_of(user, agreement: Agreement) -> str | None:
    if user.id == agreement.owner_id:
        return "owner"
    if user.id == agreement.renter_id:
        return "renter"
    return "manager" if can_manage_listing(user, agreement.listing) else None


def load(agreement_id: int, *, lock: bool = False) -> Agreement:
    query = select(Agreement).where(Agreement.id == agreement_id)
    agreement = db.session.scalar(query.with_for_update() if lock else query)
    if agreement is None:
        abort(404, message="Agreement not found.")
    return agreement


def release_hold(agreement: Agreement) -> None:
    """Free the calendar and the unit when an agreement will never start."""
    for block in db.session.scalars(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == agreement.id)
    ):
        block.is_active = False
    if agreement.unit is not None and agreement.unit.status == "reserved":
        agreement.unit.status = "vacant"


def draft(request: RentalRequest, manager, data: dict) -> Agreement:
    if request.status != "approved":
        abort(409, message="Approve the request before drafting an agreement.")
    if db.session.scalar(select(Agreement.id).where(Agreement.request_id == request.id)):
        abort(409, message="An agreement has already been drafted for this request.")

    listing = request.listing
    tenancy = request.kind == "tenancy"
    if tenancy:
        unit = request.unit
        if unit.status != "vacant":
            abort(409, message="That unit is no longer available.")
        rate, deposit, cycle = unit.monthly_rent, unit.deposit, "monthly"
        due_day = data["due_day"] or min(nairobi_date(request.start_at).day, 28)
    else:
        vehicle = listing.vehicle
        cycle = data["billing_cycle"]
        if cycle == "weekly" and not vehicle.weekly_rate:
            invalid("billing_cycle", "This vehicle has no weekly rate.")
        rate = vehicle.weekly_rate if cycle == "weekly" else vehicle.daily_rate
        deposit, due_day = vehicle.deposit, None

    agreement = Agreement(
        number=f"TMP-{uuid4().hex[:12]}",
        kind=request.kind,
        request_id=request.id,
        listing_id=listing.id,
        unit_id=request.unit_id,
        owner_id=listing.owner_id,
        renter_id=request.renter_id,
        start_at=request.start_at,
        end_at=request.end_at,
        billing_cycle=cycle,
        rate=rate,
        deposit=deposit,
        due_day=due_day,
        grace_days=data["grace_days"],
        late_fee=data["late_fee"],
        notice_days=data["notice_days"],
        cancellation_policy=data["cancellation_policy"] or DEFAULT_POLICY[request.kind],
    )
    db.session.add(agreement)
    try:
        db.session.flush()
        agreement.number = f"TB-{datetime.now(UTC).year}-{agreement.id:05d}"
        agreement.terms = agreement_terms.build(
            agreement, request, listing, listing.owner, request.renter
        )
        db.session.add(
            AvailabilityBlock(
                listing_id=listing.id,
                unit_id=request.unit_id,
                kind=HOLD_KINDS[request.kind],
                agreement_id=agreement.id,
                period=(request.start_at, request.end_at),
            )
        )
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        abort(409, message="Those dates were just taken by another booking.")

    if tenancy:
        unit.status = "reserved"
    notify(
        request.renter,
        "agreement_ready",
        "Agreement ready to sign",
        f"{listing.title}: read the agreement and sign it within {SIGN_HOURS} hours, "
        "or it lapses and the place is released.",
        f"/account/rentals/agreements/{agreement.id}",
    )
    db.session.commit()
    return agreement


def _same_name(typed: str, expected: str) -> bool:
    return " ".join(typed.lower().split()) == " ".join(expected.lower().split())


def _archive_pdf(agreement: Agreement) -> None:
    """Keep a private copy of the signed PDF. Signing never depends on it: the PDF can always
    be rendered again from the stored terms."""
    pdf = agreement_pdf.render(agreement, *party_labels(agreement))
    try:
        agreement.pdf_url = storage.upload(
            BytesIO(pdf), f"agreements/{agreement.id}", allowed={"pdf"}, private=True
        )["url"]
    except Exception:
        log.warning("Agreement %s PDF was not archived", agreement.number, exc_info=True)


def party_labels(agreement: Agreement) -> tuple[str, str]:
    owner = "Landlord" if agreement.kind == "tenancy" else "Owner"
    renter = "Tenant" if agreement.kind == "tenancy" else "Hirer"
    return owner, renter


def sign(agreement: Agreement, user, typed_name: str) -> Agreement:
    side = side_of(user, agreement)
    if side not in ("owner", "renter"):
        abort(403, message="Only the owner and the renter sign an agreement.")
    if agreement.status != "awaiting_signature":
        abort(409, message=f"This agreement is {agreement.status.replace('_', ' ')}.")
    if getattr(agreement, f"{side}_signed_at") is not None:
        abort(409, message="You have already signed this agreement.")
    if not _same_name(typed_name, user.full_name):
        invalid("typed_name", "Type your full name exactly as it appears on your account.")

    now = datetime.now(UTC)
    setattr(agreement, f"{side}_signed_name", typed_name.strip())
    setattr(agreement, f"{side}_signed_at", now)
    audit.record(
        f"agreement.sign.{side}",
        "agreement",
        agreement.id,
        after={"name": typed_name.strip(), "signed_at": now.isoformat()},
    )
    other = agreement.renter if side == "owner" else agreement.owner
    link = f"/account/rentals/agreements/{agreement.id}"
    if agreement.owner_signed_at and agreement.renter_signed_at:
        agreement.status = "awaiting_payment"
        _archive_pdf(agreement)
        for person in (agreement.owner, agreement.renter):
            notify(
                person,
                "agreement_signed",
                "Agreement fully signed",
                f"{agreement.number} is signed by both sides. Payment comes next.",
                link,
            )
    else:
        notify(
            other,
            "agreement_signature",
            "Your signature is needed",
            f"{user.full_name} signed {agreement.number}. Read it and sign to finish.",
            link,
        )
    db.session.commit()
    return agreement


def expire_unsigned() -> int:
    """Lapse agreements still unsigned after 72 hours and free what they were holding."""
    cutoff = datetime.now(UTC) - timedelta(hours=SIGN_HOURS)
    stale = db.session.scalars(
        select(Agreement)
        .where(Agreement.status == "awaiting_signature", Agreement.created_at <= cutoff)
        .with_for_update(skip_locked=True)
    ).all()
    for agreement in stale:
        agreement.status = "expired"
        release_hold(agreement)
        request = db.session.get(RentalRequest, agreement.request_id)
        if request is not None:
            request.status = "expired"
        for person in (agreement.owner, agreement.renter):
            notify(
                person,
                "agreement_expired",
                "Agreement lapsed",
                f"{agreement.number} was not signed by both sides within {SIGN_HOURS} hours, "
                "so it lapsed and the dates were released. "
                "Apply again if you still want it.",
                f"/account/rentals/agreements/{agreement.id}",
            )
    if stale:
        db.session.commit()
    return len(stale)


def view(agreement: Agreement, viewer) -> dict:
    listing = agreement.listing
    cover = next((photo for photo in listing.photos if photo.is_cover), None)
    side = side_of(viewer, agreement)
    other = agreement.owner if side == "renter" else agreement.renter
    signed = agreement.owner_signed_at and agreement.renter_signed_at
    owner_label, renter_label = party_labels(agreement)
    return {
        "id": agreement.id,
        "number": agreement.number,
        "kind": agreement.kind,
        "status": agreement.status,
        "request_id": agreement.request_id,
        "listing": {
            "id": listing.id,
            "category": listing.category,
            "title": listing.title,
            "town": listing.town,
            "cover_url": cover.url if cover else None,
        },
        "unit": agreement.unit,
        "start_date": nairobi_date(agreement.start_at),
        "end_date": nairobi_date(agreement.end_at) if agreement.end_at else None,
        "billing_cycle": agreement.billing_cycle,
        "rate": agreement.rate,
        "deposit": agreement.deposit,
        "due_day": agreement.due_day,
        "grace_days": agreement.grace_days,
        "late_fee": agreement.late_fee,
        "notice_days": agreement.notice_days,
        "cancellation_policy": agreement.cancellation_policy,
        "policy_text": POLICIES.get(agreement.cancellation_policy, {}).get("text", ""),
        "terms": agreement.terms,
        "owner": {
            "id": agreement.owner_id,
            "label": owner_label,
            "full_name": agreement.owner.full_name,
            "signed_name": agreement.owner_signed_name,
            "signed_at": agreement.owner_signed_at,
        },
        "renter": {
            "id": agreement.renter_id,
            "label": renter_label,
            "full_name": agreement.renter.full_name,
            "signed_name": agreement.renter_signed_name,
            "signed_at": agreement.renter_signed_at,
        },
        "counterpart": {
            "full_name": other.full_name,
            "phone": other.phone,
            "email": other.email,
        },
        "my_side": side,
        "can_sign": (
            agreement.status == "awaiting_signature"
            and side in ("owner", "renter")
            and getattr(agreement, f"{side}_signed_at") is None
        ),
        "sign_by": sign_deadline(agreement),
        "fully_signed": bool(signed),
        "has_pdf": bool(signed),
        "created_at": agreement.created_at,
    }
