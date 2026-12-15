from datetime import UTC, date, datetime, timedelta
from io import BytesIO

import pytest
from sqlalchemy import select

from app.extensions import db
from app.models import AvailabilityBlock, Notification, RentalRequest
from app.services.rentals import nairobi_midnight
from app.services.search import today_in_nairobi
from tests.conftest import bearer, make_user

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
TODAY = today_in_nairobi()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


@pytest.fixture()
def verified_renter(renter):
    renter.kyc_status = "verified"
    db.session.commit()
    return renter


@pytest.fixture()
def licence(client, verified_renter, cloudinary_calls):
    response = client.post(
        "/api/uploads/licence",
        data={"file": (BytesIO(JPEG), "licence.jpg")},
        headers=bearer(verified_renter),
        content_type="multipart/form-data",
    )
    assert response.status_code == 201
    return response.json["url"]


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


def test_a_verified_renter_applies_for_a_unit(client, verified_renter, landlord, property_listing):
    response = apply_for_unit(client, verified_renter, property_listing, occupants=2, message="Hi")

    assert response.status_code == 201
    body = response.json
    assert body["status"] == "pending" and body["kind"] == "tenancy"
    assert body["unit"]["code"] == "A4"
    assert body["quoted_total"] == "90000.00"  # rent 45,000 + deposit 45,000
    assert body["start_date"] == day(3) and body["end_date"] is None
    assert body["expires_at"] is None
    assert [n.kind for n in notifications_for(landlord)] == ["request_received"]


def test_the_assigned_agent_is_told_too(client, verified_renter, landlord, agent, property_listing):
    property_listing.agent_id = agent.id
    db.session.commit()

    apply_for_unit(client, verified_renter, property_listing)

    assert len(notifications_for(landlord)) == 1 and len(notifications_for(agent)) == 1


def test_an_unverified_renter_must_verify_first(client, renter, property_listing):
    response = apply_for_unit(client, renter, property_listing)

    assert response.status_code == 403
    assert "Verify your identity" in response.json["error"]["message"]


def test_nobody_can_rent_their_own_listing(client, landlord, property_listing):
    landlord.kyc_status = "verified"
    db.session.commit()

    response = apply_for_unit(client, landlord, property_listing)

    assert response.status_code == 403


def test_an_agent_cannot_apply(client, agent, property_listing):
    assert apply_for_unit(client, agent, property_listing).status_code == 403


def test_a_second_pending_request_for_the_same_unit_is_refused(
    client, verified_renter, property_listing
):
    first = apply_for_unit(client, verified_renter, property_listing)
    again = apply_for_unit(client, verified_renter, property_listing)
    other_unit = apply_for_unit(client, verified_renter, property_listing, code="A5")

    assert first.status_code == 201
    assert again.status_code == 409
    assert other_unit.status_code == 201


def test_a_renter_can_apply_again_after_withdrawing(client, verified_renter, property_listing):
    first = apply_for_unit(client, verified_renter, property_listing)
    client.post(
        f"/api/rental-requests/{first.json['id']}/withdraw", headers=bearer(verified_renter)
    )

    assert apply_for_unit(client, verified_renter, property_listing).status_code == 201


@pytest.mark.parametrize(
    ("fields", "status", "field"),
    [
        ({"unit_id": None}, 422, "unit_id"),
        ({"end_date": day(10)}, 422, "end_date"),
        ({"start_date": day(-1)}, 422, "start_date"),
        ({"start_date": day(400)}, 422, "start_date"),
        ({"occupants": 0}, 422, "occupants"),
    ],
)
def test_a_bad_tenancy_application_names_the_field(
    client, verified_renter, property_listing, fields, status, field
):
    body = {"unit_id": unit_of(property_listing).id, **fields}
    response = apply(client, verified_renter, property_listing, **body)

    assert response.status_code == status
    assert field in response.json["error"]["details"]


def test_a_unit_that_is_not_vacant_cannot_be_applied_for(client, verified_renter, property_listing):
    unit_of(property_listing).status = "occupied"
    db.session.commit()

    assert apply_for_unit(client, verified_renter, property_listing).status_code == 409


