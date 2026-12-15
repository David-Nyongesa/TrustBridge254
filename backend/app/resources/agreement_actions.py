from flask_jwt_extended import current_user
from flask_smorest import Blueprint, abort

from app.permissions import FORBIDDEN, permission_required
from app.schemas.agreements import AgreementSchema
from app.schemas.common import ReasonSchema
from app.schemas.lifecycle import (
    CancellationSchema,
    CancelResultSchema,
    HandoverInputSchema,
    HandoverSchema,
    NoticeSchema,
)
from app.services import agreements, lifecycle

blp = Blueprint(
    "agreement_actions",
    __name__,
    url_prefix="/api/agreements",
    description="Handovers, notice and cancellation",
)

MANAGERS = ("can_list_properties", "can_list_vehicles", "can_manage_for_landlords")
PARTIES = ("can_rent", "can_list_properties", "can_list_vehicles")


def _party(agreement_id: int, *sides: str, lock: bool = True):
    agreements.expire_unsigned()
    agreement = agreements.load(agreement_id, lock=lock)
    if agreements.side_of(current_user, agreement) not in sides:
        abort(403, message=FORBIDDEN)
    return agreement


@blp.route("/<int:agreement_id>/handovers", methods=["GET"])
@permission_required("can_rent", *MANAGERS)
@blp.response(200, HandoverSchema(many=True))
def list_handovers(agreement_id):
    """Move-in and move-out records, or pick-up and return checklists, in the order made."""
    agreement = _party(agreement_id, "owner", "renter", "manager", lock=False)
    return lifecycle.handovers(agreement)


@blp.route("/<int:agreement_id>/handovers", methods=["POST"])
@permission_required(*MANAGERS)
@blp.arguments(HandoverInputSchema)
@blp.response(201, HandoverSchema)
def record_handover(data, agreement_id):
    """Record a handover for the renter to confirm.

    A tenancy uses `move_in` and `move_out`; a hire uses `pickup` and `return` with the odometer
    reading, the fuel level and photos. The agreement must be active, and the closing record
    can list deposit deductions. Photos come from `POST /api/uploads/handover-photo`.
    """
    agreement = _party(agreement_id, "owner", "manager")
    return lifecycle.record_handover(agreement, current_user, data)


@blp.route("/<int:agreement_id>/handovers/<stage>/confirm", methods=["POST"])
@permission_required("can_rent")
@blp.response(200, HandoverSchema)
def confirm_handover(agreement_id, stage):
    """The renter confirms a record is correct. Confirming the closing record ends the agreement."""
    agreement = _party(agreement_id, "renter")
    return lifecycle.confirm_handover(agreement, current_user, stage)


@blp.route("/<int:agreement_id>/notice", methods=["POST"])
@permission_required(*PARTIES)
@blp.arguments(NoticeSchema)
@blp.response(200, AgreementSchema)
def give_notice(data, agreement_id):
    """Give notice on a tenancy. The move-out day must respect the agreement's notice period."""
    agreement = _party(agreement_id, "owner", "renter")
    lifecycle.give_notice(agreement, current_user, data["move_out_date"], data["reason"])
    return agreements.view(agreement, current_user)


@blp.route("/<int:agreement_id>/cancellation", methods=["GET"])
@permission_required(*PARTIES)
@blp.response(200, CancellationSchema)
def preview_cancellation(agreement_id):
    """What cancelling now would mean for you under the agreement's cancellation policy."""
    agreement = _party(agreement_id, "owner", "renter")
    return lifecycle.cancellation_terms(agreement, current_user)


@blp.route("/<int:agreement_id>/cancel", methods=["POST"])
@permission_required(*PARTIES)
@blp.arguments(ReasonSchema)
@blp.response(200, CancelResultSchema)
def cancel_agreement(data, agreement_id):
    """Cancel before the start. The owner's cancellation always refunds in full; the renter's
    follows the policy stored in the agreement."""
    agreement = _party(agreement_id, "owner", "renter")
    terms = lifecycle.cancel(agreement, current_user, data["reason"])
    return {"agreement": agreements.view(agreement, current_user), "cancellation": terms}
