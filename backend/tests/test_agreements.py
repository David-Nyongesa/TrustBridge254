from datetime import UTC, datetime, timedelta
from io import BytesIO

import pytest
from pypdf import PdfReader
from sqlalchemy import select

from app.extensions import db
from app.models import Agreement, AuditLog, AvailabilityBlock, RentalRequest
from app.services.policies import POLICIES, refund_percent
from tests.conftest import bearer
from tests.rentals_helpers import (
    TODAY,
    apply_for_unit,
    day,
    decide,
    hire,
    hold_vehicle,
    notifications_for,
    other_renter,
    unit_of,
)


def draft(client, manager, request_id, **body):
    return client.post(
        f"/api/rental-requests/{request_id}/agreement", json=body, headers=bearer(manager)
    )


def sign(client, user, agreement_id, name=None):
    return client.post(
        f"/api/agreements/{agreement_id}/sign",
        json={"typed_name": name or user.full_name},
        headers=bearer(user),
    )


@pytest.fixture()
def approved_tenancy(client, verified_renter, landlord, property_listing):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    return request_id


@pytest.fixture()
def approved_hire(client, verified_renter, vehicle_owner, car_listing, licence):
    request_id = hire(client, verified_renter, car_listing, licence).json["id"]
    decide(client, vehicle_owner, request_id, "approve")
    return request_id


@pytest.fixture()
def tenancy(client, landlord, approved_tenancy):
    return draft(client, landlord, approved_tenancy).json


@pytest.fixture()
def signed_tenancy(client, landlord, verified_renter, tenancy, cloudinary_calls):
    sign(client, landlord, tenancy["id"])
    return sign(client, verified_renter, tenancy["id"]).json


# --- cancellation policies -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("policy", "hours", "percent"),
    [
        ("flexible", 72, 100),
        ("flexible", 48, 100),
        ("flexible", 47, 50),
        ("moderate", 200, 100),
        ("moderate", 100, 50),
        ("moderate", 10, 0),
        ("strict", 400, 50),
        ("strict", 100, 0),
    ],
)
def test_refund_percent_follows_the_policy(policy, hours, percent):
    assert policy in POLICIES
    assert refund_percent(policy, hours) == percent


# --- drafting ------------------------------------------------------------------------------


def test_a_tenancy_agreement_is_drafted_and_the_unit_is_held(
    client, verified_renter, property_listing, approved_tenancy, landlord
):
    response = draft(client, landlord, approved_tenancy)

    assert response.status_code == 201
    body = response.json
    assert body["number"] == f"TB-{datetime.now(UTC).year}-{body['id']:05d}"
    assert body["status"] == "awaiting_signature" and body["kind"] == "tenancy"
    assert body["rate"] == "45000.00" and body["deposit"] == "45000.00"
    assert body["billing_cycle"] == "monthly" and body["due_day"] == min(
        (TODAY + timedelta(days=3)).day, 28
    )
    assert body["cancellation_policy"] == "moderate" and body["notice_days"] == 30
    assert body["terms"]["title"].startswith("Residential")
    assert body["can_sign"] is True and body["my_side"] == "owner"
    sign_by = datetime.fromisoformat(body["sign_by"])
    assert timedelta(hours=71, minutes=59) < sign_by - datetime.now(UTC) <= timedelta(hours=72)

    assert unit_of(property_listing).status == "reserved"
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == body["id"])
    )
    assert block.kind == "tenancy" and block.unit_id == unit_of(property_listing).id
    assert block.period.upper is None
    assert notifications_for(verified_renter)[-1].kind == "agreement_ready"


def test_the_owner_can_set_the_terms(client, landlord, approved_tenancy):
    response = draft(
        client,
        landlord,
        approved_tenancy,
        due_day=1,
        grace_days=3,
        late_fee=500,
        notice_days=60,
        cancellation_policy="strict",
    )

    body = response.json
    assert (body["due_day"], body["grace_days"], body["late_fee"], body["notice_days"]) == (
        1,
        3,
        "500.00",
        60,
    )
    assert body["policy_text"] == POLICIES["strict"]["text"]
    clauses = [c for s in body["terms"]["sections"] for c in s["clauses"]]
    assert any("60 days' notice" in c for c in clauses)
    assert any("late fee of KES 500" in c for c in clauses)


