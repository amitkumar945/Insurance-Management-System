"""Policy management: creation, renewal, cancellation, expiry alerts."""
from datetime import date, timedelta

from flask import Blueprint, abort, request, send_file
from flask_jwt_extended import current_user, jwt_required

from extensions import db
from middleware import staff_required
from models import Customer, PaymentStatus, Policy, PolicyStatus, PremiumPayment
from schemas import PolicyCreateSchema, PolicyRenewSchema, PolicySchema, PolicyUpdateSchema
from services import build_policy_pdf
from utils import add_months, apply_search, apply_sort, generate_reference, paginate

policy_bp = Blueprint("policies", __name__, url_prefix="/api/policies")

policy_schema = PolicySchema()


def _scoped_query():
    """Customers only ever see their own policies."""
    query = Policy.query
    if not current_user.is_staff:
        customer = current_user.customer
        if customer is None:
            abort(403, description="No customer profile linked to this account")
        query = query.filter(Policy.customer_id == customer.id)
    return query


def _get_scoped_policy(policy_id):
    policy = db.get_or_404(Policy, policy_id, description="Policy not found")
    if not current_user.is_staff:
        own = current_user.customer
        if own is None or policy.customer_id != own.id:
            abort(403, description="You can only access your own policies")
    return policy


def _generate_schedule(policy, installments):
    """Split the annual premium into monthly instalments across the term."""
    per_installment = round(float(policy.premium_amount) / installments, 2)
    for index in range(installments):
        due = add_months(policy.start_date, index)
        if due > policy.end_date:
            break
        db.session.add(
            PremiumPayment(
                policy_id=policy.id,
                amount=per_installment,
                due_date=due,
                payment_status=PaymentStatus.PENDING,
            )
        )


@policy_bp.get("")
@jwt_required()
def list_policies():
    query = _scoped_query().join(Customer, Policy.customer_id == Customer.id)
    query = apply_search(
        query, request.args.get("search"), Policy.policy_number, Customer.name
    )

    if (status := request.args.get("status")) in PolicyStatus.ALL:
        query = query.filter(Policy.status == status)
    if policy_type := request.args.get("policy_type"):
        query = query.filter(Policy.policy_type == policy_type)
    if customer_id := request.args.get("customer_id"):
        query = query.filter(Policy.customer_id == int(customer_id))
    if request.args.get("expiring") == "true":
        window = int(request.args.get("days", 30))
        query = query.filter(
            Policy.status == PolicyStatus.ACTIVE,
            Policy.end_date <= date.today() + timedelta(days=window),
            Policy.end_date >= date.today(),
        )

    query = apply_sort(
        query,
        Policy,
        allowed={"id", "policy_number", "premium_amount", "start_date", "end_date",
                 "created_at", "status"},
    )
    return paginate(query, policy_schema), 200


@policy_bp.post("")
@staff_required
def create_policy():
    data = PolicyCreateSchema().load(request.get_json() or {})

    customer = db.session.get(Customer, data["customer_id"])
    if customer is None:
        return {"error": "Customer not found"}, 404
    if not customer.is_active:
        return {"error": "Cannot create a policy for a deactivated customer"}, 400

    policy = Policy(
        policy_number=generate_reference("POL"),
        policy_type=data["policy_type"],
        premium_amount=data["premium_amount"],
        sum_assured=data.get("sum_assured", 0),
        start_date=data["start_date"],
        end_date=data["end_date"],
        notes=data.get("notes"),
        customer_id=customer.id,
        created_by_id=current_user.id,
        status=(
            PolicyStatus.ACTIVE
            if data["end_date"] >= date.today()
            else PolicyStatus.EXPIRED
        ),
    )
    db.session.add(policy)
    db.session.flush()

    if data.get("generate_schedule"):
        _generate_schedule(policy, data.get("installments", 12))

    db.session.commit()
    return {
        "message": "Policy created successfully",
        "policy": policy_schema.dump(policy),
    }, 201


