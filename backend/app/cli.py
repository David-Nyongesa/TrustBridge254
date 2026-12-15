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
    from app.services import agreements, rentals

    click.echo(f"{rentals.expire_stale()} request(s) expired.")
    click.echo(f"{agreements.expire_unsigned()} agreement(s) expired.")
