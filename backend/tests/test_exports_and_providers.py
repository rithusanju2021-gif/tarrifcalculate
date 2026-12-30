"""Regression tests for quotation exports, OSRM retries, Nominatim district & TTLCache (v3.1)."""

from __future__ import annotations

import asyncio
import time
from unittest.mock import AsyncMock, MagicMock
import httpx

from app.core.distance_engine.cache import TTLCache
from app.core.distance_engine.osrm_provider import OSRMRoutingProvider
from app.core.distance_engine.throttle import AsyncHostThrottler
from app.core.location_engine.nominatim_provider import NominatimGeocodingProvider
from app.core.tariff_engine import calculate_multiday_tour, calculate_trip_tariff
from app.services.quotation_service import format_whatsapp_quotation


def test_whatsapp_oneday_two_methods_and_complete_breakdown():
    calc = calculate_trip_tariff(
        actual_km=280.5,
        trip_days=2,
        tariff_method="day_rent_fuel",
        day_rent=3000,
        fuel_cost_per_km=12.5,
        driver_bata=999,
        driver_bata_mode="total",
        manual_driver_bata_total=800,
        additional_charges={"toll": 300, "parking": 120, "additional": 200, "other": 80, "other_label": "Hill Entry"},
    )
    text = format_whatsapp_quotation({
        "title": "Madurai Two-Day Day-Rent",
        "vehicle_name": "Innova Crysta",
        "customer_safe": False,
        "is_multiday": False,
        "total_km": calc["total_coverage_km"],
        "total_cost": calc["final_amount"],
        "details": {"calculation": calc},
    })
    assert "*Total Distance:* 280.50 km" in text
    assert "Tariff Breakdown (Day-Rent)" in text
    assert "Base Rent: ₹6,000.00" in text
    assert "Fuel Charges: ₹3,506.25" in text
    assert "Driver Batta (Manual Total): ₹800.00" in text
    assert "Toll: ₹300.00" in text
    assert "Parking: ₹120.00" in text
    assert "Additional Charges: ₹200.00" in text
    assert "Hill Entry: ₹80.00" in text
    assert "GRAND TOTAL: ₹11,006.25" in text


def test_whatsapp_day_rent_included_km_and_custom_expenses():
    calc = calculate_trip_tariff(
        actual_km=620,
        trip_days=2,
        tariff_method="day_rent",
        day_rent=3000,
        included_km=500,
        included_km_scope="per_trip",
        extra_km_rate=18,
        driver_bata=500,
        bata_days=2,
        additional_charges={"custom_expenses": [{"label": "Forest Pass", "amount": 350}]},
    )
    text = format_whatsapp_quotation({
        "title": "Two-Day Per-Trip Included KM",
        "vehicle_name": "Custom SUV",
        "customer_safe": False,
        "is_multiday": False,
        "total_km": calc["total_coverage_km"],
        "total_cost": calc["final_amount"],
        "details": {"calculation": calc},
    })
    assert "Base Rent: ₹6,000.00" in text
    assert "Included KM (entire trip): 500.00 km" in text
    assert "Extra KM: 120.00 km" in text
    assert "Extra KM Charges: ₹2,160.00" in text
    assert "Driver Batta (2 day(s)): ₹1,000.00" in text
    assert "Forest Pass: ₹350.00" in text
    assert "GRAND TOTAL: ₹9,510.00" in text


def test_whatsapp_and_pdf_local_sightseeing_without_capacity():
    from app.services.quotation_service import generate_quotation_pdf

    calc = calculate_trip_tariff(
        actual_km=80,
        trip_days=1,
        tariff_method="day_rent_fuel",
        day_rent=1500,
        fuel_cost_per_km=12,
        driver_bata=300,
        additional_charges={"parking": 100, "other": 50, "other_label": "Entry"},
    )
    payload = {
        "title": "Madurai Local Tour",
        "vehicle_name": "Toyota Innova Crysta",
        "seating_capacity": 7,
        "tour_type": "local_sightseeing",
        "customer_safe": False,
        "is_multiday": False,
        "total_km": 80,
        "total_cost": calc["final_amount"],
        "details": {"tour_type": "local_sightseeing", "stops": [{"name": "Madurai"}, {"name": "Courtallam"}], "calculation": calc},
    }
    text = format_whatsapp_quotation(payload)
    assert "*Trip Type:* Local Sightseeing" in text
    assert "Seater" not in text and "Seats" not in text
    assert "Fuel Charges: ₹960.00" in text
    assert "GRAND TOTAL: ₹2,910.00" in text

    pdf = generate_quotation_pdf(payload)
    assert pdf.startswith(b"%PDF-")
    assert b"/Image" in pdf
    assert b"Seater" not in pdf


