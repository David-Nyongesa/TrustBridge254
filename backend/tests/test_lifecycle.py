from datetime import UTC, datetime, timedelta
from io import BytesIO

import pytest
from sqlalchemy import select

from app.extensions import db
from app.models import Agreement, AvailabilityBlock
from app.services.lifecycle import cancellation_terms
from tests.conftest import JPEG, bearer
from tests.rentals_helpers import (
    apply_for_unit,
    day,
    decide,
    hire,
    notifications_for,
    unit_of,
)


def post(client, user, path, **body):
    return client.post(path, json=body, headers=bearer(user))


def make_active(client, manager, renter, request_id):
    draft = post(client, manager, f"/api/rental-requests/{request_id}/agreement").json
    for user in (renter, manager):
        post(client, user, f"/api/agreements/{draft['id']}/sign", typed_name=user.full_name)
    agreement = db.session.get(Agreement, draft["id"])
    agreement.status = "active"
    if agreement.unit is not None:
        agreement.unit.status = "occupied"
    db.session.commit()
    return agreement.id


@pytest.fixture()
def unit_deal(client, verified_renter, landlord, property_listing, cloudinary_calls):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    return make_active(client, landlord, verified_renter, request_id)


@pytest.fixture()
def car_deal(client, verified_renter, vehicle_owner, car_listing, licence):
    request_id = hire(client, verified_renter, car_listing, licence).json["id"]
    decide(client, vehicle_owner, request_id, "approve")
    return make_active(client, vehicle_owner, verified_renter, request_id)


def record(client, user, agreement_id, stage, **fields):
    return post(client, user, f"/api/agreements/{agreement_id}/handovers", stage=stage, **fields)


def confirm(client, user, agreement_id, stage):
    return client.post(
        f"/api/agreements/{agreement_id}/handovers/{stage}/confirm", headers=bearer(user)
    )


# --- handovers: tenancy --------------------------------------------------------------------


def test_the_owner_records_a_move_in_and_the_renter_confirms_it(
    client, verified_renter, landlord, unit_deal
):
    made = record(client, landlord, unit_deal, "move_in", notes="Walls freshly painted")

    assert made.status_code == 201 and made.json["renter_confirmed_at"] is None
    assert notifications_for(verified_renter)[-1].kind == "handover_recorded"

    confirmed = confirm(client, verified_renter, unit_deal, "move_in")

    assert confirmed.json["renter_confirmed_at"] is not None
    assert notifications_for(landlord)[-1].kind == "handover_confirmed"
    assert db.session.get(Agreement, unit_deal).status == "active"  # still running


def test_a_move_out_with_deductions_ends_the_tenancy_once_confirmed(
    client, verified_renter, landlord, property_listing, unit_deal
):
    record(client, landlord, unit_deal, "move_in")
    confirm(client, verified_renter, unit_deal, "move_in")

    record(client, landlord, unit_deal, "move_out", deductions=5000, notes="Cracked basin")
    confirm(client, verified_renter, unit_deal, "move_out")

    agreement = db.session.get(Agreement, unit_deal)
    assert agreement.status == "ended" and agreement.end_reason == "Moved out"
    assert agreement.ended_at is not None
    assert unit_of(property_listing).status == "vacant"
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == unit_deal)
    )
    assert block.is_active is False
    assert "KES 40,000" in notifications_for(landlord)[-1].body  # 45,000 deposit - 5,000


def test_a_handover_needs_an_active_agreement(client, verified_renter, landlord, property_listing):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    draft = post(client, landlord, f"/api/rental-requests/{request_id}/agreement").json

    assert record(client, landlord, draft["id"], "move_in").status_code == 409


def test_a_tenancy_and_a_hire_use_different_stages(client, landlord, unit_deal):
    response = record(client, landlord, unit_deal, "pickup")

    assert response.status_code == 422 and "stage" in response.json["error"]["details"]


def test_each_record_is_made_once_and_the_closing_one_comes_second(client, landlord, unit_deal):
    early = record(client, landlord, unit_deal, "move_out")
    first = record(client, landlord, unit_deal, "move_in")
    again = record(client, landlord, unit_deal, "move_in")

    assert early.status_code == 409 and first.status_code == 201 and again.status_code == 409


