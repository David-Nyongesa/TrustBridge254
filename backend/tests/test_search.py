from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy.dialects.postgresql import Range

from app.extensions import db
from app.models import Agreement, AvailabilityBlock, Listing, ListingPhoto, Unit


@pytest.fixture()
def live(property_listing, car_listing):
    for listing in (property_listing, car_listing):
        listing.photos.append(
            ListingPhoto(url=f"https://img/{listing.id}.jpg", public_id="p", is_cover=True)
        )
        listing.published_at = datetime.now(UTC)
    db.session.commit()
    return {"property": property_listing, "car": car_listing}


def search(client, **params):
    response = client.get("/api/listings", query_string=params)
    assert response.status_code == 200, response.json
    return response.json


def add_property(owner, title, town, rent, bedrooms, status="active", county_id=47):
    listing = Listing(
        owner_id=owner.id,
        category="property",
        title=title,
        county_id=county_id,
        town=town,
        property_use="residential",
        status=status,
        published_at=datetime.now(UTC),
        units=[Unit(code="1", unit_type="2br", bedrooms=bedrooms, monthly_rent=rent)],
    )
    db.session.add(listing)
    db.session.commit()
    return listing


def test_search_returns_live_properties_with_their_lowest_vacant_rent(client, live):
    result = search(client)

    assert result["total"] == 1
    card = result["items"][0]
    assert card["title"] == "Sunrise Apartments, Kilimani"
    assert card["price"] == "30000.00" and card["price_period"] == "month"
    assert card["available_units"] == 2
    assert card["cover_url"].startswith("https://img/")
    assert card["owner"] == {
        "first_name": "Wanjiku",
        "verified": False,
        "member_since": card["owner"]["member_since"],
    }
    assert "phone" not in str(card)


def test_drafts_and_paused_listings_are_hidden(client, live, landlord):
    add_property(landlord, "Draft flat in Thika", "Thika", 9000, 1, status="draft")
    add_property(landlord, "Paused flat in Thika", "Thika", 9000, 1, status="paused")

    assert search(client, town="thika")["total"] == 0


def test_occupied_units_do_not_count(client, live):
    for unit in live["property"].units:
        unit.status = "occupied"
    db.session.commit()

    assert search(client)["total"] == 0


@pytest.mark.parametrize(
    ("params", "titles"),
    [
        ({"min_price": 40000, "max_price": 100000}, ["Sunrise Apartments, Kilimani"]),
        ({"max_price": 20000}, ["Bedsitter, Ruaka"]),
        ({"bedrooms": 2}, ["Sunrise Apartments, Kilimani"]),
        ({"bedrooms": 4}, ["Family home, Karen"]),
        ({"county_id": 22}, ["Bedsitter, Ruaka"]),
        ({"q": "karen"}, ["Family home, Karen"]),
        ({"town": "ruaka"}, ["Bedsitter, Ruaka"]),
    ],
)
def test_property_filters(client, live, landlord, params, titles):
    add_property(landlord, "Bedsitter, Ruaka", "Ruaka", 12000, 0, county_id=22)
    add_property(landlord, "Family home, Karen", "Nairobi", 180000, 5)

    assert [item["title"] for item in search(client, **params)["items"]] == titles


def test_sorting_by_price(client, live, landlord):
    add_property(landlord, "Bedsitter, Ruaka", "Ruaka", 12000, 0)
    add_property(landlord, "Family home, Karen", "Nairobi", 180000, 5)

    cheapest = [i["price"] for i in search(client, sort="price_asc")["items"]]
    dearest = [i["price"] for i in search(client, sort="price_desc")["items"]]

    assert cheapest == ["12000.00", "30000.00", "180000.00"]
    assert dearest == list(reversed(cheapest))


def test_results_are_paged_by_12(client, live, landlord):
    for n in range(13):
        add_property(landlord, f"Flat number {n}", "Nakuru", 10000 + n, 1)

    second = search(client, page=2)

    assert second["total"] == 14 and second["pages"] == 2 and len(second["items"]) == 2


