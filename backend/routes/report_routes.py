"""Reports dashboard endpoints and PDF export."""
from flask import Blueprint, request, send_file
from flask_jwt_extended import current_user, jwt_required

from middleware import staff_required
from models import Claim, ClaimStatus, PaymentStatus, Policy, PolicyStatus, PremiumPayment
from services import (
    build_report_pdf,
    claim_statistics,
    customer_growth,
    dashboard_summary,
    monthly_business,
    policy_breakdown,
    premium_collection,
)

report_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


def _months():
    """Clamp the requested window to a sensible range."""
    try:
        return max(1, min(int(request.args.get("months", 6)), 24))
    except (TypeError, ValueError):
        return 6


@report_bp.get("/summary")
@staff_required
def summary():
    return dashboard_summary(), 200


@report_bp.get("/policies")
@staff_required
def policies_report():
    return policy_breakdown(), 200


@report_bp.get("/claims")
@staff_required
def claims_report():
    return claim_statistics(_months()), 200


@report_bp.get("/premiums")
@staff_required
def premiums_report():
    return premium_collection(_months()), 200


@report_bp.get("/customers")
@staff_required
def customers_report():
    return customer_growth(_months()), 200


@report_bp.get("/monthly")
@staff_required
def monthly_report():
    return monthly_business(_months()), 200


@report_bp.get("/dashboard")
@staff_required
def full_dashboard():
    """Everything the staff dashboard needs, in one round trip."""
    months = _months()
    return {
        "summary": dashboard_summary(),
        "policies": policy_breakdown(),
        "claims": claim_statistics(months),
        "premiums": premium_collection(months),
        "customers": customer_growth(months),
    }, 200


@report_bp.get("/export/pdf")
@staff_required
def export_pdf():
    """Download the management report as a PDF."""
    months = _months()
    buffer = build_report_pdf(
        dashboard_summary(),
        monthly_business(months),
        claim_statistics(months),
        premium_collection(months),
    )
    return send_file(
        buffer,
        mimetype="application/pdf",
        as_attachment=True,
        download_name="business-report.pdf",
    )


@report_bp.get("/my-summary")
@jwt_required()
def my_summary():
    """Customer-facing dashboard tiles, scoped to the logged-in customer."""
    customer = current_user.customer
    if customer is None:
        return {"error": "No customer profile linked to this account"}, 403

    policies = customer.policies
    policy_ids = [policy.id for policy in policies]

    claims = (
        Claim.query.filter(Claim.policy_id.in_(policy_ids)).all() if policy_ids else []
    )
    payments = (
        PremiumPayment.query.filter(PremiumPayment.policy_id.in_(policy_ids)).all()
        if policy_ids
        else []
    )

    return {
        "policies": {
            "total": len(policies),
            "active": sum(1 for p in policies if p.status == PolicyStatus.ACTIVE),
            "expiring_soon": sum(
                1
                for p in policies
                if p.status == PolicyStatus.ACTIVE and 0 <= p.days_to_expiry <= 30
            ),
        },
        "claims": {
            "total": len(claims),
            "open": sum(1 for c in claims if c.status in ClaimStatus.OPEN),
            "approved": sum(1 for c in claims if c.status == ClaimStatus.APPROVED),
            "rejected": sum(1 for c in claims if c.status == ClaimStatus.REJECTED),
        },
        "premiums": {
            "paid": float(
                sum(p.amount for p in payments if p.payment_status == PaymentStatus.PAID)
            ),
            "outstanding": float(
                sum(p.amount for p in payments if p.payment_status != PaymentStatus.PAID)
            ),
            "overdue_count": sum(1 for p in payments if p.is_overdue),
        },
        "documents": {"total": len(customer.documents)},
        "by_type": [
            {
                "label": policy_type,
                "count": sum(1 for p in policies if p.policy_type == policy_type),
            }
            for policy_type in sorted({p.policy_type for p in policies})
        ],
    }, 200