@pytest.mark.parametrize(
    "fields",
    [{"due_day": 29}, {"notice_days": 3}, {"grace_days": 99}, {"cancellation_policy": "lax"}],
)
def test_drafting_rejects_out_of_range_terms(client, landlord, approved_tenancy, fields):
    assert draft(client, landlord, approved_tenancy, **fields).status_code == 422


def test_a_hire_agreement_holds_the_vehicle(
    client, verified_renter, vehicle_owner, car_listing, approved_hire
):
    response = draft(client, vehicle_owner, approved_hire)

    body = response.json
    assert response.status_code == 201 and body["kind"] == "vehicle_hire"
    assert body["billing_cycle"] == "daily" and body["rate"] == "12000.00"
    assert body["due_day"] is None and body["end_date"] == day(6)
    assert body["cancellation_policy"] == "flexible"
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == body["id"])
    )
    assert block.kind == "booking" and block.unit_id is None
    figures = dict(map(tuple, body["terms"]["figures"]))
    assert figures["Driver"] == "Self-drive"


def test_a_weekly_cycle_needs_a_weekly_rate(client, vehicle_owner, car_listing, approved_hire):
    refused = draft(client, vehicle_owner, approved_hire, billing_cycle="weekly")
    car_listing.vehicle.weekly_rate = 70000
    db.session.commit()
    accepted = draft(client, vehicle_owner, approved_hire, billing_cycle="weekly")

    assert refused.status_code == 422 and "billing_cycle" in refused.json["error"]["details"]
    assert accepted.json["rate"] == "70000.00" and accepted.json["billing_cycle"] == "weekly"


def test_only_an_approved_request_can_be_drafted_once(
    client, verified_renter, landlord, property_listing, approved_tenancy
):
    pending = apply_for_unit(client, verified_renter, property_listing, code="A5").json["id"]

    early = draft(client, landlord, pending)
    first = draft(client, landlord, approved_tenancy)
    again = draft(client, landlord, approved_tenancy)

    assert early.status_code == 409 and first.status_code == 201 and again.status_code == 409


def test_only_the_owner_or_assigned_agent_can_draft(
    client, verified_renter, agent, property_listing, approved_tenancy
):
    stranger = other_renter()
    stranger_owner = type(property_listing.owner)
    from tests.conftest import make_user

    other_landlord = make_user(stranger_owner, "Other Owner", "o2@test.com", "254711000077")

    assert draft(client, verified_renter, approved_tenancy).status_code == 403
    assert draft(client, stranger, approved_tenancy).status_code == 403
    assert draft(client, other_landlord, approved_tenancy).status_code == 403
    assert draft(client, agent, approved_tenancy).status_code == 403  # not assigned
    property_listing.agent_id = agent.id
    db.session.commit()
    assert draft(client, agent, approved_tenancy).status_code == 201


def test_dates_taken_after_approval_stop_the_draft_and_leave_nothing_behind(
    client, verified_renter, vehicle_owner, car_listing, approved_hire
):
    hold_vehicle(car_listing, vehicle_owner, other_renter(), 4, 5, "AG-CLASH-1")

    response = draft(client, vehicle_owner, approved_hire)

    assert response.status_code == 409
    assert db.session.scalar(select(Agreement).where(Agreement.number != "AG-CLASH-1")) is None
    assert db.session.get(RentalRequest, approved_hire).status == "approved"


def test_a_held_vehicle_cannot_be_requested_or_approved_for_those_dates(
    client, verified_renter, vehicle_owner, car_listing, licence, approved_hire
):
    other = other_renter()
    other.kyc_status = "verified"
    db.session.commit()
    second = hire(
        client, other, car_listing, licence.replace(f"/{verified_renter.id}/", f"/{other.id}/")
    )
    draft(client, vehicle_owner, approved_hire)

    clash = hire(
        client,
        other,
        car_listing,
        licence.replace(f"/{verified_renter.id}/", f"/{other.id}/"),
        start_date=day(4),
        end_date=day(5),
    )

    assert second.status_code == 201  # requested before the hold existed
    assert clash.status_code == 409
    assert decide(client, vehicle_owner, second.json["id"], "approve").status_code == 409


