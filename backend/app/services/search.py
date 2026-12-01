import math
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import cast, func, literal, or_, select
from sqlalchemy.dialects.postgresql import TSTZRANGE

from app.extensions import db
from app.models import AvailabilityBlock, Listing, Unit, Vehicle

PER_PAGE = 12
NAIROBI = ZoneInfo("Africa/Nairobi")
VEHICLE_CATEGORIES = {
    "vehicle": ("car", "motorcycle"),
    "car": ("car",),
    "motorcycle": ("motorcycle",),
}


def _price_filters(column, args):
    filters = []
    if args["min_price"] is not None:
        filters.append(column >= args["min_price"])
    if args["max_price"] is not None:
        filters.append(column <= args["max_price"])
    return filters


def _base_query(args):
    if args["category"] == "property":
        unit_filters = [Unit.status == "vacant", *_price_filters(Unit.monthly_rent, args)]
        if args["bedrooms"] is not None:
            unit_filters.append(
                Unit.bedrooms >= 4 if args["bedrooms"] == 4 else Unit.bedrooms == args["bedrooms"]
            )
        if args["unit_type"]:
            unit_filters.append(Unit.unit_type == args["unit_type"])
        units = (
            select(
                Unit.listing_id,
                func.min(Unit.monthly_rent).label("price"),
                func.count(Unit.id).label("available"),
            )
            .where(*unit_filters)
            .group_by(Unit.listing_id)
            .subquery()
        )
        return (
            select(Listing, units.c.price, units.c.available)
            .join(units, units.c.listing_id == Listing.id)
            .where(Listing.category == "property")
        ), units.c.price

    price = Vehicle.daily_rate
    return (
        select(Listing, price.label("price"), literal(1).label("available"))
        .join(Vehicle, Vehicle.listing_id == Listing.id)
        .where(
            Listing.category.in_(VEHICLE_CATEGORIES[args["category"]]),
            Vehicle.insurance_expires_on > date.today(),
            *_price_filters(price, args),
        )
    ), price


def search(args) -> dict:
    query, price = _base_query(args)
    query = query.where(Listing.status == "active")
    if args["county_id"]:
        query = query.where(Listing.county_id == args["county_id"])
    if args["town"]:
        query = query.where(Listing.town.ilike(f"%{args['town'].strip()}%"))
    if args["q"]:
        term = f"%{args['q'].strip()}%"
        query = query.where(
            or_(
                Listing.title.ilike(term),
                Listing.description.ilike(term),
                Listing.neighbourhood.ilike(term),
                Listing.town.ilike(term),
            )
        )
    order = {
        "newest": (Listing.published_at.desc(), Listing.id.desc()),
        "price_asc": (price.asc(), Listing.id),
        "price_desc": (price.desc(), Listing.id),
    }[args["sort"]]

    total = db.session.scalar(select(func.count()).select_from(query.subquery()))
    page = args["page"]
    rows = db.session.execute(
        query.order_by(*order).limit(PER_PAGE).offset((page - 1) * PER_PAGE)
    ).all()
    return {
        "items": [_card(listing, price, available) for listing, price, available in rows],
        "page": page,
        "pages": max(1, math.ceil(total / PER_PAGE)),
        "total": total,
    }


def _card(listing: Listing, price, available: int) -> dict:
    cover = next((photo for photo in listing.photos if photo.is_cover), None)
    return {
        "id": listing.id,
        "category": listing.category,
        "title": listing.title,
        "town": listing.town,
        "neighbourhood": listing.neighbourhood,
        "county": listing.county,
        "latitude": listing.latitude,
        "longitude": listing.longitude,
        "cover_url": cover.url if cover else None,
        "photo_count": len(listing.photos),
        "price": price,
        "price_period": "month" if listing.category == "property" else "day",
        "available_units": available,
        "owner": listing.owner,
        "vehicle": listing.vehicle,
    }


def public_detail(listing: Listing) -> dict:
    units = [
        {
            **{c: getattr(unit, c) for c in ("id", "code", "unit_type", "bedrooms", "bathrooms")},
            "monthly_rent": unit.monthly_rent,
            "service_charge": unit.service_charge,
            "deposit": unit.deposit,
            "monthly_total": unit.monthly_rent + unit.service_charge,
            "move_in_total": unit.monthly_rent + unit.service_charge + unit.deposit,
        }
        for unit in sorted(listing.units, key=lambda u: (u.monthly_rent, u.code))
        if unit.status == "vacant"
    ]
    fields = (
        "id", "category", "title", "description", "county", "town", "neighbourhood",
        "latitude", "longitude", "property_use", "published_at", "photos", "owner", "vehicle",
    )  # fmt: skip
    return {**{name: getattr(listing, name) for name in fields}, "units": units}


def booked_days(listing: Listing, start: date, days: int = 60) -> dict:
    """Active bookings on a vehicle between `start` and `start + days`, as whole Nairobi dates.

    Each period's `end` is exclusive.
    """
    end = start + timedelta(days=days)
    window = func.tstzrange(
        datetime.combine(start, time(), NAIROBI), datetime.combine(end, time(), NAIROBI)
    )
    blocks = db.session.execute(
        select(func.lower(AvailabilityBlock.period), func.upper(AvailabilityBlock.period))
        .where(
            AvailabilityBlock.listing_id == listing.id,
            AvailabilityBlock.unit_id.is_(None),
            AvailabilityBlock.is_active,
            AvailabilityBlock.period.op("&&")(cast(window, TSTZRANGE)),
        )
        .order_by(func.lower(AvailabilityBlock.period))
    ).all()
    booked = []
    for lower, upper in blocks:
        first = lower.astimezone(NAIROBI).date()
        last = upper.astimezone(NAIROBI)
        after = last.date() if last.time() == time() else last.date() + timedelta(days=1)
        booked.append({"start": max(first, start), "end": min(after, end)})
    return {"start": start, "end": end, "booked": booked}


def today_in_nairobi() -> date:
    return datetime.now(UTC).astimezone(NAIROBI).date()
