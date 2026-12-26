"""Tariff calculation REST endpoints."""

from fastapi import APIRouter

from app.core.tariff_engine import calculate_multiday_tour, calculate_trip_tariff
from app.schemas.requests import MultiDayCalculationRequest, OneDayCalculationRequest

router = APIRouter(prefix="/calculator", tags=["Tariff Calculator"])


@router.post("/oneday")
@router.post("/oneday/")
async def calculate_oneday(payload: OneDayCalculationRequest) -> dict:
    return calculate_trip_tariff(
        actual_km=payload.actual_km,
        trip_days=payload.trip_days,
        min_billing_days=payload.min_billing_days,
        tariff_method=payload.tariff_method,
        day_rent=payload.day_rent,
        included_km=payload.included_km,
        extra_km_rate=payload.extra_km_rate,
        km_rate=payload.km_rate,
        min_km_per_day=payload.min_km_per_day,
        fuel_cost_per_km=payload.fuel_cost_per_km,
        driver_bata=payload.driver_bata,
        legacy_sub_method=payload.legacy_sub_method,
        additional_charges=payload.additional_charges.model_dump(),
        vehicle_name=payload.vehicle_name,
    )


@router.post("/multiday")
@router.post("/multiday/")
async def calculate_multiday(payload: MultiDayCalculationRequest) -> dict:
    days_list = [d.model_dump() for d in payload.days]
    return calculate_multiday_tour(
        days_data=days_list,
        min_billing_days=payload.min_billing_days,
        package_additional_charges=payload.package_additional_charges.model_dump(),
    )
