"""Premium tracking: schedules, payments, due dates, overdue alerts."""
from datetime import date, timedelta

from flask import Blueprint, abort, request
from flask_jwt_extended import current_user, jwt_required

from extensions import db
from middleware import staff_required
from models import Customer, PaymentStatus, Policy, PremiumPayment
from schemas import PaymentCreateSchema, PaymentSchema, PaymentSettleSchema
from utils import apply_search, apply_sort, paginate

payment_bp = Blueprint("payments", __name__, url_prefix="/api/payments")

payment_schema = PaymentSchema()


def _scoped_query():
    query = PremiumPayment.query.join(Policy, PremiumPayment.policy_id == Policy.id)
    if not current_user.is_staff:
        own = current_user.customer
        if own is None:
            abort(403, description="No customer profile linked to this account")
        query = query.filter(Policy.customer_id == own.id)
    return query


def _get_scoped_payment(payment_id):
    payment = db.get_or_404(PremiumPayment, payment_id, description="Payment record not found"
    )
    if not current_user.is_staff:
        own = current_user.customer
        if own is None or payment.policy.customer_id != own.id:
            abort(403, description="You can only access your own payments")
    return payment


def _refresh_overdue(payments):
    """Flip pending instalments to overdue when their due date has passed."""
    changed = False
    for payment in payments:
        before = payment.payment_status
        if payment.refresh_status() != before:
            changed = True
    if changed:
        db.session.commit()


@payment_bp.get("")
@jwt_required()
def list_payments():
    query = _scoped_query().join(Customer, Policy.customer_id == Customer.id)
    query = apply_search(
        query,
        request.args.get("search"),
        Policy.policy_number,
        Customer.name,
        PremiumPayment.reference_number,
    )

    if (status := request.args.get("status")) in PaymentStatus.ALL:
        query = query.filter(PremiumPayment.payment_status == status)
    if policy_id := request.args.get("policy_id"):
        query = query.filter(PremiumPayment.policy_id == int(policy_id))
    if request.args.get("overdue") == "true":
        query = query.filter(
            PremiumPayment.payment_status != PaymentStatus.PAID,
            PremiumPayment.due_date < date.today(),
        )
    if due_before := request.args.get("due_before"):
        query = query.filter(PremiumPayment.due_date <= date.fromisoformat(due_before))

    query = apply_sort(
        query,
        PremiumPayment,
        allowed={"id", "amount", "due_date", "payment_date", "payment_status"},
        default="due_date",
        default_desc=False,
    )
    result = paginate(query, default_size=15)
    _refresh_overdue(result["items"])
    result["items"] = payment_schema.dump(result["items"], many=True)
    return result, 200


@payment_bp.post("")
@staff_required
def create_payment():
    """Add a premium instalment, or record one already collected."""
    data = PaymentCreateSchema().load(request.get_json() or {})

    policy = db.session.get(Policy, data["policy_id"])
    if policy is None:
        return {"error": "Policy not found"}, 404

    payment = PremiumPayment(
        policy_id=policy.id,
        amount=data["amount"],
        due_date=data["due_date"],
        payment_status=data["payment_status"],
        payment_method=data.get("payment_method"),
        reference_number=data.get("reference_number"),
        recorded_by_id=current_user.id,
    )
    if payment.payment_status == PaymentStatus.PAID:
        payment.payment_date = data.get("payment_date") or date.today()
    else:
        payment.payment_date = data.get("payment_date")
        payment.refresh_status()

    db.session.add(payment)
    db.session.commit()
    return {
        "message": "Premium record created",
        "payment": payment_schema.dump(payment),
    }, 201


@payment_bp.get("/<int:payment_id>")
@jwt_required()
def get_payment(payment_id):
    payment = _get_scoped_payment(payment_id)
    return {"payment": payment_schema.dump(payment)}, 200


@payment_bp.post("/<int:payment_id>/pay")
@jwt_required()
def settle_payment(payment_id):
    """Customers pay their own instalments; staff can record any payment."""
    payment = _get_scoped_payment(payment_id)
    data = PaymentSettleSchema().load(request.get_json() or {})

    if payment.payment_status == PaymentStatus.PAID:
        return {"error": "This instalment is already paid"}, 409

    payment.payment_status = PaymentStatus.PAID
    payment.payment_date = data.get("payment_date") or date.today()
    payment.payment_method = data["payment_method"]
    payment.reference_number = data.get("reference_number")
    payment.recorded_by_id = current_user.id
    db.session.commit()

    return {
        "message": f"Payment of {float(payment.amount):,.2f} recorded",
        "payment": payment_schema.dump(payment),
    }, 200


@payment_bp.delete("/<int:payment_id>")
@staff_required
def delete_payment(payment_id):
    """Remove a scheduled instalment. Settled payments stay for the audit trail."""
    payment = db.get_or_404(PremiumPayment, payment_id, description="Payment record not found"
    )
    if payment.payment_status == PaymentStatus.PAID:
        return {"error": "A paid instalment cannot be deleted"}, 409
    db.session.delete(payment)
    db.session.commit()
    return {"message": "Scheduled instalment removed"}, 200


@payment_bp.get("/due")
@jwt_required()
def due_payments():
    """Overdue instalments plus those due inside the alert window."""
    window = int(request.args.get("days", 15))
    horizon = date.today() + timedelta(days=window)

    payments = (
        _scoped_query()
        .filter(
            PremiumPayment.payment_status != PaymentStatus.PAID,
            PremiumPayment.due_date <= horizon,
        )
        .order_by(PremiumPayment.due_date.asc())
        .all()
    )
    _refresh_overdue(payments)

    overdue = [p for p in payments if p.due_date < date.today()]
    return {
        "window_days": window,
        "overdue_count": len(overdue),
        "overdue_amount": float(sum(p.amount for p in overdue)),
        "upcoming_count": len(payments) - len(overdue),
        "items": payment_schema.dump(payments, many=True),
    }, 200
