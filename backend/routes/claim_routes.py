"""Claim workflow: submit -> verify -> approve/reject."""
from datetime import datetime, timezone

from flask import Blueprint, abort, request
from flask_jwt_extended import current_user, jwt_required

from extensions import db
from middleware import admin_required, staff_required
from models import Claim, ClaimStatus, Customer, Policy, PolicyStatus, Role, User
from schemas import (
    ClaimAssignSchema,
    ClaimCreateSchema,
    ClaimReviewSchema,
    ClaimSchema,
    DocumentSchema,
)
from utils import apply_search, apply_sort, generate_reference, paginate

claim_bp = Blueprint("claims", __name__, url_prefix="/api/claims")

claim_schema = ClaimSchema()


def _scoped_query():
    query = Claim.query.join(Policy, Claim.policy_id == Policy.id)
    if not current_user.is_staff:
        own = current_user.customer
        if own is None:
            abort(403, description="No customer profile linked to this account")
        query = query.filter(Policy.customer_id == own.id)
    return query


def _get_scoped_claim(claim_id):
    claim = db.get_or_404(Claim, claim_id, description="Claim not found")
    if not current_user.is_staff:
        own = current_user.customer
        if own is None or claim.policy.customer_id != own.id:
            abort(403, description="You can only access your own claims")
    return claim


@claim_bp.get("")
@jwt_required()
def list_claims():
    query = _scoped_query().join(Customer, Policy.customer_id == Customer.id)
    query = apply_search(
        query,
        request.args.get("search"),
        Claim.claim_number,
        Policy.policy_number,
        Customer.name,
    )

    if (status := request.args.get("status")) in ClaimStatus.ALL:
        query = query.filter(Claim.status == status)
    if request.args.get("open") == "true":
        query = query.filter(Claim.status.in_(ClaimStatus.OPEN))
    if policy_id := request.args.get("policy_id"):
        query = query.filter(Claim.policy_id == int(policy_id))
    if assigned_to := request.args.get("assigned_to_id"):
        query = query.filter(Claim.assigned_to_id == int(assigned_to))
    if request.args.get("assigned_to_me") == "true":
        query = query.filter(Claim.assigned_to_id == current_user.id)

    query = apply_sort(
        query,
        Claim,
        allowed={"id", "claim_number", "claim_amount", "submission_date", "status"},
        default="submission_date",
    )
    return paginate(query, claim_schema), 200


@claim_bp.post("")
@jwt_required()
def submit_claim():
    """Customers claim on their own policies; staff may file on their behalf."""
    data = ClaimCreateSchema().load(request.get_json() or {})

    policy = db.session.get(Policy, data["policy_id"])
    if policy is None:
        return {"error": "Policy not found"}, 404

    if not current_user.is_staff:
        own = current_user.customer
        if own is None or policy.customer_id != own.id:
            return {"error": "You can only claim against your own policies"}, 403

    policy.refresh_status()
    if policy.status != PolicyStatus.ACTIVE:
        return {
            "error": f"Cannot claim against a policy that is {policy.status}"
        }, 400
    if data["claim_amount"] > policy.sum_assured and policy.sum_assured > 0:
        return {
            "error": "Validation failed",
            "fields": {
                "claim_amount": [
                    f"Claim exceeds the sum assured of {float(policy.sum_assured):,.2f}"
                ]
            },
        }, 422

    claim = Claim(
        claim_number=generate_reference("CLM"),
        claim_amount=data["claim_amount"],
        reason=data["reason"],
        status=ClaimStatus.SUBMITTED,
        policy_id=policy.id,
        submitted_by_id=current_user.id,
    )
    db.session.add(claim)
    db.session.commit()
    return {
        "message": "Claim submitted successfully",
        "claim": claim_schema.dump(claim),
    }, 201


@claim_bp.get("/<int:claim_id>")
@jwt_required()
def get_claim(claim_id):
    claim = _get_scoped_claim(claim_id)
    return {
        "claim": claim_schema.dump(claim),
        "documents": DocumentSchema().dump(claim.documents, many=True),
    }, 200


@claim_bp.post("/<int:claim_id>/review")
@staff_required
def review_claim(claim_id):
    """Move a claim to under_review, approved, or rejected."""
    claim = db.get_or_404(Claim, claim_id, description="Claim not found")
    data = ClaimReviewSchema().load(request.get_json() or {})

    if claim.status in (ClaimStatus.APPROVED, ClaimStatus.REJECTED):
        return {
            "error": f"This claim was already {claim.status} and cannot be changed"
        }, 409

    if data["status"] == ClaimStatus.APPROVED:
        if data["approved_amount"] > claim.claim_amount:
            return {
                "error": "Validation failed",
                "fields": {
                    "approved_amount": ["Cannot approve more than the claimed amount"]
                },
            }, 422
        claim.approved_amount = data["approved_amount"]

    claim.status = data["status"]
    claim.review_notes = data.get("review_notes")
    claim.reviewed_by_id = current_user.id
    claim.reviewed_at = datetime.now(timezone.utc)
    db.session.commit()

    return {
        "message": f"Claim {claim.claim_number} marked as {claim.status}",
        "claim": claim_schema.dump(claim),
    }, 200


@claim_bp.post("/<int:claim_id>/assign")
@admin_required
def assign_claim(claim_id):
    """Admins route a claim to a specific agent."""
    claim = db.get_or_404(Claim, claim_id, description="Claim not found")
    data = ClaimAssignSchema().load(request.get_json() or {})

    agent_id = data["assigned_to_id"]
    if agent_id is not None:
        agent = db.session.get(User, agent_id)
        if agent is None or agent.role not in Role.STAFF:
            return {"error": "Assignee must be an existing agent or admin"}, 400

    claim.assigned_to_id = agent_id
    db.session.commit()
    return {"message": "Claim assignment updated", "claim": claim_schema.dump(claim)}, 200


@claim_bp.post("/<int:claim_id>/documents/<int:document_id>/verify")
@staff_required
def verify_claim_document(claim_id, document_id):
    """Mark a supporting document as verified during claim review."""
    claim = db.get_or_404(Claim, claim_id, description="Claim not found")
    document = next((d for d in claim.documents if d.id == document_id), None)
    if document is None:
        return {"error": "Document not found on this claim"}, 404

    payload = request.get_json(silent=True) or {}
    document.is_verified = bool(payload.get("is_verified", True))
    db.session.commit()
    return {
        "message": "Document verification updated",
        "document": DocumentSchema().dump(document),
    }, 200