def test_min_price_above_max_is_refused(client):
    response = client.get("/api/listings?min_price=50000&max_price=1000")

    assert response.status_code == 422
    assert "max_price" in response.json["error"]["details"]


def test_vehicle_search_shows_insured_cars_by_daily_rate(client, live):
    result = search(client, category="vehicle")

    assert [i["title"] for i in result["items"]] == ["Toyota Prado TX 2019"]
    assert result["items"][0]["price"] == "12000.00"
    assert result["items"][0]["price_period"] == "day"
    assert result["items"][0]["vehicle"]["make"] == "Toyota"

    live["car"].vehicle.insurance_expires_on = date.today()
    db.session.commit()
    assert search(client, category="vehicle")["total"] == 0


def test_listing_page_shows_fee_breakdown_for_vacant_units(client, live):
    live["property"].units[0].status = "occupied"
    live["property"].units[1].service_charge = 2500
    db.session.commit()

    detail = client.get(f"/api/listings/{live['property'].id}").json

    assert [u["code"] for u in detail["units"]] == ["A5"]
    unit = detail["units"][0]
    assert unit["monthly_total"] == "32500.00"
    assert unit["move_in_total"] == "62500.00"
    assert "paybill_ref" not in unit
    assert detail["owner"]["first_name"] == "Wanjiku"


def test_cards_and_listing_page_carry_the_map_pin(client, live):
    live["property"].latitude, live["property"].longitude = -1.2921, 36.7856
    db.session.commit()

    card = search(client)["items"][0]
    detail = client.get(f"/api/listings/{live['property'].id}").json
    car = search(client, category="car")["items"][0]

    assert (card["latitude"], card["longitude"]) == (-1.2921, 36.7856)
    assert (detail["latitude"], detail["longitude"]) == (-1.2921, 36.7856)
    assert car["latitude"] is None


def test_listing_page_hides_insurance_paperwork(client, live):
    vehicle = client.get(f"/api/listings/{live['car'].id}").json["vehicle"]

    assert vehicle["insurance_type"] == "comprehensive"
    assert "insurance_policy_no" not in vehicle and "insurance_doc_url" not in vehicle


def test_listing_page_is_404_unless_live(client, live):
    live["property"].status = "paused"
    db.session.commit()

    assert client.get(f"/api/listings/{live['property'].id}").status_code == 404


def test_availability_lists_booked_days(client, live, vehicle_owner, renter):
    car = live["car"]
    start = date(2026, 12, 1)
    agreement = Agreement(
        number="AG-0002",
        kind="vehicle_hire",
        listing_id=car.id,
        owner_id=vehicle_owner.id,
        renter_id=renter.id,
        start_at=datetime(2026, 12, 12, 7, tzinfo=UTC),
        end_at=datetime(2026, 12, 15, 7, tzinfo=UTC),
        billing_cycle="daily",
        rate=12000,
    )
    db.session.add(agreement)
    db.session.flush()
    db.session.add(
        AvailabilityBlock(
            listing_id=car.id,
            kind="booking",
            agreement_id=agreement.id,
            period=Range(agreement.start_at, agreement.end_at, bounds="[)"),
        )
    )
    db.session.add(
        AvailabilityBlock(
            listing_id=car.id,
            kind="owner_block",
            period=Range(
                datetime(2026, 12, 24, 21, tzinfo=UTC), datetime(2026, 12, 26, 21, tzinfo=UTC)
            ),
        )
    )
    db.session.commit()

    result = client.get(f"/api/listings/{car.id}/availability?start={start}").json

    assert result["start"] == "2026-12-01" and result["end"] == "2027-01-30"
    assert result["booked"] == [
        {"start": "2026-12-12", "end": "2026-12-16"},
        {"start": "2026-12-25", "end": "2026-12-27"},
    ]


def test_availability_defaults_to_today(client, live):
    result = client.get(f"/api/listings/{live['car'].id}/availability").json

    assert result["booked"] == []
    assert date.fromisoformat(result["end"]) - date.fromisoformat(result["start"]) == timedelta(60)
