"""PDF generation with ReportLab: policy schedules and business reports."""
from datetime import date, datetime
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

BRAND = colors.HexColor("#1d4ed8")
MUTED = colors.HexColor("#64748b")
LIGHT = colors.HexColor("#f1f5f9")

COMPANY_NAME = "Insurance Management Platform"


def _styles():
    sheet = getSampleStyleSheet()
    sheet.add(
        ParagraphStyle(
            "BrandTitle",
            parent=sheet["Title"],
            fontSize=18,
            textColor=BRAND,
            spaceAfter=2,
        )
    )
    sheet.add(
        ParagraphStyle(
            "Sub", parent=sheet["Normal"], fontSize=9, textColor=MUTED,
            alignment=TA_CENTER, spaceAfter=12,
        )
    )
    sheet.add(
        ParagraphStyle(
            "SectionHead",
            parent=sheet["Heading2"],
            fontSize=12,
            textColor=BRAND,
            spaceBefore=14,
            spaceAfter=6,
        )
    )
    return sheet


def _page_furniture(canvas, doc):
    """Header rule and footer with page number, drawn on every page."""
    canvas.saveState()
    width, _height = doc.pagesize

    canvas.setStrokeColor(BRAND)
    canvas.setLineWidth(2)
    canvas.line(15 * mm, doc.pagesize[1] - 14 * mm, width - 15 * mm,
                doc.pagesize[1] - 14 * mm)

    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(15 * mm, 10 * mm, COMPANY_NAME)
    canvas.drawRightString(width - 15 * mm, 10 * mm, f"Page {canvas.getPageNumber()}")
    canvas.drawCentredString(
        width / 2, 10 * mm, f"Generated {datetime.now():%d %b %Y %H:%M}"
    )
    canvas.restoreState()


def _table(data, col_widths=None, align_right=()):
    table = Table(data, colWidths=col_widths, repeatRows=1, hAlign="LEFT")
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), BRAND),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
    ]
    for column in align_right:
        style.append(("ALIGN", (column, 1), (column, -1), "RIGHT"))
    table.setStyle(TableStyle(style))
    return table


def _kv_table(pairs, width=170 * mm):
    """Two-column label/value block."""
    table = Table(
        [[label, value] for label, value in pairs],
        colWidths=[width * 0.32, width * 0.68],
        hAlign="LEFT",
    )
    table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (0, -1), MUTED),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LINEBELOW", (0, 0), (-1, -2), 0.3, colors.HexColor("#e2e8f0")),
            ]
        )
    )
    return table


def _money(value):
    return f"{float(value or 0):,.2f}"


