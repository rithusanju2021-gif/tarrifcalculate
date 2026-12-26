"""Shared formatting helpers for currency, distances, and safe filenames."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
from typing import Any


def to_decimal(val: Any, default: str = "0.00") -> Decimal:
    if val is None or val == "" or isinstance(val, bool):
        return Decimal(default)
    try:
        d = Decimal(str(val))
        if not d.is_finite():
            return Decimal(default)
        return max(Decimal("0.00"), d)
    except (InvalidOperation, ValueError, TypeError):
        return Decimal(default)


def round_curr(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def to_paise(val: Decimal) -> int:
    return int((round_curr(val) * 100).to_integral_value(rounding=ROUND_HALF_UP))


def format_indian_currency(val: Any, prefix: str = "Rs. ") -> str:
    """Format currency using genuine Indian Lakh/Crore grouping (e.g. 12,34,567.89)."""
    d = round_curr(to_decimal(val))
    s = f"{d:.2f}"
    int_part, frac_part = s.split(".")
    if len(int_part) <= 3:
        grouped = int_part
    else:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups: list[str] = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        grouped = ",".join(groups) + "," + last3
    return f"{prefix}{grouped}.{frac_part}"


def format_km_precise(val: Any) -> str:
    """Format distance with exact 2-decimal precision matching tariff calculations (fixes AUD-004)."""
    d = round_curr(to_decimal(val))
    return f"{d:.2f}"


def format_km_compact(val: Decimal) -> str:
    rounded = round_curr(val)
    if rounded == rounded.to_integral_value():
        return f"{int(rounded)}"
    return f"{rounded:.2f}".rstrip("0").rstrip(".")


def sanitize_filename(name: str, fallback: str = "Quotation") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", (name or "").strip()).strip("._-")
    return (cleaned or fallback)[:48]