def test_the_wording_is_frozen_when_the_agreement_is_drafted(
    client, landlord, property_listing, tenancy
):
    unit_of(property_listing).monthly_rent = 99000
    db.session.commit()

    body = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(landlord)).json

    assert body["rate"] == "45000.00"
    assert ["Monthly rent", "KES 45,000"] in body["terms"]["figures"]


def test_a_request_points_to_its_agreement(client, verified_renter, approved_tenancy, tenancy):
    body = client.get(f"/api/rental-requests/{approved_tenancy}", headers=bearer(verified_renter))

    assert body.json["agreement_id"] == tenancy["id"]


# --- reading -------------------------------------------------------------------------------


def test_each_side_sees_the_other_sides_contact_details_and_nobody_else_sees_the_agreement(
    client, verified_renter, landlord, agent, vehicle_owner, property_listing, tenancy
):
    renter_view = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(verified_renter))
    owner_view = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(landlord))
    stranger = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(vehicle_owner))
    unassigned_agent = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(agent))

    assert renter_view.json["counterpart"]["phone"] == landlord.phone
    assert owner_view.json["counterpart"]["email"] == verified_renter.email
    assert renter_view.json["my_side"] == "renter" and owner_view.json["my_side"] == "owner"
    assert stranger.status_code == 403 and unassigned_agent.status_code == 403
    assert client.get("/api/agreements/99999", headers=bearer(landlord)).status_code == 404


def test_the_assigned_agent_manages_but_cannot_sign(client, agent, property_listing, tenancy):
    property_listing.agent_id = agent.id
    db.session.commit()

    view = client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(agent))

    assert view.status_code == 200 and view.json["my_side"] == "manager"
    assert view.json["can_sign"] is False
    assert sign(client, agent, tenancy["id"]).status_code == 403


def test_lists_show_the_renters_and_the_owners_agreements(
    client, verified_renter, landlord, vehicle_owner, tenancy
):
    mine = client.get("/api/me/agreements", headers=bearer(verified_renter))
    theirs = client.get("/api/owner/agreements", headers=bearer(landlord))
    none = client.get("/api/owner/agreements?status=active", headers=bearer(landlord))
    elsewhere = client.get("/api/owner/agreements", headers=bearer(vehicle_owner))

    assert [a["id"] for a in mine.json["items"]] == [tenancy["id"]]
    assert theirs.json["total"] == 1 and none.json["total"] == 0 and elsewhere.json["total"] == 0


# --- signing -------------------------------------------------------------------------------


def test_both_sides_sign_and_the_agreement_moves_to_payment(
    client, verified_renter, landlord, cloudinary_calls, tenancy
):
    first = sign(client, verified_renter, tenancy["id"], name="  otieno   OUMA ")
    assert first.json["status"] == "awaiting_signature" and first.json["can_sign"] is False
    assert first.json["fully_signed"] is False
    assert notifications_for(landlord)[-1].kind == "agreement_signature"

    second = sign(client, landlord, tenancy["id"])

    body = second.json
    assert body["status"] == "awaiting_payment" and body["fully_signed"] is True
    assert body["renter"]["signed_name"] == "otieno   OUMA"
    assert body["owner"]["signed_at"] and body["renter"]["signed_at"]
    assert notifications_for(verified_renter)[-1].kind == "agreement_signed"
    assert cloudinary_calls["upload"][-1]["folder"] == f"trustbridge254/agreements/{tenancy['id']}"
    assert db.session.get(Agreement, tenancy["id"]).pdf_url.startswith("https://")


def test_each_signature_is_recorded_with_the_time_and_network_address(
    client, verified_renter, landlord, tenancy
):
    sign(client, verified_renter, tenancy["id"])
    sign(client, landlord, tenancy["id"])

    rows = db.session.scalars(
        select(AuditLog).where(AuditLog.entity == "agreement").order_by(AuditLog.id)
    ).all()

    assert [r.action for r in rows] == ["agreement.sign.renter", "agreement.sign.owner"]
    assert [r.actor_id for r in rows] == [verified_renter.id, landlord.id]
    assert all(r.ip_address and r.after["signed_at"] for r in rows)


def test_the_typed_name_must_match_the_account(client, verified_renter, tenancy):
    response = sign(client, verified_renter, tenancy["id"], name="Someone Else")

    assert response.status_code == 422 and "typed_name" in response.json["error"]["details"]
    assert db.session.get(Agreement, tenancy["id"]).renter_signed_at is None