def test_whatsapp_multiday_includes_day_wise_and_combined_expenses():
    tour = calculate_multiday_tour(
        days_data=[
            {"day_number": 1, "title": "Day 1", "actual_km": 200, "tariff_method": "km_wise", "km_rate": 18, "driver_bata": 400, "additional_charges": {"toll": 150}},
            {"day_number": 2, "title": "Day 2", "actual_km": 250, "tariff_method": "day_rent_fuel", "day_rent": 3000, "fuel_cost_per_km": 12, "driver_bata": 500, "additional_charges": {"parking": 100}},
        ],
        min_billing_days=2,
        package_additional_charges={"additional": 250},
    )
    text = format_whatsapp_quotation({
        "title": "Mixed 2-Day Tour",
        "vehicle_name": "Maruti Ertiga",
        "customer_safe": False,
        "is_multiday": True,
        "total_km": tour["total_coverage_km"],
        "total_cost": tour["final_amount"],
        "details": {
            "days": tour["days"],
            "summary": tour,
        },
    })
    assert "*Total Distance:* 450.00 km" in text
    assert "Day 1 (KM-Based, 200.00 km): ₹4,150.00" in text
    assert "Day 2 (Day-Rent, 250.00 km): ₹6,600.00" in text
    assert "Base Rental Charges: ₹3,000.00" in text
    assert "Distance Charges (KM-Based): ₹3,600.00" in text
    assert "Toll: ₹150.00" in text
    assert "Parking: ₹100.00" in text
    assert "Additional Charges: ₹250.00" in text
    assert "GRAND TOTAL: ₹11,000.00" in text


def test_osrm_retries_once_on_timeout_then_succeeds():
    ok_resp = MagicMock(status_code=200)
    ok_resp.json.return_value = {"code": "Ok", "routes": [{"distance": 123450, "duration": 7200}]}

    fake_client = AsyncMock()
    fake_client.get.side_effect = [httpx.TimeoutException("transient timeout"), ok_resp]

    provider = OSRMRoutingProvider(
        base_url="https://router.example.org",
        throttler=AsyncHostThrottler(0.0),
        client=fake_client,
    )
    leg = asyncio.run(provider.get_driving_leg(9.9252, 78.1198, 9.2876, 79.3129, "Madurai", "Rameswaram"))
    assert leg.success is True
    assert leg.distance_km == 123.45
    assert fake_client.get.call_count == 2


def test_nominatim_extracts_district_field():
    ok_resp = MagicMock(status_code=200)
    ok_resp.json.return_value = [{
        "name": "Palani Murugan Temple",
        "display_name": "Palani, Dindigul, Tamil Nadu, India",
        "lat": "10.4384",
        "lon": "77.5200",
        "type": "place_of_worship",
        "address": {"state_district": "Dindigul", "state": "Tamil Nadu"},
    }]
    fake_client = AsyncMock()
    fake_client.get.return_value = ok_resp

    provider = NominatimGeocodingProvider(
        base_url="https://nominatim.example.org",
        user_agent="Test/3.1",
        throttler=AsyncHostThrottler(0.0),
        client=fake_client,
    )
    results = asyncio.run(provider.search("Palani", limit=5))
    assert len(results) == 1
    assert results[0].district == "Dindigul"
    assert results[0].state == "Tamil Nadu"


def test_nominatim_supports_global_locations_and_preserves_place_id():
    ok_resp = MagicMock(status_code=200)
    ok_resp.json.return_value = [{
        "place_id": 987654321,
        "name": "Marina Bay Sands",
        "display_name": "Marina Bay Sands, Singapore",
        "lat": "1.2834",
        "lon": "103.8607",
        "type": "hotel",
        "address": {"country": "Singapore"},
    }]
    fake_client = AsyncMock()
    fake_client.get.return_value = ok_resp

    provider = NominatimGeocodingProvider(
        base_url="https://nominatim.example.org",
        user_agent="Test/3.5",
        throttler=AsyncHostThrottler(0.0),
        client=fake_client,
    )
    results = asyncio.run(provider.search("Marina Bay Sands", limit=5))
    assert len(results) == 1
    assert results[0].place_id == "987654321"
    assert results[0].country == "Singapore"
    assert results[0].state != "India"
    call_params = fake_client.get.call_args.kwargs["params"]
    assert "countrycodes" not in call_params


