from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from models import PolicyStatus, PolicyType


class PolicySchema(Schema):
    id = fields.Int(dump_only=True)
    policy_number = fields.Str(dump_only=True)
    policy_type = fields.Str()
    premium_amount = fields.Decimal(as_string=False)
    sum_assured = fields.Decimal(as_string=False)
    start_date = fields.Date()
    end_date = fields.Date()
    status = fields.Str()
    notes = fields.Str(allow_none=True)
    created_at = fields.DateTime(dump_only=True)
    customer_id = fields.Int()

    customer_name = fields.Function(
        lambda p: p.customer.name if p.customer else None, dump_only=True
    )
    days_to_expiry = fields.Int(dump_only=True)
    claim_count = fields.Function(lambda p: len(p.claims), dump_only=True)
    paid_amount = fields.Function(
        lambda p: float(
            sum(pay.amount for pay in p.payments if pay.payment_status == "paid")
        ),
        dump_only=True,
    )
    pending_amount = fields.Function(
        lambda p: float(
            sum(pay.amount for pay in p.payments if pay.payment_status != "paid")
        ),
        dump_only=True,
    )


class PolicyCreateSchema(Schema):
    customer_id = fields.Int(required=True)
    policy_type = fields.Str(required=True, validate=validate.OneOf(PolicyType.ALL))
    premium_amount = fields.Decimal(
        required=True, validate=validate.Range(min=1), as_string=False
    )
    sum_assured = fields.Decimal(
        load_default=0, validate=validate.Range(min=0), as_string=False
    )
    start_date = fields.Date(required=True)
    end_date = fields.Date(required=True)
    notes = fields.Str(allow_none=True, validate=validate.Length(max=1000))
    # Optionally generate a premium schedule with the policy.
    generate_schedule = fields.Bool(load_default=True)
    installments = fields.Int(load_default=12, validate=validate.Range(min=1, max=60))

    @validates_schema
    def check_dates(self, data, **kwargs):
        if data["end_date"] <= data["start_date"]:
            raise ValidationError(
                "End date must be after the start date", field_name="end_date"
            )


class PolicyUpdateSchema(Schema):
    policy_type = fields.Str(validate=validate.OneOf(PolicyType.ALL))
    premium_amount = fields.Decimal(validate=validate.Range(min=1), as_string=False)
    sum_assured = fields.Decimal(validate=validate.Range(min=0), as_string=False)
    start_date = fields.Date()
    end_date = fields.Date()
    status = fields.Str(validate=validate.OneOf(PolicyStatus.ALL))
    notes = fields.Str(allow_none=True, validate=validate.Length(max=1000))

    @validates_schema
    def check_dates(self, data, **kwargs):
        start, end = data.get("start_date"), data.get("end_date")
        if start and end and end <= start:
            raise ValidationError(
                "End date must be after the start date", field_name="end_date"
            )


class PolicyRenewSchema(Schema):
    end_date = fields.Date(required=True)
    premium_amount = fields.Decimal(validate=validate.Range(min=1), as_string=False)
