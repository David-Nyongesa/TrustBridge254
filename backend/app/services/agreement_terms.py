"""The wording of an agreement, built once when it is drafted and stored with it."""

from app.services.policies import POLICIES
from app.services.rentals import describe_day, kes, nairobi_date


def _place(listing) -> str:
    parts = [listing.neighbourhood, listing.town, f"{listing.county.name} County"]
    return ", ".join(part for part in parts if part)


def _tenancy(agreement, listing, unit, owner, renter) -> dict:
    service = unit.service_charge
    monthly = agreement.rate + service
    return {
        "title": "Residential and commercial tenancy agreement",
        "figures": [
            ["Monthly rent", kes(agreement.rate)],
            ["Service charge", kes(service)],
            [
                "Due each month",
                f"{monthly:,.0f}".join(["KES ", ""]) + f" on day {agreement.due_day}",
            ],
            ["Deposit", kes(agreement.deposit)],
            ["Move-in", describe_day(nairobi_date(agreement.start_at))],
            ["M-Pesa account reference", unit.paybill_ref],
        ],
        "sections": [
            {
                "heading": "The parties",
                "clauses": [
                    f"Landlord: {owner.full_name}.",
                    f"Tenant: {renter.full_name}.",
                    "Both identities were checked by TrustBridge254 before this agreement "
                    "was drafted.",
                ],
            },
            {
                "heading": "The premises",
                "clauses": [
                    f"Unit {unit.code} in {listing.title}, {_place(listing)}.",
                    "The tenant uses the premises only for the purpose they were listed for.",
                ],
            },
            {
                "heading": "Rent and charges",
                "clauses": [
                    f"The tenant pays rent of {kes(agreement.rate)} and a service charge of "
                    f"{kes(service)} each month, {kes(monthly)} in total, by day "
                    f"{agreement.due_day} of the month.",
                    "Payments are made by M-Pesa using the account reference above, so that "
                    "each payment is recorded against this agreement.",
                    f"Rent paid more than {agreement.grace_days} days late carries a late fee of "
                    f"{kes(agreement.late_fee)}.",
                ],
            },
            {
                "heading": "Deposit",
                "clauses": [
                    f"The tenant pays a deposit of {kes(agreement.deposit)} before moving in.",
                    "At move-out the deposit is settled against the move-out record. "
                    "Deductions must be listed and agreed on that record.",
                ],
            },
            {
                "heading": "Ending the tenancy",
                "clauses": [
                    f"Either party ends the tenancy by giving at least {agreement.notice_days} "
                    "days' notice through TrustBridge254.",
                    "Cancelling before the move-in date follows the cancellation policy below.",
                ],
            },
            _cancellation(agreement),
            _closing(),
        ],
    }


def _hire(agreement, listing, vehicle, owner, renter, with_driver: bool) -> dict:
    cycle = "day" if agreement.billing_cycle == "daily" else "week"
    start, end = nairobi_date(agreement.start_at), nairobi_date(agreement.end_at)
    figures = [
        ["Hire period", f"{describe_day(start)} to {describe_day(end)}"],
        [f"Rate per {cycle}", kes(agreement.rate)],
        ["Deposit", kes(agreement.deposit)],
        ["Driver", "Included" if with_driver else "Self-drive"],
    ]
    return {
        "title": "Vehicle hire agreement",
        "figures": figures,
        "sections": [
            {
                "heading": "The parties",
                "clauses": [
                    f"Owner: {owner.full_name}.",
                    f"Hirer: {renter.full_name}.",
                    "Both identities were checked by TrustBridge254 before this agreement "
                    "was drafted.",
                ],
            },
            {
                "heading": "The vehicle",
                "clauses": [
                    f"{vehicle.year} {vehicle.make} {vehicle.model}, registration "
                    f"{vehicle.registration_no}, listed as {listing.title}.",
                    f"Insured under policy {vehicle.insurance_policy_no} "
                    f"({vehicle.insurance_type.replace('_', ' ')}) until "
                    f"{describe_day(vehicle.insurance_expires_on)}.",
                ],
            },
            {
                "heading": "The hire",
                "clauses": [
                    f"The vehicle is hired from {describe_day(start)} until it is returned on "
                    f"{describe_day(end)}.",
                    f"The hire is charged at {kes(agreement.rate)} per {cycle}.",
                    "A deposit of "
                    f"{kes(agreement.deposit)} is paid before pick-up and settled at return.",
                ],
            },
            {
                "heading": "Driver and use",
                "clauses": (
                    ["The vehicle is driven by a driver provided by the owner."]
                    if with_driver
                    else [
                        "Only the hirer drives the vehicle, holding a valid driving licence "
                        f"and aged at least {vehicle.min_driver_age}.",
                    ]
                )
                + ["The hirer uses the vehicle lawfully and does not sub-hire it."],
            },
            {
                "heading": "Pick-up and return",
                "clauses": [
                    "The owner records the odometer reading, fuel level and condition photos at "
                    "pick-up and at return, and the hirer confirms each record.",
                    "The vehicle is returned with the same fuel level. Damage found at return "
                    "is recorded and deducted from the deposit.",
                ],
            },
            _cancellation(agreement),
            _closing(),
        ],
    }


def _cancellation(agreement) -> dict:
    policy = POLICIES[agreement.cancellation_policy]
    return {
        "heading": "Cancellation",
        "clauses": [f"{policy['label']} policy: {policy['text']}"],
    }


def _closing() -> dict:
    return {
        "heading": "General",
        "clauses": [
            "This agreement is governed by the laws of Kenya.",
            "Problems are first raised as a ticket on TrustBridge254. Either party may "
            "take an unresolved dispute to the courts of Kenya.",
            "Each party signs by typing their full name, which is recorded with the time and "
            "the network address it was typed from.",
        ],
    }


def build(agreement, request, listing, owner, renter) -> dict:
    if agreement.kind == "tenancy":
        return _tenancy(agreement, listing, request.unit, owner, renter)
    return _hire(agreement, listing, listing.vehicle, owner, renter, request.with_driver)