def build_policy_pdf(policy):
    """Policy schedule document: cover details, premium plan, claim history."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        topMargin=22 * mm,
        bottomMargin=18 * mm,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        title=f"Policy {policy.policy_number}",
        author=COMPANY_NAME,
    )
    sheet = _styles()
    story = [
        Paragraph(COMPANY_NAME, sheet["BrandTitle"]),
        Paragraph("Policy Schedule &amp; Certificate of Insurance", sheet["Sub"]),
        Paragraph("Policy details", sheet["SectionHead"]),
        _kv_table(
            [
                ("Policy number", policy.policy_number),
                ("Policy type", policy.policy_type.title()),
                ("Status", policy.status.title()),
                ("Cover period",
                 f"{policy.start_date:%d %b %Y}  to  {policy.end_date:%d %b %Y}"),
                ("Sum assured", _money(policy.sum_assured)),
                ("Annual premium", _money(policy.premium_amount)),
            ]
        ),
        Paragraph("Policyholder", sheet["SectionHead"]),
        _kv_table(
            [
                ("Name", policy.customer.name),
                ("Email", policy.customer.email),
                ("Phone", policy.customer.phone),
                ("Address", policy.customer.address or "-"),
            ]
        ),
    ]

    if policy.payments:
        story.append(Paragraph("Premium schedule", sheet["SectionHead"]))
        rows = [["#", "Due date", "Amount", "Status", "Paid on", "Reference"]]
        for index, payment in enumerate(
            sorted(policy.payments, key=lambda p: p.due_date), start=1
        ):
            rows.append(
                [
                    str(index),
                    f"{payment.due_date:%d %b %Y}",
                    _money(payment.amount),
                    payment.payment_status.title(),
                    f"{payment.payment_date:%d %b %Y}" if payment.payment_date else "-",
                    payment.reference_number or "-",
                ]
            )
        story.append(
            _table(rows, [12 * mm, 30 * mm, 28 * mm, 26 * mm, 30 * mm, 44 * mm],
                   align_right=(2,))
        )

    if policy.claims:
        story.append(Paragraph("Claim history", sheet["SectionHead"]))
        rows = [["Claim no.", "Filed on", "Claimed", "Approved", "Status"]]
        for claim in sorted(policy.claims, key=lambda c: c.submission_date):
            rows.append(
                [
                    claim.claim_number,
                    f"{claim.submission_date:%d %b %Y}",
                    _money(claim.claim_amount),
                    _money(claim.approved_amount) if claim.approved_amount else "-",
                    claim.status.replace("_", " ").title(),
                ]
            )
        story.append(
            _table(rows, [40 * mm, 30 * mm, 30 * mm, 30 * mm, 40 * mm],
                   align_right=(2, 3))
        )

    story += [
        Spacer(1, 14 * mm),
        Paragraph(
            "This document is computer generated and is valid without a signature. "
            "Cover is subject to the terms and conditions of the policy wording.",
            sheet["Sub"],
        ),
    ]

    doc.build(story, onFirstPage=_page_furniture, onLaterPages=_page_furniture)
    buffer.seek(0)
    return buffer


def build_report_pdf(summary, monthly, claims, premiums):
    """Management report: KPI block, monthly table, claim and premium breakdown."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        topMargin=22 * mm,
        bottomMargin=18 * mm,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        title="Business Report",
        author=COMPANY_NAME,
    )
    sheet = _styles()

    story = [
        Paragraph(COMPANY_NAME, sheet["BrandTitle"]),
        Paragraph(f"Business Report — as at {date.today():%d %B %Y}", sheet["Sub"]),
        Paragraph("Key figures", sheet["SectionHead"]),
    ]

    kpis = [
        ["Customers", "Policies", "Claims", "Premium collected", "Outstanding"],
        [
            f"{summary['customers']['total']} total\n"
            f"{summary['customers']['active']} active",
            f"{summary['policies']['total']} total\n"
            f"{summary['policies']['active']} active / "
            f"{summary['policies']['expired']} expired",
            f"{summary['claims']['total']} total\n"
            f"{summary['claims']['approved']} approved / "
            f"{summary['claims']['rejected']} rejected",
            _money(summary["premiums"]["collected"]),
            f"{_money(summary['premiums']['outstanding'])}\n"
            f"({summary['premiums']['overdue_count']} overdue)",
        ],
    ]
    kpi_table = _table(kpis, [50 * mm] * 5)
    kpi_table.setStyle(TableStyle([("ALIGN", (0, 1), (-1, -1), "CENTER")]))
    story.append(kpi_table)

    story.append(Paragraph("Monthly business summary", sheet["SectionHead"]))
    rows = [
        ["Month", "New customers", "Policies sold", "Premium written",
         "Premium collected", "Claims filed", "Claim payout"]
    ]
    for row in monthly["rows"]:
        rows.append(
            [
                row["month"],
                str(row["new_customers"]),
                str(row["policies_sold"]),
                _money(row["premium_written"]),
                _money(row["premium_collected"]),
                str(row["claims_filed"]),
                _money(row["claim_payout"]),
            ]
        )
    story.append(_table(rows, [32 * mm] + [38 * mm] * 6, align_right=(3, 4, 6)))

    story.append(Paragraph("Claim outcomes", sheet["SectionHead"]))
    claim_rows = [["Status", "Count"]] + [
        [item["label"].replace("_", " ").title(), str(item["count"])]
        for item in claims["by_status"]
    ]
    claim_rows.append(["Approval rate", f"{claims['totals']['approval_rate']}%"])
    story.append(_table(claim_rows, [60 * mm, 30 * mm], align_right=(1,)))

    story.append(Paragraph("Collections by payment method", sheet["SectionHead"]))
    method_rows = [["Method", "Payments", "Amount"]]
    for item in premiums["by_method"]:
        method_rows.append(
            [item["label"].replace("_", " ").title(), str(item["count"]),
             _money(item["amount"])]
        )
    if len(method_rows) == 1:
        method_rows.append(["No payments recorded", "-", "-"])
    story.append(_table(method_rows, [60 * mm, 30 * mm, 40 * mm], align_right=(1, 2)))

    doc.build(story, onFirstPage=_page_furniture, onLaterPages=_page_furniture)
    buffer.seek(0)
    return buffer
