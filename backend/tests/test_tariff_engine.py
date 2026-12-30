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
        assert res["rent_charge_total_paise"] + res["distance_charge_total_paise"] == res["base_rental_paise"]
        if not case["days"]:
            assert res["chargeable_days"] == 0
            assert res["total_segment_days"] == 0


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

    # Compare returns all 9 supported methods (2 primary + 7 legacy)
    cmp_list = compare_tariff_methods(actual_km=350, day_rent=1600, included_km=250, extra_km_rate=16, km_rate=16, driver_bata=200)
    assert len(cmp_list) == 9

    # Multi-day 4-day all Day-Rent (TEST 3)
    all_dr = calculate_multiday_tour(
        days_data=[
            {"day_number": i + 1, "actual_km": km, "tariff_method": "day_rent_fuel", "day_rent": 3000, "fuel_cost_per_km": 12, "driver_bata": 500}
            for i, km in enumerate([200, 250, 180, 220])
        ],
        min_billing_days=1,
        package_additional_charges={"toll": 400},
    )
    assert all_dr["final_amount_paise"] == 2460000
    assert all_dr["fuel_charge_paise"] == 1020000
    assert all_dr["toll_total_paise"] == 40000

    # Multi-day 4-day all KM-Wise (TEST 4)
    all_kw = calculate_multiday_tour(
        days_data=[
            {"day_number": i + 1, "actual_km": km, "tariff_method": "km_wise", "km_rate": 18, "driver_bata": 500}
            for i, km in enumerate([200, 250, 180, 220])
        ],
        min_billing_days=1,
        package_additional_charges={"parking": 250},
    )
    assert all_kw["final_amount_paise"] == 1755000
    assert all_kw["fuel_charge_paise"] == 0
    assert all_kw["parking_total_paise"] == 25000

    # Multi-day 4-day mixed + different batta + day & package expenses (TEST 5 & 6)
    mixed = calculate_multiday_tour(
        days_data=[
            {"day_number": 1, "actual_km": 200, "tariff_method": "km_wise", "km_rate": 18, "driver_bata": 400, "driver_bata_mode": "daily", "additional_charges": {"toll": 150}},
            {"day_number": 2, "actual_km": 250, "tariff_method": "day_rent_fuel", "day_rent": 3000, "fuel_cost_per_km": 12, "driver_bata": 999, "driver_bata_mode": "total", "manual_driver_bata_total": 550, "additional_charges": {"parking": 100}},
            {"day_number": 3, "actual_km": 180, "tariff_method": "km_wise", "km_rate": 19.5, "driver_bata": 600, "driver_bata_mode": "daily", "additional_charges": {"additional": 200}},
            {"day_number": 4, "actual_km": 220.5, "tariff_method": "day_rent_fuel", "day_rent": 3200, "fuel_cost_per_km": 12.5, "driver_bata": 450, "driver_bata_mode": "daily", "additional_charges": {"other": 75.5}},
        ],
        min_billing_days=1,
        package_additional_charges={"toll": 300, "parking": 150, "additional": 250, "other": 100},
    )
    assert mixed["base_rental_paise"] == 1331000
    assert mixed["fuel_charge_paise"] == 575625
    assert mixed["driver_bata_total_paise"] == 200000
    assert mixed["toll_total_paise"] == 45000
    assert mixed["parking_total_paise"] == 25000
    assert mixed["additional_fee_total_paise"] == 45000
    assert mixed["other_total_paise"] == 17550
    assert mixed["final_amount_paise"] == 2239175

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


