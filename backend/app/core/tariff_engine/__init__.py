"""Tariff calculation engine package (exact Decimal precision)."""

from .engine import (
    SUPPORTED_METHODS,
    calculate_multiday_tour,
    calculate_trip_tariff,
    compare_tariff_methods,
    format_indian_currency,
    round_curr,
    to_decimal,
    to_paise,
    validate_tariff_inputs,
)

__all__ = [
    "SUPPORTED_METHODS",
    "calculate_multiday_tour",
    "calculate_trip_tariff",
    "compare_tariff_methods",
    "format_indian_currency",
    "round_curr",
    "to_decimal",
    "to_paise",
    "validate_tariff_inputs",
]
