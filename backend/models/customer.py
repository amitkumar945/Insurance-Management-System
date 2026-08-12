from datetime import datetime, timezone

from extensions import db


class Customer(db.Model):
    __tablename__ = "customers"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(20), nullable=False)
    dob = db.Column(db.Date)
    address = db.Column(db.Text)
    city = db.Column(db.String(80))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id"))

    user = db.relationship("User", back_populates="customer", foreign_keys=[user_id])
    created_by = db.relationship("User", foreign_keys=[created_by_id])

    policies = db.relationship(
        "Policy",
        back_populates="customer",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    documents = db.relationship(
        "Document",
        back_populates="customer",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def __repr__(self):
        return f"<Customer {self.name}>"
