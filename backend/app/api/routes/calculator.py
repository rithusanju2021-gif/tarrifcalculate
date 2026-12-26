"""Tariff calculation REST endpoints (KM-Wise & Day-Rent primary + legacy compatibility)."""

from fastapi import APIRouter

from app.core.tariff_engine import (
    calculate_multiday_tour,
    calculate_trip_tariff,
    compare_tariff_methods,
)
from app.schemas.requests import MultiDayCalculationRequest, OneDayCalculationRequest

router = APIRouter(prefix="/calculator", tags=["Tariff Calculator"])


@router.post("/oneday")
@router.post("/oneday/")
async def calculate_oneday(payload: OneDayCalculationRequest) -> dict:
    return calculate_trip_tariff(
        actual_km=payload.actual_km,
        local_sightseeing_km=payload.local_sightseeing_km,
        trip_days=payload.trip_days,
        min_billing_days=payload.min_billing_days,
        tariff_method=payload.tariff_method,
        trip_type=payload.trip_type,
        day_rent=payload.day_rent,
        included_km=payload.included_km,
        included_km_scope=payload.included_km_scope,
        extra_km_rate=payload.extra_km_rate,
        km_rate=payload.km_rate,
        one_way_km_rate=payload.one_way_km_rate,
        round_trip_km_rate=payload.round_trip_km_rate,
        min_km_per_day=payload.min_km_per_day,
        fuel_cost_per_km=payload.fuel_cost_per_km,
        driver_bata=payload.driver_bata,
        bata_days=payload.bata_days,
        driver_bata_mode=payload.driver_bata_mode,
        manual_driver_bata_total=payload.manual_driver_bata_total,
        night_charge=payload.night_charge,
        discount=payload.discount,
        custom_base_fee=payload.custom_base_fee,
        legacy_sub_method=payload.legacy_sub_method,
        additional_charges=payload.additional_charges.model_dump(),
        vehicle_name=payload.vehicle_name,
    )


@router.post("/compare")
@router.post("/compare/")
async def compare_oneday_methods(payload: OneDayCalculationRequest) -> dict:
    methods = compare_tariff_methods(
        actual_km=payload.actual_km,
        local_sightseeing_km=payload.local_sightseeing_km,
        trip_days=payload.trip_days,
        min_billing_days=payload.min_billing_days,
        trip_type=payload.trip_type,
        day_rent=payload.day_rent,
        included_km=payload.included_km,
        included_km_scope=payload.included_km_scope,
        extra_km_rate=payload.extra_km_rate,
        km_rate=payload.km_rate,
        one_way_km_rate=payload.one_way_km_rate,
        round_trip_km_rate=payload.round_trip_km_rate,
        min_km_per_day=payload.min_km_per_day,
        fuel_cost_per_km=payload.fuel_cost_per_km,
        driver_bata=payload.driver_bata,
        bata_days=payload.bata_days,
        driver_bata_mode=payload.driver_bata_mode,
        manual_driver_bata_total=payload.manual_driver_bata_total,
        night_charge=payload.night_charge,
        discount=payload.discount,
        custom_base_fee=payload.custom_base_fee,
        legacy_sub_method=payload.legacy_sub_method,
        additional_charges=payload.additional_charges.model_dump(),
        vehicle_name=payload.vehicle_name,
    )
    return {"methods": methods}


@router.post("/multiday")
@router.post("/multiday/")
async def calculate_multiday(payload: MultiDayCalculationRequest) -> dict:
    days_list = [d.model_dump() for d in payload.days]
    return calculate_multiday_tour(
        days_data=days_list,
        min_billing_days=payload.min_billing_days,
        package_additional_charges=payload.package_additional_charges.model_dump(),
        package_night_charge=payload.package_night_charge,
        package_discount=payload.package_discount,
        package_total_km_override=payload.package_total_km_override,
    )
