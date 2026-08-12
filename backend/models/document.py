from datetime import datetime, timezone

from extensions import db


class DocumentType:
    IDENTITY = "identity"
    ADDRESS_PROOF = "address_proof"
    POLICY = "policy"
    CLAIM = "claim"
    OTHER = "other"

    ALL = (IDENTITY, ADDRESS_PROOF, POLICY, CLAIM, OTHER)


class Document(db.Model):
    __tablename__ = "documents"

    id = db.Column(db.Integer, primary_key=True)
    file_name = db.Column(db.String(255), nullable=False)
    stored_name = db.Column(db.String(255), nullable=False, unique=True)
    file_path = db.Column(db.String(500), nullable=False)
    doc_type = db.Column(
        db.String(30), nullable=False, default=DocumentType.OTHER, index=True
    )
    mime_type = db.Column(db.String(120))
    file_size = db.Column(db.Integer)
    is_verified = db.Column(db.Boolean, nullable=False, default=False)
    uploaded_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    customer_id = db.Column(
        db.Integer, db.ForeignKey("customers.id"), nullable=False, index=True
    )
    claim_id = db.Column(db.Integer, db.ForeignKey("claims.id"), index=True)
    uploaded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))

    customer = db.relationship("Customer", back_populates="documents")
    claim = db.relationship("Claim", back_populates="documents")
    uploaded_by = db.relationship("User", foreign_keys=[uploaded_by_id])

    def __repr__(self):
        return f"<Document {self.file_name}>"
