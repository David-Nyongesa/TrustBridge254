"""What happens to an agreement after signing: handovers, notice and cancellation."""

from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from flask_smorest import abort
from sqlalchemy import select

from app.extensions import db
from app.models import Agreement, AvailabilityBlock, Handover, RentalRequest
from app.services import agreements
from app.services.notify import notify
from app.services.policies import DEFAULT_POLICY, POLICIES, refund_percent
from app.services.rentals import describe_day, invalid, nairobi_date, nairobi_midnight
from app.services.search import today_in_nairobi

STAGES = {"tenancy": ("move_in", "move_out"), "vehicle_hire": ("pickup", "return")}
OPENING = {"move_in": "move_out", "pickup": "return"}
VEHICLE_STAGES = ("pickup", "return")
MAX_PHOTOS = 12
LABELS = {
    "move_in": "move-in record",
    "move_out": "move-out record",
    "pickup": "pick-up checklist",
    "return": "return checklist",
}


def _link(agreement: Agreement) -> str:
    return f"/account/rentals/agreements/{agreement.id}"


def _records(agreement: Agreement) -> dict[str, Handover]:
    rows = db.session.scalars(select(Handover).where(Handover.agreement_id == agreement.id)).all()
    return {row.stage: row for row in rows}


def handovers(agreement: Agreement) -> list[Handover]:
    return sorted(_records(agreement).values(), key=lambda row: row.id)


def _check_photos(user, urls: list[str]) -> None:
    folder = f"/trustbridge254/handovers/{user.id}/"
    if len(urls) > MAX_PHOTOS:
        invalid("photo_urls", f"Add at most {MAX_PHOTOS} photos.")
    if any(folder not in url for url in urls):
        invalid("photo_urls", "Upload the photos through the photo upload first.")


def record_handover(agreement: Agreement, user, data: dict) -> Handover:
    stage = data["stage"]
    if stage not in STAGES[agreement.kind]:
        invalid(
            "stage",
            f"A {agreement.kind.replace('_', ' ')} uses {' and '.join(STAGES[agreement.kind])}.",
        )
    existing = _records(agreement)
    if stage in existing:
        abort(409, message=f"The {LABELS[stage]} has already been recorded.")

    opening = stage in OPENING
    if opening and agreement.status != "active":
        abort(409, message="The agreement must be active, with the first payment made.")
    if not opening:
        if agreement.status not in ("active", "notice_given"):
            abort(409, message="The agreement is not running.")
        started = next(key for key, value in OPENING.items() if value == stage)
        if started not in existing:
            abort(409, message=f"Record the {LABELS[started]} first.")

    if stage in VEHICLE_STAGES:
        if data["odometer_km"] is None:
            invalid("odometer_km", "Enter the odometer reading.")
        if data["fuel_level_pct"] is None:
            invalid("fuel_level_pct", "Enter the fuel level.")
        pickup = existing.get("pickup")
        if stage == "return" and data["odometer_km"] < pickup.odometer_km:
            invalid("odometer_km", "The return reading cannot be lower than at pick-up.")
    if data["deductions"] and opening:
        invalid("deductions", "Deductions are recorded when the agreement ends.")
    if data["deductions"] > agreement.deposit:
        invalid("deductions", "Deductions cannot be more than the deposit.")
    _check_photos(user, data["photo_urls"])

    row = Handover(
        agreement_id=agreement.id,
        stage=stage,
        odometer_km=data["odometer_km"],
        fuel_level_pct=data["fuel_level_pct"],
        notes=data["notes"],
        photo_urls=data["photo_urls"],
        deductions=data["deductions"],
        recorded_by=user.id,
    )
    db.session.add(row)
    notify(
        agreement.renter,
        "handover_recorded",
        f"Confirm the {LABELS[stage]}",
        f"{agreement.number}: the {LABELS[stage]} is ready. Check it and confirm it is correct.",
        _link(agreement),
    )
    db.session.commit()
    return row


def _end(agreement: Agreement, reason: str, status: str = "ended") -> None:
    agreement.status = status
    agreement.ended_at = datetime.now(UTC)
    agreement.end_reason = reason
    agreement_release(agreement)


def agreement_release(agreement: Agreement) -> None:
    agreements.release_hold(agreement)
    if agreement.unit is not None:
        agreement.unit.status = "vacant"


