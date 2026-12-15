from datetime import timedelta

from sqlalchemy import select

from app.extensions import db
from app.models import AvailabilityBlock, Notification
from app.services.rentals import nairobi_midnight
from app.services.search import today_in_nairobi
from tests.conftest import bearer, make_user

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
TODAY = today_in_nairobi()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def apply(client, user, listing, **fields):
    body = {"listing_id": listing.id, "start_date": day(3), **fields}
    return client.post("/api/rental-requests", json=body, headers=bearer(user))


def unit_of(listing, code="A4"):
    return next(unit for unit in listing.units if unit.code == code)


def apply_for_unit(client, user, listing, code="A4", **fields):
    return apply(client, user, listing, unit_id=unit_of(listing, code).id, **fields)


def hire(client, user, listing, licence, **fields):
    body = {
        "start_date": day(3),
        "end_date": day(6),
        "licence_url": licence,
        "licence_expires_on": day(400),
        "driver_birth_date": "1990-05-20",
        **fields,
    }
    return apply(client, user, listing, **body)


def decide(client, user, request_id, action, **body):
    return client.post(
        f"/api/rental-requests/{request_id}/{action}", json=body, headers=bearer(user)
    )


def hold_vehicle(listing, owner, renter, first_day, last_day, number):
    """Put a signed hire on the calendar, the way TB-24 will."""
    from app.models import Agreement

    agreement = Agreement(
        number=number,
        kind="vehicle_hire",
        listing_id=listing.id,
        owner_id=owner.id,
        renter_id=renter.id,
        start_at=nairobi_midnight(TODAY + timedelta(days=first_day)),
        end_at=nairobi_midnight(TODAY + timedelta(days=last_day)),
        billing_cycle="daily",
        rate=12000,
    )
    db.session.add(agreement)
    db.session.flush()
    db.session.add(
        AvailabilityBlock(
            listing_id=listing.id,
            kind="booking",
            agreement_id=agreement.id,
            period=(agreement.start_at, agreement.end_at),
        )
    )
    db.session.commit()


def other_renter():
    from app.models import Renter

    return make_user(Renter, "Someone Else", "else@test.com", "254799000010")


def notifications_for(user):
    return db.session.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.id)
    ).all()
