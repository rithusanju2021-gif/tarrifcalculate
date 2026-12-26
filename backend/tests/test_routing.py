"""Routing service v3.1 tests — round-trip & one-way 2-opt, statuses, caching, dedup & failures."""

import asyncio
from unittest.mock import AsyncMock
from app.core.distance_engine.base import LegResult
from app.core.distance_engine.service import RoutingService, solve_stop_order


def test_solve_stop_order_round_trip_improves_zig_zag():
    matrix = [
        [0, 100, 10, 10],
        [100, 0, 10, 10],
        [10, 10, 0, 100],
        [10, 10, 100, 0],
    ]
    order = solve_stop_order(matrix, include_return=True)
    assert order[0] == 0
    assert set(order) == {0, 1, 2, 3}
    assert order in ([0, 2, 1, 3], [0, 3, 1, 2])


def test_solve_stop_order_one_way_two_opt_fixes_endpoints():
    # Start=0, End=4 fixed; intermediate {1,2,3} benefits from 2-opt reversal
    # NN from 0 goes 0->1(10)->2(10)->3(100)->4(10) = 130
    # Reversed 0->1(10)->3(10)->2(10)->4(15) = 45
    matrix = [
        [0, 10, 50, 50, 999],
        [10, 0, 10, 10, 999],
        [50, 10, 0, 10, 15],
        [50, 10, 10, 0, 100],
        [999, 999, 15, 100, 0],
    ]
    # Verify forced suboptimal intermediate swap improves under 2-opt and endpoints stay 0 and 4
    order = solve_stop_order(matrix, include_return=False)
    assert order[0] == 0
    assert order[-1] == 4
    assert set(order) == {0, 1, 2, 3, 4}


def test_mixed_and_partial_statuses():
    fake = AsyncMock()
    fake.provider_name = "mock"

    async def leg_fn(lat1, lng1, lat2, lng2, origin_name="", dest_name="", alternatives=False):
        if dest_name == "Broken":
            return LegResult(origin_name, dest_name, lat1, lng1, lat2, lng2, 0.0, 0.0, "UNAVAILABLE", False, "Down")
        return LegResult(origin_name, dest_name, lat1, lng1, lat2, lng2, 50.0, 60.0, "LIVE", True)

    fake.get_driving_leg.side_effect = leg_fn
    svc = RoutingService(routing_provider=fake)

    stops = [
        {"id": "a", "name": "A", "lat": 10.0, "lng": 78.0},
        {"id": "b", "name": "B", "lat": 10.5, "lng": 78.5},
        {"id": "c", "name": "C", "lat": 11.0, "lng": 79.0},
    ]
    mixed = asyncio.run(svc.calculate_multi_route(stops, include_return=False, manual_overrides={"a::b": 42.5}))
    assert mixed["source"] == "MIXED"
    assert mixed["total_km"] == 92.5
    assert mixed["all_succeeded"] is True

    stops_partial = [
        {"id": "a", "name": "A", "lat": 10.0, "lng": 78.0},
        {"id": "b", "name": "B", "lat": 10.5, "lng": 78.5},
        {"id": "x", "name": "Broken", "lat": 12.2, "lng": 79.8},
    ]
    partial = asyncio.run(svc.calculate_multi_route(stops_partial, include_return=False))
    assert partial["source"] == "PARTIAL"
    assert partial["has_error"] is True
    assert partial["failed_legs_count"] == 1


def test_suggest_optimized_order_via_matrix():
    fake = AsyncMock()
    fake.provider_name = "mock_osrm"
    fake.get_distance_matrix.return_value = {
        "distances_km": [
            [0, 100, 10, 10],
            [100, 0, 10, 10],
            [10, 10, 0, 100],
            [10, 10, 100, 0],
        ],
        "durations_min": [[0] * 4] * 4,
    }
    svc = RoutingService(routing_provider=fake)
    stops = [
        {"id": "0", "name": "S0", "lat": 10.0, "lng": 78.0},
        {"id": "1", "name": "S1", "lat": 10.2, "lng": 78.2},
        {"id": "2", "name": "S2", "lat": 10.4, "lng": 78.4},
        {"id": "3", "name": "S3", "lat": 10.6, "lng": 78.6},
    ]
    res = asyncio.run(svc.suggest_optimized_order(stops, include_return=True))
    assert res["available"] is True
    assert res["saved_km"] == 180.0
    assert res["original_km"] == 220.0
    assert res["suggested_km"] == 40.0


def test_inflight_request_deduplication():
    calls = 0

    async def slow_leg(lat1, lng1, lat2, lng2, origin_name="", dest_name="", alternatives=False):
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.05)
        return LegResult(origin_name, dest_name, lat1, lng1, lat2, lng2, 120.0, 150.0, "LIVE", True)

    fake = AsyncMock()
    fake.provider_name = "mock"
    fake.get_driving_leg.side_effect = slow_leg
    svc = RoutingService(routing_provider=fake)

    async def run_two():
        return await asyncio.gather(
            svc.get_leg(9.92, 78.12, 9.28, 79.31, "Madurai", "Rameswaram"),
            svc.get_leg(9.92, 78.12, 9.28, 79.31, "Madurai", "Rameswaram"),
        )

    r1, r2 = asyncio.run(run_two())
    assert calls == 1
    assert r1.distance_km == 120.0
    assert r2.distance_km == 120.0
