import re

from marshmallow import ValidationError, fields

PHONE_PATTERN = re.compile(r"^(?:\+?254|0)([17]\d{8})$")


def normalise_phone(value: str) -> str | None:
    match = PHONE_PATTERN.match(re.sub(r"[\s-]", "", value or ""))
    return f"254{match.group(1)}" if match else None


class KenyanPhone(fields.String):
    # Accepts 07XX, 01XX, 2547XX or +2547XX and loads as 2547XXXXXXXX / 2541XXXXXXXX.

    def _deserialize(self, value, attr, data, **kwargs):
        phone = normalise_phone(super()._deserialize(value, attr, data, **kwargs))
        if phone is None:
            raise ValidationError("Enter a Kenyan mobile number such as 0712 345 678.")
        return phone


class Password(fields.String):
    def _deserialize(self, value, attr, data, **kwargs):
        password = super()._deserialize(value, attr, data, **kwargs)
        problems = []
        if len(password) < 8:
            problems.append("Use at least 8 characters.")
        if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
            problems.append("Include at least one letter and one number.")
        if problems:
            raise ValidationError(problems)
        return password


class LowerEmail(fields.Email):
    def _deserialize(self, value, attr, data, **kwargs):
        return super()._deserialize(value, attr, data, **kwargs).strip().lower()
