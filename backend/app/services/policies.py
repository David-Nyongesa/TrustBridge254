"""Cancellation policies an owner picks when drafting an agreement."""

POLICIES = {
    "flexible": {
        "label": "Flexible",
        "tiers": ((48, 100),),
        "otherwise": 50,
        "text": "Full refund up to 48 hours before the start; half after that.",
    },
    "moderate": {
        "label": "Moderate",
        "tiers": ((168, 100), (48, 50)),
        "otherwise": 0,
        "text": "Full refund up to 7 days before the start, half up to 48 hours before it, "
        "nothing after.",
    },
    "strict": {
        "label": "Strict",
        "tiers": ((336, 50),),
        "otherwise": 0,
        "text": "Half refund up to 14 days before the start, nothing after.",
    },
}
DEFAULT_POLICY = {"tenancy": "moderate", "vehicle_hire": "flexible"}


def refund_percent(policy: str, hours_before_start: float) -> int:
    """Share of the first payment returned when the agreement is cancelled."""
    rule = POLICIES[policy]
    for hours, percent in rule["tiers"]:
        if hours_before_start >= hours:
            return percent
    return rule["otherwise"]
