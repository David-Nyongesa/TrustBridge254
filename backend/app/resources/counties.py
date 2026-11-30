from flask_smorest import Blueprint
from sqlalchemy import select

from app.extensions import db
from app.models import County
from app.schemas.listings import CountySchema

blp = Blueprint("counties", __name__, url_prefix="/api/counties", description="Kenya's 47 counties")


@blp.route("", methods=["GET"])
@blp.response(200, CountySchema(many=True))
def list_counties():
    """List the counties in alphabetical order."""
    return db.session.scalars(select(County).order_by(County.name)).all()
