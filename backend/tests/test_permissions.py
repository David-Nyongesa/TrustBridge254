import pytest
from flask_jwt_extended import verify_jwt_in_request
from werkzeug.exceptions import HTTPException

from app.extensions import db
from app.permissions import can_manage_listing, managed_listing, permission_required
from tests.conftest import bearer

ROLE_FLAGS = {
    "admin": {"can_manage_users", "can_review_listings"},
    "landlord": {"can_list_properties", "can_rent", "can_submit_identity"},
    "vehicle_owner": {"can_list_vehicles", "can_rent", "can_submit_identity"},
    "agent": {"can_manage_for_landlords", "can_submit_identity"},
    "renter": {"can_rent", "can_submit_identity"},
}


@pytest.fixture()
def users(admin, landlord, vehicle_owner, agent, renter):
    return {u.role: u for u in (admin, landlord, vehicle_owner, agent, renter)}


@pytest.mark.parametrize("role", ROLE_FLAGS)
def test_each_role_gets_exactly_its_permissions(client, users, role):
    response = client.get("/api/me", headers=bearer(users[role]))

    assert set(response.json["permissions"]) == ROLE_FLAGS[role]


def call_as(app, user, view):
    headers = bearer(user) if user else {}
    with app.test_request_context(headers=headers):
        try:
            return view()
        except HTTPException as exc:
            return exc.code


@pytest.mark.parametrize("flag", sorted(set().union(*ROLE_FLAGS.values())))
def test_permission_required_refuses_roles_without_the_flag(app, users, flag):
    view = permission_required(flag)(lambda: 200)

    results = {role: call_as(app, user, view) for role, user in users.items()}

    assert {role for role, code in results.items() if code == 200} == {
        role for role, flags in ROLE_FLAGS.items() if flag in flags
    }
    assert {code for code in results.values() if code != 200} <= {403}


def test_permission_required_accepts_any_listed_flag(app, users):
    view = permission_required("can_list_properties", "can_manage_for_landlords")(lambda: 200)

    allowed = {role for role, user in users.items() if call_as(app, user, view) == 200}

    assert allowed == {"landlord", "agent"}


def test_permission_required_needs_a_token(app):
    from flask_jwt_extended.exceptions import NoAuthorizationError

    view = permission_required("can_rent")(lambda: 200)

    with pytest.raises(NoAuthorizationError):
        call_as(app, None, view)


def test_owner_can_manage_own_listing_only(property_listing, landlord, renter):
    assert can_manage_listing(landlord, property_listing)
    assert not can_manage_listing(renter, property_listing)


def test_assigned_agent_can_manage_property(property_listing, agent):
    assert not can_manage_listing(agent, property_listing)

    property_listing.agent_id = agent.id
    db.session.commit()

    assert can_manage_listing(agent, property_listing)


def test_agent_assignment_does_not_cover_vehicles(car_listing, agent):
    car_listing.agent_id = agent.id
    db.session.commit()

    assert not can_manage_listing(agent, car_listing)


def test_managed_listing_returns_404_then_403(app, property_listing, landlord, renter):
    def load(listing_id, categories=None):
        def view():
            verify_jwt_in_request()
            return managed_listing(listing_id, categories)

        return view

    assert call_as(app, landlord, load(property_listing.id)).id == property_listing.id
    assert call_as(app, renter, load(property_listing.id)) == 403
    assert call_as(app, landlord, load(99999)) == 404
    assert call_as(app, landlord, load(property_listing.id, ("car",))) == 404
