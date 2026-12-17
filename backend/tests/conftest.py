from datetime import UTC, date, datetime
from io import BytesIO

import cloudinary.uploader
import pytest
from sqlalchemy import text
from werkzeug.security import generate_password_hash

from app import create_app
from app.config import TestConfig
from app.extensions import db as _db
from app.reference_data import COUNTIES

PASSWORD = "Secret123!"
PASSWORD_HASH = generate_password_hash(PASSWORD)


@pytest.fixture(scope="session")
def _schema():
    """Create the tables once per test run."""
    app = create_app(TestConfig)
    with app.app_context():
        _db.drop_all()
        _db.session.execute(text("CREATE EXTENSION IF NOT EXISTS btree_gist"))
        _db.session.commit()
        _db.create_all()
    yield
    with app.app_context():
        _db.drop_all()


@pytest.fixture()
def app(_schema):
    app = create_app(TestConfig)
    with app.app_context():
        tables = ", ".join(table.name for table in _db.metadata.sorted_tables)
        _db.session.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        from app.models import County

        _db.session.add_all(County(id=i, name=n) for i, n in COUNTIES)
        _db.session.commit()
        yield app
        _db.session.remove()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def cloudinary_calls(monkeypatch):
    calls = {"upload": [], "destroy": []}

    def fake_upload(data, **options):
        calls["upload"].append(options)
        number = len(calls["upload"])
        public_id = f"{options['folder']}/file{number}"
        return {
            "secure_url": f"https://res.cloudinary.com/test-cloud/{public_id}",
            "public_id": public_id,
        }

    def fake_destroy(public_id, **options):
        calls["destroy"].append(public_id)

    monkeypatch.setattr(cloudinary.uploader, "upload", fake_upload)
    monkeypatch.setattr(cloudinary.uploader, "destroy", fake_destroy)
    return calls


@pytest.fixture()
def outbox(app):
    return app.extensions.setdefault("outbox", [])


def bearer(user):
    from app.security import issue_tokens

    return {"Authorization": f"Bearer {issue_tokens(user)['access_token']}"}


def make_user(role_class, name, email, phone):
    now = datetime.now(UTC)
    user = role_class(
        full_name=name, email=email, phone=phone, email_verified_at=now, phone_verified_at=now
    )
    user.password_hash = PASSWORD_HASH
    _db.session.add(user)
    _db.session.commit()
    return user


@pytest.fixture()
def landlord(app):
    from app.models import Landlord

    return make_user(Landlord, "Wanjiku Mwangi", "wanjiku@test.com", "254711000001")


@pytest.fixture()
def vehicle_owner(app):
    from app.models import VehicleOwner

    return make_user(VehicleOwner, "Kamau Njoroge", "kamau@test.com", "254722000002")


@pytest.fixture()
def agent(app):
    from app.models import Agent

    return make_user(Agent, "Mutua Kioko", "mutua@test.com", "254744000005")


@pytest.fixture()
def admin(app):
    from app.models import Admin

    return make_user(Admin, "Site Admin", "admin@test.com", "254700000009")


@pytest.fixture()
def renter(app):
    from app.models import Renter

    return make_user(Renter, "Otieno Ouma", "otieno@test.com", "254733000003")


@pytest.fixture()
def renter2(app):
    from app.models import Renter

    return make_user(Renter, "Achieng Atieno", "achieng@test.com", "254110000004")


@pytest.fixture()
def property_listing(landlord):
    from app.models import Listing, Unit

    listing = Listing(
        owner_id=landlord.id,
        category="property",
        title="Sunrise Apartments, Kilimani",
        county_id=47,
        town="Nairobi",
        neighbourhood="Kilimani",
        property_use="residential",
        status="active",
    )
    listing.units = [
        Unit(code="A4", unit_type="2br", bedrooms=2, monthly_rent=45000, deposit=45000),
        Unit(code="A5", unit_type="1br", bedrooms=1, monthly_rent=30000, deposit=30000),
    ]
    _db.session.add(listing)
    _db.session.commit()
    return listing


@pytest.fixture()
def car_listing(vehicle_owner):
    from app.models import Listing, Vehicle

    listing = Listing(
        owner_id=vehicle_owner.id,
        category="car",
        title="Toyota Prado TX 2019",
        county_id=47,
        town="Nairobi",
        status="active",
    )
    listing.vehicle = Vehicle(
        registration_no="KDK 123A",
        make="Toyota",
        model="Land Cruiser Prado",
        year=2019,
        daily_rate=12000,
        deposit=30000,
        insurance_type="comprehensive",
        insurance_policy_no="POL-123",
        insurance_expires_on=date(2027, 6, 30),
        insurance_doc_url="https://res.cloudinary.com/demo/insurance.pdf",
    )
    _db.session.add(listing)
    _db.session.commit()
    return listing


JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100


@pytest.fixture()
def verified_renter(renter):
    renter.kyc_status = "verified"
    _db.session.commit()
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