def test_an_agreement_is_signed_once_by_each_side_and_only_by_its_parties(
    client, verified_renter, vehicle_owner, tenancy
):
    sign(client, verified_renter, tenancy["id"])

    assert sign(client, verified_renter, tenancy["id"]).status_code == 409
    assert sign(client, vehicle_owner, tenancy["id"]).status_code == 403
    assert (
        client.post(
            f"/api/agreements/{tenancy['id']}/sign", json={}, headers=bearer(verified_renter)
        ).status_code
        == 422
    )


def test_a_signed_agreement_cannot_be_signed_again(client, landlord, signed_tenancy):
    assert sign(client, landlord, signed_tenancy["id"]).status_code == 409


def test_signing_still_works_when_uploads_are_not_configured(
    app, client, verified_renter, landlord, tenancy
):
    app.config["CLOUDINARY_URL"] = ""
    sign(client, verified_renter, tenancy["id"])

    body = sign(client, landlord, tenancy["id"]).json

    assert body["status"] == "awaiting_payment"
    assert db.session.get(Agreement, tenancy["id"]).pdf_url is None


def test_signing_survives_a_failing_archive(
    client, verified_renter, landlord, tenancy, monkeypatch
):
    def broken(*args, **kwargs):
        raise ConnectionError("Cloudinary is down")

    monkeypatch.setattr("app.services.storage.upload", broken)
    sign(client, verified_renter, tenancy["id"])

    body = sign(client, landlord, tenancy["id"]).json

    assert body["status"] == "awaiting_payment"
    assert db.session.get(Agreement, tenancy["id"]).pdf_url is None


# --- PDF -----------------------------------------------------------------------------------


def pdf_text(response):
    return "\n".join(page.extract_text() for page in PdfReader(BytesIO(response.data)).pages)


def test_the_pdf_shows_the_wording_and_who_has_signed(client, verified_renter, landlord, tenancy):
    sign(client, verified_renter, tenancy["id"])

    response = client.get(f"/api/agreements/{tenancy['id']}/pdf", headers=bearer(landlord))
    text = pdf_text(response)

    assert response.status_code == 200 and response.mimetype == "application/pdf"
    assert tenancy["number"] in response.headers["Content-Disposition"]
    assert tenancy["number"] in text and "Wanjiku Mwangi" in text
    assert "Tenant: Otieno Ouma, signed" in text
    assert "Landlord: not yet signed" in text
    assert "KES 45,000" in text


def test_the_pdf_is_private_to_the_parties(client, vehicle_owner, tenancy):
    assert (
        client.get(
            f"/api/agreements/{tenancy['id']}/pdf", headers=bearer(vehicle_owner)
        ).status_code
        == 403
    )
    assert client.get(f"/api/agreements/{tenancy['id']}/pdf").status_code == 401


# --- expiry --------------------------------------------------------------------------------


def backdate(agreement_id, hours):
    agreement = db.session.get(Agreement, agreement_id)
    agreement.created_at = datetime.now(UTC) - timedelta(hours=hours)
    db.session.commit()


def test_an_unsigned_agreement_lapses_after_72_hours_and_frees_the_unit(
    client, verified_renter, landlord, property_listing, approved_tenancy, tenancy
):
    backdate(tenancy["id"], 73)

    listed = client.get("/api/me/agreements", headers=bearer(verified_renter))

    assert listed.json["items"][0]["status"] == "expired"
    assert unit_of(property_listing).status == "vacant"
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == tenancy["id"])
    )
    assert block.is_active is False
    assert db.session.get(RentalRequest, approved_tenancy).status == "expired"
    assert "agreement_expired" in [n.kind for n in notifications_for(landlord)]
    assert sign(client, verified_renter, tenancy["id"]).status_code == 409
    assert apply_for_unit(client, verified_renter, property_listing).status_code == 201


def test_an_agreement_inside_72_hours_is_left_alone(client, verified_renter, tenancy):
    backdate(tenancy["id"], 71)

    listed = client.get("/api/me/agreements", headers=bearer(verified_renter))

    assert listed.json["items"][0]["status"] == "awaiting_signature"


