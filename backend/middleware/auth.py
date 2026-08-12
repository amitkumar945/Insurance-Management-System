"""JWT identity loading and role-based authorization decorators."""
from functools import wraps

from flask import abort
from flask_jwt_extended import current_user, jwt_required, verify_jwt_in_request

from extensions import jwt
from models import Role, User


@jwt.user_identity_loader
def _user_identity_lookup(user):
    """Accept either a User instance or a raw id; JWT `sub` must be a string."""
    return str(user.id) if isinstance(user, User) else str(user)


@jwt.user_lookup_loader
def _user_lookup_callback(_jwt_header, jwt_data):
    """Resolve the token subject into a User, exposed as `current_user`."""
    identity = jwt_data["sub"]
    return User.query.filter_by(id=int(identity), is_active=True).one_or_none()


@jwt.user_lookup_error_loader
def _user_lookup_error(_jwt_header, _jwt_data):
    return {"error": "Account not found or deactivated"}, 401


@jwt.expired_token_loader
def _expired_token(_jwt_header, _jwt_data):
    return {"error": "Token has expired", "code": "token_expired"}, 401


@jwt.invalid_token_loader
def _invalid_token(reason):
    return {"error": "Invalid token", "detail": str(reason)}, 401


@jwt.unauthorized_loader
def _missing_token(reason):
    return {"error": "Authorization required", "detail": str(reason)}, 401


def role_required(*roles):
    """Allow the request only for the listed roles.

    Usage::

        @role_required(Role.ADMIN, Role.AGENT)
        def handler(): ...
    """

    def decorator(fn):
        @wraps(fn)
        @jwt_required()
        def wrapper(*args, **kwargs):
            if current_user is None:
                abort(401, description="Authentication required")
            if roles and current_user.role not in roles:
                abort(
                    403,
                    description=(
                        f"Role '{current_user.role}' is not allowed to perform "
                        "this action"
                    ),
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def admin_required(fn):
    return role_required(Role.ADMIN)(fn)


def agent_required(fn):
    return role_required(Role.AGENT)(fn)


def staff_required(fn):
    """Admins and agents (i.e. everyone except customers)."""
    return role_required(*Role.STAFF)(fn)


def customer_scope_or_403(customer_id):
    """Guard a customer-owned resource.

    Staff may act on any customer. A customer login may only touch the customer
    record it is linked to.
    """
    verify_jwt_in_request()
    if current_user is None:
        abort(401, description="Authentication required")
    if current_user.is_staff:
        return
    own = current_user.customer
    if own is None or own.id != int(customer_id):
        abort(403, description="You can only access your own records")


def current_customer_id():
    """The customer id tied to the logged-in user, or None for staff."""
    if current_user is not None and current_user.customer is not None:
        return current_user.customer.id
    return None
