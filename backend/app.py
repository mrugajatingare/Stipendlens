import os, sqlite3, json
from flask import Flask, request, jsonify, send_from_directory

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DBI_PATH = os.path.join(APP_DIR, "stipendlens.db")
DIST_DIR = os.path.join(os.path.dirname(APP_DIR), "frontend", "dist")

app = Flask(__name__, static_folder=DIST_DIR, static_url_path="/")

CITY_COL = {
    "Bengaluru": {"rent": 12000, "food": 4500, "travel": 2500, "mult": 1.20},
    "Mumbai": {"rent": 15000, "food": 4800, "travel": 2200, "mult": 1.25},
    "Delhi NCR": {"rent": 10500, "food": 4000, "travel": 2400, "mult": 1.10},
    "Hyderabad": {"rent": 9500, "food": 3800, "travel": 2000, "mult": 1.05},
    "Pune": {"rent": 9000, "food": 3600, "travel": 1800, "mult": 1.00},
    "Chennai": {"rent": 8500, "food": 3500, "travel": 1700, "mult": 0.95},
    "Remote": {"rent": 0, "food": 1500, "travel": 0, "mult": 0.90},
    "Other": {"rent": 6500, "food": 3000, "travel": 1500, "mult": 0.85},
}

ROLE_BASE = {
    "Software / Tech": 28000,
    "Data / AI": 27000,
    "Product / Design": 24000,
    "Finance / Consulting": 22000,
    "Marketing / Ops": 15000,
    "Other": 18000,
}

DEMO_OFFERS = [
    {"company": "Razorpay", "role": "Software / Tech", "city": "Bengaluru", "stipend": 45000, "hoursPerWeek": 40, "workMode": "WFO", "duration": 6, "ppoChance": 75, "brandTier": "Tier 1", "perks": ["Meals", "Housing / Relocation"]},
    {"company": "Zepto", "role": "Product / Design", "city": "Mumbai", "stipend": 35000, "hoursPerWeek": 45, "workMode": "Hybrid", "duration": 3, "ppoChance": 50, "brandTier": "Tier 2", "perks": ["Meals"]},
    {"company": "Postman", "role": "Data / AI", "city": "Remote", "stipend": 40000, "hoursPerWeek": 35, "workMode": "WFH", "duration": 6, "ppoChance": 60, "brandTier": "Tier 1", "perks": ["Hardware / Learning"]},
]

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS offers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        payload TEXT NOT NULL,
        is_demo INTEGER DEFAULT 0
    )"))
    return conn

def compute(data):
    stipend = float(data.get("stipend", 0) or 0)
    city = data.get("city") or "Bengaluru"
    role = data.get("role") or "Software / Tech"
    hpw = float(data.get("hoursPerWeek", data.get("workHours", 8) * float(data.get("workDays", 5))) or 40)
    mode = data.get("workMode") or "WFO"
    duration = float(data.get("duration", 3) or 3)
    ppo = float(data.get("ppoChance", 30) or 0)
    tier = data.get("brandTier") or "Tier 2"
    perks = data.get("perks") if isinstance(data.get("perks"), list) else []

    col = CITY_COL.get(city, CITY_COL["Other"])
    base_role = ROLE_BASE.get(role, 18000)
    market_median = round(base_role * col["mult"])

    # 1. Market Pay (35%)
    market_ratio = stipend / max(1, market_median)
    market_score = min(100.0, market_ratio * 75.0)

    # 2. Per-Hour Pay (25%)
    monthly_hours = max(1.0, hpw * 4.33)
    hourly = stipend / monthly_hours
    hourly_score = min(100.0, (hourly / 200.0) * 100.0)

    # 3. Cost of Living Left (20%)
    is_remote = (mode == "WFH") or (city == "Remote")
    mode_factor = 0.0 if is_remote else (0.6 if mode == "Hybrid" else 1.0)
    rent = 0 if (is_remote or "Housing / Relocation" in perks) else col["rent"]
    food = round(col["food"] * (0.4 if "Meals" in perks else 1.0))
    travel = 0 else round(col["travel"] * mode_factor) if (travel_free := is_remote or "Travel / Cab" in perks) else round(col["travel"] * mode_factor)

    monthly_expenses = round(rent + food + travel)
    remaining = round(stipend - monthly_expenses)
    savings_ratio = max(0.0, remaining) / max(1.0, stipend)
    col_score = min(100.0, savings_ratio * 125.0)

    # 4. Growth Value (20%)
    tier_pts = {"Tier 1": 40, "Tier 2": 28, "Tier 3": 15}.get(tier, 20)
    ppo_pts = min(35.0, (ppo / 100.0) * 35.0)
    dur_pts = min(15.0, (duration / 6.0) * 15.0)
    perk_pts = min(10.0, len(perks) * 3.5)
    growth_score = min(100.0, tier_pts + ppo_pts + dur_pts + perk_pts)

    total_score = round(0.35 * market_score + 0.25 * hourly_score + 0.20 * col_score + 0.20 * growth_score)
    verdict = "Strong" if total_score >= 75 else ("Moderate" if total_score >= 45 else "Poor")

    return {
        "score": total_score,
        "verdict": verdict,
        "marketMedian": market_median,
        "monthlyHours": round(monthly_hours, 1),
        "hourly": round(hourly, 1),
        "monthlyRent": rent,
        "monthlyFood": food,
        "monthlyTravel": travel,
        "monthlyExpenses": monthly_expenses,
        "remaining": remaining,
        "totalNet": round(remaining * duration),
        "pillars": {
            "market": round(market_score),
            "hourly": round(hourly_score),
            "col": round(col_score),
            "growth": round(growth_score),
        },
    }

def serialize_row(row):
    data = json.loads(row["payload"])
    data["id"] = row["id"]
    data["is_demo"] = bool(row["is_demo"])
    data["calc"] = compute(data)
    return data

@app.route("/api/calculate", methods=["POST"])
def api_calculate():
    data = request.get_json(silent=True) or {}
    return jsonify({"input": data, "result": compute(data)})

@app.route("/api/offers", methods=["GET", "POST", "DELETE"])
def api_offers():
    conn = get_db()
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        conn.execute("INSERT INTO offers (payload, is_demo) VALUES (?, 0)", (json.dumps(data),))
        conn.commit()
    elif request.method == "DELETE":
        conn.execute("DELETE FROM offers")
        conn.commit()
    rows = conn.execute("SELECT id, payload, is_demo FROM offers ORDER BY id ASC").fetchall()
    conn.close()
    return jsonify([serialize_row(r) for r in rows])

@app.route("/api/demo", methods=["POST", "DELETE"])
def api_demo():
    conn = get_db()
    conn.execute("DELETE FROM offers WHERE is_demo = 1")
    if request.method == "POST":
        for o in DEMO_OFFERS:
            conn.execute("INSERT INTO offers (payload, is_demo) VALUES (?, 1)", (json.dumps(o),))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    full = os.path.join(DIST_DIR, path)
    if path and os.path.exists(full):
        return send_from_directory(DIST_DIR, path)
    return send_from_directory(DIST_DIR, "index.html")

if __name__ == "__main__":
    app.run(port=5000)
