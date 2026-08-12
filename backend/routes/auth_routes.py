"""Authentication: registration, login, token refresh, profile."""
from flask import Blueprint, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    current_user,
    get_jwt_identity,
    jwt_required,
)

from extensions import db
from models import Customer, Role, User
from schemas import (
    LoginSchema,
    PasswordChangeSchema,
    RegisterSchema,
    UserSchema,
    UserUpdateSchema,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

user_schema = UserSchema()


def _tokens_for(user):
    """Access + refresh pair, with the role embedded for quick client checks."""
    claims = {"role": user.role, "name": user.name}
    return {
        "access_token": create_access_token(identity=user, additional_claims=claims),
        "refresh_token": create_refresh_token(identity=user, additional_claims=claims),
    }


@auth_bp.post("/register")
def register():
    """Public self-registration. Creates a customer login plus its profile."""
    data = RegisterSchema().load(request.get_json() or {})

    email = data["email"].lower().strip()
    if User.query.filter_by(email=email).first():
        return {"error": "An account with this email already exists"}, 409
    if Customer.query.filter_by(email=email).first():
        return {"error": "A customer with this email already exists"}, 409

    user = User(
        name=data["name"], email=email, role=Role.CUSTOMER, phone=data.get("phone")
    )
    user.set_password(data["password"])
    db.session.add(user)
    db.session.flush()  # assign user.id before linking the profile

    customer = Customer(
        name=data["name"],
        email=email,
        phone=data["phone"],
        dob=data.get("dob"),
        address=data.get("address"),
        city=data.get("city"),
        user_id=user.id,
    )
    db.session.add(customer)
    db.session.commit()

    return {
        "message": "Registration successful",
        "user": user_schema.dump(user),
        **_tokens_for(user),
    }, 201


@auth_bp.post("/login")
def login():
    data = LoginSchema().load(request.get_json() or {})
    user = User.query.filter_by(email=data["email"].lower().strip()).first()

    if user is None or not user.check_password(data["password"]):
        return {"error": "Invalid email or password"}, 401
    if not user.is_active:
        return {"error": "This account has been deactivated"}, 403

    return {
        "message": "Login successful",
        "user": user_schema.dump(user),
        **_tokens_for(user),
    }, 200


@auth_bp.post("/refresh")
@jwt_required(refresh=True)
def refresh():
    user = db.session.get(User, int(get_jwt_identity()))
    if user is None or not user.is_active:
        return {"error": "Account not found or deactivated"}, 401
    return {
        "access_token": create_access_token(
            identity=user, additional_claims={"role": user.role, "name": user.name}
        )
    }, 200


@auth_bp.get("/me")
@jwt_required()
def me():
    return {"user": user_schema.dump(current_user)}, 200


@auth_bp.put("/me")
@jwt_required()
def update_me():
    """Self-service profile edit. Role and status changes are admin-only."""
    data = UserUpdateSchema(only=("name", "phone")).load(request.get_json() or {})
    for field, value in data.items():
        setattr(current_user, field, value)
    # Keep the linked customer profile in step.
    if current_user.customer:
        if "name" in data:
            current_user.customer.name = data["name"]
        if "phone" in data and data["phone"]:
            current_user.customer.phone = data["phone"]
    db.session.commit()
    return {"message": "Profile updated", "user": user_schema.dump(current_user)}, 200


@auth_bp.post("/change-password")
@jwt_required()
def change_password():
    data = PasswordChangeSchema().load(request.get_json() or {})
    if not current_user.check_password(data["current_password"]):
        return {"error": "Current password is incorrect"}, 401
    current_user.set_password(data["new_password"])
    db.session.commit()
    return {"message": "Password changed successfully"}, 200