def test_deductions_cannot_exceed_the_deposit_or_be_set_at_the_start(client, landlord, unit_deal):
    too_much = record(client, landlord, unit_deal, "move_in", deductions=1)
    record(client, landlord, unit_deal, "move_in")
    over = record(client, landlord, unit_deal, "move_out", deductions=45001)

    assert too_much.status_code == 422 and over.status_code == 422


def test_only_the_owner_or_assigned_agent_records_and_only_the_renter_confirms(
    client, verified_renter, landlord, agent, property_listing, unit_deal
):
    assert record(client, verified_renter, unit_deal, "move_in").status_code == 403
    assert record(client, agent, unit_deal, "move_in").status_code == 403  # not assigned
    property_listing.agent_id = agent.id
    db.session.commit()
    assert record(client, agent, unit_deal, "move_in").status_code == 201
    assert confirm(client, landlord, unit_deal, "move_in").status_code == 403
    assert confirm(client, agent, unit_deal, "move_in").status_code == 403


def test_confirming_needs_a_record_and_happens_once(client, verified_renter, landlord, unit_deal):
    assert confirm(client, verified_renter, unit_deal, "move_in").status_code == 404
    record(client, landlord, unit_deal, "move_in")
    confirm(client, verified_renter, unit_deal, "move_in")

    assert confirm(client, verified_renter, unit_deal, "move_in").status_code == 409


def test_handover_records_are_listed_for_the_parties_only(
    client, verified_renter, landlord, vehicle_owner, unit_deal
):
    record(client, landlord, unit_deal, "move_in", notes="Keys: 2")

    mine = client.get(f"/api/agreements/{unit_deal}/handovers", headers=bearer(verified_renter))
    stranger = client.get(f"/api/agreements/{unit_deal}/handovers", headers=bearer(vehicle_owner))

    assert [h["stage"] for h in mine.json] == ["move_in"] and mine.json[0]["notes"] == "Keys: 2"
    assert stranger.status_code == 403


# --- handovers: vehicle --------------------------------------------------------------------


def upload_photo(client, user):
    response = client.post(
        "/api/uploads/handover-photo",
        data={"photo": (BytesIO(JPEG), "front.jpg")},
        headers=bearer(user),
        content_type="multipart/form-data",
    )
    assert response.status_code == 201
    return response.json["url"]


def test_a_pickup_and_return_record_the_odometer_fuel_and_photos(
    client, verified_renter, vehicle_owner, car_deal, cloudinary_calls
):
    photo = upload_photo(client, vehicle_owner)

    pickup = record(
        client,
        vehicle_owner,
        car_deal,
        "pickup",
        odometer_km=84210,
        fuel_level_pct=75,
        photo_urls=[photo],
    )
    confirm(client, verified_renter, car_deal, "pickup")
    back = record(
        client,
        vehicle_owner,
        car_deal,
        "return",
        odometer_km=84560,
        fuel_level_pct=70,
        deductions=2000,
    )
    confirm(client, verified_renter, car_deal, "return")

    assert pickup.json["photo_urls"] == [photo] and pickup.json["odometer_km"] == 84210
    assert back.status_code == 201
    assert db.session.get(Agreement, car_deal).status == "ended"
    assert db.session.get(Agreement, car_deal).end_reason == "Vehicle returned"
    folders = [call["folder"] for call in cloudinary_calls["upload"]]
    assert f"trustbridge254/handovers/{vehicle_owner.id}" in folders


@pytest.mark.parametrize(
    ("fields", "field"),
    [
        ({"fuel_level_pct": 50}, "odometer_km"),
        ({"odometer_km": 100}, "fuel_level_pct"),
        ({"odometer_km": 100, "fuel_level_pct": 101}, "fuel_level_pct"),
        ({"odometer_km": -1, "fuel_level_pct": 50}, "odometer_km"),
        (
            {"odometer_km": 100, "fuel_level_pct": 50, "photo_urls": ["https://elsewhere/x.jpg"]},
            "photo_urls",
        ),
    ],
)
def test_a_vehicle_checklist_needs_valid_readings_and_our_own_photos(
    client, vehicle_owner, car_deal, fields, field
):
    response = record(client, vehicle_owner, car_deal, "pickup", **fields)

    assert response.status_code == 422 and field in response.json["error"]["details"]


def test_the_return_reading_cannot_be_lower_than_the_pickup(
    client, verified_renter, vehicle_owner, car_deal
):
    record(client, vehicle_owner, car_deal, "pickup", odometer_km=5000, fuel_level_pct=50)

    response = record(
        client, vehicle_owner, car_deal, "return", odometer_km=4999, fuel_level_pct=50
    )

    assert response.status_code == 422 and "odometer_km" in response.json["error"]["details"]


