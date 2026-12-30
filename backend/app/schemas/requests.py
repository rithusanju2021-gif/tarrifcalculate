"""Strict Pydantic v2 request/response schemas.

Key validation rules:
  - Two primary tariff methods (`km_wise`, `day_rent_fuel`) plus 7 legacy modes.
  - Mutually exclusive `driver_bata_mode` (`daily` | `total`) + `manual_driver_bata_total`.
  - Expense fields (`toll`, `parking`, `permit`, `additional`, `other`, `other_label`)
    supported on both One-Day trips, per-day Multi-Day entries, and package-level totals.
  - Typed `stops` list on `MultiDayEntryRequest`, bounded `manual_overrides` (<= 60),
    and bounded serialized `details` payload on `ExportQuotationRequest` (<= 96 KB).
"""

from __future__ import annotations

import json
import math
import re
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

TariffMethod = Literal[
    "km_wise",
    "day_rent_fuel",
    "day_rent",
    "per_km",
    "per_km_flat",
    "fixed_daily",
    "hybrid",
    "legacy_fuel",
    "custom",
]
DriverBataMode = Literal["daily", "total"]
TripType = Literal["one_way", "round_trip", "multi_day"]
LegacySubMethod = Literal["auto", "method_1", "method_2", 1, 2, "1", "2"] | None

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
MAX_DETAILS_JSON_BYTES = 98_304  # 96 KB max for export details object


def _sanitize_text(val: str | None, max_len: int = 200) -> str:
    if val is None:
        return ""
    cleaned = _CONTROL_CHAR_RE.sub("", str(val)).strip()
    return cleaned[:max_len]


def _ensure_finite(val: float, field_name: str, minimum: float = 0.0) -> float:
    if not math.isfinite(val):
        raise ValueError(f"{field_name} must be a finite number.")
    if val < minimum:
        raise ValueError(f"{field_name} must be >= {minimum}.")
    return val


