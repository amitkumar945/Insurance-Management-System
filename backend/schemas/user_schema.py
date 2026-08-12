from marshmallow import Schema, fields, validate

from models import Role

PASSWORD_RULE = validate.Length(
    min=8, max=72, error="Password must be between 8 and 72 characters"
)


class UserSchema(Schema):
    """Read-only representation. The password hash is never exposed."""

    id = fields.Int(dump_only=True)
    name = fields.Str()
    email = fields.Email()
    role = fields.Str()
    phone = fields.Str(allow_none=True)
    is_active = fields.Bool()
    created_at = fields.DateTime(dump_only=True)
    customer_id = fields.Function(
        lambda user: user.customer.id if user.customer else None, dump_only=True
    )


class RegisterSchema(Schema):
    """Public self-registration; always creates a customer account."""

    name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    email = fields.Email(required=True)
    password = fields.Str(required=True, load_only=True, validate=PASSWORD_RULE)
    phone = fields.Str(required=True, validate=validate.Length(min=7, max=20))
    dob = fields.Date(allow_none=True)
    address = fields.Str(allow_none=True, validate=validate.Length(max=500))
    city = fields.Str(allow_none=True, validate=validate.Length(max=80))


class LoginSchema(Schema):
    email = fields.Email(required=True)
    password = fields.Str(required=True, load_only=True)


class UserCreateSchema(Schema):
    """Admin-only staff creation."""

    name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    email = fields.Email(required=True)
    password = fields.Str(required=True, load_only=True, validate=PASSWORD_RULE)
    phone = fields.Str(allow_none=True, validate=validate.Length(max=20))
    role = fields.Str(required=True, validate=validate.OneOf(Role.ALL))


class UserUpdateSchema(Schema):
    name = fields.Str(validate=validate.Length(min=2, max=120))
    phone = fields.Str(allow_none=True, validate=validate.Length(max=20))
    role = fields.Str(validate=validate.OneOf(Role.ALL))
    is_active = fields.Bool()


class PasswordChangeSchema(Schema):
    current_password = fields.Str(required=True, load_only=True)
    new_password = fields.Str(required=True, load_only=True, validate=PASSWORD_RULE)
