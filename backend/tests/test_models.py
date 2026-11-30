import uuid
from datetime import UTC, date, datetime

import pytest
from psycopg.types.range import Range
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import (
    Admin,
    Agreement,
    AvailabilityBlock,
    County,
    Invoice,
    InvoiceLine,
    LedgerEntry,
    MpesaCallback,
    Payment,
    RentalRequest,
    Renter,
    Unit,
    User,
)


def at(day, hour=10):
    return datetime(2026, 12, day, hour, tzinfo=UTC)


def assert_rejected(*rows):
    db.session.add_all(rows)
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()


def block(listing, start, end, unit=None, active=True):
    return AvailabilityBlock(
        listing_id=listing.id,
        unit_id=unit.id if unit else None,
        kind="owner_block",
        period=Range(start, end, bounds="[)"),
        is_active=active,
    )


def test_roles_load_as_their_own_class(app, landlord):
    db.session.expire_all()
    user = db.session.scalar(db.select(User).filter_by(email="wanjiku@test.com"))

    assert type(user).__name__ == "Landlord"
    assert user.can_list_properties is True
    assert user.can_list_vehicles is False
    assert Admin.can_rent is False and Renter.can_rent is True


def test_phone_must_be_a_kenyan_mobile(app):
    user = Renter(full_name="Bad Phone", email="bad@test.com", phone="0712345678")
    user.set_password("Secret123!")
    assert_rejected(user)


def test_new_users_start_unverified(app, renter):
    assert renter.kyc_status == "not_started"
    assert renter.is_verified is False


def test_counties_are_loaded(app):
    assert db.session.scalar(db.select(db.func.count()).select_from(County)) == 47


def test_each_unit_gets_its_own_paybill_reference(app, property_listing):
    refs = [u.paybill_ref for u in property_listing.units]

    assert all(len(r) == 8 and r.startswith("U") for r in refs)
    assert len(set(refs)) == 2


def test_rent_must_be_above_zero(app, property_listing):
    assert_rejected(
        Unit(listing_id=property_listing.id, code="B1", unit_type="studio", monthly_rent=0)
    )


def test_registration_is_saved_in_capitals(app, car_listing):
    car_listing.vehicle.registration_no = "kdk 123a"
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()


def test_a_tenancy_request_needs_a_unit(app, property_listing, renter):
    assert_rejected(
        RentalRequest(
            kind="tenancy", listing_id=property_listing.id, renter_id=renter.id, start_at=at(1)
        )
    )


def test_a_vehicle_request_needs_an_end_date(app, car_listing, renter):
    assert_rejected(
        RentalRequest(
            kind="vehicle_hire", listing_id=car_listing.id, renter_id=renter.id, start_at=at(1)
        )
    )


def test_one_pending_request_per_renter_per_vehicle(app, car_listing, renter):
    def request():
        return RentalRequest(
            kind="vehicle_hire",
            listing_id=car_listing.id,
            renter_id=renter.id,
            start_at=at(20),
            end_at=at(22),
        )

    db.session.add(request())
    db.session.commit()
    assert_rejected(request())


def test_overlapping_vehicle_holds_are_rejected(app, car_listing):
    db.session.add(block(car_listing, at(20), at(27)))
    db.session.commit()

    assert_rejected(block(car_listing, at(24), at(26)))


def test_back_to_back_vehicle_holds_are_allowed(app, car_listing):
    db.session.add_all([block(car_listing, at(20), at(27)), block(car_listing, at(27), at(29))])
    db.session.commit()


def test_a_released_hold_frees_the_dates(app, car_listing):
    db.session.add(block(car_listing, at(20), at(27), active=False))
    db.session.commit()

    db.session.add(block(car_listing, at(21), at(23)))
    db.session.commit()


def test_overlapping_holds_on_one_unit_are_rejected(app, property_listing):
    a4, a5 = property_listing.units
    db.session.add(block(property_listing, at(1), None, unit=a4))  # open-ended tenancy
    db.session.commit()

    db.session.add(block(property_listing, at(1), None, unit=a5))  # another unit: fine
    db.session.commit()
    assert_rejected(block(property_listing, at(15), at(20), unit=a4))


def test_an_agreement_cannot_be_active_until_both_sign(app, property_listing, landlord, renter):
    assert_rejected(
        Agreement(
            number="AG-2026-000001",
            kind="tenancy",
            listing_id=property_listing.id,
            unit_id=property_listing.units[0].id,
            owner_id=landlord.id,
            renter_id=renter.id,
            start_at=at(1),
            billing_cycle="monthly",
            rate=45000,
            due_day=5,
            status="active",
            owner_signed_at=at(1),
        )
    )


def test_a_tenancy_bills_monthly_only(app, property_listing, landlord, renter):
    assert_rejected(
        Agreement(
            number="AG-2026-000002",
            kind="tenancy",
            listing_id=property_listing.id,
            unit_id=property_listing.units[0].id,
            owner_id=landlord.id,
            renter_id=renter.id,
            start_at=at(1),
            billing_cycle="daily",
            rate=1500,
        )
    )


@pytest.fixture()
def agreement(property_listing, landlord, renter):
    item = Agreement(
        number="AG-2026-000003",
        kind="tenancy",
        listing_id=property_listing.id,
        unit_id=property_listing.units[0].id,
        owner_id=landlord.id,
        renter_id=renter.id,
        start_at=at(1),
        billing_cycle="monthly",
        rate=45000,
        due_day=5,
    )
    db.session.add(item)
    db.session.commit()
    return item


def rent_invoice(agreement, number):
    return Invoice(
        number=number,
        agreement_id=agreement.id,
        renter_id=agreement.renter_id,
        owner_id=agreement.owner_id,
        kind="rent",
        period_start=date(2026, 12, 1),
        period_end=date(2026, 12, 31),
        due_date=date(2026, 12, 5),
    )


def test_invoice_line_amounts_are_worked_out_by_the_database(app, agreement):
    invoice = rent_invoice(agreement, "INV-202612-000001")
    invoice.lines = [
        InvoiceLine(line_type="rent", description="Rent Dec 2026", unit_amount=45000),
        InvoiceLine(line_type="utility", description="Water", quantity=3, unit_amount=400),
    ]
    db.session.add(invoice)
    db.session.commit()

    assert [float(line.amount) for line in invoice.lines] == [45000.0, 1200.0]


def test_the_same_rent_period_is_never_invoiced_twice(app, agreement):
    db.session.add(rent_invoice(agreement, "INV-202612-000001"))
    db.session.commit()

    assert_rejected(rent_invoice(agreement, "INV-202612-000002"))


def test_an_mpesa_receipt_is_recorded_once(app):
    def payment():
        return Payment(
            method="mpesa_paybill",
            amount=30000,
            status="completed",
            mpesa_receipt="SKL2ABCD12",
            completed_at=at(3),
        )

    db.session.add(payment())
    db.session.commit()
    assert_rejected(payment())


def test_a_repeated_stk_callback_is_stored_once(app):
    def callback():
        return MpesaCallback(kind="stk", checkout_request_id="ws_CO_123", payload={})

    db.session.add(callback())
    db.session.commit()
    assert_rejected(callback())


def test_a_ledger_line_has_exactly_one_side(app):
    journal = str(uuid.uuid4())
    assert_rejected(LedgerEntry(journal_id=journal, account="platform_cash", debit=5, credit=5))


def test_owner_balances_must_name_the_owner(app):
    journal = str(uuid.uuid4())
    assert_rejected(LedgerEntry(journal_id=journal, account="owner_payable", credit=19000))