def test_a_vehicle_has_no_units(client, verified_renter, property_listing, car_listing):
    response = apply(client, verified_renter, car_listing, unit_id=unit_of(property_listing).id)

    assert response.status_code == 422  # a vehicle has no units


def test_a_listing_that_is_not_live_is_not_found(client, verified_renter, property_listing):
    property_listing.status = "paused"
    db.session.commit()

    assert apply_for_unit(client, verified_renter, property_listing).status_code == 404


def test_a_unit_that_belongs_to_a_different_property_is_not_found(
    client, verified_renter, landlord, property_listing
):
    from app.models import Listing, Unit

    other = Listing(
        owner_id=landlord.id,
        category="property",
        title="Another block of flats",
        county_id=47,
        town="Nairobi",
        status="active",
        units=[Unit(code="B1", unit_type="studio", monthly_rent=20000)],
    )
    db.session.add(other)
    db.session.commit()

    response = apply(client, verified_renter, property_listing, unit_id=other.units[0].id)

    assert response.status_code == 404


def test_a_self_drive_booking_is_priced_and_expires_in_24_hours(
    client, verified_renter, vehicle_owner, car_listing, licence
):
    response = hire(client, verified_renter, car_listing, licence)

    assert response.status_code == 201
    body = response.json
    assert body["kind"] == "vehicle_hire" and body["days"] == 3
    assert body["quoted_total"] == "66000.00"  # 3 days x 12,000 + deposit 30,000
    assert body["licence_on_file"] is True and body["driver_age"] == 36
    assert "licence_url" not in body
    expires = datetime.fromisoformat(body["expires_at"])
    assert timedelta(hours=23, minutes=59) < expires - datetime.now(UTC) <= timedelta(hours=24)
    assert [n.kind for n in notifications_for(vehicle_owner)] == ["request_received"]


def test_whole_weeks_use_the_weekly_rate(client, verified_renter, car_listing, licence):
    car_listing.vehicle.weekly_rate = 70000
    db.session.commit()

    response = hire(client, verified_renter, car_listing, licence, end_date=day(12))

    assert response.json["days"] == 9
    assert response.json["quoted_total"] == "124000.00"  # 1 week 70,000 + 2 days 24,000 + 30,000


def test_a_driver_is_priced_per_day_and_needs_no_licence(client, verified_renter, car_listing):
    car_listing.vehicle.with_driver = True
    car_listing.vehicle.driver_daily_rate = 3000
    db.session.commit()

    response = apply(client, verified_renter, car_listing, end_date=day(6), with_driver=True)

    assert response.status_code == 201
    assert response.json["quoted_total"] == "75000.00"  # 36,000 + 9,000 + 30,000
    assert response.json["licence_on_file"] is False and response.json["driver_age"] is None


@pytest.mark.parametrize(
    ("fields", "field"),
    [
        ({"licence_url": None}, "licence_url"),
        (
            {"licence_url": "https://res.cloudinary.com/x/trustbridge254/licences/999/a.jpg"},
            "licence_url",
        ),
        ({"licence_expires_on": None}, "licence_expires_on"),
        ({"licence_expires_on": day(5)}, "licence_expires_on"),
        ({"driver_birth_date": None}, "driver_birth_date"),
        ({"driver_birth_date": day(-365 * 20)}, "driver_birth_date"),
        ({"with_driver": True}, "with_driver"),
        ({"end_date": day(3)}, "end_date"),
        ({"end_date": day(3 + 91)}, "end_date"),
    ],
)
def test_a_bad_hire_request_names_the_field(
    client, verified_renter, car_listing, licence, fields, field
):
    response = hire(client, verified_renter, car_listing, licence, **fields)

    assert response.status_code == 422
    assert field in response.json["error"]["details"]


def test_the_driver_may_be_exactly_the_minimum_age_on_pickup_day(
    client, verified_renter, car_listing, licence
):
    born = TODAY + timedelta(days=3)
    birth = date(born.year - 23, born.month, born.day if born.day != 29 else 28)

    on_birthday = hire(
        client, verified_renter, car_listing, licence, driver_birth_date=birth.isoformat()
    )
    day_before = hire(
        client,
        verified_renter,
        car_listing,
        licence,
        start_date=day(10),
        end_date=day(12),
        driver_birth_date=(birth + timedelta(days=8)).isoformat(),
    )

    assert on_birthday.status_code == 201
    assert day_before.status_code == 422


