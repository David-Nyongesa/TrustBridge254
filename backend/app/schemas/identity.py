from flask_smorest.fields import Upload
from marshmallow import Schema, fields


class IdentityUploadSchema(Schema):
    id_front = Upload(required=True)
    id_back = Upload(required=True)
    selfie = Upload(required=True)


class IdentityCheckSchema(Schema):
    id = fields.Int()
    status = fields.Str()
    reason = fields.Str()
    created_at = fields.DateTime()
    reviewed_at = fields.DateTime()


class IdentityStatusSchema(Schema):
    kyc_status = fields.Str()
    latest = fields.Nested(IdentityCheckSchema, allow_none=True)
