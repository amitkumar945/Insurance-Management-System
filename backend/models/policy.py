from datetime import date, datetime, timezone

from extensions import db


class PolicyType:
    LIFE = "life"
    HEALTH = "health"
    MOTOR = "motor"
    HOME = "home"
    TRAVEL = "travel"

    ALL = (LIFE, HEALTH, MOTOR, HOME, TRAVEL)


class PolicyStatus:
    ACTIVE = "active"
    EXPIRED = "expired"
    CANCELLED = "cancelled"

    ALL = (ACTIVE, EXPIRED, CANCELLED)


class Policy(db.Model):
    __tablename__ = "policies"

    id = db.Column(db.Integer, primary_key=True)
    policy_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    policy_type = db.Column(db.String(20), nullable=False, index=True)
    premium_amount = db.Column(db.Numeric(12, 2), nullable=False)
    sum_assured = db.Column(db.Numeric(14, 2), nullable=False, default=0)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    status = db.Column(
        db.String(20), nullable=False, default=PolicyStatus.ACTIVE, index=True
    )
    notes = db.Column(db.Text)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    customer_id = db.Column(
        db.Integer, db.ForeignKey("customers.id"), nullable=False, index=True
    )
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))

    customer = db.relationship("Customer", back_populates="policies")
    created_by = db.relationship("User", foreign_keys=[created_by_id])

    claims = db.relationship(
        "Claim", back_populates="policy", cascade="all, delete-orphan", lazy="selectin"
    )
    payments = db.relationship(
        "PremiumPayment",
        back_populates="policy",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def is_expired(self):
        return self.end_date < date.today()

    @property
    def days_to_expiry(self):
        return (self.end_date - date.today()).days

    def refresh_status(self):
        """Flip an active policy to expired once its end date has passed."""
        if self.status == PolicyStatus.ACTIVE and self.is_expired:
            self.status = PolicyStatus.EXPIRED
        return self.status

    def __repr__(self):
        return f"<Policy {self.policy_number}>"