def test_ttl_cache_sweeps_expired_entries():
    cache = TTLCache(ttl_seconds=0.05, max_entries=10)
    cache.set("k1", "v1")
    time.sleep(0.08)
    assert cache.get("k1") is None
    assert cache.stats()["entries"] == 0


def test_pdf_embeds_official_logo_on_oneday_and_multiday():
    from app.services.quotation_service import generate_quotation_pdf, resolve_logo_path

    logo_path = resolve_logo_path()
    assert logo_path is not None and logo_path.is_file()
    assert logo_path.name == "Centered Rithish Tours Logo.png"

    od_pdf = generate_quotation_pdf({
        "title": "Logo One-Day Check",
        "vehicle_name": "Innova Crysta",
        "is_multiday": False,
        "total_km": 265.75,
        "total_cost": 5100.0,
        "details": {
            "stops": [{"name": "Madurai"}, {"name": "Rameswaram"}, {"name": "Madurai"}],
            "calculation": {
                "tariff_method": "day_rent_fuel",
                "chargeable_days": 1,
                "total_distance_km": 265.75,
                "day_rent_per_day": 4500,
                "base_rental": 4500,
                "fuel_cost_per_km": 0,
                "fuel_charge": 0,
                "driver_bata_total": 600,
            },
        },
    })
    assert od_pdf.startswith(b"%PDF-")
    assert b"/Image" in od_pdf

    # Short 1-page PDF check (TEST 10)
    assert od_pdf.count(b"/Type /Page") == 2 or od_pdf.count(b"/Type /Page\n") == 1

    # Long multi-page 10-day mixed PDF check (TEST 11)
    days_10 = [
        {
            "day_number": i,
            "title": f"Day {i} South India Tour Segment",
            "overnight_halt": "Kanyakumari" if i % 2 == 0 else "Rameswaram",
            "stops": [{"name": "Madurai"}, {"name": "Rameswaram"}, {"name": "Dhanushkodi"}],
            "tariff_method": "km_wise" if i % 2 == 1 else "day_rent_fuel",
            "total_distance_km": 250.0,
            "km_rate": 18.0,
            "day_rent_per_day": 3000.0,
            "fuel_cost_per_km": 12.0,
            "base_rental": 4500.0 if i % 2 == 1 else 3000.0,
            "fuel_charge": 0.0 if i % 2 == 1 else 3000.0,
            "driver_bata_mode": "daily",
            "driver_bata_total": 500.0,
            "additional_charges": {"toll": 150.0, "parking": 50.0, "additional": 100.0, "other": 25.0, "other_label": "Entry Fee"},
            "final_amount": 5325.0 if i % 2 == 1 else 6825.0,
        }
        for i in range(1, 11)
    ]
    md_pdf = generate_quotation_pdf({
        "title": "Logo Multi-Day 10-Day Mixed Check",
        "vehicle_name": "Force Urbania",
        "customer_safe": False,
        "is_multiday": True,
        "total_km": 2500.0,
        "total_cost": 60750.0,
        "details": {
            "days": days_10,
            "summary": {
                "days_count": 10,
                "chargeable_days": 10,
                "total_coverage_km": 2500.0,
                "base_rental": 37500,
                "fuel_charge": 15000,
                "driver_bata_total": 5000,
                "toll_total": 1500,
                "parking_total": 500,
                "additional_fee_total": 1000,
                "other_total": 250,
            },
        },
    })
    assert md_pdf.startswith(b"%PDF-")
    assert b"/Image" in md_pdf
    # Confirm multi-page PDF generated (>= 2 pages)
    assert md_pdf.count(b"/Type /Page") >= 3  # includes /Type /Pages + >=2 /Type /Page


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    """Decompress ReportLab content streams (FlateDecode / ASCII85Decode) for strict assertion checks."""
    import base64
    import re
    import zlib
    chunks: list[str] = []
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\n?endstream", pdf_bytes, re.DOTALL):
        raw = match.group(1).strip()
        dec: bytes | None = None
        if raw.endswith(b"~>"):
            try:
                dec = zlib.decompress(base64.a85decode(raw, adobe=True))
            except Exception:
                dec = None
        if dec is None:
            try:
                dec = zlib.decompress(raw)
            except zlib.error:
                dec = raw
        chunks.append(dec.decode("latin-1", errors="ignore"))
    joined = "\n".join(chunks)
    return joined.replace(r"\(", "(").replace(r"\)", ")")


