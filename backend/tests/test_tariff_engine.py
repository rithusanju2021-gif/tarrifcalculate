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


def test_combined_methods_a_through_h_and_prompt_example():
    from app.core.tariff_engine import compare_tariff_methods

    # Prompt Section 8 worked example: Innova 350 KM, 1 day, rent 1600, incl 250, extra 16, bata 200 -> 3400
    ex = calculate_trip_tariff(
        actual_km=350,
        trip_days=1,
        tariff_method="day_rent",
        day_rent=1600,
        included_km=250,
        extra_km_rate=16,
        driver_bata=200,
        vehicle_name="Innova",
    )
    assert ex["extra_distance_km"] == 100.0
    assert ex["extra_km_charge_paise"] == 160000
    assert ex["final_amount_paise"] == 340000

    # Method A: per_km_flat ignores min_km_per_day
    flat = calculate_trip_tariff(actual_km=120, tariff_method="per_km_flat", km_rate=15, min_km_per_day=250, driver_bata=400)
    assert flat["final_amount_paise"] == 220000

    # Method B: fixed_daily ignores distance
    fixed = calculate_trip_tariff(actual_km=900, trip_days=2, tariff_method="fixed_daily", day_rent=2500, driver_bata=500)
    assert fixed["final_amount_paise"] == 600000

    # Method F: hybrid with night charge & discount
    hyb = calculate_trip_tariff(
        actual_km=350, tariff_method="hybrid", day_rent=1600, included_km=250,
        extra_km_rate=16, driver_bata=200, night_charge=300, discount=200,
        additional_charges={"toll": 100},
    )
    assert hyb["gross_total_paise"] == 380000
    assert hyb["final_amount_paise"] == 360000

    # Method H: custom declarative formula (no eval)
    cust = calculate_trip_tariff(
        actual_km=100, tariff_method="custom", custom_base_fee=500, day_rent=1000,
        km_rate=10, included_km=250, extra_km_rate=20, driver_bata=200, discount=100,
    )
    # 500 + 1000 + 1000 + 0 + 200 - 100 = 2600
    assert cust["final_amount_paise"] == 260000

    # One-way vs round-trip rate differentiation
    ow = calculate_trip_tariff(actual_km=100, tariff_method="per_km_flat", trip_type="one_way", km_rate=15, one_way_km_rate=18, round_trip_km_rate=14)
    assert ow["final_amount_paise"] == 180000

    # Local sightseeing KM adds to Total Coverage KM identically to JS engine
    sight = calculate_trip_tariff(
        actual_km=220.5,
        local_sightseeing_km=45.25,
        trip_days=1,
        tariff_method="day_rent",
        day_rent=2000,
        included_km=250,
        extra_km_rate=16,
        driver_bata=300,
    )
    assert sight["route_distance_km"] == 220.5
    assert sight["local_sightseeing_km"] == 45.25
    assert sight["total_coverage_km"] == 265.75
    assert sight["extra_distance_km"] == 15.75
    assert sight["final_amount_paise"] == 255200

    md_sight = calculate_multiday_tour(
        days_data=[
            {"day_number": 1, "actual_km": 180, "local_sightseeing_km": 30, "tariff_method": "per_km_flat", "km_rate": 10, "driver_bata": 200},
            {"day_number": 2, "actual_km": 150.5, "local_sightseeing_km": 49.5, "tariff_method": "per_km_flat", "km_rate": 10, "driver_bata": 200},
        ],
        min_billing_days=1,
    )
    assert md_sight["route_distance_km"] == 330.5
    assert md_sight["local_sightseeing_km"] == 79.5
    assert md_sight["total_coverage_km"] == 410.0
    assert md_sight["final_amount_paise"] == 450000

    assert "Local Sightseeing KM cannot be negative." in validate_tariff_inputs({"local_sightseeing_km": -5})
    rt = calculate_trip_tariff(actual_km=100, tariff_method="per_km_flat", trip_type="round_trip", km_rate=15, one_way_km_rate=18, round_trip_km_rate=14)
    assert ow["final_amount_paise"] == 180000
    assert rt["final_amount_paise"] == 140000

    # Discount never produces negative total
    over_disc = calculate_trip_tariff(actual_km=10, tariff_method="per_km_flat", km_rate=10, discount=99999)
    assert over_disc["final_amount_paise"] == 0

    # Compare returns all 7 single-trip methods
    cmp_list = compare_tariff_methods(actual_km=350, day_rent=1600, included_km=250, extra_km_rate=16, km_rate=16, driver_bata=200)
    assert len(cmp_list) == 7

    # Multi-day package night charge, discount & total KM override
    md = calculate_multiday_tour(
        days_data=[{"day_number": 1, "actual_km": 200, "tariff_method": "day_rent", "day_rent": 2000, "included_km": 250, "driver_bata": 300}],
        min_billing_days=1,
        package_night_charge=400,
        package_discount=200,
        package_total_km_override=275,
    )
    assert md["calculated_distance_km"] == 200.0
    assert md["total_distance_km"] == 275.0
    assert md["is_total_distance_overridden"] is True
    assert md["final_amount_paise"] == 250000
