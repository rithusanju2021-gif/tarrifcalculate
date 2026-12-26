"""South India destination catalog & geocoding tests (v3.1)."""

from app.core.location_engine.destinations import SOUTH_INDIA_DESTINATIONS, search_local_destinations


def test_catalog_covers_all_required_states_and_categories():
    states = {d["state"] for d in SOUTH_INDIA_DESTINATIONS}
    assert {"Tamil Nadu", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana", "Puducherry"}.issubset(states)

    categories = {d["category"] for d in SOUTH_INDIA_DESTINATIONS}
    for cat in ("Airport", "Railway Station", "Bus Terminal", "District", "Pilgrimage", "Hill Station"):
        assert cat in categories, f"Missing category {cat}"


def test_catalog_contains_v3_required_locations():
    names = " ".join(d["name"] for d in SOUTH_INDIA_DESTINATIONS)
    required = [
        "Madurai", "Rameswaram", "Dhanushkodi", "Kanyakumari", "Chennai", "Coimbatore",
        "Ooty", "Kodaikanal", "Thanjavur", "Trichy", "Tirunelveli", "Kumbakonam",
        "Palani", "Tiruvannamalai", "Vellore", "Salem", "Erode", "Dindigul",
        "Sivaganga", "Chettinad",
        "Munnar", "Kochi", "Alleppey", "Thekkady", "Wayanad", "Kozhikode",
        "Thrissur", "Guruvayur", "Thiruvananthapuram", "Kollam",
        "Bengaluru", "Mysuru", "Coorg", "Chikkamagaluru", "Hampi", "Udupi", "Mangaluru",
        "Tirupati", "Vijayawada", "Visakhapatnam", "Srisailam", "Kurnool",
        "Hyderabad", "Warangal", "Yadadri",
        "Puducherry", "Karaikal",
    ]
    for loc in required:
        assert loc in names, f"Missing required destination: {loc}"


def test_alias_and_district_search_and_deduplication():
    assert any("Puducherry" in r["name"] for r in search_local_destinations("pondicherry"))
    assert any("Bengaluru" in r["name"] for r in search_local_destinations("bangalore"))
    assert any("Chikkamagaluru" in r["name"] for r in search_local_destinations("chikmagalur"))
    assert any("Chettinad" in r["name"] for r in search_local_destinations("Sivaganga"))
    res = search_local_destinations("airport", limit=20)
    assert len(res) >= 8
    keys = [(r["name"], r["district"], r["state"]) for r in res]
    assert len(keys) == len(set(keys))