def test_a_half_signed_agreement_still_lapses(client, verified_renter, landlord, tenancy):
    sign(client, verified_renter, tenancy["id"])
    backdate(tenancy["id"], 80)

    assert (
        client.get(f"/api/agreements/{tenancy['id']}", headers=bearer(landlord)).json["status"]
        == "expired"
    )


def test_a_fully_signed_agreement_never_lapses(client, landlord, signed_tenancy):
    backdate(signed_tenancy["id"], 500)

    assert (
        client.get(f"/api/agreements/{signed_tenancy['id']}", headers=bearer(landlord)).json[
            "status"
        ]
        == "awaiting_payment"
    )


def test_the_expiry_command_lapses_agreements(app, client, tenancy):
    backdate(tenancy["id"], 100)

    result = app.test_cli_runner().invoke(args=["expire-stale"])

    assert "1 agreement(s) expired." in result.output
    assert db.session.get(Agreement, tenancy["id"]).status == "expired"


# --- quote ---------------------------------------------------------------------------------


def test_a_property_quote_lists_the_move_in_costs(client, property_listing):
    unit = unit_of(property_listing)
    unit.service_charge = 3000
    db.session.commit()

    response = client.get(f"/api/listings/{property_listing.id}/quote?unit_id={unit.id}")

    body = response.json
    assert response.status_code == 200 and body["available"] is True
    assert [line["label"] for line in body["lines"]] == ["First month's rent", "Service charge"]
    assert body["deposit"] == "45000.00" and body["total"] == "93000.00"


def test_a_vehicle_quote_uses_weeks_days_and_driver(client, car_listing):
    car_listing.vehicle.weekly_rate = 70000
    car_listing.vehicle.with_driver = True
    car_listing.vehicle.driver_daily_rate = 3000
    db.session.commit()

    plain = client.get(
        f"/api/listings/{car_listing.id}/quote?start_date={day(3)}&end_date={day(12)}"
    )
    driver = client.get(
        f"/api/listings/{car_listing.id}/quote?start_date={day(3)}&end_date={day(6)}&with_driver=true"
    )

    assert plain.json["days"] == 9 and plain.json["total"] == "124000.00"
    assert [line["label"] for line in plain.json["lines"]] == ["1 week", "2 days"]
    assert driver.json["total"] == "75000.00"
    assert driver.json["lines"][-1]["label"] == "Driver, 3 days"


def test_the_quote_says_when_the_dates_are_taken(
    client, vehicle_owner, car_listing, property_listing
):
    hold_vehicle(car_listing, vehicle_owner, other_renter(), 4, 5, "AG-QUOTE-1")
    unit_of(property_listing, "A5").status = "occupied"
    db.session.commit()

    taken = client.get(
        f"/api/listings/{car_listing.id}/quote?start_date={day(3)}&end_date={day(6)}"
    )
    free = client.get(f"/api/listings/{car_listing.id}/quote?start_date={day(5)}&end_date={day(7)}")
    unit = client.get(
        f"/api/listings/{property_listing.id}/quote?unit_id={unit_of(property_listing, 'A5').id}"
    )

    assert taken.json["available"] is False and free.json["available"] is True
    assert unit.json["available"] is False


@pytest.mark.parametrize(
    ("path", "status"),
    [
        ("quote", 422),  # no unit chosen (property)
        ("quote?unit_id=999999", 422),
    ],
)
def test_a_property_quote_needs_one_of_its_units(client, property_listing, path, status):
    assert client.get(f"/api/listings/{property_listing.id}/{path}").status_code == status


@pytest.mark.parametrize(
    "query",
    [
        "",
        f"start_date={day(3)}",
        f"start_date={day(6)}&end_date={day(3)}",
        f"start_date={day(3)}&end_date={day(200)}",
        f"start_date={day(3)}&end_date={day(5)}&with_driver=true",
    ],
)
def test_a_vehicle_quote_needs_sensible_dates(client, car_listing, query):
    assert client.get(f"/api/listings/{car_listing.id}/quote?{query}").status_code == 422


def test_a_quote_for_a_hidden_listing_is_not_found(client, car_listing):
    car_listing.status = "paused"
    db.session.commit()

    assert (
        client.get(
            f"/api/listings/{car_listing.id}/quote?start_date={day(3)}&end_date={day(5)}"
        ).status_code
        == 404
    )