def test_a_vehicle_without_self_drive_must_be_hired_with_a_driver(
    client, verified_renter, car_listing, licence
):
    car_listing.vehicle.self_drive = False
    car_listing.vehicle.with_driver = True
    car_listing.vehicle.driver_daily_rate = 3000
    db.session.commit()

    response = hire(client, verified_renter, car_listing, licence)

    assert response.status_code == 422
    assert "with_driver" in response.json["error"]["details"]


def test_a_policy_that_ends_before_the_hire_blocks_the_booking(
    client, verified_renter, car_listing, licence
):
    car_listing.vehicle.insurance_expires_on = TODAY + timedelta(days=5)
    db.session.commit()

    assert hire(client, verified_renter, car_listing, licence).status_code == 409


def test_booked_dates_cannot_be_requested_but_the_day_after_a_hire_ends_can(
    client, verified_renter, vehicle_owner, car_listing, licence
):
    hold_vehicle(car_listing, vehicle_owner, other_renter(), 3, 6, "AG-TEST-1")

    clash = hire(client, verified_renter, car_listing, licence, start_date=day(5), end_date=day(8))
    next_day = hire(
        client, verified_renter, car_listing, licence, start_date=day(6), end_date=day(8)
    )

    assert clash.status_code == 409
    assert next_day.status_code == 201


def test_an_unanswered_booking_expires_and_stops_blocking_a_new_one(
    client, verified_renter, renter2, car_listing, licence
):
    first = hire(client, verified_renter, car_listing, licence)
    row = db.session.get(RentalRequest, first.json["id"])
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.session.commit()

    listed = client.get("/api/me/rental-requests", headers=bearer(verified_renter))
    again = hire(client, verified_renter, car_listing, licence)

    assert listed.json["items"][0]["status"] == "expired"
    assert "request_expired" in [n.kind for n in notifications_for(verified_renter)]
    assert again.status_code == 201


def test_the_expiry_command_closes_lapsed_bookings(
    app, client, verified_renter, car_listing, licence
):
    first = hire(client, verified_renter, car_listing, licence)
    row = db.session.get(RentalRequest, first.json["id"])
    row.expires_at = datetime.now(UTC) - timedelta(hours=1)
    db.session.commit()

    result = app.test_cli_runner().invoke(args=["expire-requests"])

    assert "1 request(s) expired." in result.output
    assert db.session.get(RentalRequest, first.json["id"]).status == "expired"


def test_a_vehicle_booking_for_a_property_is_refused(client, verified_renter, property_listing):
    response = apply(client, verified_renter, property_listing, end_date=day(6))

    assert response.status_code == 422


@pytest.fixture()
def pending(client, verified_renter, property_listing):
    return apply_for_unit(client, verified_renter, property_listing).json["id"]


def test_the_owner_approves_and_the_renter_is_told(client, verified_renter, landlord, pending):
    response = decide(client, landlord, pending, "approve", note="Welcome")

    assert response.status_code == 200
    assert response.json["status"] == "approved" and response.json["decision_note"] == "Welcome"
    assert response.json["decided_at"] is not None
    assert notifications_for(verified_renter)[-1].kind == "request_approved"
    assert db.session.get(RentalRequest, pending).decided_by == landlord.id


def test_the_assigned_agent_can_decide(client, agent, property_listing, pending):
    property_listing.agent_id = agent.id
    db.session.commit()

    assert decide(client, agent, pending, "approve").status_code == 200


def test_another_landlord_cannot_decide(client, property_listing, pending):
    stranger = make_user(type(property_listing.owner), "Other Owner", "o2@test.com", "254711000077")

    assert decide(client, stranger, pending, "approve").status_code == 403
    assert decide(client, stranger, pending, "reject", reason="No thanks").status_code == 403


def test_a_renter_cannot_decide(client, verified_renter, pending):
    assert decide(client, verified_renter, pending, "approve").status_code == 403


