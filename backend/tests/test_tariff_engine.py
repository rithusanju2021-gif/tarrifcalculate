"""Tariff engine tests v3.0 — runs shared parity_cases.json, validation & currency formatting."""

import json
from pathlib import Path
from app.core.tariff_engine import (
    calculate_multiday_tour,
    calculate_trip_tariff,
    format_indian_currency,
    validate_tariff_inputs,
)

PARITY_PATH = Path(__file__).parent / "parity_cases.json"
PARITY_DATA = json.loads(PARITY_PATH.read_text(encoding="utf-8"))


def test_shared_single_day_parity_cases():
    for case in PARITY_DATA["single_day_cases"]:
        res = calculate_trip_tariff(**case["input"])
        for field, expected_paise in case["expected_paise"].items():
            actual_paise = res[f"{field}_paise"]
            assert actual_paise == expected_paise, (
                f"[{case['name']}] {field}_paise: got {actual_paise}, expected {expected_paise}"
            )
        assert len(res["explanation_lines"]) >= 3


def test_shared_multi_day_parity_cases():
    for case in PARITY_DATA["multi_day_cases"]:
        res = calculate_multiday_tour(
            case["days"],
            min_billing_days=case["min_billing_days"],
            package_additional_charges=case.get("package_additional_charges"),
        )
        assert res["final_amount_paise"] == case["expected_final_paise"], case["name"]
        # Guarantee grand total equals sum of days + min-day adjustment + package additional charges
        sum_days_paise = sum(d["final_amount_paise"] for d in res["days"])
        assert (
            sum_days_paise + res["min_day_adjustment_paise"] + res["additional_charges_total_paise"]
            == res["final_amount_paise"]
        )


def test_indian_currency_grouping():
    assert format_indian_currency(0) == "Rs. 0.00"
    assert format_indian_currency(6970) == "Rs. 6,970.00"
    assert format_indian_currency(123450.5) == "Rs. 1,23,450.50"
    assert format_indian_currency(12345678.9) == "Rs. 1,23,45,678.90"


def test_validate_tariff_inputs_catches_bad_values():
    errs = validate_tariff_inputs(
        {
            "actual_km": -5,
            "day_rent": "abc",
            "included_km": float("nan"),
            "extra_km_rate": float("inf"),
            "min_billing_days": 0,
            "vehicle_name": "   ",
        }
    )
    assert len(errs) == 6


def test_invalid_inputs_safely_clamped_in_engine():
    res = calculate_trip_tariff(
        actual_km=-50,
        tariff_method="day_rent",
        day_rent="bad",
        included_km=float("nan"),
        extra_km_rate=-10,
        driver_bata=None,
    )
    assert res["final_amount_paise"] == 0
    assert res["included_distance_km"] == 250.0


def test_explanation_lines_include_vehicle_and_breakdown():
    res = calculate_trip_tariff(
        actual_km=385,
        tariff_method="day_rent",
        day_rent=4500,
        included_km=300,
        extra_km_rate=22,
        driver_bata=600,
        vehicle_name="Innova Crysta",
    )
    joined = "\n".join(res["explanation_lines"])
    assert "Innova Crysta" in joined
    assert "385 KM" in joined
    assert "300 KM" in joined
    assert "85 KM" in joined
    assert "Rs. 1,870.00" in joined
    assert "Rs. 6,970.00" in joined
