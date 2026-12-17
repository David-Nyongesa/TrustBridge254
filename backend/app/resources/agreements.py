from flask import Response
from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort
from sqlalchemy import or_, select

from app.models import Agreement, Listing
from app.permissions import FORBIDDEN, can_manage_listing, permission_required
from app.schemas.agreements import (
    AgreementDraftSchema,
    AgreementListQuerySchema,
    AgreementPageSchema,
    AgreementSchema,
    SignSchema,
)
from app.services import agreement_pdf, agreements, rentals
from app.services.pagination import paginate

blp = Blueprint(
    "agreements", __name__, url_prefix="/api", description="Agreements, signing and the calendar"
)

PER_PAGE = 12
MANAGERS = ("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")


def _page_of(query, args) -> dict:
    agreements.expire_unsigned()
    if args.get("status"):
        query = query.where(Agreement.status == args["status"])
    result = paginate(query.order_by(Agreement.created_at.desc()), args["page"], PER_PAGE)
    result["items"] = [agreements.view(item, current_user) for item in result["items"]]
    return result


def _visible(agreement_id: int) -> Agreement:
    agreements.expire_unsigned()
    agreement = agreements.load(agreement_id)
    if agreements.side_of(current_user, agreement) is None:
        abort(403, message=FORBIDDEN)
    return agreement


@blp.route("/rental-requests/<int:request_id>/agreement", methods=["POST"])
@permission_required(*MANAGERS)
@blp.arguments(AgreementDraftSchema)
@blp.response(201, AgreementSchema)
def draft_agreement(data, request_id):
    """Draft the agreement for an approved request.

    The unit or vehicle is held for the agreed dates straight away, and the renter has 72 hours
    to read and sign before the agreement lapses. The wording is fixed at this moment.
    """
    request = rentals.load_for_decision(request_id)
    if not can_manage_listing(current_user, request.listing):
        abort(403, message=FORBIDDEN)
    return agreements.view(agreements.draft(request, current_user, data), current_user)


@blp.route("/me/agreements", methods=["GET"])
@permission_required("can_rent")
@blp.arguments(AgreementListQuerySchema, location="query")
@blp.response(200, AgreementPageSchema)
def my_agreements(args):
    """Agreements the signed-in user is the renter of, newest first."""
    return _page_of(select(Agreement).where(Agreement.renter_id == current_user.id), args)


@blp.route("/owner/agreements", methods=["GET"])
@permission_required(*MANAGERS)
@blp.arguments(AgreementListQuerySchema, location="query")
@blp.response(200, AgreementPageSchema)
def owner_agreements(args):
    """Agreements on listings the user owns, or manages as the assigned agent."""
    query = (
        select(Agreement)
        .join(Listing, Listing.id == Agreement.listing_id)
        .where(or_(Listing.owner_id == current_user.id, Listing.agent_id == current_user.id))
    )
    return _page_of(query, args)


@blp.route("/agreements/<int:agreement_id>", methods=["GET"])
@permission_required("can_rent", *MANAGERS)
@blp.response(200, AgreementSchema)
def get_agreement(agreement_id):
    """One agreement with its full wording, for the two parties and the managing agent."""
    return agreements.view(_visible(agreement_id), current_user)


@blp.route("/agreements/<int:agreement_id>/sign", methods=["POST"])
@permission_required("can_rent", "can_list_properties", "can_list_vehicles")
@blp.arguments(SignSchema)
@blp.response(200, AgreementSchema)
def sign_agreement(data, agreement_id):
    """Sign by typing your full name as it appears on your account.

    The name, the time and the network address are recorded. When both sides have signed the
    agreement moves to awaiting payment and a PDF copy is saved.
    """
    agreements.expire_unsigned()
    agreement = agreements.load(agreement_id, lock=True)
    return agreements.view(
        agreements.sign(agreement, current_user, data["typed_name"]), current_user
    )


@blp.route("/agreements/<int:agreement_id>/pdf", methods=["GET"])
@permission_required("can_rent", *MANAGERS)
@blp.doc(responses={200: {"description": "The agreement as a PDF file"}})
def agreement_pdf_file(agreement_id):
    """Download the agreement as a PDF."""
    agreement = _visible(agreement_id)
    content = agreement_pdf.render(agreement, *agreements.party_labels(agreement))
    return Response(
        content,
        mimetype="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{agreement.number}.pdf"'},
    )
