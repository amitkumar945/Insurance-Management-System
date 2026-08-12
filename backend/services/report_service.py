"""Aggregation queries behind the reports dashboard.

Every function returns plain dicts/lists so the route layer can hand them
straight to jsonify and the frontend can feed them to Chart.js.
"""
from datetime import date, timedelta

from sqlalchemy import func

from extensions import db
from models import (
    Claim,
    ClaimStatus,
    Customer,
    PaymentStatus,
    Policy,
    PolicyStatus,
    PremiumPayment,
)
from utils import add_months, money


def _month_span(months):
    """The first day of each of the last `months` months, oldest first."""
    anchor = date.today().replace(day=1)
    return [add_months(anchor, -offset) for offset in range(months - 1, -1, -1)]


def _month_label(day):
    return day.strftime("%b %Y")


def dashboard_summary():
    """Headline counters for the dashboard tiles."""
    today = date.today()

    total_customers = db.session.query(func.count(Customer.id)).scalar() or 0
    active_customers = (
        db.session.query(func.count(Customer.id))
        .filter(Customer.is_active.is_(True))
        .scalar()
        or 0
    )

    policy_counts = dict(
        db.session.query(Policy.status, func.count(Policy.id))
        .group_by(Policy.status)
        .all()
    )
    claim_counts = dict(
        db.session.query(Claim.status, func.count(Claim.id))
        .group_by(Claim.status)
        .all()
    )

    collected = (
        db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
        .filter(PremiumPayment.payment_status == PaymentStatus.PAID)
        .scalar()
    )
    outstanding = (
        db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
        .filter(PremiumPayment.payment_status != PaymentStatus.PAID)
        .scalar()
    )
    overdue_amount = (
        db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
        .filter(
            PremiumPayment.payment_status != PaymentStatus.PAID,
            PremiumPayment.due_date < today,
        )
        .scalar()
    )
    overdue_count = (
        db.session.query(func.count(PremiumPayment.id))
        .filter(
            PremiumPayment.payment_status != PaymentStatus.PAID,
            PremiumPayment.due_date < today,
        )
        .scalar()
        or 0
    )

    expiring_soon = (
        db.session.query(func.count(Policy.id))
        .filter(
            Policy.status == PolicyStatus.ACTIVE,
            Policy.end_date.between(today, today + timedelta(days=30)),
        )
        .scalar()
        or 0
    )

    approved_payout = (
        db.session.query(func.coalesce(func.sum(Claim.approved_amount), 0))
        .filter(Claim.status == ClaimStatus.APPROVED)
        .scalar()
    )

    return {
        "customers": {"total": total_customers, "active": active_customers},
        "policies": {
            "total": sum(policy_counts.values()),
            "active": policy_counts.get(PolicyStatus.ACTIVE, 0),
            "expired": policy_counts.get(PolicyStatus.EXPIRED, 0),
            "cancelled": policy_counts.get(PolicyStatus.CANCELLED, 0),
            "expiring_soon": expiring_soon,
        },
        "claims": {
            "total": sum(claim_counts.values()),
            "submitted": claim_counts.get(ClaimStatus.SUBMITTED, 0),
            "under_review": claim_counts.get(ClaimStatus.UNDER_REVIEW, 0),
            "approved": claim_counts.get(ClaimStatus.APPROVED, 0),
            "rejected": claim_counts.get(ClaimStatus.REJECTED, 0),
            "approved_payout": money(approved_payout),
        },
        "premiums": {
            "collected": money(collected),
            "outstanding": money(outstanding),
            "overdue_amount": money(overdue_amount),
            "overdue_count": overdue_count,
        },
    }


def policy_breakdown():
    """Active policies by type and overall status split (pie/doughnut charts)."""
    by_type = (
        db.session.query(
            Policy.policy_type,
            func.count(Policy.id),
            func.coalesce(func.sum(Policy.premium_amount), 0),
        )
        .filter(Policy.status == PolicyStatus.ACTIVE)
        .group_by(Policy.policy_type)
        .all()
    )
    by_status = (
        db.session.query(Policy.status, func.count(Policy.id))
        .group_by(Policy.status)
        .all()
    )
    return {
        "by_type": [
            {"label": row[0], "count": row[1], "premium_value": money(row[2])}
            for row in by_type
        ],
        "by_status": [{"label": row[0], "count": row[1]} for row in by_status],
    }


