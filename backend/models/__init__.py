"""SQLAlchemy models for the Insurance Management Platform."""
from .claim import Claim, ClaimStatus
from .customer import Customer
from .document import Document, DocumentType
from .payment import PaymentStatus, PremiumPayment
from .policy import Policy, PolicyStatus, PolicyType
from .user import Role, User

__all__ = [
    "User",
    "Role",
    "Customer",
    "Policy",
    "PolicyStatus",
    "PolicyType",
    "Claim",
    "ClaimStatus",
    "PremiumPayment",
    "PaymentStatus",
    "Document",
    "DocumentType",
]
