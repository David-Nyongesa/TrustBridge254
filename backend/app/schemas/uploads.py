from flask_smorest.fields import Upload
from marshmallow import Schema, fields


class PhotoUploadSchema(Schema):
    photo = Upload(required=True)


class DocumentUploadSchema(Schema):
    file = Upload(required=True)


class UploadedSchema(Schema):
    url = fields.Str()
    public_id = fields.Str()


class PhotoUpdateSchema(Schema):
    is_cover = fields.Bool()
    sort_order = fields.Int()
