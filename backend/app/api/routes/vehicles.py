"""Default vehicle catalog REST endpoint."""

from fastapi import APIRouter
from app.services.vehicle_catalog_service import DEFAULT_VEHICLES_CATALOG

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


@router.get("/defaults")
@router.get("/defaults/")
async def get_default_vehicles() -> dict:
    return {"vehicles": DEFAULT_VEHICLES_CATALOG}