def test_customer_safe_pdf_and_whatsapp_strict_separation():
    from app.services.quotation_service import generate_quotation_pdf

    # Omit `customer_safe` to prove strict Customer PDF is the DEFAULT!
    payload = {
        "title": "South India Family Tour",
        "quotation_number": "RTT-20261230-7788",
        "vehicle_name": "Toyota Innova Crysta",
        "seating_capacity": 7,
        "tour_type": "multi_day",
        "is_multiday": True,
        "total_km": 745.5,
        "total_cost": 15350.0,
        "customer": {"name": "Priya", "phone": "9876543210", "pickup_date": "2027-01-10", "return_date": "2027-01-12"},
        "details": {
            "starting_location": "Madurai",
            "duration_label": "3 Days",
            "itinerary_names_only": [
                {"day_number": 1, "title": "Day 1", "places": ["Madurai", "Rameswaram"], "overnight_halt": "Rameswaram"},
                {"day_number": 2, "title": "Day 2", "places": ["Rameswaram", "Kanyakumari"], "overnight_halt": "Kanyakumari"},
                {"day_number": 3, "title": "Day 3", "places": ["Kanyakumari", "Madurai"], "overnight_halt": ""},
            ],
            # Inject tempting internal fields that MUST NEVER appear in the Customer PDF!
            "days": [
                {"day_number": 1, "total_distance_km": 172.46, "final_amount": 4800.0, "tariff_method": "day_rent"},
                {"day_number": 2, "total_distance_km": 312.04, "final_amount": 5950.0, "tariff_method": "km_wise"},
            ],
            "customer_charges": {
                "total_rental": 12500.0,
                "toll": 900.0,
                "toll_is_estimate": True,
                "parking": 450.0,
                "parking_is_estimate": True,
                "driver_bata": 1500.0,
                "other": 0.0,
                "discount": 0.0,
                "final_amount": 15350.0,
            },
        },
    }

    wa = format_whatsapp_quotation(payload)
    assert "RTT-20261230-7788" in wa
    assert "745.50 km" in wa
    assert "Total Rental: ₹12,500.00" in wa
    assert "Toll Charges (Est.): ₹900.00" in wa
    assert "Parking Charges (Est.): ₹450.00" in wa
    assert "Driver Batta: ₹1,500.00" in wa
    assert "FINAL TRIP AMOUNT: ₹15,350.00" in wa
    for forbidden in ("172.46", "312.04", "4,800", "5,950", "Included KM", "Extra KM", "Fuel Charges", "Seater", "Seats"):
        assert forbidden not in wa, f"Forbidden string leaked in Customer WhatsApp: {forbidden}"

    pdf_bytes = generate_quotation_pdf(payload)
    assert pdf_bytes.startswith(b"%PDF-")
    assert b"/Image" in pdf_bytes
    text = _extract_pdf_text(pdf_bytes)
    for required in ("RTT-20261230-7788", "745.50 km", "Applicable Base Trip Amount", "12,500.00", "Toll Charges \\(Estimated\\)", "900.00", "Parking Charges \\(Estimated\\)", "450.00", "Driver Batta", "1,500.00", "15,350.00", "Madurai", "Rameswaram", "Kanyakumari"):
        assert required.replace("\\(", "(").replace("\\)", ")") in text, f"Missing required text in Customer PDF: {required}"
    for forbidden in ("172.46", "312.04", "4,800.00", "5,950.00", "Included KM", "Extra KM", "Fuel Charges", "KM-Based", "Day-Rent", "Seater", "Seats", "x Rs."):
        assert forbidden not in text, f"Forbidden internal text leaked in Customer PDF: {forbidden}"
