"""Admin-only employee/user management."""
from flask import Blueprint, request
from flask_jwt_extended import current_user

from extensions import db
from middleware import admin_required, staff_required
from models import Role, User
from schemas import UserCreateSchema, UserSchema, UserUpdateSchema
from utils import apply_search, apply_sort, paginate

user_bp = Blueprint("users", __name__, url_prefix="/api/users")

user_schema = UserSchema()


@user_bp.get("")
@admin_required
def list_users():
    query = User.query
    query = apply_search(query, request.args.get("search"), User.name, User.email)
    if (role := request.args.get("role")) in Role.ALL:
        query = query.filter(User.role == role)
    if (status := request.args.get("status")) in ("active", "inactive"):
        query = query.filter(User.is_active.is_(status == "active"))

    query = apply_sort(query, User, allowed={"id", "name", "email", "role", "created_at"})
    return paginate(query, user_schema), 200


@user_bp.get("/agents")
@staff_required
def list_agents():
    """Lightweight list used to populate claim-assignment dropdowns."""
    agents = (
        User.query.filter(User.role.in_(Role.STAFF), User.is_active.is_(True))
        .order_by(User.name)
        .all()
    )
    return {"items": user_schema.dump(agents, many=True)}, 200


@user_bp.post("")
@admin_required
def create_user():
    """Create an employee account (admin or agent)."""
    data = UserCreateSchema().load(request.get_json() or {})
    email = data["email"].lower().strip()

    if User.query.filter_by(email=email).first():
        return {"error": "A user with this email already exists"}, 409

    user = User(
        name=data["name"], email=email, role=data["role"], phone=data.get("phone")
    )
    user.set_password(data["password"])
    db.session.add(user)
    db.session.commit()
    return {"message": "User created", "user": user_schema.dump(user)}, 201


@user_bp.get("/<int:user_id>")
@admin_required
def get_user(user_id):
    user = db.get_or_404(User, user_id, description="User not found")
    return {"user": user_schema.dump(user)}, 200


@user_bp.put("/<int:user_id>")
@admin_required
def update_user(user_id):
    user = db.get_or_404(User, user_id, description="User not found")
    data = UserUpdateSchema().load(request.get_json() or {})

    # Guard against an admin locking themselves out.
    if user.id == current_user.id:
        if data.get("role", user.role) != Role.ADMIN:
            return {"error": "You cannot change your own role"}, 400
        if data.get("is_active", True) is False:
            return {"error": "You cannot deactivate your own account"}, 400

    for field, value in data.items():
        setattr(user, field, value)
    db.session.commit()
    return {"message": "User updated", "user": user_schema.dump(user)}, 200


@user_bp.delete("/<int:user_id>")
@admin_required
def deactivate_user(user_id):
    user = db.get_or_404(User, user_id, description="User not found")
    if user.id == current_user.id:
        return {"error": "You cannot deactivate your own account"}, 400

    user.is_active = False
    db.session.commit()
    return {"message": f"{user.name}'s account has been deactivated"}, 200