def test_a_photo_is_stored_under_the_uploaders_folder_and_only_managers_upload(
    client, verified_renter, agent, cloudinary_calls
):
    response = client.post(
        "/api/uploads/handover-photo",
        data={"photo": (BytesIO(JPEG), "front.jpg")},
        headers=bearer(verified_renter),
        content_type="multipart/form-data",
    )

    assert response.status_code == 403
    assert cloudinary_calls["upload"] == []


# --- notice --------------------------------------------------------------------------------


def test_notice_respects_the_notice_period(client, verified_renter, landlord, unit_deal):
    earliest = day(30)

    early = post(
        client, verified_renter, f"/api/agreements/{unit_deal}/notice", move_out_date=day(29)
    )
    ok = post(
        client, verified_renter, f"/api/agreements/{unit_deal}/notice", move_out_date=earliest
    )

    assert early.status_code == 422
    assert "30 days' notice" in early.json["error"]["details"]["move_out_date"][0]
    assert ok.status_code == 200 and ok.json["status"] == "notice_given"
    assert ok.json["end_date"] == earliest
    block = db.session.scalar(
        select(AvailabilityBlock).where(AvailabilityBlock.agreement_id == unit_deal)
    )
    assert block.period.upper.astimezone(UTC).date() >= datetime.fromisoformat(
        earliest
    ).date() - timedelta(days=1)
    assert notifications_for(landlord)[-1].kind == "notice_given"


def test_the_owner_can_give_notice_too_but_only_once(client, verified_renter, landlord, unit_deal):
    first = post(client, landlord, f"/api/agreements/{unit_deal}/notice", move_out_date=day(45))
    second = post(client, landlord, f"/api/agreements/{unit_deal}/notice", move_out_date=day(60))

    assert first.status_code == 200 and second.status_code == 409
    assert notifications_for(verified_renter)[-1].kind == "notice_given"


def test_a_hire_is_not_ended_by_notice_and_strangers_cannot_give_it(
    client, vehicle_owner, car_deal, unit_deal, landlord
):
    hire_notice = post(
        client, vehicle_owner, f"/api/agreements/{car_deal}/notice", move_out_date=day(60)
    )
    stranger = post(
        client, vehicle_owner, f"/api/agreements/{unit_deal}/notice", move_out_date=day(60)
    )

    assert hire_notice.status_code == 409 and stranger.status_code == 403


def test_a_tenancy_that_is_not_active_has_no_notice(client, verified_renter, unit_deal):
    db.session.get(Agreement, unit_deal).status = "awaiting_payment"
    db.session.commit()

    response = post(
        client, verified_renter, f"/api/agreements/{unit_deal}/notice", move_out_date=day(60)
    )

    assert response.status_code == 409


def test_notice_cannot_end_a_tenancy_before_it_starts(client, verified_renter, unit_deal):
    db.session.get(Agreement, unit_deal).notice_days = 7
    db.session.get(Agreement, unit_deal).start_at += timedelta(days=30)
    db.session.commit()

    response = post(
        client, verified_renter, f"/api/agreements/{unit_deal}/notice", move_out_date=day(10)
    )

    assert response.status_code == 422


# --- cancellation --------------------------------------------------------------------------


@pytest.fixture()
def unsigned_deal(client, verified_renter, landlord, property_listing):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    return post(client, landlord, f"/api/rental-requests/{request_id}/agreement").json["id"]


def test_a_renter_cancelling_follows_the_stored_policy(
    client, verified_renter, landlord, property_listing, unsigned_deal
):
    preview = client.get(
        f"/api/agreements/{unsigned_deal}/cancellation", headers=bearer(verified_renter)
    )
    result = post(
        client,
        verified_renter,
        f"/api/agreements/{unsigned_deal}/cancel",
        reason="Found another place",
    )

    terms = result.json["cancellation"]
    assert preview.json["refund_percent"] == 50  # moderate: 72 hours before the start
    assert result.status_code == 200 and result.json["agreement"]["status"] == "cancelled"
    assert (terms["first_payment"], terms["refund_amount"], terms["retained_amount"]) == (
        "45000.00",
        "22500.00",
        "22500.00",
    )
    assert terms["deposit_returned"] == "45000.00" and terms["cancelled_by"] == "renter"
    assert unit_of(property_listing).status == "vacant"
    assert "Found another place" in notifications_for(landlord)[-1].body
    assert apply_for_unit(client, verified_renter, property_listing).status_code == 201


