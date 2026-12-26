"""Integration tests for FastAPI v3.1 endpoints, validation, routing policy & PDF/WhatsApp."""

from __future__ import annotations

from unittest.mock import AsyncMock
from fastapi.testclient import TestClient

from app.api.dependencies import routing_service_dep
from app.core.distance_engine.base import GeoResult, LegResult
from app.core.distance_engine.service import RoutingService
from app.main import create_app


def _build_client_with_fake_routing(leg_side_effect=None, geo_results=None):
    app = create_app()
    fake_routing = AsyncMock()
    fake_routing.provider_name = "fake_osrm"
    if leg_side_effect is not None:
        fake_routing.get_driving_leg.side_effect = leg_side_effect
    else:
        fake_routing.get_driving_leg.return_value = LegResult(
            origin="Madurai",
            destination="Rameswaram",
            from_lat=9.9252,
            from_lng=78.1198,
            to_lat=9.2876,
            to_lng=79.3129,
            distance_km=173.4,
            duration_min=205.0,
            source="LIVE",
            success=True,
            alternatives=[{"distance_km": 182.1, "duration_min": 218.0}],
        )
    fake_routing.get_distance_matrix.return_value = {
        "distances_km": [[0, 100, 20], [100, 0, 20], [20, 20, 0]],
        "durations_min": [[0, 120, 30], [120, 0, 30], [30, 30, 0]],
    }

    fake_geo = AsyncMock()
    fake_geo.provider_name = "fake_nominatim"
    fake_geo.search.return_value = geo_results or [
        GeoResult(
            display_name="Velankanni Church, Nagapattinam, Tamil Nadu, India",
            name="Velankanni Church",
            district="Nagapattinam",
            state="Tamil Nadu",
            lat=10.6819,
            lng=79.8437,
            source="NOMINATIM",
        )
    ]

    service = RoutingService(routing_provider=fake_routing, geocoding_provider=fake_geo)
    app.dependency_overrides[routing_service_dep] = lambda: service
    client = TestClient(app)
    client._fake_geo = fake_geo
    client._restore = lambda: app.dependency_overrides.clear()
    return client


def test_health_endpoint_v31_and_headers():
    client = _build_client_with_fake_routing()
    try:
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "online"
        assert body["routing_status"] == "configured"
        assert body["version"] == "3.2.0"
        assert "server_pdf_available" in body
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.headers["x-frame-options"] == "DENY"
        assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    finally:
        client._restore()


def test_default_vehicles_catalog():
    client = TestClient(create_app())
    res = client.get("/api/vehicles/defaults")
    assert res.status_code == 200
    names = [v["name"] for v in res.json()["vehicles"]]
    for expected in ("Swift Dzire", "Toyota Etios", "Maruti Ertiga", "Toyota Innova", "Innova Crysta", "Force Urbania"):
        assert expected in names


def test_autocomplete_never_calls_nominatim_and_search_caches():
    client = _build_client_with_fake_routing()
    try:
        r1 = client.get("/api/routing/geocode?q=madurai&mode=autocomplete&limit=5")
        assert r1.status_code == 200
        assert r1.json()["nominatim_called"] is False
        assert len(r1.json()["results"]) <= 5
        client._fake_geo.search.assert_not_called()

        r2 = client.get("/api/routing/geocode?q=Velankanni+Shrine&mode=search&limit=5")
        assert r2.status_code == 200 and r2.json()["nominatim_called"] is True
        assert len(r2.json()["results"]) <= 5
        r3 = client.get("/api/routing/geocode?q=Velankanni+Shrine&mode=search&limit=5")
        assert r3.status_code == 200 and r3.json()["cached"] is True
        assert client._fake_geo.search.call_count == 1
    finally:
        client._restore()


def test_optimize_endpoint_and_alternatives():
    client = _build_client_with_fake_routing()
    try:
        leg_res = client.post(
            "/api/routing/leg",
            json={"lat1": 9.9252, "lng1": 78.1198, "lat2": 9.2876, "lng2": 79.3129, "alternatives": True},
        )
        assert leg_res.status_code == 200
        assert len(leg_res.json()["alternatives"]) == 1

        opt_res = client.post(
            "/api/routing/optimize",
            json={
                "stops": [
                    {"id": "1", "name": "A", "lat": 10.0, "lng": 78.0},
                    {"id": "2", "name": "B", "lat": 10.5, "lng": 78.5},
                    {"id": "3", "name": "C", "lat": 10.1, "lng": 78.1},
                ],
                "include_return": True,
            },
        )
        assert opt_res.status_code == 200
        assert opt_res.json()["available"] is True
    finally:
        client._restore()


def test_validation_rejects_half_coordinates_and_bad_values():
    client = TestClient(create_app())
    r1 = client.post("/api/routing/multi", json={"stops": [{"name": "A", "lat": 10.0}, {"name": "B", "lat": 11.0, "lng": 79.0}]})
    assert r1.status_code == 422
    r2 = client.post("/api/routing/multi", json={"stops": [{"name": "   ", "lat": 10, "lng": 78}, {"name": "B", "lat": 11, "lng": 79}]})
    assert r2.status_code == 422
    r3 = client.post("/api/calculator/oneday", json={"actual_km": -5})
    assert r3.status_code == 422


def test_pdf_multiday_pagination_long_names_and_indian_whatsapp():
    client = TestClient(create_app())
    days = [
        {
            "day_number": i,
            "title": f"Day {i} Long South India Pilgrimage & Heritage Expedition <R&D>",
            "overnight_halt": "Thiruvananthapuram / Kanyakumari",
            "stops": [
                {"name": "VeryLongDestinationNameWithNoSpaces_" + "X" * 35},
                {"name": "Rameswaram & Dhanushkodi"},
            ],
            "total_distance_km": 285.5,
            "tariff_method": "day_rent",
            "final_amount": 10500.0,
        }
        for i in range(1, 14)
    ]
    payload = {
        "title": "Grand 13-Day South India <R&D> Package",
        "vehicle_name": "Force Urbania",
        "is_multiday": True,
        "total_km": 3711.5,
        "total_cost": 136500.0,
        "customer": {"name": "Ramesh & Family", "phone": "+91 9876543210", "passengers": 10},
        "details": {
            "days": days,
            "summary": {
                "days_count": 13,
                "chargeable_days": 13,
                "total_distance_km": 3711.5,
                "base_rental": 97500,
                "extra_km_charge": 0,
                "driver_bata_total": 11700,
                "additional_charges_total": 27300,
            },
        },
    }
    pdf_res = client.post("/api/exports/pdf", json=payload)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    wa_res = client.post("/api/exports/whatsapp", json=payload)
    assert wa_res.status_code == 200
    assert "1,36,500.00" in wa_res.json()["text"]


def test_compare_endpoint_returns_all_seven_methods():
    client = TestClient(create_app())
    res = client.post(
        "/api/calculator/compare",
        json={
            "actual_km": 350,
            "trip_days": 1,
            "day_rent": 1600,
            "included_km": 250,
            "extra_km_rate": 16,
            "km_rate": 16,
            "min_km_per_day": 250,
            "driver_bata": 200,
            "vehicle_name": "Innova",
        },
    )
    assert res.status_code == 200
    methods = res.json()["methods"]
    assert len(methods) == 7
    day_rent_row = next(m for m in methods if m["tariff_method"] == "day_rent")
    assert day_rent_row["final_amount_paise"] == 340000
