from app.models import Admin
from app.security import issue_tokens


def test_create_admin(app):
    result = app.test_cli_runner().invoke(
        args=[
            "create-admin",
            "--name", "Ada Wekesa",
            "--email", "Ada@TrustBridge254.co.ke",
            "--phone", "0700 000 001",
            "--password", "Admin2026x",
        ],
    )  # fmt: skip

    assert result.exit_code == 0, result.output
    admin = Admin.query.one()
    assert (admin.email, admin.phone) == ("ada@trustbridge254.co.ke", "254700000001")
    assert admin.contacts_verified and admin.check_password("Admin2026x")
    assert issue_tokens(admin)["access_token"]


def test_create_admin_refuses_weak_password_and_duplicates(app, landlord):
    runner = app.test_cli_runner()
    base = ["create-admin", "--name", "Ada", "--phone", "0700 000 001"]

    weak = runner.invoke(args=[*base, "--email", "a@test.com", "--password", "short"])
    taken = runner.invoke(args=[*base, "--email", landlord.email, "--password", "Admin2026x"])

    assert weak.exit_code != 0 and "8 characters" in weak.output
    assert taken.exit_code != 0 and "already exists" in taken.output
    assert Admin.query.count() == 0