def claim_statistics(months=6):
    """Claim volume and settlement rates, plus a monthly trend."""
    by_status = dict(
        db.session.query(Claim.status, func.count(Claim.id))
        .group_by(Claim.status)
        .all()
    )
    total = sum(by_status.values())
    approved = by_status.get(ClaimStatus.APPROVED, 0)
    rejected = by_status.get(ClaimStatus.REJECTED, 0)
    settled = approved + rejected

    trend = []
    for start in _month_span(months):
        end = add_months(start, 1)
        filed = (
            db.session.query(func.count(Claim.id))
            .filter(Claim.submission_date >= start, Claim.submission_date < end)
            .scalar()
            or 0
        )
        settled_in_month = (
            db.session.query(func.count(Claim.id))
            .filter(
                Claim.reviewed_at.isnot(None),
                Claim.reviewed_at >= start,
                Claim.reviewed_at < end,
                Claim.status.in_([ClaimStatus.APPROVED, ClaimStatus.REJECTED]),
            )
            .scalar()
            or 0
        )
        trend.append(
            {"label": _month_label(start), "filed": filed, "settled": settled_in_month}
        )

    return {
        "by_status": [{"label": key, "count": value} for key, value in by_status.items()],
        "totals": {
            "total": total,
            "open": total - settled,
            "approved": approved,
            "rejected": rejected,
            "approval_rate": round(approved / settled * 100, 1) if settled else 0.0,
        },
        "trend": trend,
    }


def premium_collection(months=6):
    """Collected vs outstanding premium per month (bar/line chart)."""
    series = []
    for start in _month_span(months):
        end = add_months(start, 1)
        collected = (
            db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
            .filter(
                PremiumPayment.payment_status == PaymentStatus.PAID,
                PremiumPayment.payment_date >= start,
                PremiumPayment.payment_date < end,
            )
            .scalar()
        )
        due = (
            db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
            .filter(PremiumPayment.due_date >= start, PremiumPayment.due_date < end)
            .scalar()
        )
        series.append(
            {
                "label": _month_label(start),
                "collected": money(collected),
                "due": money(due),
            }
        )

    by_method = (
        db.session.query(
            func.coalesce(PremiumPayment.payment_method, "unspecified"),
            func.count(PremiumPayment.id),
            func.coalesce(func.sum(PremiumPayment.amount), 0),
        )
        .filter(PremiumPayment.payment_status == PaymentStatus.PAID)
        .group_by(PremiumPayment.payment_method)
        .all()
    )

    return {
        "series": series,
        "by_method": [
            {"label": row[0], "count": row[1], "amount": money(row[2])}
            for row in by_method
        ],
    }


def customer_growth(months=6):
    """New customer registrations per month, with a running total."""
    series = []
    for start in _month_span(months):
        end = add_months(start, 1)
        new_customers = (
            db.session.query(func.count(Customer.id))
            .filter(Customer.created_at >= start, Customer.created_at < end)
            .scalar()
            or 0
        )
        cumulative = (
            db.session.query(func.count(Customer.id))
            .filter(Customer.created_at < end)
            .scalar()
            or 0
        )
        series.append(
            {
                "label": _month_label(start),
                "new_customers": new_customers,
                "total_customers": cumulative,
            }
        )
    return {"series": series}


def monthly_business(months=6):
    """Combined monthly report: policies sold, premium, claims, new customers."""
    rows = []
    for start in _month_span(months):
        end = add_months(start, 1)
        policies_sold = (
            db.session.query(func.count(Policy.id))
            .filter(Policy.created_at >= start, Policy.created_at < end)
            .scalar()
            or 0
        )
        premium_written = (
            db.session.query(func.coalesce(func.sum(Policy.premium_amount), 0))
            .filter(Policy.created_at >= start, Policy.created_at < end)
            .scalar()
        )
        collected = (
            db.session.query(func.coalesce(func.sum(PremiumPayment.amount), 0))
            .filter(
                PremiumPayment.payment_status == PaymentStatus.PAID,
                PremiumPayment.payment_date >= start,
                PremiumPayment.payment_date < end,
            )
            .scalar()
        )
        claims_filed = (
            db.session.query(func.count(Claim.id))
            .filter(Claim.submission_date >= start, Claim.submission_date < end)
            .scalar()
            or 0
        )
        payout = (
            db.session.query(func.coalesce(func.sum(Claim.approved_amount), 0))
            .filter(
                Claim.status == ClaimStatus.APPROVED,
                Claim.reviewed_at >= start,
                Claim.reviewed_at < end,
            )
            .scalar()
        )
        new_customers = (
            db.session.query(func.count(Customer.id))
            .filter(Customer.created_at >= start, Customer.created_at < end)
            .scalar()
            or 0
        )
        rows.append(
            {
                "month": _month_label(start),
                "new_customers": new_customers,
                "policies_sold": policies_sold,
                "premium_written": money(premium_written),
                "premium_collected": money(collected),
                "claims_filed": claims_filed,
                "claim_payout": money(payout),
            }
        )
    return {"rows": rows}
