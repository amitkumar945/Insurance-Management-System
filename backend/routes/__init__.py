from .auth_routes import auth_bp
from .claim_routes import claim_bp
from .customer_routes import customer_bp
from .document_routes import document_bp
from .payment_routes import payment_bp
from .policy_routes import policy_bp
from .report_routes import report_bp
from .user_routes import user_bp

ALL_BLUEPRINTS = (
    auth_bp,
    user_bp,
    customer_bp,
    policy_bp,
    claim_bp,
    payment_bp,
    document_bp,
    report_bp,
)

__all__ = ["ALL_BLUEPRINTS"]
