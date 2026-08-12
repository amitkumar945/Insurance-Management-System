from datetime import date, datetime, timezone

from extensions import db


class PaymentStatus:
    PENDING = "pending"
    PAID = "paid"
    OVERDUE = "overdue"
    FAILED = "failed"

    ALL = (PENDING, PAID, OVERDUE, FAILED)


class PremiumPayment(db.Model):
    __tablename__ = "premium_payments"

    id = db.Column(db.Integer, primary_key=True)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    due_date = db.Column(db.Date, nullable=False, index=True)
    payment_date = db.Column(db.Date)
    payment_status = db.Column(
        db.String(20), nullable=False, default=PaymentStatus.PENDING, index=True
    )
    payment_method = db.Column(db.String(30))
    reference_number = db.Column(db.String(60))
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    policy_id = db.Column(
        db.Integer, db.ForeignKey("policies.id"), nullable=False, index=True
    )
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))

    policy = db.relationship("Policy", back_populates="payments")
    recorded_by = db.relationship("User", foreign_keys=[recorded_by_id])

    @property
    def is_overdue(self):
        return self.payment_status != PaymentStatus.PAID and self.due_date < date.today()

    def refresh_status(self):
        """Mark unpaid instalments overdue once the due date has passed."""
        if self.payment_status == PaymentStatus.PENDING and self.is_overdue:
            self.payment_status = PaymentStatus.OVERDUE
        return self.payment_status

    def __repr__(self):
        return f"<PremiumPayment {self.id} ({self.payment_status})>"
