from app.extensions import db
from app.models import AuditLog, IdentityCheck, ListingPhoto, Notification
from tests.conftest import bearer

REASON = {"reason": "The selfie does not match the ID photo."}


def pending_check(user):
    check = IdentityCheck(
        user_id=user.id,
        id_front_url="https://res.cloudinary.com/t/front.jpg",
        id_back_url="https://res.cloudinary.com/t/back.jpg",
        selfie_url="https://res.cloudinary.com/t/selfie.jpg",
    )
    user.kyc_status = "pending"
    db.session.add(check)
    db.session.commit()
    return check


def pending_listing(listing):
    listing.owner.kyc_status = "verified"
    listing.photos.append(ListingPhoto(url="https://img/1.jpg", public_id="p1", is_cover=True))
    listing.status = "pending_review"
    listing.published_at = None
    db.session.commit()
    return listing


def audit_actions():
    return [entry.action for entry in AuditLog.query.order_by(AuditLog.id)]


def test_admin_lists_and_filters_users(client, admin, landlord, renter, vehicle_owner):
    headers = bearer(admin)

    everyone = client.get("/api/admin/users", headers=headers).json
    renters = client.get("/api/admin/users?role=renter", headers=headers).json
    by_name = client.get("/api/admin/users?q=wanjiku", headers=headers).json

    assert everyone["total"] == 4 and everyone["pages"] == 1
    assert [u["email"] for u in renters["items"]] == ["otieno@test.com"]
    assert [u["email"] for u in by_name["items"]] == ["wanjiku@test.com"]


def test_users_are_paged_by_20(client, admin):
    from app.models import Renter
    from tests.conftest import make_user

    for n in range(21):
        make_user(Renter, f"Renter {n}", f"r{n}@test.com", f"2547100{n:05d}")

    page2 = client.get("/api/admin/users?page=2", headers=bearer(admin)).json

    assert page2["total"] == 22 and page2["pages"] == 2 and len(page2["items"]) == 2


def test_suspend_ends_sessions_and_is_audited(client, admin, landlord):
    landlord_headers = bearer(landlord)

    response = client.post(
        f"/api/admin/users/{landlord.id}/suspend", json=REASON, headers=bearer(admin)
    )

    assert response.status_code == 200 and response.json["is_active"] is False
    assert client.get("/api/me", headers=landlord_headers).status_code == 401
    entry = AuditLog.query.one()
    assert (entry.action, entry.actor_id, entry.entity_id) == (
        "user.suspend",
        admin.id,
        landlord.id,
    )
    assert entry.after["reason"] == REASON["reason"]

    reinstated = client.post(
        f"/api/admin/users/{landlord.id}/reinstate",
        json={"reason": "Identity confirmed by phone."},
        headers=bearer(admin),
    )
    assert reinstated.json["is_active"] is True
    assert audit_actions() == ["user.suspend", "user.reinstate"]


def test_suspension_needs_a_reason(client, admin, landlord):
    response = client.post(
        f"/api/admin/users/{landlord.id}/suspend", json={}, headers=bearer(admin)
    )

    assert response.status_code == 422


def test_admins_cannot_be_suspended(client, admin):
    response = client.post(
        f"/api/admin/users/{admin.id}/suspend", json=REASON, headers=bearer(admin)
    )

    assert response.status_code == 403


def test_approve_identity_verifies_the_user(client, admin, landlord, outbox):
    check = pending_check(landlord)

    queue = client.get("/api/admin/identity-checks", headers=bearer(admin)).json
    response = client.post(f"/api/admin/identity-checks/{check.id}/approve", headers=bearer(admin))

    assert [item["user"]["email"] for item in queue] == ["wanjiku@test.com"]
    assert queue[0]["selfie_url"].endswith("selfie.jpg")
    assert response.json["status"] == "verified"
    assert landlord.kyc_status == "verified"
    assert audit_actions() == ["identity.approve"]
    assert Notification.query.one().kind == "identity.verified"
    assert outbox[-1]["subject"] == "Your identity is verified"


def test_reject_identity_needs_and_keeps_a_reason(client, admin, landlord):
    check = pending_check(landlord)
    url = f"/api/admin/identity-checks/{check.id}/reject"

    assert client.post(url, json={}, headers=bearer(admin)).status_code == 422
    response = client.post(url, json=REASON, headers=bearer(admin))

    assert response.json["status"] == "rejected"
    assert response.json["reason"] == REASON["reason"]
    assert landlord.kyc_status == "rejected"
    assert client.post(url, json=REASON, headers=bearer(admin)).status_code == 409


def test_listing_queue_shows_review_checks(client, admin, property_listing):
    pending_listing(property_listing)

    queue = client.get("/api/admin/listings", headers=bearer(admin)).json

    assert [item["id"] for item in queue] == [property_listing.id]
    assert queue[0]["owner"]["full_name"] == "Wanjiku Mwangi"
    assert [check["passed"] for check in queue[0]["checks"]] == [True, True, True]
    assert queue[0]["checks"][2]["label"] == "2 units with rent set"


def test_approve_listing_publishes_it(client, admin, property_listing):
    pending_listing(property_listing)

    response = client.post(
        f"/api/admin/listings/{property_listing.id}/approve", headers=bearer(admin)
    )

    assert response.json["status"] == "active"
    assert response.json["published_at"] is not None
    assert audit_actions() == ["listing.approve"]
    assert Notification.query.one().user_id == property_listing.owner_id


def test_listing_with_a_failed_check_cannot_be_published(client, admin, car_listing):
    from datetime import date

    pending_listing(car_listing)
    car_listing.vehicle.insurance_expires_on = date.today()
    db.session.commit()

    response = client.post(f"/api/admin/listings/{car_listing.id}/approve", headers=bearer(admin))

    assert response.status_code == 409
    assert "Insurance valid until" in response.json["error"]["message"]


def test_reject_listing_returns_it_to_the_owner(client, admin, property_listing):
    pending_listing(property_listing)

    response = client.post(
        f"/api/admin/listings/{property_listing.id}/reject",
        json={"reason": "Photos show a different building."},
        headers=bearer(admin),
    )

    assert response.json["status"] == "rejected"
    assert response.json["review_note"] == "Photos show a different building."
    assert audit_actions() == ["listing.reject"]


def test_only_pending_listings_can_be_decided(client, admin, property_listing):
    response = client.post(
        f"/api/admin/listings/{property_listing.id}/approve", headers=bearer(admin)
    )

    assert response.status_code == 409
