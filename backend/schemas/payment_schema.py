from marshmallow import Schema, fields, validate

from models import PaymentStatus

METHODS = ("card", "netbanking", "upi", "cash", "cheque", "bank_transfer")


class PaymentSchema(Schema):
    id = fields.Int(dump_only=True)
    amount = fields.Decimal(as_string=False)
    due_date = fields.Date()
    payment_date = fields.Date(allow_none=True)
    payment_status = fields.Str()
    payment_method = fields.Str(allow_none=True)
    reference_number = fields.Str(allow_none=True)
    created_at = fields.DateTime(dump_only=True)
    policy_id = fields.Int()

    policy_number = fields.Function(
        lambda p: p.policy.policy_number if p.policy else None, dump_only=True
    )
    customer_id = fields.Function(
        lambda p: p.policy.customer_id if p.policy else None, dump_only=True
    )
    customer_name = fields.Function(
        lambda p: p.policy.customer.name if p.policy and p.policy.customer else None,
        dump_only=True,
    )
    is_overdue = fields.Bool(dump_only=True)


class PaymentCreateSchema(Schema):
    """Schedule an instalment, or record one that is already paid."""

    policy_id = fields.Int(required=True)
    amount = fields.Decimal(
        required=True, validate=validate.Range(min=1), as_string=False
    )
    due_date = fields.Date(required=True)
    payment_date = fields.Date(allow_none=True)
    payment_status = fields.Str(
        load_default=PaymentStatus.PENDING, validate=validate.OneOf(PaymentStatus.ALL)
    )
    payment_method = fields.Str(allow_none=True, validate=validate.OneOf(METHODS))
    reference_number = fields.Str(allow_none=True, validate=validate.Length(max=60))


class PaymentSettleSchema(Schema):
    """Mark an existing instalment as paid."""

    payment_method = fields.Str(required=True, validate=validate.OneOf(METHODS))
    reference_number = fields.Str(allow_none=True, validate=validate.Length(max=60))
    payment_date = fields.Date(allow_none=True)
