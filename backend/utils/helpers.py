"""Shared query and formatting helpers."""
import os
import random
import string
import uuid
from datetime import date, datetime

from flask import current_app, request
from sqlalchemy import or_
from werkzeug.utils import secure_filename


def generate_reference(prefix):
    """Human-readable unique reference, e.g. POL-2026-4F7A21."""
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
    return f"{prefix}-{date.today().year}-{suffix}"


def add_months(start, months):
    """Add whole months to a date, clamping to the last valid day.

    Avoids a python-dateutil dependency: add_months(date(2026, 1, 31), 1)
    returns 2026-02-28.
    """
    month_index = start.month - 1 + months
    year = start.year + month_index // 12
    month = month_index % 12 + 1
    days_in_month = [31, 29 if _is_leap(year) else 28, 31, 30, 31, 30,
                     31, 31, 30, 31, 30, 31][month - 1]
    return date(year, month, min(start.day, days_in_month))


def _is_leap(year):
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


def paginate(query, schema=None, default_size=None):
    """Paginate a SQLAlchemy query into a consistent envelope.

    Reads `page` and `per_page` from the query string and returns::

        {"items": [...], "meta": {page, per_page, total, pages, ...}}
    """
    config = current_app.config
    default_size = default_size or config["DEFAULT_PAGE_SIZE"]

    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        per_page = int(request.args.get("per_page", default_size))
    except (TypeError, ValueError):
        per_page = default_size
    per_page = max(1, min(per_page, config["MAX_PAGE_SIZE"]))

    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    items = pagination.items
    if schema is not None:
        items = schema.dump(items, many=True)

    return {
        "items": items,
        "meta": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total": pagination.total,
            "pages": pagination.pages,
            "has_next": pagination.has_next,
            "has_prev": pagination.has_prev,
        },
    }


def apply_search(query, term, *columns):
    """Case-insensitive OR search across the given text columns."""
    if not term:
        return query
    pattern = f"%{term.strip()}%"
    return query.filter(or_(*[column.ilike(pattern) for column in columns]))


def apply_sort(query, model, allowed, default="id", default_desc=True):
    """Sort by `sort`/`order` query params, restricted to an allowlist."""
    field = request.args.get("sort", default)
    if field not in allowed:
        field = default
    column = getattr(model, field)
    descending = request.args.get("order", "desc" if default_desc else "asc") == "desc"
    return query.order_by(column.desc() if descending else column.asc())


def parse_date(value, field_name="date"):
    """Parse an ISO date string; returns None for empty input."""
    if value in (None, ""):
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if isinstance(value, datetime):
        return value.date()
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError(f"{field_name} must be in YYYY-MM-DD format") from exc


def allowed_file(filename):
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower()
        in current_app.config["ALLOWED_EXTENSIONS"]
    )


def save_upload(file_storage, subfolder=""):
    """Store an uploaded file under a collision-proof name.

    Returns (original_name, stored_name, absolute_path, size_bytes).
    """
    original_name = secure_filename(file_storage.filename or "upload")
    extension = original_name.rsplit(".", 1)[-1].lower() if "." in original_name else ""
    stored_name = f"{uuid.uuid4().hex}.{extension}" if extension else uuid.uuid4().hex

    folder = os.path.join(current_app.config["UPLOAD_FOLDER"], subfolder)
    os.makedirs(folder, exist_ok=True)
    absolute_path = os.path.join(folder, stored_name)

    file_storage.save(absolute_path)
    size = os.path.getsize(absolute_path)
    return original_name, stored_name, absolute_path, size


def money(value):
    """Decimal/None -> float, for JSON responses and chart data."""
    return float(value) if value is not None else 0.0
