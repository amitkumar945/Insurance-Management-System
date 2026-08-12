from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from models import ClaimStatus


class ClaimSchema(Schema):
    id = fields.Int(dump_only=True)
    claim_number = fields.Str(dump_only=True)
    claim_amount = fields.Decimal(as_string=False)
    approved_amount = fields.Decimal(as_string=False, allow_none=True)
    reason = fields.Str()
    status = fields.Str()
    submission_date = fields.DateTime(dump_only=True)
    review_notes = fields.Str(allow_none=True)
    reviewed_at = fields.DateTime(allow_none=True, dump_only=True)
    policy_id = fields.Int()

    policy_number = fields.Function(
        lambda c: c.policy.policy_number if c.policy else None, dump_only=True
    )
    policy_type = fields.Function(
        lambda c: c.policy.policy_type if c.policy else None, dump_only=True
    )
    customer_id = fields.Function(
        lambda c: c.policy.customer_id if c.policy else None, dump_only=True
    )
    customer_name = fields.Function(
        lambda c: c.policy.customer.name if c.policy and c.policy.customer else None,
        dump_only=True,
    )
    reviewed_by_name = fields.Function(
        lambda c: c.reviewed_by.name if c.reviewed_by else None, dump_only=True
    )
    assigned_to_name = fields.Function(
        lambda c: c.assigned_to.name if c.assigned_to else None, dump_only=True
    )
    assigned_to_id = fields.Int(allow_none=True, dump_only=True)
    document_count = fields.Function(lambda c: len(c.documents), dump_only=True)


class ClaimCreateSchema(Schema):
    policy_id = fields.Int(required=True)
    claim_amount = fields.Decimal(
        required=True, validate=validate.Range(min=1), as_string=False
    )
    reason = fields.Str(required=True, validate=validate.Length(min=10, max=2000))


class ClaimReviewSchema(Schema):
    """Agent/admin decision on a claim."""

    status = fields.Str(
        required=True,
        validate=validate.OneOf(
            [ClaimStatus.UNDER_REVIEW, ClaimStatus.APPROVED, ClaimStatus.REJECTED]
        ),
    )
    review_notes = fields.Str(allow_none=True, validate=validate.Length(max=2000))
    approved_amount = fields.Decimal(
        allow_none=True, validate=validate.Range(min=0), as_string=False
    )

    @validates_schema
    def check_decision(self, data, **kwargs):
        if data["status"] == ClaimStatus.REJECTED and not data.get("review_notes"):
            raise ValidationError(
                "A rejection reason is required", field_name="review_notes"
            )
        if data["status"] == ClaimStatus.APPROVED and data.get("approved_amount") is None:
            raise ValidationError(
                "An approved amount is required", field_name="approved_amount"
            )


class ClaimAssignSchema(Schema):
    assigned_to_id = fields.Int(required=True, allow_none=True)