def confirm_handover(agreement: Agreement, renter, stage: str) -> Handover:
    row = _records(agreement).get(stage)
    if row is None:
        abort(404, message="That record has not been made yet.")
    if row.renter_confirmed_at is not None:
        abort(409, message="You have already confirmed this record.")
    row.renter_confirmed_at = datetime.now(UTC)

    closing = stage not in OPENING
    if closing:
        refund = agreement.deposit - row.deductions
        _end(
            agreement,
            "Moved out" if stage == "move_out" else "Vehicle returned",
        )
        message = (
            f"{agreement.number} has ended. Deposit to return: KES {refund:,.0f} "
            f"(KES {row.deductions:,.0f} deducted)."
        )
    else:
        message = f"{agreement.renter.full_name} confirmed the {LABELS[stage]}."
    for person in agreements_owner_side(agreement):
        notify(
            person,
            "handover_confirmed",
            f"{LABELS[stage].capitalize()} confirmed",
            message,
            _link(agreement),
        )
    db.session.commit()
    return row


def agreements_owner_side(agreement: Agreement) -> list:
    people = [agreement.owner]
    if agreement.listing.agent is not None and agreement.listing.agent_id != agreement.owner_id:
        people.append(agreement.listing.agent)
    return people


def give_notice(agreement: Agreement, user, move_out_date, reason: str | None) -> Agreement:
    if agreement.kind != "tenancy":
        abort(409, message="Only a tenancy is ended by notice.")
    if agreement.status != "active":
        abort(409, message="Notice can be given on an active tenancy, once.")
    earliest = today_in_nairobi() + timedelta(days=agreement.notice_days)
    if move_out_date < earliest:
        invalid(
            "move_out_date",
            f"This tenancy needs {agreement.notice_days} days' notice. "
            f"The earliest move-out day is {describe_day(earliest)}.",
        )
    if move_out_date <= nairobi_date(agreement.start_at):
        invalid("move_out_date", "Move out after the tenancy starts.")

    end_at = nairobi_midnight(move_out_date)
    agreement.status = "notice_given"
    agreement.end_at = end_at
    agreement.end_reason = reason
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == agreement.id)
    )
    block.period = (block.period.lower, end_at)

    giver = "owner" if user.id == agreement.owner_id else "renter"
    others = [agreement.renter] if giver == "owner" else agreements_owner_side(agreement)
    for person in others:
        notify(
            person,
            "notice_given",
            "Notice given",
            f"{user.full_name} gave notice on {agreement.number}. The tenancy ends on "
            f"{describe_day(move_out_date)}.",
            _link(agreement),
        )
    db.session.commit()
    return agreement


def cancellation_terms(agreement: Agreement, user, *, now: datetime | None = None) -> dict:
    """What cancelling now means for this person, under the agreement's stored policy."""
    now = now or datetime.now(UTC)
    request = db.session.get(RentalRequest, agreement.request_id)
    first_payment = Decimal(0)
    if request is not None and request.quoted_total is not None:
        first_payment = max(request.quoted_total - agreement.deposit, Decimal(0))
    hours = max((agreement.start_at - now).total_seconds() / 3600, 0)
    by_owner = user.id == agreement.owner_id
    policy = agreement.cancellation_policy or DEFAULT_POLICY[agreement.kind]
    percent = 100 if by_owner else refund_percent(policy, hours)
    refund = (first_payment * percent / 100).quantize(Decimal("0.01"), ROUND_HALF_UP)
    return {
        "policy": policy,
        "policy_text": POLICIES[policy]["text"],
        "cancelled_by": "owner" if by_owner else "renter",
        "hours_before_start": round(hours, 1),
        "first_payment": first_payment,
        "refund_percent": percent,
        "refund_amount": refund,
        "retained_amount": first_payment - refund,
        "deposit_returned": agreement.deposit,
    }


def _ensure_cancellable(agreement: Agreement) -> None:
    if agreement.status in ("awaiting_signature", "awaiting_payment"):
        return
    if agreement.status == "active" and agreement.start_at > datetime.now(UTC):
        return
    abort(409, message="This agreement can no longer be cancelled. Give notice or hand it back.")


def cancel(agreement: Agreement, user, reason: str) -> dict:
    _ensure_cancellable(agreement)
    terms = cancellation_terms(agreement, user)
    _end(agreement, f"Cancelled by the {terms['cancelled_by']}: {reason}", status="cancelled")
    other = (
        [agreement.renter] if terms["cancelled_by"] == "owner" else agreements_owner_side(agreement)
    )
    for person in other:
        notify(
            person,
            "agreement_cancelled",
            "Agreement cancelled",
            f"{agreement.number} was cancelled by {user.full_name}. Reason: {reason}",
            _link(agreement),
        )
    db.session.commit()
    return terms
