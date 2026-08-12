from datetime import datetime, timezone

from extensions import db


class ClaimStatus:
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    REJECTED = "rejected"

    ALL = (SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED)
    OPEN = (SUBMITTED, UNDER_REVIEW)


class Claim(db.Model):
    __tablename__ = "claims"

    id = db.Column(db.Integer, primary_key=True)
    claim_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    claim_amount = db.Column(db.Numeric(12, 2), nullable=False)
    reason = db.Column(db.Text, nullable=False)
    status = db.Column(
        db.String(20), nullable=False, default=ClaimStatus.SUBMITTED, index=True
    )
    submission_date = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    review_notes = db.Column(db.Text)
    reviewed_at = db.Column(db.DateTime)
    approved_amount = db.Column(db.Numeric(12, 2))

    policy_id = db.Column(
        db.Integer, db.ForeignKey("policies.id"), nullable=False, index=True
    )
    submitted_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    reviewed_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    assigned_to_id = db.Column(db.Integer, db.ForeignKey("users.id"), index=True)

    policy = db.relationship("Policy", back_populates="claims")
    submitted_by = db.relationship("User", foreign_keys=[submitted_by_id])
    reviewed_by = db.relationship("User", foreign_keys=[reviewed_by_id])
    assigned_to = db.relationship("User", foreign_keys=[assigned_to_id])

    documents = db.relationship(
        "Document", back_populates="claim", cascade="all, delete-orphan", lazy="selectin"
    )

    @property
    def is_open(self):
        return self.status in ClaimStatus.OPEN

    def __repr__(self):
        return f"<Claim {self.claim_number} ({self.status})>"
