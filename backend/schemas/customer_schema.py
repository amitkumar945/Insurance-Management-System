from marshmallow import Schema, fields, validate


class CustomerSchema(Schema):
    id = fields.Int(dump_only=True)
    name = fields.Str()
    email = fields.Email()
    phone = fields.Str()
    dob = fields.Date(allow_none=True)
    address = fields.Str(allow_none=True)
    city = fields.Str(allow_none=True)
    is_active = fields.Bool()
    created_at = fields.DateTime(dump_only=True)
    user_id = fields.Int(allow_none=True, dump_only=True)

    policy_count = fields.Function(lambda c: len(c.policies), dump_only=True)
    active_policy_count = fields.Function(
        lambda c: sum(1 for p in c.policies if p.status == "active"), dump_only=True
    )
    document_count = fields.Function(lambda c: len(c.documents), dump_only=True)


class CustomerCreateSchema(Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    email = fields.Email(required=True)
    phone = fields.Str(required=True, validate=validate.Length(min=7, max=20))
    dob = fields.Date(allow_none=True)
    address = fields.Str(allow_none=True, validate=validate.Length(max=500))
    city = fields.Str(allow_none=True, validate=validate.Length(max=80))
    # Optional: also create a login for this customer.
    create_login = fields.Bool(load_default=False)
    password = fields.Str(load_only=True, validate=validate.Length(min=8, max=72))


class CustomerUpdateSchema(Schema):
    name = fields.Str(validate=validate.Length(min=2, max=120))
    email = fields.Email()
    phone = fields.Str(validate=validate.Length(min=7, max=20))
    dob = fields.Date(allow_none=True)
    address = fields.Str(allow_none=True, validate=validate.Length(max=500))
    city = fields.Str(allow_none=True, validate=validate.Length(max=80))
    is_active = fields.Bool()
