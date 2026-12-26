"""Comprehensive South India destinations catalog (v3.0) covering TN, KL, KA, AP, TS & PY.

Includes states, districts, cities, towns, tourist attractions, pilgrimage sites,
airports, railway stations, and bus terminals with alternative spelling aliases.
"""

from __future__ import annotations

SOUTH_INDIA_DESTINATIONS: list[dict] = [
    # ─── Tamil Nadu: Cities, Districts, Towns & Attractions ──
    {"name": "Chennai", "district": "Chennai", "state": "Tamil Nadu", "category": "City", "lat": 13.0827, "lng": 80.2707, "aliases": ["madras", "chennai city"]},
    {"name": "Chennai Airport (MAA)", "district": "Chengalpattu", "state": "Tamil Nadu", "category": "Airport", "lat": 12.9941, "lng": 80.1709, "aliases": ["maa", "meenambakkam", "chennai international airport"]},
    {"name": "Chennai Central Railway Station", "district": "Chennai", "state": "Tamil Nadu", "category": "Railway Station", "lat": 13.0827, "lng": 80.2755, "aliases": ["mgr chennai central", "mas", "central station"]},
    {"name": "Chennai Egmore Railway Station", "district": "Chennai", "state": "Tamil Nadu", "category": "Railway Station", "lat": 13.0782, "lng": 80.2610, "aliases": ["egmore", "ms"]},
    {"name": "Koyambedu Bus Terminal (CMBT)", "district": "Chennai", "state": "Tamil Nadu", "category": "Bus Terminal", "lat": 13.0694, "lng": 80.2054, "aliases": ["cmbt", "koyambedu"]},
    {"name": "Kilambakkam Bus Terminus (KCBT)", "district": "Chengalpattu", "state": "Tamil Nadu", "category": "Bus Terminal", "lat": 12.8719, "lng": 80.0811, "aliases": ["kcbt", "kilambakkam", "vandalur bus stand"]},
    {"name": "Mahabalipuram", "district": "Chengalpattu", "state": "Tamil Nadu", "category": "Heritage", "lat": 12.6269, "lng": 80.1927, "aliases": ["mamallapuram", "shore temple"]},
    {"name": "Kanchipuram", "district": "Kanchipuram", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 12.8342, "lng": 79.7036, "aliases": ["kanchi", "conjeevaram"]},
    {"name": "Vellore", "district": "Vellore", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 12.9165, "lng": 79.1325, "aliases": ["sripuram", "golden temple vellore"]},
    {"name": "Tiruvannamalai", "district": "Tiruvannamalai", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 12.2253, "lng": 79.0747, "aliases": ["arunachalam", "thiruvannamalai", "annamalaiyar"]},
    {"name": "Chidambaram", "district": "Cuddalore", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 11.3992, "lng": 79.6935, "aliases": ["nataraja temple"]},
    {"name": "Thanjavur", "district": "Thanjavur", "state": "Tamil Nadu", "category": "Heritage", "lat": 10.7870, "lng": 79.1378, "aliases": ["tanjore", "brihadeeswara", "big temple"]},
    {"name": "Kumbakonam", "district": "Thanjavur", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 10.9602, "lng": 79.3845, "aliases": ["navagraha", "kudanthai"]},
    {"name": "Velankanni", "district": "Nagapattinam", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 10.6819, "lng": 79.8437, "aliases": ["vailankanni"]},
    {"name": "Tiruchirappalli (Trichy)", "district": "Tiruchirappalli", "state": "Tamil Nadu", "category": "City", "lat": 10.7905, "lng": 78.7047, "aliases": ["trichy", "srirangam", "rockfort", "tiruchirapalli"]},
    {"name": "Trichy Airport (TRZ)", "district": "Tiruchirappalli", "state": "Tamil Nadu", "category": "Airport", "lat": 10.7654, "lng": 78.7097, "aliases": ["trz", "tiruchirappalli airport"]},
    {"name": "Trichy Junction Railway Station", "district": "Tiruchirappalli", "state": "Tamil Nadu", "category": "Railway Station", "lat": 10.7967, "lng": 78.6851, "aliases": ["tpj", "trichy station"]},
    {"name": "Madurai", "district": "Madurai", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 9.9252, "lng": 78.1198, "aliases": ["meenakshi", "meenakshi amman", "madurai city"]},
    {"name": "Madurai Airport (IXM)", "district": "Madurai", "state": "Tamil Nadu", "category": "Airport", "lat": 9.8345, "lng": 78.0934, "aliases": ["ixm", "avaniyapuram"]},
    {"name": "Madurai Junction Railway Station", "district": "Madurai", "state": "Tamil Nadu", "category": "Railway Station", "lat": 9.9195, "lng": 78.1112, "aliases": ["mdu", "madurai jn"]},
    {"name": "Madurai Mattuthavani Bus Stand", "district": "Madurai", "state": "Tamil Nadu", "category": "Bus Terminal", "lat": 9.9462, "lng": 78.1578, "aliases": ["mattuthavani", "mgr bus stand madurai"]},
    {"name": "Dindigul", "district": "Dindigul", "state": "Tamil Nadu", "category": "District", "lat": 10.3673, "lng": 77.9803, "aliases": ["dindigul town", "dindugal"]},
    {"name": "Palani", "district": "Dindigul", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 10.4488, "lng": 77.5209, "aliases": ["pazhani", "murugan temple"]},
    {"name": "Kodaikanal", "district": "Dindigul", "state": "Tamil Nadu", "category": "Hill Station", "lat": 10.2381, "lng": 77.4892, "aliases": ["kodai"]},
    {"name": "Sivaganga", "district": "Sivaganga", "state": "Tamil Nadu", "category": "District", "lat": 9.8433, "lng": 78.4809, "aliases": ["sivagangai"]},
    {"name": "Chettinad (Karaikudi)", "district": "Sivaganga", "state": "Tamil Nadu", "category": "Heritage", "lat": 10.0735, "lng": 78.7732, "aliases": ["chettinad", "karaikudi", "kanadukathan"]},
    {"name": "Rameswaram", "district": "Ramanathapuram", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 9.2876, "lng": 79.3129, "aliases": ["rameshwaram", "ramanathaswamy"]},
    {"name": "Dhanushkodi", "district": "Ramanathapuram", "state": "Tamil Nadu", "category": "Coastal", "lat": 9.1772, "lng": 79.4184, "aliases": ["dhanuskodi", "arichal munai"]},
    {"name": "Pamban Bridge", "district": "Ramanathapuram", "state": "Tamil Nadu", "category": "Tourist", "lat": 9.2827, "lng": 79.2179, "aliases": ["pamban", "annai indira gandhi bridge"]},
    {"name": "Kanyakumari", "district": "Kanniyakumari", "state": "Tamil Nadu", "category": "Coastal", "lat": 8.0883, "lng": 77.5385, "aliases": ["kanniyakumari", "cape comorin", "vivekananda rock"]},
    {"name": "Tirunelveli", "district": "Tirunelveli", "state": "Tamil Nadu", "category": "District", "lat": 8.7139, "lng": 77.7567, "aliases": ["nellai"]},
    {"name": "Tiruchendur", "district": "Thoothukudi", "state": "Tamil Nadu", "category": "Pilgrimage", "lat": 8.4950, "lng": 78.1292, "aliases": ["thiruchendur"]},
    {"name": "Thoothukudi (Tuticorin)", "district": "Thoothukudi", "state": "Tamil Nadu", "category": "City", "lat": 8.7642, "lng": 78.1348, "aliases": ["tuticorin"]},
    {"name": "Courtallam", "district": "Tenkasi", "state": "Tamil Nadu", "category": "Tourist", "lat": 8.9304, "lng": 77.2694, "aliases": ["kutralam"]},
    {"name": "Coimbatore", "district": "Coimbatore", "state": "Tamil Nadu", "category": "City", "lat": 11.0168, "lng": 76.9558, "aliases": ["kovai", "adiyogi", "isha"]},
    {"name": "Coimbatore Airport (CJB)", "district": "Coimbatore", "state": "Tamil Nadu", "category": "Airport", "lat": 11.0300, "lng": 77.0434, "aliases": ["cjb", "peelamedu"]},
    {"name": "Coimbatore Junction", "district": "Coimbatore", "state": "Tamil Nadu", "category": "Railway Station", "lat": 10.9968, "lng": 76.9669, "aliases": ["cbe", "coimbatore railway station"]},
    {"name": "Gandhipuram Bus Terminal", "district": "Coimbatore", "state": "Tamil Nadu", "category": "Bus Terminal", "lat": 11.0176, "lng": 76.9674, "aliases": ["gandhipuram"]},
    {"name": "Ooty (Udhagamandalam)", "district": "Nilgiris", "state": "Tamil Nadu", "category": "Hill Station", "lat": 11.4102, "lng": 76.6950, "aliases": ["ooty", "udhagai", "nilgiris"]},
    {"name": "Coonoor", "district": "Nilgiris", "state": "Tamil Nadu", "category": "Hill Station", "lat": 11.3530, "lng": 76.7959, "aliases": ["sim's park"]},
    {"name": "Valparai", "district": "Coimbatore", "state": "Tamil Nadu", "category": "Hill Station", "lat": 10.3270, "lng": 76.9554, "aliases": []},
    {"name": "Salem", "district": "Salem", "state": "Tamil Nadu", "category": "District", "lat": 11.6643, "lng": 78.1460, "aliases": []},
    {"name": "Yercaud", "district": "Salem", "state": "Tamil Nadu", "category": "Hill Station", "lat": 11.7753, "lng": 78.2093, "aliases": ["shevaroy"]},
    {"name": "Erode", "district": "Erode", "state": "Tamil Nadu", "category": "District", "lat": 11.3410, "lng": 77.7172, "aliases": []},
    {"name": "Hogenakkal", "district": "Dharmapuri", "state": "Tamil Nadu", "category": "Tourist", "lat": 12.1182, "lng": 77.7779, "aliases": ["hogenakkal falls"]},
    {"name": "Hosur", "district": "Krishnagiri", "state": "Tamil Nadu", "category": "Town", "lat": 12.7409, "lng": 77.8253, "aliases": []},

    # ─── Puducherry ──────────────────────────────────────────
    {"name": "Puducherry (Pondicherry)", "district": "Puducherry", "state": "Puducherry", "category": "Coastal", "lat": 11.9416, "lng": 79.8083, "aliases": ["pondicherry", "pondy", "white town", "rock beach"]},
    {"name": "Puducherry Airport (PNY)", "district": "Puducherry", "state": "Puducherry", "category": "Airport", "lat": 11.9686, "lng": 79.8124, "aliases": ["pny", "pondicherry airport"]},
    {"name": "Auroville", "district": "Viluppuram / Puducherry", "state": "Puducherry", "category": "Heritage", "lat": 12.0069, "lng": 79.8107, "aliases": ["matrimandir"]},
    {"name": "Karaikal", "district": "Karaikal", "state": "Puducherry", "category": "Coastal", "lat": 10.9254, "lng": 79.8380, "aliases": ["thirunallar"]},

    # ─── Kerala ──────────────────────────────────────────────
    {"name": "Munnar", "district": "Idukki", "state": "Kerala", "category": "Hill Station", "lat": 10.0889, "lng": 77.0595, "aliases": ["mattupetty", "eravikulam"]},
    {"name": "Thekkady (Periyar)", "district": "Idukki", "state": "Kerala", "category": "Tourist", "lat": 9.6031, "lng": 77.1615, "aliases": ["kumily", "periyar"]},
    {"name": "Vagamon", "district": "Idukki / Kottayam", "state": "Kerala", "category": "Hill Station", "lat": 9.6872, "lng": 76.9056, "aliases": []},
    {"name": "Kochi (Cochin)", "district": "Ernakulam", "state": "Kerala", "category": "City", "lat": 9.9312, "lng": 76.2673, "aliases": ["cochin", "ernakulam", "fort kochi"]},
    {"name": "Kochi Airport (COK)", "district": "Ernakulam", "state": "Kerala", "category": "Airport", "lat": 10.1520, "lng": 76.4019, "aliases": ["cok", "nedumbassery", "cochin airport"]},
    {"name": "Ernakulam Junction", "district": "Ernakulam", "state": "Kerala", "category": "Railway Station", "lat": 9.9685, "lng": 76.2906, "aliases": ["ers", "ernakulam south"]},
    {"name": "Alleppey (Alappuzha)", "district": "Alappuzha", "state": "Kerala", "category": "Tourist", "lat": 9.4981, "lng": 76.3388, "aliases": ["alappuzha", "alleppey backwaters"]},
    {"name": "Kumarakom", "district": "Kottayam", "state": "Kerala", "category": "Tourist", "lat": 9.6175, "lng": 76.4301, "aliases": ["vembanad"]},
    {"name": "Kollam", "district": "Kollam", "state": "Kerala", "category": "District", "lat": 8.8932, "lng": 76.6141, "aliases": ["quilon", "ashtamudi"]},
    {"name": "Wayanad (Kalpetta)", "district": "Wayanad", "state": "Kerala", "category": "Hill Station", "lat": 11.6050, "lng": 76.0828, "aliases": ["kalpetta", "wayanad"]},
    {"name": "Kozhikode (Calicut)", "district": "Kozhikode", "state": "Kerala", "category": "City", "lat": 11.2588, "lng": 75.7804, "aliases": ["calicut"]},
    {"name": "Kozhikode Airport (CCJ)", "district": "Malappuram", "state": "Kerala", "category": "Airport", "lat": 11.1368, "lng": 75.9553, "aliases": ["ccj", "karipur"]},
    {"name": "Thrissur", "district": "Thrissur", "state": "Kerala", "category": "District", "lat": 10.5276, "lng": 76.2144, "aliases": ["trichur"]},
    {"name": "Guruvayur", "district": "Thrissur", "state": "Kerala", "category": "Pilgrimage", "lat": 10.5946, "lng": 76.0419, "aliases": ["guruvayoor"]},
    {"name": "Athirappilly Waterfalls", "district": "Thrissur", "state": "Kerala", "category": "Tourist", "lat": 10.2851, "lng": 76.5698, "aliases": ["athirapally"]},
    {"name": "Thiruvananthapuram (Trivandrum)", "district": "Thiruvananthapuram", "state": "Kerala", "category": "City", "lat": 8.5241, "lng": 76.9366, "aliases": ["trivandrum", "padmanabhaswamy"]},
    {"name": "Trivandrum Airport (TRV)", "district": "Thiruvananthapuram", "state": "Kerala", "category": "Airport", "lat": 8.4821, "lng": 76.9200, "aliases": ["trv", "thiruvananthapuram airport"]},
    {"name": "Kovalam", "district": "Thiruvananthapuram", "state": "Kerala", "category": "Coastal", "lat": 8.4004, "lng": 76.9787, "aliases": []},
    {"name": "Varkala", "district": "Thiruvananthapuram", "state": "Kerala", "category": "Coastal", "lat": 8.7379, "lng": 76.7163, "aliases": []},

    # ─── Karnataka ───────────────────────────────────────────
    {"name": "Bengaluru (Bangalore)", "district": "Bengaluru Urban", "state": "Karnataka", "category": "City", "lat": 12.9716, "lng": 77.5946, "aliases": ["bangalore", "blr"]},
    {"name": "Bengaluru Airport (BLR)", "district": "Bengaluru Rural", "state": "Karnataka", "category": "Airport", "lat": 13.1986, "lng": 77.7066, "aliases": ["kempegowda", "kiala", "devanahalli"]},
    {"name": "KSR Bengaluru City Junction", "district": "Bengaluru Urban", "state": "Karnataka", "category": "Railway Station", "lat": 12.9784, "lng": 77.5684, "aliases": ["sbc", "majestic railway station"]},
    {"name": "Mysuru (Mysore)", "district": "Mysuru", "state": "Karnataka", "category": "Heritage", "lat": 12.2958, "lng": 76.6394, "aliases": ["mysore", "mysore palace"]},
    {"name": "Coorg (Madikeri)", "district": "Kodagu", "state": "Karnataka", "category": "Hill Station", "lat": 12.4244, "lng": 75.7382, "aliases": ["madikeri", "kodagu"]},
    {"name": "Chikkamagaluru (Chikmagalur)", "district": "Chikkamagaluru", "state": "Karnataka", "category": "Hill Station", "lat": 13.3161, "lng": 75.7720, "aliases": ["chikmagalur", "mullayanagiri"]},
    {"name": "Hampi", "district": "Vijayanagara", "state": "Karnataka", "category": "Heritage", "lat": 15.3350, "lng": 76.4600, "aliases": ["vijayanagara"]},
    {"name": "Udupi", "district": "Udupi", "state": "Karnataka", "category": "Pilgrimage", "lat": 13.3409, "lng": 74.7421, "aliases": []},
    {"name": "Mangaluru (Mangalore)", "district": "Dakshina Kannada", "state": "Karnataka", "category": "City", "lat": 12.9141, "lng": 74.8560, "aliases": ["mangalore"]},
    {"name": "Mangaluru Airport (IXE)", "district": "Dakshina Kannada", "state": "Karnataka", "category": "Airport", "lat": 12.9613, "lng": 74.8901, "aliases": ["ixe", "bajpe"]},
    {"name": "Gokarna", "district": "Uttara Kannada", "state": "Karnataka", "category": "Coastal", "lat": 14.5479, "lng": 74.3188, "aliases": []},
    {"name": "Murudeshwar", "district": "Uttara Kannada", "state": "Karnataka", "category": "Pilgrimage", "lat": 14.0940, "lng": 74.4899, "aliases": []},
    {"name": "Bandipur National Park", "district": "Chamarajanagar", "state": "Karnataka", "category": "Tourist", "lat": 11.6664, "lng": 76.6291, "aliases": ["bandipur"]},
    {"name": "Nandi Hills", "district": "Chikkaballapur", "state": "Karnataka", "category": "Hill Station", "lat": 13.3702, "lng": 77.6835, "aliases": []},

    # ─── Andhra Pradesh ──────────────────────────────────────
    {"name": "Tirupati", "district": "Tirupati", "state": "Andhra Pradesh", "category": "Pilgrimage", "lat": 13.6288, "lng": 79.4192, "aliases": ["tirumala", "balaji"]},
    {"name": "Tirupati Airport (TIR)", "district": "Tirupati", "state": "Andhra Pradesh", "category": "Airport", "lat": 13.6325, "lng": 79.5433, "aliases": ["tir", "renigunta airport"]},
    {"name": "Tirupati Railway Station", "district": "Tirupati", "state": "Andhra Pradesh", "category": "Railway Station", "lat": 13.6286, "lng": 79.4197, "aliases": ["tpty"]},
    {"name": "Srikalahasti", "district": "Tirupati", "state": "Andhra Pradesh", "category": "Pilgrimage", "lat": 13.7498, "lng": 79.6984, "aliases": ["kalahasti"]},
    {"name": "Vijayawada", "district": "NTR", "state": "Andhra Pradesh", "category": "City", "lat": 16.5062, "lng": 80.6480, "aliases": ["kanaka durga", "bezawada"]},
    {"name": "Vijayawada Airport (VGA)", "district": "Krishna", "state": "Andhra Pradesh", "category": "Airport", "lat": 16.5304, "lng": 80.7968, "aliases": ["vga", "gannavaram"]},
    {"name": "Visakhapatnam (Vizag)", "district": "Visakhapatnam", "state": "Andhra Pradesh", "category": "City", "lat": 17.6868, "lng": 83.2185, "aliases": ["vizag"]},
    {"name": "Visakhapatnam Airport (VTZ)", "district": "Visakhapatnam", "state": "Andhra Pradesh", "category": "Airport", "lat": 17.7212, "lng": 83.2245, "aliases": ["vtz"]},
    {"name": "Araku Valley", "district": "Alluri Sitharama Raju", "state": "Andhra Pradesh", "category": "Hill Station", "lat": 18.3273, "lng": 82.8775, "aliases": ["araku"]},
    {"name": "Srisailam", "district": "Nandyal", "state": "Andhra Pradesh", "category": "Pilgrimage", "lat": 16.0739, "lng": 78.8681, "aliases": ["mallikarjuna"]},
    {"name": "Kurnool", "district": "Kurnool", "state": "Andhra Pradesh", "category": "District", "lat": 15.8281, "lng": 78.0373, "aliases": []},
    {"name": "Lepakshi", "district": "Sri Sathya Sai", "state": "Andhra Pradesh", "category": "Heritage", "lat": 13.8035, "lng": 77.6094, "aliases": []},

    # ─── Telangana ───────────────────────────────────────────
    {"name": "Hyderabad", "district": "Hyderabad", "state": "Telangana", "category": "City", "lat": 17.3850, "lng": 78.4867, "aliases": ["charminar", "hyd"]},
    {"name": "Hyderabad Airport (HYD)", "district": "Rangareddy", "state": "Telangana", "category": "Airport", "lat": 17.2403, "lng": 78.4294, "aliases": ["rgia", "shamshabad", "hyd airport"]},
    {"name": "Secunderabad Junction", "district": "Hyderabad", "state": "Telangana", "category": "Railway Station", "lat": 17.4344, "lng": 78.5013, "aliases": ["sc", "secunderabad"]},
    {"name": "Ramoji Film City", "district": "Rangareddy", "state": "Telangana", "category": "Tourist", "lat": 17.2543, "lng": 78.6808, "aliases": ["ramoji"]},
    {"name": "Warangal", "district": "Hanumakonda", "state": "Telangana", "category": "Heritage", "lat": 17.9689, "lng": 79.5941, "aliases": ["thousand pillar temple"]},
    {"name": "Yadadri (Yadagirigutta)", "district": "Yadadri Bhuvanagiri", "state": "Telangana", "category": "Pilgrimage", "lat": 17.5877, "lng": 78.9437, "aliases": ["yadagirigutta", "yadadri"]},
    {"name": "Nagarjuna Sagar", "district": "Nalgonda", "state": "Telangana", "category": "Tourist", "lat": 16.5750, "lng": 79.3130, "aliases": []},
]