class CustomExpense(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(default="", max_length=80)
    label: str = Field(default="Expense", max_length=80)
    amount: float = Field(default=0.0, ge=0.0, le=1_000_000.0)

    @field_validator("amount")
    @classmethod
    def check_finite(cls, v: float) -> float:
        return _ensure_finite(v, "custom_expense.amount", 0.0)

    @field_validator("label")
    @classmethod
    def clean_label(cls, v: str) -> str:
        return _sanitize_text(v, 80) or "Expense"


class AdditionalCharges(BaseModel):
    model_config = ConfigDict(extra="ignore")

    toll: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    parking: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    permit: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    additional: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    other: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    other_label: str = Field(default="Other Expenses", max_length=80)
    custom_expenses: list[CustomExpense] = Field(default_factory=list, max_length=30)

    @field_validator("toll", "parking", "permit", "additional", "other")
    @classmethod
    def check_finite(cls, v: float, info) -> float:
        return _ensure_finite(v, info.field_name, 0.0)

    @field_validator("other_label")
    @classmethod
    def clean_label(cls, v: str) -> str:
        return _sanitize_text(v, 80) or "Other Expenses"


class RouteStop(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str | None = Field(default=None, max_length=80)
    name: str = Field(..., min_length=1, max_length=200)
    lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    lng: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = _sanitize_text(v, 200)
        if not cleaned:
            raise ValueError("Location name cannot be empty.")
        return cleaned

    @field_validator("lat", "lng")
    @classmethod
    def check_coord(cls, v: float | None, info) -> float | None:
        if v is None:
            return None
        if not math.isfinite(v):
            raise ValueError(f"{info.field_name} must be finite.")
        return v

    @model_validator(mode="after")
    def check_pair(self) -> "RouteStop":
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Both latitude and longitude must be provided together (or both omitted).")
        return self


class TariffConfig(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tariff_method: TariffMethod = "day_rent"
    trip_type: TripType = "round_trip"
    day_rent: float = Field(default=0.0, ge=0.0, le=10_000_000.0)
    included_km: float = Field(default=250.0, ge=0.0, le=50_000.0)
    included_km_scope: Literal["per_day", "per_trip"] = "per_day"
    extra_km_rate: float = Field(default=0.0, ge=0.0, le=100_000.0)
    km_rate: float = Field(default=0.0, ge=0.0, le=100_000.0)
    one_way_km_rate: float | None = Field(default=None, ge=0.0, le=100_000.0)
    round_trip_km_rate: float | None = Field(default=None, ge=0.0, le=100_000.0)
    min_km_per_day: float = Field(default=250.0, ge=0.0, le=50_000.0)
    fuel_cost_per_km: float = Field(default=0.0, ge=0.0, le=100_000.0)
    driver_bata: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    bata_days: int | None = Field(default=None, ge=0, le=365)
    driver_bata_mode: DriverBataMode = "daily"
    manual_driver_bata_total: float = Field(default=0.0, ge=0.0, le=10_000_000.0)
    night_charge: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    discount: float = Field(default=0.0, ge=0.0, le=10_000_000.0)
    custom_base_fee: float = Field(default=0.0, ge=0.0, le=10_000_000.0)
    min_billing_days: int = Field(default=1, ge=1, le=365)
    legacy_sub_method: LegacySubMethod = None
    vehicle_name: str = Field(default="", max_length=120)

    @field_validator(
        "day_rent",
        "included_km",
        "extra_km_rate",
        "km_rate",
        "min_km_per_day",
        "fuel_cost_per_km",
        "driver_bata",
        "manual_driver_bata_total",
        "night_charge",
        "discount",
        "custom_base_fee",
    )
    @classmethod
    def check_finite(cls, v: float, info) -> float:
        return _ensure_finite(v, info.field_name, 0.0)

    @field_validator("vehicle_name")
    @classmethod
    def clean_vehicle_name(cls, v: str) -> str:
        return _sanitize_text(v, 120)


class OneDayCalculationRequest(TariffConfig):
    actual_km: float = Field(default=0.0, ge=0.0, le=100_000.0)
    local_sightseeing_km: float = Field(default=0.0, ge=0.0, le=50_000.0)
    trip_days: int = Field(default=1, ge=1, le=365)
    additional_charges: AdditionalCharges = Field(default_factory=AdditionalCharges)

    @field_validator("actual_km", "local_sightseeing_km")
    @classmethod
    def check_km(cls, v: float, info) -> float:
        return _ensure_finite(v, info.field_name, 0.0)


class MultiDayEntryRequest(TariffConfig):
    day_number: int = Field(default=1, ge=1, le=365)
    title: str = Field(default="", max_length=200)
    overnight_halt: str = Field(default="", max_length=120)
    trip_days: int = Field(default=1, ge=1, le=365)
    actual_km: float = Field(default=0.0, ge=0.0, le=100_000.0)
    local_sightseeing_km: float = Field(default=0.0, ge=0.0, le=50_000.0)
    stops: list[RouteStop] = Field(default_factory=list, max_length=40)
    additional_charges: AdditionalCharges = Field(default_factory=AdditionalCharges)

    @field_validator("actual_km", "local_sightseeing_km")
    @classmethod
    def check_km(cls, v: float, info) -> float:
        return _ensure_finite(v, info.field_name, 0.0)

    @field_validator("title", "overnight_halt")
    @classmethod
    def clean_strings(cls, v: str) -> str:
        return _sanitize_text(v, 200)


class MultiDayCalculationRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    days: list[MultiDayEntryRequest] = Field(..., min_length=1, max_length=90)
    min_billing_days: int = Field(default=1, ge=1, le=365)
    package_additional_charges: AdditionalCharges = Field(default_factory=AdditionalCharges)
    package_night_charge: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    package_discount: float = Field(default=0.0, ge=0.0, le=10_000_000.0)
    package_total_km_override: float | None = Field(default=None, ge=0.0, le=500_000.0)


class LegRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    lat1: float = Field(..., ge=-90.0, le=90.0)
    lng1: float = Field(..., ge=-180.0, le=180.0)
    lat2: float = Field(..., ge=-90.0, le=90.0)
    lng2: float = Field(..., ge=-180.0, le=180.0)
    origin_name: str = Field(default="", max_length=200)
    dest_name: str = Field(default="", max_length=200)
    alternatives: bool = False

    @field_validator("origin_name", "dest_name")
    @classmethod
    def clean_names(cls, v: str) -> str:
        return _sanitize_text(v, 200)


class MultiRouteRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    stops: list[RouteStop] = Field(..., min_length=2, max_length=30)
    include_return: bool = False
    manual_overrides: dict[str, float] = Field(default_factory=dict)

    @field_validator("manual_overrides")
    @classmethod
    def validate_overrides(cls, v: dict[str, float]) -> dict[str, float]:
        if len(v) > 60:
            raise ValueError("Cannot specify more than 60 manual leg overrides.")
        cleaned: dict[str, float] = {}
        for k, val in v.items():
            fval = float(val)
            _ensure_finite(fval, f"manual_overrides[{k}]", 0.0)
            if fval > 50_000.0:
                raise ValueError("Manual leg distance cannot exceed 50,000 km.")
            cleaned[_sanitize_text(k, 160)] = round(fval, 2)
        return cleaned


class OptimizeRouteRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    stops: list[RouteStop] = Field(..., min_length=3, max_length=15)
    include_return: bool = True


class CustomerInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(default="", max_length=120)
    phone: str = Field(default="", max_length=40)
    email: str = Field(default="", max_length=120)
    pickup_date: str = Field(default="", max_length=40)
    return_date: str = Field(default="", max_length=40)
    pickup_time: str = Field(default="", max_length=40)
    passengers: int | None = Field(default=None, ge=1, le=100)
    pickup_address: str = Field(default="", max_length=300)
    notes: str = Field(default="", max_length=600)

    @field_validator("name", "phone", "email", "pickup_date", "return_date", "pickup_time", "pickup_address", "notes")
    @classmethod
    def sanitize_fields(cls, v: str) -> str:
        return _sanitize_text(v, 600)


class CompanyInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(default="Rithish Tours & Travels", max_length=120)
    tagline: str = Field(default="South India Tour Packages & Tourist Vehicle Rentals", max_length=160)
    phone: str = Field(default="", max_length=60)
    email: str = Field(default="", max_length=120)
    website: str = Field(default="rithishtoursandtravels.in", max_length=120)
    address: str = Field(default="Tamil Nadu, India", max_length=200)
    terms: str = Field(
        default=(
            "Toll charges, parking fees, inter-state permit taxes, hill-station entry fees, "
            "and GST (if applicable) are extra at actuals unless explicitly included above. "
            "Night driving allowance may apply between 10:00 PM and 5:00 AM. Quotation is valid for 7 days."
        ),
        max_length=800,
    )

    @field_validator("name", "tagline", "phone", "email", "website", "address", "terms")
    @classmethod
    def sanitize_fields(cls, v: str) -> str:
        return _sanitize_text(v, 800)


class ExportQuotationRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = Field(default="Tour Quotation", max_length=200)
    quotation_number: str = Field(default="", max_length=60)
    customer_safe: bool = True
    vehicle_name: str = Field(default="Tourist Vehicle", max_length=120)
    vehicle_type: str = Field(default="", max_length=80)
    seating_capacity: int | None = Field(default=None, ge=1, le=100)
    tour_type: Literal["local_sightseeing", "one_day", "multi_day"] | None = None
    is_multiday: bool = False
    total_km: float = Field(default=0.0, ge=0.0, le=500_000.0)
    total_cost: float = Field(default=0.0, ge=0.0, le=100_000_000.0)
    customer: CustomerInfo = Field(default_factory=CustomerInfo)
    company: CompanyInfo = Field(default_factory=CompanyInfo)
    details: dict = Field(default_factory=dict)

    @field_validator("title", "quotation_number", "vehicle_name", "vehicle_type")
    @classmethod
    def sanitize_fields(cls, v: str) -> str:
        return _sanitize_text(v, 200)

    @field_validator("details")
    @classmethod
    def validate_details_size(cls, v: dict) -> dict:
        encoded = json.dumps(v, ensure_ascii=False).encode("utf-8")
        if len(encoded) > MAX_DETAILS_JSON_BYTES:
            raise ValueError(f"Export details payload exceeds maximum allowed size ({MAX_DETAILS_JSON_BYTES} bytes).")
        return v

    @model_validator(mode="after")
    def validate_numbers(self) -> "ExportQuotationRequest":
        _ensure_finite(self.total_km, "total_km", 0.0)
        _ensure_finite(self.total_cost, "total_cost", 0.0)
        return self