@policy_bp.get("/<int:policy_id>")
@jwt_required()
def get_policy(policy_id):
    policy = _get_scoped_policy(policy_id)
    policy.refresh_status()
    db.session.commit()
    return {"policy": policy_schema.dump(policy)}, 200


@policy_bp.put("/<int:policy_id>")
@staff_required
def update_policy(policy_id):
    policy = db.get_or_404(Policy, policy_id, description="Policy not found")
    data = PolicyUpdateSchema().load(request.get_json() or {})

    start = data.get("start_date", policy.start_date)
    end = data.get("end_date", policy.end_date)
    if end <= start:
        return {
            "error": "Validation failed",
            "fields": {"end_date": ["End date must be after the start date"]},
        }, 422

    for field, value in data.items():
        setattr(policy, field, value)
    db.session.commit()
    return {"message": "Policy updated", "policy": policy_schema.dump(policy)}, 200


@policy_bp.post("/<int:policy_id>/renew")
@staff_required
def renew_policy(policy_id):
    """Extend the term and reschedule premiums from the old end date."""
    policy = db.get_or_404(Policy, policy_id, description="Policy not found")
    data = PolicyRenewSchema().load(request.get_json() or {})

    if policy.status == PolicyStatus.CANCELLED:
        return {"error": "A cancelled policy cannot be renewed"}, 400
    if data["end_date"] <= policy.end_date:
        return {
            "error": "Validation failed",
            "fields": {"end_date": ["The new end date must extend the current term"]},
        }, 422

    previous_end = policy.end_date
    policy.start_date = previous_end
    policy.end_date = data["end_date"]
    policy.status = PolicyStatus.ACTIVE
    if "premium_amount" in data:
        policy.premium_amount = data["premium_amount"]

    months = max(1, round((data["end_date"] - previous_end).days / 30))
    _generate_schedule(policy, min(months, 60))

    db.session.commit()
    return {
        "message": f"Policy renewed until {policy.end_date.isoformat()}",
        "policy": policy_schema.dump(policy),
    }, 200


@policy_bp.post("/<int:policy_id>/cancel")
@staff_required
def cancel_policy(policy_id):
    policy = db.get_or_404(Policy, policy_id, description="Policy not found")
    if policy.status == PolicyStatus.CANCELLED:
        return {"error": "This policy is already cancelled"}, 400

    open_claims = [claim for claim in policy.claims if claim.is_open]
    if open_claims:
        return {
            "error": (
                f"Cannot cancel: {len(open_claims)} claim(s) are still open. "
                "Settle them first."
            )
        }, 409

    policy.status = PolicyStatus.CANCELLED
    # Drop instalments that were never paid; keep the settled history.
    for payment in policy.payments:
        if payment.payment_status in (PaymentStatus.PENDING, PaymentStatus.OVERDUE):
            db.session.delete(payment)

    db.session.commit()
    return {"message": "Policy cancelled", "policy": policy_schema.dump(policy)}, 200


@policy_bp.get("/expiring")
@jwt_required()
def expiring_policies():
    """Policies lapsing inside the notification window (default 30 days)."""
    window = int(request.args.get("days", 30))
    cutoff = date.today() + timedelta(days=window)
    policies = (
        _scoped_query()
        .filter(
            Policy.status == PolicyStatus.ACTIVE,
            Policy.end_date <= cutoff,
            Policy.end_date >= date.today(),
        )
        .order_by(Policy.end_date.asc())
        .all()
    )
    return {
        "window_days": window,
        "count": len(policies),
        "items": policy_schema.dump(policies, many=True),
    }, 200


@policy_bp.get("/<int:policy_id>/document")
@jwt_required()
def download_policy_document(policy_id):
    """Generate the policy schedule as a PDF on demand."""
    policy = _get_scoped_policy(policy_id)
    buffer = build_policy_pdf(policy)
    return send_file(
        buffer,
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"{policy.policy_number}.pdf",
    )