def test_a_rejection_needs_a_reason_the_renter_sees(client, verified_renter, landlord, pending):
    missing = decide(client, landlord, pending, "reject")
    short = decide(client, landlord, pending, "reject", reason="no")
    done = decide(client, landlord, pending, "reject", reason="The unit was let to someone else.")

    assert missing.status_code == 422 and short.status_code == 422
    assert done.json["status"] == "rejected"
    assert "let to someone else" in notifications_for(verified_renter)[-1].body


def test_a_request_is_decided_only_once(client, landlord, pending):
    decide(client, landlord, pending, "approve")

    assert decide(client, landlord, pending, "approve").status_code == 409
    assert decide(client, landlord, pending, "reject", reason="Changed my mind").status_code == 409


def test_approval_fails_when_the_unit_was_let_in_the_meantime(
    client, landlord, property_listing, pending
):
    unit_of(property_listing).status = "occupied"
    db.session.commit()

    assert decide(client, landlord, pending, "approve").status_code == 409
    assert db.session.get(RentalRequest, pending).status == "pending"


def test_approval_fails_when_the_vehicle_was_booked_in_the_meantime(
    client, verified_renter, vehicle_owner, car_listing, licence
):
    request_id = hire(client, verified_renter, car_listing, licence).json["id"]
    hold_vehicle(car_listing, vehicle_owner, other_renter(), 4, 5, "AG-TEST-2")

    assert decide(client, vehicle_owner, request_id, "approve").status_code == 409


def test_an_expired_booking_cannot_be_approved(
    client, verified_renter, vehicle_owner, car_listing, licence
):
    request_id = hire(client, verified_renter, car_listing, licence).json["id"]
    db.session.get(RentalRequest, request_id).expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.session.commit()

    response = decide(client, vehicle_owner, request_id, "approve")

    assert response.status_code == 409
    assert "expired" in response.json["error"]["message"]


def test_the_renter_withdraws_and_the_owner_is_told(client, verified_renter, landlord, pending):
    response = client.post(
        f"/api/rental-requests/{pending}/withdraw", headers=bearer(verified_renter)
    )

    assert response.json["status"] == "withdrawn"
    assert notifications_for(landlord)[-1].kind == "request_withdrawn"
    assert decide(client, landlord, pending, "approve").status_code == 409


def test_only_the_renter_can_withdraw_and_only_while_pending(
    client, verified_renter, landlord, pending
):
    by_owner = client.post(f"/api/rental-requests/{pending}/withdraw", headers=bearer(landlord))
    decide(client, landlord, pending, "approve")
    late = client.post(f"/api/rental-requests/{pending}/withdraw", headers=bearer(verified_renter))

    assert by_owner.status_code == 403
    assert late.status_code == 409


def test_lists_show_each_side_only_its_own_requests(
    client, verified_renter, renter2, landlord, vehicle_owner, property_listing, car_listing
):
    renter2.kyc_status = "verified"
    db.session.commit()
    apply_for_unit(client, verified_renter, property_listing)
    apply_for_unit(client, renter2, property_listing, code="A5")

    mine = client.get("/api/me/rental-requests", headers=bearer(verified_renter))
    incoming = client.get("/api/owner/rental-requests", headers=bearer(landlord))
    elsewhere = client.get("/api/owner/rental-requests", headers=bearer(vehicle_owner))

    assert [r["renter"]["id"] for r in mine.json["items"]] == [verified_renter.id]
    assert incoming.json["total"] == 2
    assert elsewhere.json["total"] == 0


def test_the_list_filters_by_status_and_pages(client, verified_renter, landlord, property_listing):
    ids = [
        apply_for_unit(client, verified_renter, property_listing, code=code).json["id"]
        for code in ("A4", "A5")
    ]
    decide(client, landlord, ids[0], "reject", reason="Not a good match")

    pending = client.get("/api/owner/rental-requests?status=pending", headers=bearer(landlord))
    bad = client.get("/api/owner/rental-requests?status=nonsense", headers=bearer(landlord))

    assert [r["id"] for r in pending.json["items"]] == [ids[1]]
    assert pending.json["page"] == 1 and pending.json["pages"] == 1
    assert bad.status_code == 422