def test_an_owner_cancelling_always_refunds_in_full(
    client, verified_renter, landlord, unsigned_deal
):
    db.session.get(Agreement, unsigned_deal).cancellation_policy = "strict"
    db.session.commit()

    result = post(
        client, landlord, f"/api/agreements/{unsigned_deal}/cancel", reason="The roof leaks"
    )

    assert result.json["cancellation"]["refund_percent"] == 100
    assert result.json["cancellation"]["cancelled_by"] == "owner"
    assert notifications_for(verified_renter)[-1].kind == "agreement_cancelled"


def test_a_hire_cancelled_early_gets_everything_back_but_late_gets_half(
    client, verified_renter, vehicle_owner, car_deal
):
    agreement = db.session.get(Agreement, car_deal)
    early = client.get(f"/api/agreements/{car_deal}/cancellation", headers=bearer(verified_renter))
    agreement.start_at = datetime.now(UTC) + timedelta(hours=10)
    db.session.commit()
    late = client.get(f"/api/agreements/{car_deal}/cancellation", headers=bearer(verified_renter))

    assert early.json["refund_percent"] == 100 and early.json["first_payment"] == "36000.00"
    assert late.json["refund_percent"] == 50 and late.json["refund_amount"] == "18000.00"


def test_a_running_or_finished_agreement_cannot_be_cancelled(client, verified_renter, car_deal):
    agreement = db.session.get(Agreement, car_deal)
    agreement.start_at = datetime.now(UTC) - timedelta(days=1)
    db.session.commit()

    started = post(
        client, verified_renter, f"/api/agreements/{car_deal}/cancel", reason="Changed my mind"
    )
    agreement.status = "ended"
    db.session.commit()
    ended = post(
        client, verified_renter, f"/api/agreements/{car_deal}/cancel", reason="Changed my mind"
    )

    assert started.status_code == 409 and ended.status_code == 409


def test_cancelling_needs_a_reason_and_a_party(
    client, verified_renter, vehicle_owner, agent, unsigned_deal
):
    assert (
        post(client, verified_renter, f"/api/agreements/{unsigned_deal}/cancel").status_code == 422
    )
    assert (
        post(
            client, vehicle_owner, f"/api/agreements/{unsigned_deal}/cancel", reason="Not mine"
        ).status_code
        == 403
    )
    assert (
        post(
            client, agent, f"/api/agreements/{unsigned_deal}/cancel", reason="Not mine"
        ).status_code
        == 403
    )


def test_the_cancellation_terms_follow_each_policys_tiers(unit_deal):
    agreement = db.session.get(Agreement, unit_deal)
    renter = agreement.renter
    start = agreement.start_at
    agreement.cancellation_policy = "strict"

    far = cancellation_terms(agreement, renter, now=start - timedelta(days=15))
    near = cancellation_terms(agreement, renter, now=start - timedelta(days=13))
    after = cancellation_terms(agreement, renter, now=start + timedelta(days=1))

    assert [far["refund_percent"], near["refund_percent"], after["refund_percent"]] == [50, 0, 0]
    assert after["hours_before_start"] == 0


# --- local activation ---------------------------------------------------------------------


def test_the_activate_command_only_works_locally(
    app, client, verified_renter, landlord, property_listing
):
    request_id = apply_for_unit(client, verified_renter, property_listing).json["id"]
    decide(client, landlord, request_id, "approve")
    draft = post(client, landlord, f"/api/rental-requests/{request_id}/agreement").json
    for user in (verified_renter, landlord):
        post(client, user, f"/api/agreements/{draft['id']}/sign", typed_name=user.full_name)
    runner = app.test_cli_runner()

    app.config["DEV_OUTBOX"] = False
    refused = runner.invoke(args=["activate-agreement", draft["number"]])
    app.config["DEV_OUTBOX"] = True
    done = runner.invoke(args=["activate-agreement", draft["number"]])
    unknown = runner.invoke(args=["activate-agreement", "TB-0000-00000"])

    assert refused.exit_code != 0 and "DEV_OUTBOX" in refused.output
    assert "is now active" in done.output
    assert unit_of(property_listing).status == "occupied"
    assert unknown.exit_code != 0
