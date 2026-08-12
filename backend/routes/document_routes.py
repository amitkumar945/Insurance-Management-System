"""Document management: upload, list, download, verify, delete."""
import os

from flask import Blueprint, abort, current_app, request, send_file
from flask_jwt_extended import current_user, jwt_required
from marshmallow import ValidationError

from extensions import db
from middleware import customer_scope_or_403, staff_required
from models import Claim, Customer, Document
from schemas import DocumentSchema, DocumentUploadSchema
from utils import allowed_file, apply_sort, paginate, save_upload

document_bp = Blueprint("documents", __name__, url_prefix="/api/documents")

document_schema = DocumentSchema()


def _scoped_query():
    query = Document.query
    if not current_user.is_staff:
        own = current_user.customer
        if own is None:
            abort(403, description="No customer profile linked to this account")
        query = query.filter(Document.customer_id == own.id)
    return query


def _get_scoped_document(document_id):
    document = db.get_or_404(Document, document_id, description="Document not found")
    if not current_user.is_staff:
        own = current_user.customer
        if own is None or document.customer_id != own.id:
            abort(403, description="You can only access your own documents")
    return document


@document_bp.get("")
@jwt_required()
def list_documents():
    query = _scoped_query()
    if doc_type := request.args.get("doc_type"):
        query = query.filter(Document.doc_type == doc_type)
    if customer_id := request.args.get("customer_id"):
        customer_scope_or_403(customer_id)
        query = query.filter(Document.customer_id == int(customer_id))
    if claim_id := request.args.get("claim_id"):
        query = query.filter(Document.claim_id == int(claim_id))
    if request.args.get("verified") in ("true", "false"):
        query = query.filter(
            Document.is_verified.is_(request.args["verified"] == "true")
        )

    query = apply_sort(
        query, Document, allowed={"id", "file_name", "uploaded_at", "doc_type"},
        default="uploaded_at",
    )
    return paginate(query, document_schema), 200


@document_bp.post("")
@jwt_required()
def upload_document():
    """Multipart upload: `file` plus customer_id, doc_type and optional claim_id."""
    if "file" not in request.files:
        return {"error": "No file part in the request. Use the 'file' field."}, 400

    upload = request.files["file"]
    if not upload.filename:
        return {"error": "No file selected"}, 400
    if not allowed_file(upload.filename):
        allowed = ", ".join(sorted(current_app.config["ALLOWED_EXTENSIONS"]))
        return {"error": f"Unsupported file type. Allowed: {allowed}"}, 400

    try:
        data = DocumentUploadSchema().load(request.form.to_dict())
    except ValidationError as err:
        return {"error": "Validation failed", "fields": err.messages}, 422

    customer_scope_or_403(data["customer_id"])
    customer = db.session.get(Customer, data["customer_id"])
    if customer is None:
        return {"error": "Customer not found"}, 404

    claim = None
    if data.get("claim_id"):
        claim = db.session.get(Claim, data["claim_id"])
        if claim is None:
            return {"error": "Claim not found"}, 404
        if claim.policy.customer_id != customer.id:
            return {"error": "That claim does not belong to this customer"}, 400

    original, stored, path, size = save_upload(upload, subfolder=str(customer.id))
    document = Document(
        file_name=original,
        stored_name=stored,
        file_path=path,
        doc_type=data["doc_type"],
        mime_type=upload.mimetype,
        file_size=size,
        customer_id=customer.id,
        claim_id=claim.id if claim else None,
        uploaded_by_id=current_user.id,
    )
    db.session.add(document)
    db.session.commit()

    return {
        "message": "Document uploaded successfully",
        "document": document_schema.dump(document),
    }, 201


@document_bp.get("/<int:document_id>")
@jwt_required()
def get_document(document_id):
    document = _get_scoped_document(document_id)
    return {"document": document_schema.dump(document)}, 200


@document_bp.get("/<int:document_id>/download")
@jwt_required()
def download_document(document_id):
    document = _get_scoped_document(document_id)
    if not os.path.exists(document.file_path):
        return {"error": "The stored file is missing from the server"}, 404
    return send_file(
        document.file_path,
        mimetype=document.mime_type or "application/octet-stream",
        as_attachment=True,
        download_name=document.file_name,
    )


@document_bp.post("/<int:document_id>/verify")
@staff_required
def verify_document(document_id):
    """Agents confirm an identity or claim document is genuine."""
    document = db.get_or_404(Document, document_id, description="Document not found")
    payload = request.get_json(silent=True) or {}
    document.is_verified = bool(payload.get("is_verified", True))
    db.session.commit()
    return {
        "message": "Verified" if document.is_verified else "Verification withdrawn",
        "document": document_schema.dump(document),
    }, 200


@document_bp.delete("/<int:document_id>")
@jwt_required()
def delete_document(document_id):
    """Owners and staff may delete; the file is removed from disk too."""
    document = _get_scoped_document(document_id)
    if document.is_verified and not current_user.is_staff:
        return {"error": "A verified document can only be removed by staff"}, 403

    path = document.file_path
    db.session.delete(document)
    db.session.commit()

    if os.path.exists(path):
        try:
            os.remove(path)
        except OSError:
            pass  # DB record is gone; a stray file is harmless
    return {"message": "Document deleted"}, 200