def test_the_agent_sees_requests_for_managed_properties(
    client, verified_renter, agent, property_listing, pending
):
    property_listing.agent_id = agent.id
    db.session.commit()

    response = client.get("/api/owner/rental-requests", headers=bearer(agent))

    assert response.json["total"] == 1


def test_a_request_is_visible_only_to_its_two_sides(
    client, verified_renter, renter2, landlord, vehicle_owner, pending
):
    allowed = [
        client.get(f"/api/rental-requests/{pending}", headers=bearer(u))
        for u in (verified_renter, landlord)
    ]
    stranger = client.get(f"/api/rental-requests/{pending}", headers=bearer(renter2))
    other_owner = client.get(f"/api/rental-requests/{pending}", headers=bearer(vehicle_owner))
    missing = client.get("/api/rental-requests/99999", headers=bearer(landlord))

    assert [r.status_code for r in allowed] == [200, 200]
    assert stranger.status_code == 403 and other_owner.status_code == 403
    assert missing.status_code == 404


def test_responses_never_carry_contact_details_or_the_licence_file(
    client, verified_renter, vehicle_owner, car_listing, licence
):
    request_id = hire(client, verified_renter, car_listing, licence).json["id"]

    text = client.get(f"/api/rental-requests/{request_id}", headers=bearer(vehicle_owner)).get_data(
        as_text=True
    )

    for secret in (verified_renter.phone, verified_renter.email, "licences/", "birth"):
        assert secret not in text


def test_requests_need_a_signed_in_user(client, property_listing):
    assert client.post("/api/rental-requests", json={}).status_code == 401
    assert client.get("/api/me/rental-requests").status_code == 401


# --- licence upload ------------------------------------------------------------------------


def test_the_licence_is_stored_privately_under_the_renters_folder(
    client, verified_renter, cloudinary_calls, licence
):
    options = cloudinary_calls["upload"][0]

    assert options["folder"] == f"trustbridge254/licences/{verified_renter.id}"
    assert options["type"] == "authenticated"
    assert f"/licences/{verified_renter.id}/" in licence


def test_only_people_who_can_rent_may_upload_a_licence(client, agent, admin, cloudinary_calls):
    for user in (agent, admin):
        response = client.post(
            "/api/uploads/licence",
            data={"file": (BytesIO(JPEG), "licence.jpg")},
            headers=bearer(user),
            content_type="multipart/form-data",
        )
        assert response.status_code == 403


def test_a_licence_must_be_a_real_image_or_pdf(client, verified_renter, cloudinary_calls):
    response = client.post(
        "/api/uploads/licence",
        data={"file": (BytesIO(b"GIF89a" + b"0" * 50), "licence.jpg")},
        headers=bearer(verified_renter),
        content_type="multipart/form-data",
    )

    assert response.status_code == 415


def test_an_owners_own_block_on_a_unit_or_vehicle_refuses_requests(
    client, verified_renter, property_listing, car_listing, licence
):
    forever = (nairobi_midnight(TODAY), None)
    window = (
        nairobi_midnight(TODAY + timedelta(days=4)),
        nairobi_midnight(TODAY + timedelta(days=5)),
    )
    db.session.add_all(
        [
            AvailabilityBlock(
                listing_id=property_listing.id,
                unit_id=unit_of(property_listing).id,
                kind="owner_block",
                period=forever,
            ),
            AvailabilityBlock(listing_id=car_listing.id, kind="maintenance", period=window),
        ]
    )
    db.session.commit()

    assert apply_for_unit(client, verified_renter, property_listing).status_code == 409
    assert apply_for_unit(client, verified_renter, property_listing, code="A5").status_code == 201
    assert hire(client, verified_renter, car_listing, licence).status_code == 409


def test_a_block_that_ended_does_not_stop_a_tenancy(client, verified_renter, property_listing):
    past = (nairobi_midnight(TODAY - timedelta(days=30)), nairobi_midnight(TODAY))
    db.session.add(
        AvailabilityBlock(
            listing_id=property_listing.id,
            unit_id=unit_of(property_listing).id,
            kind="owner_block",
            period=past,
        )
    )
    db.session.commit()

    assert apply_for_unit(client, verified_renter, property_listing).status_code == 201
