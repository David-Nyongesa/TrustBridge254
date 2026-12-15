"""Races between requests that arrive at the same moment, each on its own database connection.

Sequential tests cannot show that PostgreSQL itself refuses a double booking, so these release
two requests together with a barrier and check that exactly one wins.
"""

import threading

import pytest
from sqlalchemy import func, select

from app.extensions import db
from app.models import Agreement, AvailabilityBlock, RentalRequest
from tests.conftest import bearer
from tests.rentals_helpers import apply_for_unit, day, decide, hire, other_renter, unit_of

ROUNDS = 3


def race(app, *jobs):
    """Run every job at the same instant, each with its own client, and return their responses."""
    db.session.commit()  # release anything this thread still holds
    barrier = threading.Barrier(len(jobs))
    results = [None] * len(jobs)

    def run(index, job):
        client = app.test_client()
        barrier.wait(timeout=10)
        results[index] = job(client)

    threads = [threading.Thread(target=run, args=(i, job)) for i, job in enumerate(jobs)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    db.session.expire_all()
    return results


def codes(responses):
    return sorted(response.status_code for response in responses)


def post(user, path, **body):
    headers = bearer(user)
    return lambda client: client.post(path, json=body, headers=headers)


def licence_for(user):
    return f"https://res.cloudinary.com/test-cloud/trustbridge254/licences/{user.id}/licence.jpg"


@pytest.fixture()
def rival(verified_renter):
    user = other_renter()
    user.kyc_status = "verified"
    db.session.commit()
    return user


def approved_hire(client, renter, owner, listing, first, last):
    request_id = hire(
        client, renter, listing, licence_for(renter), start_date=day(first), end_date=day(last)
    ).json["id"]
    assert decide(client, owner, request_id, "approve").status_code == 200
    return request_id


@pytest.mark.parametrize("round_number", range(ROUNDS))
def test_two_renters_cannot_hold_the_same_car_on_overlapping_dates(
    app, client, verified_renter, rival, vehicle_owner, car_listing, round_number
):
    first = 3 + round_number * 10
    # Both asked while the dates were free, and the owner approved both: approval holds nothing.
    mine = approved_hire(client, verified_renter, vehicle_owner, car_listing, first, first + 3)
    theirs = approved_hire(client, rival, vehicle_owner, car_listing, first + 1, first + 4)

    results = race(
        app,
        post(vehicle_owner, f"/api/rental-requests/{mine}/agreement"),
        post(vehicle_owner, f"/api/rental-requests/{theirs}/agreement"),
    )

    assert codes(results) == [201, 409]
    assert db.session.scalar(select(func.count(Agreement.id))) == 1
    assert db.session.scalar(select(func.count(AvailabilityBlock.id))) == 1
    loser = next(r for r in results if r.status_code == 409)
    assert "just taken" in loser.json["error"]["message"]


def test_dates_that_only_touch_can_both_be_held(
    app, client, verified_renter, rival, vehicle_owner, car_listing
):
    mine = approved_hire(client, verified_renter, vehicle_owner, car_listing, 3, 6)
    theirs = approved_hire(client, rival, vehicle_owner, car_listing, 6, 9)  # returned on the 6th

    results = race(
        app,
        post(vehicle_owner, f"/api/rental-requests/{mine}/agreement"),
        post(vehicle_owner, f"/api/rental-requests/{theirs}/agreement"),
    )

    assert codes(results) == [201, 201]


def test_two_applicants_cannot_both_get_the_same_unit(
    app, client, verified_renter, rival, landlord, property_listing
):
    mine = apply_for_unit(client, verified_renter, property_listing).json["id"]
    theirs = apply_for_unit(client, rival, property_listing).json["id"]
    for request_id in (mine, theirs):
        assert decide(client, landlord, request_id, "approve").status_code == 200

    results = race(
        app,
        post(landlord, f"/api/rental-requests/{mine}/agreement"),
        post(landlord, f"/api/rental-requests/{theirs}/agreement"),
    )

    assert codes(results) == [201, 409]
    assert unit_of(property_listing).status == "reserved"
    assert db.session.scalar(select(func.count(AvailabilityBlock.id))) == 1


def test_a_double_click_drafts_the_agreement_once(
    app, client, verified_renter, landlord, property_listing
):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")

    results = race(
        app,
        post(landlord, f"/api/rental-requests/{request_id}/agreement"),
        post(landlord, f"/api/rental-requests/{request_id}/agreement"),
    )

    assert codes(results) == [201, 409]
    assert db.session.scalar(select(func.count(Agreement.id))) == 1


def test_one_renter_cannot_hold_two_pending_requests_for_a_unit(
    app, client, verified_renter, landlord, property_listing
):
    unit = unit_of(property_listing)
    body = {"listing_id": property_listing.id, "unit_id": unit.id, "start_date": day(3)}

    results = race(
        app,
        post(verified_renter, "/api/rental-requests", **body),
        post(verified_renter, "/api/rental-requests", **body),
    )

    assert codes(results) == [201, 409]
    assert db.session.scalar(select(func.count(RentalRequest.id))) == 1


def test_an_approval_and_a_rejection_arriving_together_leave_one_decision(
    app, client, verified_renter, landlord, property_listing
):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]

    results = race(
        app,
        post(landlord, f"/api/rental-requests/{request_id}/approve"),
        post(landlord, f"/api/rental-requests/{request_id}/reject", reason="Not a good match"),
    )

    assert codes(results) == [200, 409]
    winner = next(r for r in results if r.status_code == 200).json["status"]
    assert db.session.get(RentalRequest, request_id).status == winner


def test_both_parties_signing_at_the_same_moment_complete_the_agreement(
    app, client, verified_renter, landlord, property_listing, cloudinary_calls
):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    agreement_id = client.post(
        f"/api/rental-requests/{request_id}/agreement", json={}, headers=bearer(landlord)
    ).json["id"]

    results = race(
        app,
        post(
            verified_renter,
            f"/api/agreements/{agreement_id}/sign",
            typed_name=verified_renter.full_name,
        ),
        post(landlord, f"/api/agreements/{agreement_id}/sign", typed_name=landlord.full_name),
    )

    agreement = db.session.get(Agreement, agreement_id)
    assert codes(results) == [200, 200]
    assert agreement.status == "awaiting_payment"
    assert agreement.owner_signed_at and agreement.renter_signed_at
