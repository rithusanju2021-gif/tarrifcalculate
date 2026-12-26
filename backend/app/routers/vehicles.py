"""Stateless starter fleet catalog endpoint."""

from fastapi import APIRouter
from app.services.vehicles_catalog import DEFAULT_VEHICLES_CATALOG

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


@router.get("/defaults")
@router.get("/defaults/")
async def get_default_vehicles() -> dict:
    return {
        "vehicles": DEFAULT_VEHICLES_CATALOG,
        "count": len(DEFAULT_VEHICLES_CATALOG),
        "storage_note": (
            "This backend is stateless and does not use a permanent database. "
            "Vehicle edits are stored in browser localStorage and can be backed up via JSON export."
        ),
    }