def _format_entry(d: dict) -> dict:
    district = d.get("district") or d["state"]
    return {
        "display_name": f"{d['name']}, {district} District, {d['state']}, India",
        "name": d["name"],
        "district": district,
        "state": d["state"],
        "category": d["category"],
        "lat": d["lat"],
        "lng": d["lng"],
        "source": "LOCAL_CATALOG",
    }


def search_local_destinations(query: str, limit: int = 10) -> list[dict]:
    """Case-insensitive prefix/substring/alias search with duplicate reduction."""
    q = (query or "").strip().lower()
    if not q:
        return [_format_entry(d) for d in SOUTH_INDIA_DESTINATIONS[:limit]]

    exact_or_prefix: list[dict] = []
    contains: list[dict] = []
    seen_keys: set[tuple[str, str, str]] = set()

    for d in SOUTH_INDIA_DESTINATIONS:
        name_l = d["name"].lower()
        dist_l = (d.get("district") or "").lower()
        state_l = d["state"].lower()
        cat_l = (d.get("category") or "").lower()
        aliases_l = [a.lower() for a in d.get("aliases", [])]

        dedup_key = (name_l, dist_l, state_l)
        if dedup_key in seen_keys:
            continue

        if name_l.startswith(q) or any(a.startswith(q) for a in aliases_l):
            seen_keys.add(dedup_key)
            exact_or_prefix.append(_format_entry(d))
        elif q in name_l or q in dist_l or q in state_l or q in cat_l or any(q in a for a in aliases_l):
            seen_keys.add(dedup_key)
            contains.append(_format_entry(d))

    return (exact_or_prefix + contains)[:limit]
