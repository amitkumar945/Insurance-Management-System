from marshmallow import Schema, fields, validate

from models import DocumentType


class DocumentSchema(Schema):
    id = fields.Int(dump_only=True)
    file_name = fields.Str()
    doc_type = fields.Str()
    mime_type = fields.Str(allow_none=True)
    file_size = fields.Int(allow_none=True)
    is_verified = fields.Bool()
    uploaded_at = fields.DateTime(dump_only=True)
    customer_id = fields.Int()
    claim_id = fields.Int(allow_none=True)

    customer_name = fields.Function(
        lambda d: d.customer.name if d.customer else None, dump_only=True
    )
    uploaded_by_name = fields.Function(
        lambda d: d.uploaded_by.name if d.uploaded_by else None, dump_only=True
    )
    # The absolute path stays server-side; clients use this download route.
    download_url = fields.Function(
        lambda d: f"/api/documents/{d.id}/download", dump_only=True
    )


class DocumentUploadSchema(Schema):
    """Validates the multipart form fields that travel with the file."""

    customer_id = fields.Int(required=True)
    doc_type = fields.Str(required=True, validate=validate.OneOf(DocumentType.ALL))
    claim_id = fields.Int(allow_none=True)
