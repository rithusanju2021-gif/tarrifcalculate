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


def test_whatsapp_oneday_uses_exact_two_decimal_km():
    calc = calculate_trip_tariff(
        actual_km=384.96,
        trip_days=1,
        tariff_method="day_rent",
        day_rent=4500,
        included_km=300,
        extra_km_rate=22,
        driver_bata=600,
    )
    text = format_whatsapp_quotation({
        "title": "Madurai Tour",
        "vehicle_name": "Innova Crysta",
        "is_multiday": False,
        "total_km": 384.96,
        "total_cost": calc["final_amount"],
        "details": {
            "legs": [
                {"from": "Madurai", "to": "Rameswaram", "distance_km": 172.46, "duration_min": 180},
                {"from": "Rameswaram", "to": "Madurai", "distance_km": 212.50, "duration_min": 210},
            ],
            "calculation": calc,
        },
    })
    assert "172.46 km" in text
    assert "84.96 km" in text
    assert "85.0 km" not in text
    assert "6,969.12" in text


def test_whatsapp_multiday_includes_min_day_adjustment_and_pkg_charges():
    tour = calculate_multiday_tour(
        days_data=[{
            "day_number": 1,
            "title": "Day 1",
            "actual_km": 200,
            "tariff_method": "day_rent",
            "day_rent": 3000,
            "included_km": 250,
            "extra_km_rate": 16,
            "driver_bata": 500,
        }],
        min_billing_days=2,
        package_additional_charges={"toll": 500, "permit": 250},
    )
    text = format_whatsapp_quotation({
        "title": "Short Ertiga Tour",
        "vehicle_name": "Maruti Ertiga",
        "is_multiday": True,
        "total_km": tour["total_distance_km"],
        "total_cost": tour["final_amount"],
        "details": {
            "days": tour["days"],
            "summary": {
                "days_count": tour["days_count"],
                "chargeable_days": tour["chargeable_days"],
                "base_rental": tour["base_rental"],
                "extra_km_charge": tour["extra_km_charge"],
                "fuel_charge": tour["fuel_charge"],
                "driver_bata_total": tour["driver_bata_total"],
                "min_day_adjustment": tour["min_day_adjustment"],
                "additional_charges_total": tour["additional_charges_total"],
            },
        },
    })
    assert "Min Billing Day Adjustment: ₹3,500.00" in text
    assert "Package Additional Charges: ₹750.00" in text
    assert "GRAND TOTAL: ₹7,750.00" in text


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
