import json
import os
import secrets
import sqlite3
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

DATA_DIR = Path(os.getenv("DATA_DIR", "./data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS = DATA_DIR / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)
DB = DATA_DIR / "travel.db"

app = FastAPI(title="Family Trip Planner API")


def now():
    return datetime.now(timezone.utc).isoformat()


def db():
    connection = sqlite3.connect(DB)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS trips (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, destination TEXT NOT NULL,
          start_date TEXT, end_date TEXT, timezone TEXT DEFAULT 'Asia/Taipei',
          currency TEXT DEFAULT 'TWD', invite_code TEXT UNIQUE NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS members (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, name TEXT NOT NULL,
          email TEXT, role TEXT DEFAULT 'member', created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS preferences (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, member_id TEXT NOT NULL,
          walking INTEGER, budget REAL, diet TEXT, lodging TEXT, available_dates TEXT,
          notes TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS profiles (
          member_id TEXT PRIMARY KEY, walking INTEGER DEFAULT 5000,
          food_preferences TEXT DEFAULT '[]', lodging_style TEXT DEFAULT 'flexible',
          transport_style TEXT DEFAULT 'flexible', budget_level TEXT DEFAULT 'medium',
          accessibility TEXT DEFAULT 'none', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ideas (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, member_id TEXT NOT NULL,
          title TEXT NOT NULL, url TEXT, notes TEXT, status TEXT DEFAULT 'open',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS days (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, day_date TEXT NOT NULL,
          title TEXT NOT NULL, items TEXT DEFAULT '[]', created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, filename TEXT NOT NULL,
          path TEXT NOT NULL, summary TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS budgets (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, label TEXT NOT NULL,
          amount REAL NOT NULL, currency TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ai_runs (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, provider TEXT NOT NULL,
          model TEXT NOT NULL, prompt_type TEXT NOT NULL, result TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS constraints (
          id TEXT PRIMARY KEY, scope TEXT NOT NULL, member_id TEXT NOT NULL,
          trip_id TEXT, category TEXT NOT NULL, item_key TEXT NOT NULL,
          label TEXT NOT NULL, severity TEXT NOT NULL DEFAULT 'neutral',
          source TEXT NOT NULL DEFAULT 'preset', notes TEXT DEFAULT '',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS date_range_proposals (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL, member_id TEXT NOT NULL,
          start_date TEXT NOT NULL, end_date TEXT NOT NULL, note TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL
        );
        """)


init_db()


class TripCreate(BaseModel):
    name: str
    destination: str = "廣島 Hiroshima"
    start_date: str = ""
    end_date: str = ""
    timezone: str = "Asia/Taipei"
    currency: str = "TWD"
    member_name: str = ""


class JoinRequest(BaseModel):
    invite_code: str
    member_name: str


class PreferenceIn(BaseModel):
    member_id: str
    walking: int | None = None
    budget: float | None = None
    diet: str = ""
    lodging: str = ""
    available_dates: str = ""
    notes: str = ""
    trip_goal: str = ""
    exception: str = ""
    flexibility: str = "flexible"
    compromise: str = ""
    trip_start_date: str = ""
    trip_end_date: str = ""
    trip_budget_range: str = "medium"
    trip_walking: int | None = None
    trip_goals: list[str] = []


class ProfileIn(BaseModel):
    walking: int = 5000
    food_preferences: list[str] = []
    lodging_style: str = "flexible"
    transport_style: str = "flexible"
    budget_level: str = "medium"
    accessibility: str = "none"


class ConstraintItem(BaseModel):
    category: str
    item_key: str
    label: str
    severity: str = "neutral"
    source: str = "preset"
    notes: str = ""


class ConstraintsIn(BaseModel):
    constraints: list[ConstraintItem] = []
    walking_min: int | None = None
    walking_max: int | None = None
    walking_occasional_max: int | None = None
    budget_min: float | None = None
    budget_max: float | None = None
    start_date: str = ""
    end_date: str = ""
    unavailable_dates: list[str] = []
    maybe_dates: list[str] = []


class DateProposalIn(BaseModel):
    member_id: str
    start_date: str
    end_date: str
    note: str = ""


class DateRangeUpdate(BaseModel):
    member_id: str
    start_date: str
    end_date: str


class IdeaIn(BaseModel):
    member_id: str
    title: str
    url: str = ""
    notes: str = ""


class DayIn(BaseModel):
    day_date: str
    title: str
    items: list[str] = []


class BudgetIn(BaseModel):
    label: str
    amount: float
    currency: str = "TWD"


def trip_or_404(trip_id):
    with db() as con:
        row = con.execute("SELECT * FROM trips WHERE id=?", (trip_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Trip not found")
    return dict(row)


def trip_payload(trip_id):
    trip = trip_or_404(trip_id)
    with db() as con:
        members = [dict(r) for r in con.execute("SELECT * FROM members WHERE trip_id=? ORDER BY created_at", (trip_id,))]
        preferences = [dict(r) for r in con.execute("SELECT * FROM preferences WHERE trip_id=?", (trip_id,))]
        profiles = [dict(r) for r in con.execute("SELECT * FROM profiles WHERE member_id IN (SELECT id FROM members WHERE trip_id=?)", (trip_id,))]
        ideas = [dict(r) for r in con.execute("SELECT * FROM ideas WHERE trip_id=? ORDER BY created_at DESC", (trip_id,))]
        days = [dict(r) for r in con.execute("SELECT * FROM days WHERE trip_id=? ORDER BY day_date", (trip_id,))]
        documents = [dict(r) for r in con.execute("SELECT id, trip_id, filename, summary, created_at FROM documents WHERE trip_id=? ORDER BY created_at DESC", (trip_id,))]
        budgets = [dict(r) for r in con.execute("SELECT * FROM budgets WHERE trip_id=? ORDER BY created_at", (trip_id,))]
        constraints = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE trip_id=? OR (scope='profile' AND member_id IN (SELECT id FROM members WHERE trip_id=?)) ORDER BY category, item_key", (trip_id, trip_id))]
    for day in days:
        day["items"] = json.loads(day["items"] or "[]")
    for preference in preferences:
        try:
            details = json.loads(preference["notes"] or "{}")
            if isinstance(details, dict):
                preference.update({key: details.get(key, "") for key in ["trip_goal", "exception", "flexibility", "compromise", "trip_start_date", "trip_end_date", "trip_budget_range", "trip_walking", "trip_goals"]})
        except json.JSONDecodeError:
            preference.update({"trip_goal": "", "exception": preference.get("notes", ""), "flexibility": "flexible", "compromise": "", "trip_start_date": "", "trip_end_date": "", "trip_budget_range": "medium", "trip_walking": preference.get("walking"), "trip_goals": []})
    for profile in profiles:
        profile["food_preferences"] = json.loads(profile["food_preferences"] or "[]")
    return {"trip": trip, "members": members, "profiles": profiles, "trip_expectations": preferences, "preferences": preferences, "constraints": constraints, "constraint_meanings": CONSTRAINT_MEANINGS, "ideas": ideas, "days": days, "documents": documents, "budgets": budgets}


GOALS = ["櫻花／自然", "美食", "歷史文化", "購物", "親子", "動物／水族館", "溫泉／放鬆", "攝影", "動漫／遊戲", "夜生活", "保留自由時間"]
QUESTIONNAIRE_OPTIONS = {
    "diet": ["蛋", "牛奶／乳製品", "花生", "堅果", "黃豆／豆類", "小麥／麩質", "魚類", "甲殼類", "貝類", "芝麻", "蕎麥", "芥末", "奇異果", "豬肉", "牛肉", "雞肉", "海鮮", "酒精", "生食", "香菜", "芹菜", "洋蔥／蒜", "辛辣", "魚腥味", "發酵食品", "納豆", "內臟", "肥肉", "甜食", "苦味蔬菜", "素食", "純素", "清真"],
    "goal_primary": GOALS,
    "goal_secondary": GOALS,
    "lodging": ["靠近車站", "靠近景點", "安靜環境", "房間寬敞", "家庭房／多人房", "早餐方便", "不想頻繁換住宿", "住宿費用需要控制"],
    "transport": ["以大眾交通為主", "搭計程車", "租車自駕", "少轉車", "少走路"],
    "activity": ["早起行程", "晚上活動", "長時間排隊", "高處／展望台", "船程", "登山或健行", "行程排很滿"],
}
# Stored severities are the same everywhere; polarity says whether the item is something to avoid or to include.
CATEGORY_POLARITY = {"diet": "exclude", "activity": "exclude", "goal_primary": "include", "goal_secondary": "include", "lodging": "include", "transport": "include"}
CONSTRAINT_MEANINGS = {
    "polarity": CATEGORY_POLARITY,
    "exclude": {"neutral": "可以接受", "avoid": "盡量避開（軟條件）", "unacceptable": "完全不能接受，必須避開（硬限制）"},
    "include": {"neutral": "不在意", "avoid": "希望有（軟條件）", "unacceptable": "一定要有（硬限制）"},
    "budget": "budget_min/budget_max 是每人分攤的共同費用：機票、住宿、當地交通、餐費、行程與門票；不含個人購物、紀念品與個人特殊需求。",
}


@app.get("/api/questionnaire/options")
def questionnaire_options():
    return {"options": QUESTIONNAIRE_OPTIONS, "severities": ["neutral", "avoid", "unacceptable"], "meanings": CONSTRAINT_MEANINGS}


@app.get("/api/health")
def health():
    return {"ok": True, "ai_provider": os.getenv("AI_PROVIDER", "mock")}


@app.post("/api/trips")
def create_trip(payload: TripCreate):
    trip_id = str(uuid.uuid4())
    member_id = str(uuid.uuid4())
    invite = secrets.token_urlsafe(5).upper()
    with db() as con:
        con.execute("INSERT INTO trips VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (trip_id, payload.name, payload.destination, payload.start_date, payload.end_date, payload.timezone, payload.currency, invite, now()))
        if payload.member_name.strip():
            con.execute("INSERT INTO members VALUES (?, ?, ?, ?, ?, ?)", (member_id, trip_id, payload.member_name.strip(), "", "owner", now()))
            con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (member_id, 5000, "[]", "flexible", "flexible", "medium", "none", now(), now()))
    return {"trip_id": trip_id, "member_id": member_id, "invite_code": invite}


@app.post("/api/join")
def join_trip(payload: JoinRequest):
    with db() as con:
        trip = con.execute("SELECT id FROM trips WHERE invite_code=?", (payload.invite_code.strip().upper(),)).fetchone()
        if not trip:
            raise HTTPException(404, "Invite code not found")
        member_id = str(uuid.uuid4())
        con.execute("INSERT INTO members VALUES (?, ?, ?, ?, ?, ?)", (member_id, trip["id"], payload.member_name.strip(), "", "member", now()))
        con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (member_id, 5000, "[]", "flexible", "flexible", "medium", "none", now(), now()))
    return {"trip_id": trip["id"], "member_id": member_id}


@app.get("/api/trips/{trip_id}")
def get_trip(trip_id: str):
    return trip_payload(trip_id)


@app.post("/api/trips/{trip_id}/preferences")
def save_preference(trip_id: str, payload: PreferenceIn):
    trip_or_404(trip_id)
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (payload.member_id, trip_id)).fetchone()
        if not member:
            raise HTTPException(403, "Member does not belong to this trip")
        con.execute("DELETE FROM preferences WHERE trip_id=? AND member_id=?", (trip_id, payload.member_id))
        details = json.dumps({"trip_goal": payload.trip_goal, "exception": payload.exception, "flexibility": payload.flexibility, "compromise": payload.compromise, "trip_start_date": payload.trip_start_date, "trip_end_date": payload.trip_end_date, "trip_budget_range": payload.trip_budget_range, "trip_walking": payload.trip_walking if payload.trip_walking is not None else payload.walking, "trip_goals": payload.trip_goals}, ensure_ascii=False)
        con.execute("INSERT INTO preferences VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.member_id, payload.trip_walking if payload.trip_walking is not None else payload.walking, payload.budget, payload.diet, payload.lodging, payload.available_dates, details, now()))
    return {"ok": True}


@app.put("/api/members/{member_id}/profile")
def save_profile(member_id: str, payload: ProfileIn):
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=?", (member_id,)).fetchone()
        if not member:
            raise HTTPException(404, "Member not found")
        con.execute("""INSERT INTO profiles
          (member_id, walking, food_preferences, lodging_style, transport_style, budget_level, accessibility, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(member_id) DO UPDATE SET walking=excluded.walking,
          food_preferences=excluded.food_preferences, lodging_style=excluded.lodging_style,
          transport_style=excluded.transport_style, budget_level=excluded.budget_level,
          accessibility=excluded.accessibility, updated_at=excluded.updated_at""", (member_id, payload.walking, json.dumps(payload.food_preferences, ensure_ascii=False), payload.lodging_style, payload.transport_style, payload.budget_level, payload.accessibility, now(), now()))
    return {"ok": True}


def save_constraint_rows(scope: str, member_id: str, trip_id: str | None, payload: ConstraintsIn):
    if any(item.severity not in {"neutral", "avoid", "unacceptable"} for item in payload.constraints):
        raise HTTPException(422, "Invalid constraint severity")
    with db() as con:
        if scope == "profile":
            con.execute("DELETE FROM constraints WHERE scope='profile' AND member_id=? AND trip_id IS NULL", (member_id,))
        else:
            con.execute("DELETE FROM constraints WHERE scope='trip' AND member_id=? AND trip_id=?", (member_id, trip_id))
        stamp = now()
        for item in payload.constraints:
            con.execute("INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), scope, member_id, trip_id, item.category, item.item_key, item.label, item.severity, item.source, item.notes, stamp, stamp))
        metadata = {
            "walking_min": payload.walking_min, "walking_max": payload.walking_max,
            "walking_occasional_max": payload.walking_occasional_max,
            "budget_min": payload.budget_min, "budget_max": payload.budget_max,
            "start_date": payload.start_date, "end_date": payload.end_date,
            "unavailable_dates": payload.unavailable_dates, "maybe_dates": payload.maybe_dates,
        }
        con.execute("INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), scope, member_id, trip_id, "metadata", "questionnaire", "問卷基本資料", "neutral", "preset", json.dumps(metadata, ensure_ascii=False), stamp, stamp))
    return {"ok": True, "count": len(payload.constraints)}


@app.get("/api/members/{member_id}/profile/questionnaire")
def get_profile_questionnaire(member_id: str):
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=?", (member_id,)).fetchone()
        rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='profile' AND member_id=? ORDER BY category, item_key", (member_id,))]
    if not member:
        raise HTTPException(404, "Member not found")
    return {"options": QUESTIONNAIRE_OPTIONS, "constraints": rows}


@app.put("/api/members/{member_id}/profile/constraints")
def update_profile_constraints(member_id: str, payload: ConstraintsIn):
    return save_constraint_rows("profile", member_id, None, payload)


@app.get("/api/trips/{trip_id}/questionnaire")
def get_trip_questionnaire(trip_id: str):
    trip_or_404(trip_id)
    with db() as con:
        rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='trip' AND trip_id=? ORDER BY member_id, category, item_key", (trip_id,))]
    return {"options": QUESTIONNAIRE_OPTIONS, "trip": trip_or_404(trip_id), "constraints": rows}


@app.put("/api/trips/{trip_id}/members/{member_id}/constraints")
def update_trip_constraints(trip_id: str, member_id: str, payload: ConstraintsIn):
    trip_or_404(trip_id)
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (member_id, trip_id)).fetchone()
    if not member:
        raise HTTPException(403, "Member does not belong to this trip")
    return save_constraint_rows("trip", member_id, trip_id, payload)


@app.post("/api/trips/{trip_id}/date-range-proposals")
def propose_date_range(trip_id: str, payload: DateProposalIn):
    trip_or_404(trip_id)
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (payload.member_id, trip_id)).fetchone()
        if not member:
            raise HTTPException(403, "Member does not belong to this trip")
        con.execute("INSERT INTO date_range_proposals VALUES (?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.member_id, payload.start_date, payload.end_date, payload.note, "open", now()))
    return {"ok": True}


@app.put("/api/trips/{trip_id}/date-range")
def update_date_range(trip_id: str, payload: DateRangeUpdate):
    trip_or_404(trip_id)
    with db() as con:
        owner = con.execute("SELECT role FROM members WHERE id=? AND trip_id=?", (payload.member_id, trip_id)).fetchone()
        if not owner or owner["role"] != "owner":
            raise HTTPException(403, "Only the trip owner can update the date range")
        con.execute("UPDATE trips SET start_date=?, end_date=? WHERE id=?", (payload.start_date, payload.end_date, trip_id))
    return {"ok": True}


@app.get("/api/trips/{trip_id}/conflicts")
def get_conflicts(trip_id: str):
    data = trip_payload(trip_id)
    hard = [row for row in data["constraints"] if row["severity"] == "unacceptable" and row["category"] != "metadata"]
    by_key = {}
    for row in hard:
        by_key.setdefault((row["category"], row["item_key"]), []).append(row)
    conflicts = []
    for key, rows in by_key.items():
        labels = {row["label"] for row in rows}
        if len(labels) > 1:
            conflicts.append({"category": key[0], "item_key": key[1], "members": rows, "type": "hard_conflict"})
    return {"conflicts": conflicts, "soft_constraints": [row for row in data["constraints"] if row["severity"] == "avoid"]}


@app.post("/api/trips/{trip_id}/ideas")
def add_idea(trip_id: str, payload: IdeaIn):
    trip_or_404(trip_id)
    with db() as con:
        con.execute("INSERT INTO ideas VALUES (?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.member_id, payload.title, payload.url, payload.notes, "open", now()))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/days")
def add_day(trip_id: str, payload: DayIn):
    trip_or_404(trip_id)
    with db() as con:
        con.execute("INSERT INTO days VALUES (?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.day_date, payload.title, json.dumps(payload.items, ensure_ascii=False), now()))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/budgets")
def add_budget(trip_id: str, payload: BudgetIn):
    trip_or_404(trip_id)
    with db() as con:
        con.execute("INSERT INTO budgets VALUES (?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.label, payload.amount, payload.currency, now()))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/documents")
async def upload_document(trip_id: str, file: UploadFile = File(...)):
    trip_or_404(trip_id)
    document_id = str(uuid.uuid4())
    safe_name = Path(file.filename or "upload").name
    target = UPLOADS / f"{document_id}-{safe_name}"
    target.write_bytes(await file.read())
    with db() as con:
        con.execute("INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?)", (document_id, trip_id, safe_name, str(target), "尚未摘要。可使用 AI 摘要功能。", now()))
    return {"ok": True, "document_id": document_id}


def local_ai(system, prompt):
    base = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    options = {"num_ctx": int(os.getenv("OLLAMA_NUM_CTX", "8192")), "num_predict": int(os.getenv("OLLAMA_NUM_PREDICT", "1800")), "temperature": 0.4}
    messages = [{"role": "system", "content": system}, {"role": "user", "content": prompt}]
    body = json.dumps({"model": os.getenv("OLLAMA_MODEL", "qwen2.5:7b"), "messages": messages, "stream": False, "think": False, "options": options}).encode()
    req = urllib.request.Request(base + "/api/chat", data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as response:
        result = json.loads(response.read())
    return result.get("message", {}).get("content", ""), os.getenv("OLLAMA_MODEL", "local")


def claude_ai(system, prompt):
    key = os.getenv("ANTHROPIC_API_KEY", "")
    if not key:
        raise RuntimeError("ANTHROPIC_API_KEY is not configured")
    body = json.dumps({"model": os.getenv("CLAUDE_MODEL", "claude-3-5-haiku-latest"), "max_tokens": 1800, "system": system, "messages": [{"role": "user", "content": prompt}]}).encode()
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"})
    with urllib.request.urlopen(req, timeout=90) as response:
        result = json.loads(response.read())
    return result["content"][0]["text"], result.get("model", "claude")


def mock_ai(data):
    names = "、".join(m["name"] for m in data["members"]) or "家人"
    ideas = "、".join(i["title"] for i in data["ideas"]) or "宮島、和平紀念公園、廣島市區"
    return f"{names}的初步共識建議：以廣島市區為基地，安排一天宮島、一天市區文化景點，保留半天彈性。\n\n目前收到的想法：{ideas}\n\n請先確認日期、步行量與住宿位置，再核對交通和票價。", "demo"


PLAN_SYSTEM = """你是家庭旅遊規劃助理，一律使用繁體中文。
使用者訊息是已整理好的旅程簡報：每位成員的條件已經合併（本次旅程設定優先於長期設定），「硬限制」必須遵守，「軟條件」盡量配合。
規則：
- 不可違反任何硬限制；軟條件若無法兼顧，說明取捨。
- 成員之間有衝突時不要自行選邊，列入待討論並提出兩個兼顧方案；只有簡報中明寫的妥協意願才可引用，不要替人假設誰願意讓步。
- 輸出前逐條檢查硬限制，例如「不想頻繁換住宿」代表整趟盡量同一住宿，改用當天來回。
- 簡報沒提到的項目不需要特別安排，也不要重複列出所有條件。
- 只推薦你確定真實存在且位於該地區的景點；不確定就寫類型（例如「市區美術館」）而不是編名字。價格、營業時間、交通時間一律標註（待確認）。
- 精簡回答，總長度約 1200 字以內。"""

PLAN_FORMAT = """請依以下格式輸出：
## 1. 已達成共識
（3–6 點，只寫會影響行程的重點）
## 2. 待討論事項
（成員衝突或資訊不足之處；沒有就寫「目前沒有」）
## 3. 可行方案
（2 個方案，各 2–3 行）
## 4. 建議行程
住宿：（整趟住宿安排，一行）
（每天一行：日期｜上午／下午／晚上重點；相似的連續日可合併成一行，例如「04-01～04-03｜市區自由活動」）"""


def merged_member_settings(data, member_id):
    rows = [r for r in data["constraints"] if r["member_id"] == member_id]
    items, meta = {}, {}
    for scope in ["profile", "trip"]:
        for row in rows:
            if row["scope"] != scope:
                continue
            if row["category"] == "metadata":
                try:
                    values = json.loads(row["notes"] or "{}")
                except json.JSONDecodeError:
                    values = {}
                meta.update({k: v for k, v in values.items() if v not in (None, "", [])})
            else:
                items[row["item_key"]] = row
    return items, meta


def plan_brief(data):
    trip = data["trip"]
    lines = [f"旅程：{trip['name']}", f"目的地：{trip['destination']}", f"日期範圍：{trip['start_date'] or '未定'} 至 {trip['end_date'] or '未定'}", f"幣別：{trip['currency']}"]
    expectations = {p["member_id"]: p for p in data["trip_expectations"]}
    unavailable_all = set()
    for member in data["members"]:
        items, meta = merged_member_settings(data, member["id"])
        groups = {}
        for row in items.values():
            if row["severity"] == "neutral":
                continue
            polarity = CATEGORY_POLARITY.get(row["category"], "exclude")
            hard = row["severity"] == "unacceptable"
            title = {("exclude", True): "硬限制・絕對不能", ("exclude", False): "軟條件・盡量避開", ("include", True): "硬限制・一定要有", ("include", False): "軟條件・希望有"}[(polarity, hard)]
            groups.setdefault(title, []).append(row["label"] + (f"（{row['notes']}）" if row["notes"] else ""))
        lines.append(f"\n成員：{member['name']}" + ("（發起人）" if member["role"] == "owner" else ""))
        for title in ["硬限制・絕對不能", "硬限制・一定要有", "軟條件・盡量避開", "軟條件・希望有"]:
            if title in groups:
                lines.append(f"- {title}：{'、'.join(groups[title])}")
        if meta.get("walking_min") or meta.get("walking_max"):
            lines.append(f"- 每日步數：{meta.get('walking_min', '?')}–{meta.get('walking_max', '?')} 步，偶爾最多 {meta.get('walking_occasional_max', '?')} 步")
        if meta.get("budget_min") or meta.get("budget_max"):
            lines.append(f"- 每人共同費用預算：{meta.get('budget_min', '?')}–{meta.get('budget_max', '?')} {trip['currency']}（含機票、住宿、交通、餐費、門票）")
        if meta.get("unavailable_dates"):
            unavailable_all.update(meta["unavailable_dates"])
            lines.append(f"- 無法配合日期（硬限制）：{'、'.join(sorted(meta['unavailable_dates']))}")
        if meta.get("maybe_dates"):
            lines.append(f"- 勉強可以的日期：{'、'.join(sorted(meta['maybe_dates']))}")
        exp = expectations.get(member["id"])
        if exp:
            for key, label in [("trip_goal", "本次期望"), ("exception", "本次例外"), ("compromise", "願意妥協"), ("diet", "飲食備註"), ("lodging", "住宿備註")]:
                if exp.get(key):
                    lines.append(f"- {label}：{exp[key]}")
    if trip["start_date"] and trip["end_date"]:
        try:
            start, end = datetime.fromisoformat(trip["start_date"]).date(), datetime.fromisoformat(trip["end_date"]).date()
            blocked = sorted(d for d in unavailable_all if trip["start_date"] <= d <= trip["end_date"])
            lines.append(f"\n日期範圍共 {(end - start).days + 1} 天；範圍內有人無法配合的日期：{'、'.join(blocked) or '無'}。行程只能排在全員可配合的日期。")
        except ValueError:
            pass
    if data["ideas"]:
        lines.append("\n成員提出的想法：")
        lines += [f"- {i['title']}" + (f"：{i['notes']}" if i["notes"] else "") + (f" {i['url']}" if i["url"] else "") for i in data["ideas"]]
    if data["days"]:
        lines.append("\n已排定的行程：")
        lines += [f"- {d['day_date']} {d['title']}：{'、'.join(map(str, d['items']))}" for d in data["days"]]
    if data["budgets"]:
        lines.append("\n預算項目：")
        lines += [f"- {b['label']} {b['amount']} {b['currency']}" for b in data["budgets"]]
    summaries = [d for d in data["documents"] if d["summary"] and not d["summary"].startswith("尚未摘要")]
    if summaries:
        lines.append("\n文件摘要：")
        lines += [f"- {d['filename']}：{d['summary']}" for d in summaries]
    return "\n".join(lines)


@app.post("/api/trips/{trip_id}/ai/plan")
def generate_plan(trip_id: str):
    data = trip_payload(trip_id)
    prompt = plan_brief(data) + "\n\n" + PLAN_FORMAT
    provider = os.getenv("AI_PROVIDER", "mock")
    try:
        if provider == "ollama":
            result, model = local_ai(PLAN_SYSTEM, prompt)
        elif provider == "claude":
            result, model = claude_ai(PLAN_SYSTEM, prompt)
        else:
            result, model = mock_ai(data)
    except Exception as exc:
        result, model = mock_ai(data)
        result += f"\n\n（AI 服務暫時不可用，已使用本機示範結果：{type(exc).__name__}）"
        provider = "mock-fallback"
    with db() as con:
        con.execute("INSERT INTO ai_runs VALUES (?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, provider, model, "plan", result, now()))
    return {"provider": provider, "model": model, "result": result}


@app.get("/api/trips/{trip_id}/export")
def export_trip(trip_id: str):
    data = trip_payload(trip_id)
    trip = data["trip"]
    lines = [f"# {trip['name']}", f"\n目的地：{trip['destination']}", f"日期：{trip['start_date']} - {trip['end_date']}", f"邀請碼：{trip['invite_code']}", "\n## 成員"]
    lines += [f"- {m['name']}" for m in data["members"]]
    lines.append("\n## 想法")
    lines += [f"- {i['title']} {i['url']}\n  {i['notes']}" for i in data["ideas"]]
    lines.append("\n## 每日行程")
    lines += [f"### {d['day_date']} {d['title']}\n" + "\n".join(f"- {item}" for item in d["items"]) for d in data["days"]]
    return {"json": data, "markdown": "\n".join(lines)}


@app.delete("/api/trips/{trip_id}")
def delete_trip(trip_id: str):
    trip_or_404(trip_id)
    with db() as con:
        for table in ["members", "preferences", "ideas", "days", "documents", "budgets", "ai_runs"]:
            con.execute(f"DELETE FROM {table} WHERE trip_id=?", (trip_id,))
        con.execute("DELETE FROM trips WHERE id=?", (trip_id,))
    return {"ok": True}


static_dir = Path(__file__).parent / "static"
if static_dir.exists():
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")

    @app.get("/{path:path}")
    def frontend(path: str):
        requested = static_dir / path
        if path and requested.is_file():
            return FileResponse(requested)
        return FileResponse(static_dir / "index.html")
