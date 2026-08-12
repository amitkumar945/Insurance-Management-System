from datetime import datetime, timezone

from extensions import bcrypt, db


class Role:
    """Role constants. Stored as plain strings so the schema stays portable."""

    ADMIN = "admin"
    AGENT = "agent"
    CUSTOMER = "customer"

    ALL = (ADMIN, AGENT, CUSTOMER)
    STAFF = (ADMIN, AGENT)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default=Role.CUSTOMER, index=True)
    phone = db.Column(db.String(20))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    # A customer login is linked to exactly one customer record.
    customer = db.relationship(
        "Customer",
        back_populates="user",
        foreign_keys="Customer.user_id",
        uselist=False,
    )

    def set_password(self, raw_password):
        self.password_hash = bcrypt.generate_password_hash(raw_password).decode("utf-8")

    def check_password(self, raw_password):
        return bcrypt.check_password_hash(self.password_hash, raw_password)

    @property
    def is_staff(self):
        return self.role in Role.STAFF

    def __repr__(self):
        return f"<User {self.email} ({self.role})>"