def test_advanced_upgrade_day_rent_and_km_based_scenarios():
    # TEST 1: Day rent within included KM (3d, 700 km -> Rs. 0 extra KM)
    t1 = calculate_trip_tariff(
        actual_km=700,
        trip_days=3,
        tariff_method="day_rent",
        day_rent=1600,
        included_km=250,
        included_km_scope="per_day",
        extra_km_rate=11,
        driver_bata=200,
    )
    assert t1["base_rental_paise"] == 480000
    assert t1["included_distance_km"] == 750.0
    assert t1["extra_distance_km"] == 0.0
    assert t1["extra_km_charge_paise"] == 0
    assert t1["fuel_charge_paise"] == 0
    assert t1["driver_bata_total_paise"] == 60000
    assert t1["final_amount_paise"] == 540000

    # TEST 2 + 4 + 5: Day rent exceeding included KM (3d, 900 km -> Rs. 7,650)
    t2 = calculate_trip_tariff(
        actual_km=900,
        trip_days=3,
        tariff_method="day_rent",
        day_rent=1600,
        included_km=250,
        included_km_scope="per_day",
        extra_km_rate=11,
        driver_bata=200,
        additional_charges={"toll": 500, "parking": 100},
    )
    assert t2["base_rental_paise"] == 480000
    assert t2["extra_distance_km"] == 150.0
    assert t2["extra_km_charge_paise"] == 165000
    assert t2["fuel_charge_paise"] == 0
    assert t2["driver_bata_total_paise"] == 60000
    assert t2["additional_charges_total_paise"] == 60000
    assert t2["final_amount_paise"] == 765000

    # TEST 3: KM-based tariff (900 km * Rs. 16 = Rs. 14,400 before batta/toll/parking; zero day rent)
    t3 = calculate_trip_tariff(
        actual_km=900,
        trip_days=3,
        tariff_method="km_wise",
        day_rent=9999,
        km_rate=16,
        driver_bata=200,
        bata_days=3,
        additional_charges={"toll": 500, "parking": 100},
    )
    assert t3["base_rental_paise"] == 1440000
    assert t3["extra_km_charge_paise"] == 0
    assert t3["driver_bata_total_paise"] == 60000
    assert t3["final_amount_paise"] == 1560000


def test_auto_300km_threshold_switch_python_engine():
    # Below 300 km (250 km) -> Method A: Day Rent + Fuel + Batta = 1600 + 2750 + 200 = 4550
    below = calculate_trip_tariff(
        actual_km=250, trip_days=1, tariff_method="legacy_fuel",
        day_rent=1600, included_km=300, fuel_cost_per_km=11, km_rate=16, driver_bata=200,
    )
    assert below["legacy_applied_method"] == 1
    assert below["method_label"] == "Day Rent + Fuel + Driver Batta"
    assert below["base_rental_paise"] == 160000
    assert below["fuel_charge_paise"] == 275000
    assert below["driver_bata_total_paise"] == 20000
    assert below["final_amount_paise"] == 455000

    # Exactly 300 km -> STILL Method A: 1600 + 3300 + 200 = 5100
    exact = calculate_trip_tariff(
        actual_km=300, trip_days=1, tariff_method="legacy_fuel",
        day_rent=1600, included_km=300, fuel_cost_per_km=11, km_rate=16, driver_bata=200,
    )
    assert exact["legacy_applied_method"] == 1
    assert exact["final_amount_paise"] == 510000

    # Above 300 km (450 km) -> Method B: Per-KM + Batta = 7200 + 200 = 7400 (NO day rent, NO fuel!)
    above = calculate_trip_tariff(
        actual_km=450, trip_days=1, tariff_method="legacy_fuel",
        day_rent=1600, included_km=300, fuel_cost_per_km=11, km_rate=16, driver_bata=200,
    )
    assert above["legacy_applied_method"] == 2
    assert above["method_label"] == "Per-KM Charge + Driver Batta"
    assert above["base_rental_paise"] == 720000
    assert above["fuel_charge_paise"] == 0
    assert above["driver_bata_total_paise"] == 20000
    assert above["final_amount_paise"] == 740000

    # Multi-day (3d, threshold = 900 km): 850 km -> Method A, 950 km -> Method B
    m_under = calculate_trip_tariff(
        actual_km=850, trip_days=3, bata_days=4, tariff_method="legacy_fuel",
        day_rent=1600, included_km=300, fuel_cost_per_km=11, km_rate=16, driver_bata=200,
        additional_charges={"toll": 400, "parking": 100, "other": 250, "other_label": "Permit"},
    )
    assert m_under["legacy_applied_method"] == 1
    # 4800 + 9350 + 800 (4*200) + 750 = 15700
    assert m_under["final_amount_paise"] == 1570000
    assert "4 day(s)" in m_under["formula"]

    m_over = calculate_trip_tariff(
        actual_km=950, trip_days=3, bata_days=2, tariff_method="legacy_fuel",
        day_rent=1600, included_km=300, fuel_cost_per_km=11, km_rate=16, driver_bata=200,
    )
    assert m_over["legacy_applied_method"] == 2
    assert m_over["fuel_charge_paise"] == 0
    # 950*16 + 2*200 = 15200 + 400 = 15600
    assert m_over["final_amount_paise"] == 1560000
