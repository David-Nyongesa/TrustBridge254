from datetime import UTC, datetime

import click
from flask.cli import with_appcontext
from marshmallow import ValidationError
from sqlalchemy import or_, select

from app.extensions import db
from app.models import Admin, User
from app.schemas.fields import KenyanPhone, Password


@click.command("create-admin")
@click.option("--name", prompt="Full name")
@click.option("--email", prompt="Email")
@click.option("--phone", prompt="Phone (07XX XXX XXX)")
@click.password_option(help="At least 8 characters with a letter and a number.")
@with_appcontext
def create_admin(name, email, phone, password):
    """Create an administrator. Administrators cannot sign up through the API."""
    try:
        phone = KenyanPhone().deserialize(phone)
        Password().deserialize(password)
    except ValidationError as exc:
        raise click.BadParameter(" ".join(exc.messages)) from exc
    email = email.strip().lower()
    if db.session.scalar(select(User.id).where(or_(User.email == email, User.phone == phone))):
        raise click.ClickException("An account with this email or phone already exists.")
    now = datetime.now(UTC)
    admin = Admin(
        full_name=name.strip(),
        email=email,
        phone=phone,
        email_verified_at=now,
        phone_verified_at=now,
    )
    admin.set_password(password)
    db.session.add(admin)
    db.session.commit()
    click.echo(f"Administrator {email} created.")


@click.command("expire-stale")
@with_appcontext
def expire_stale_records():
    """Close unanswered booking requests and unsigned agreements. Run it every few minutes."""
    from app.services import agreements, rentals

    click.echo(f"{rentals.expire_stale()} request(s) expired.")
    click.echo(f"{agreements.expire_unsigned()} agreement(s) expired.")


@click.command("activate-agreement")
@click.argument("number")
@with_appcontext
def activate_agreement(number):
    """Mark a fully signed agreement active without a payment. Local testing only."""
    from flask import current_app

    from app.models import Agreement

    if not current_app.config["DEV_OUTBOX"]:
        raise click.ClickException("Only available with DEV_OUTBOX=1 (local testing).")
    agreement = db.session.scalar(select(Agreement).where(Agreement.number == number))
    if agreement is None or agreement.status != "awaiting_payment":
        raise click.ClickException("No signed agreement awaiting payment has that number.")
    agreement.status = "active"
    if agreement.unit is not None:
        agreement.unit.status = "occupied"
    db.session.commit()
    click.echo(f"{number} is now active.")
