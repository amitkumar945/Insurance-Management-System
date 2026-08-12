"""Customer management: registration by staff, search, profile, history."""
from flask import Blueprint, request
from flask_jwt_extended import current_user, jwt_required

from extensions import db
from middleware import admin_required, customer_scope_or_403, staff_required
from models import Claim, Customer, Policy, PremiumPayment, Role, User
from schemas import (
    ClaimSchema,
    CustomerCreateSchema,
    CustomerSchema,
    CustomerUpdateSchema,
    DocumentSchema,
    PaymentSchema,
    PolicySchema,
)
from utils import apply_search, apply_sort, paginate

customer_bp = Blueprint("customers", __name__, url_prefix="/api/customers")

customer_schema = CustomerSchema()


@customer_bp.get("")
@staff_required
def list_customers():
    """Paginated, searchable customer list. Staff only."""
    query = Customer.query
    query = apply_search(
        query,
        request.args.get("search"),
        Customer.name,
        Customer.email,
        Customer.phone,
        Customer.city,
    )
    if (status := request.args.get("status")) in ("active", "inactive"):
        query = query.filter(Customer.is_active.is_(status == "active"))
    if city := request.args.get("city"):
        query = query.filter(Customer.city.ilike(f"%{city}%"))

    query = apply_sort(
        query, Customer, allowed={"id", "name", "email", "created_at", "city"}
    )
    return paginate(query, customer_schema), 200


@customer_bp.post("")
@staff_required
def create_customer():
    """Register a customer, optionally with a login account."""
    data = CustomerCreateSchema().load(request.get_json() or {})
    email = data["email"].lower().strip()

    if Customer.query.filter_by(email=email).first():
        return {"error": "A customer with this email already exists"}, 409

    customer = Customer(
        name=data["name"],
        email=email,
        phone=data["phone"],
        dob=data.get("dob"),
        address=data.get("address"),
        city=data.get("city"),
        created_by_id=current_user.id,
    )

    if data.get("create_login"):
        password = data.get("password")
        if not password:
            return {
                "error": "A password is required when creating a login",
                "fields": {"password": ["Required when create_login is true"]},
            }, 422
        if User.query.filter_by(email=email).first():
            return {"error": "A user account with this email already exists"}, 409
        user = User(
            name=data["name"], email=email, role=Role.CUSTOMER, phone=data["phone"]
        )
        user.set_password(password)
        db.session.add(user)
        db.session.flush()
        customer.user_id = user.id

    db.session.add(customer)
    db.session.commit()
    return {
        "message": "Customer registered successfully",
        "customer": customer_schema.dump(customer),
    }, 201


@customer_bp.get("/<int:customer_id>")
@jwt_required()
def get_customer(customer_id):
    customer_scope_or_403(customer_id)
    customer = db.get_or_404(Customer, customer_id, description="Customer not found")
    return {"customer": customer_schema.dump(customer)}, 200


@customer_bp.put("/<int:customer_id>")
@jwt_required()
def update_customer(customer_id):
    """Staff may edit anything; a customer may edit their own contact details."""
    customer_scope_or_403(customer_id)
    customer = db.get_or_404(Customer, customer_id, description="Customer not found")

    fields = ("name", "email", "phone", "dob", "address", "city", "is_active")
    if not current_user.is_staff:
        fields = ("name", "phone", "address", "city")
    data = CustomerUpdateSchema(only=fields).load(request.get_json() or {})

    if "email" in data:
        new_email = data["email"].lower().strip()
        clash = Customer.query.filter(
            Customer.email == new_email, Customer.id != customer.id
        ).first()
        if clash:
            return {"error": "Another customer already uses this email"}, 409
        data["email"] = new_email

    for field, value in data.items():
        setattr(customer, field, value)
    db.session.commit()
    return {
        "message": "Customer updated",
        "customer": customer_schema.dump(customer),
    }, 200


@customer_bp.delete("/<int:customer_id>")
@admin_required
def deactivate_customer(customer_id):
    """Soft delete: keeps policy and claim history intact for auditing."""
    customer = db.get_or_404(Customer, customer_id, description="Customer not found")
    customer.is_active = False
    if customer.user:
        customer.user.is_active = False
    db.session.commit()
    return {"message": f"Customer '{customer.name}' deactivated"}, 200


@customer_bp.get("/<int:customer_id>/history")
@jwt_required()
def customer_history(customer_id):
    """Everything attached to one customer, for the profile page."""
    customer_scope_or_403(customer_id)
    customer = db.get_or_404(Customer, customer_id, description="Customer not found")

    policies = (
        Policy.query.filter_by(customer_id=customer_id)
        .order_by(Policy.created_at.desc())
        .all()
    )
    policy_ids = [policy.id for policy in policies]

    claims = (
        Claim.query.filter(Claim.policy_id.in_(policy_ids))
        .order_by(Claim.submission_date.desc())
        .all()
        if policy_ids
        else []
    )
    payments = (
        PremiumPayment.query.filter(PremiumPayment.policy_id.in_(policy_ids))
        .order_by(PremiumPayment.due_date.desc())
        .all()
        if policy_ids
        else []
    )

    return {
        "customer": customer_schema.dump(customer),
        "policies": PolicySchema().dump(policies, many=True),
        "claims": ClaimSchema().dump(claims, many=True),
        "payments": PaymentSchema().dump(payments, many=True),
        "documents": DocumentSchema().dump(customer.documents, many=True),
        "summary": {
            "total_policies": len(policies),
            "active_policies": sum(1 for p in policies if p.status == "active"),
            "total_claims": len(claims),
            "approved_claims": sum(1 for c in claims if c.status == "approved"),
            "total_paid": float(
                sum(p.amount for p in payments if p.payment_status == "paid")
            ),
            "outstanding": float(
                sum(p.amount for p in payments if p.payment_status != "paid")
            ),
        },
    }, 200
