import json
import os
import secrets
import sqlite3
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse, Response as FastAPIResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

DATA_DIR = Path(os.getenv("DATA_DIR", "./data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS = DATA_DIR / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)
DB = DATA_DIR / "travel.db"

DEV_MOCK_AUTH = os.getenv("DEV_MOCK_AUTH", "true").lower() in ("1", "true", "yes")
SESSION_COOKIE_NAME = "tripmate_session"
SESSION_TTL_DAYS = 30
ALLOWED_DOC_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "15")) * 1024 * 1024

app = FastAPI(title="Family Trip Planner API")


def now():
    return datetime.now(timezone.utc).isoformat()


def db():
    connection = sqlite3.connect(DB)
    connection.row_factory = sqlite3.Row
    return connection


def _ensure_columns(con, table: str, columns: dict[str, str]):
    existing = {row["name"] for row in con.execute(f"PRAGMA table_info({table})")}
    for col, definition in columns.items():
        if col not in existing:
            con.execute(f"ALTER TABLE {table} ADD COLUMN {col} {definition}")


def init_db():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
          avatar_url TEXT DEFAULT '', google_sub TEXT UNIQUE, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY, user_id TEXT NOT NULL,
          created_at TEXT NOT NULL, expires_at TEXT NOT NULL
        );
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
        CREATE TABLE IF NOT EXISTS companion_links (
          id TEXT PRIMARY KEY, trip_id TEXT NOT NULL,
          member_a_id TEXT NOT NULL, member_b_id TEXT NOT NULL,
          relation TEXT DEFAULT 'must_together', created_by TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        """)
        _ensure_columns(con, "users", {"onboarding_status": "TEXT NOT NULL DEFAULT 'pending'"})
        _ensure_columns(con, "trips", {"date_status": "TEXT NOT NULL DEFAULT 'pending'"})
        _ensure_columns(con, "members", {
            "user_id": "TEXT",
            "participation_status": "TEXT NOT NULL DEFAULT 'active'",
            "stay_note": "TEXT DEFAULT ''",
            "managed_by_member_id": "TEXT",
            "relation_label": "TEXT DEFAULT ''",
        })
        _ensure_columns(con, "documents", {
            "uploader_id": "TEXT",
            "visibility": "TEXT NOT NULL DEFAULT 'private'",
            "storage_key": "TEXT",
            "mime_type": "TEXT",
            "size_bytes": "INTEGER DEFAULT 0",
        })
        _ensure_columns(con, "days", {
            "start_hotel": "TEXT DEFAULT ''",
            "end_hotel": "TEXT DEFAULT ''",
            "return_transport": "TEXT DEFAULT ''",
            "return_duration": "TEXT DEFAULT ''",
            "updated_by": "TEXT DEFAULT ''",
            "updated_at": "TEXT DEFAULT ''",
        })


init_db()


class TripCreate(BaseModel):
    name: str
    destination: str = "廣島 Hiroshima"
    start_date: str = ""
    end_date: str = ""
    date_status: str = ""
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
    preferred_days: int | None = None
    start_date: str = ""
    end_date: str = ""
    unavailable_dates: list[str] = []
    maybe_dates: list[str] = []
    sync_to_user_profile: bool = False


class UserUpdateIn(BaseModel):
    name: str | None = None
    onboarding_status: str | None = None


class DateProposalIn(BaseModel):
    member_id: str
    start_date: str
    end_date: str
    note: str = ""


class DateRangeUpdate(BaseModel):
    member_id: str
    start_date: str
    end_date: str
    date_status: str = "confirmed"


class CompanionCreateIn(BaseModel):
    mode: str = "dependent"  # "dependent" (no-account child/elder) or "link" (existing member)
    name: str = ""
    relation: str = "家人／照顧"
    target_member_id: str = ""


class StayRequestIn(BaseModel):
    action: str  # "request_stay" or "leave"
    note: str = ""


class StayDecisionIn(BaseModel):
    approve: bool


class IdeaIn(BaseModel):
    member_id: str
    title: str
    url: str = ""
    notes: str = ""


class DayIn(BaseModel):
    day_date: str
    title: str
    start_hotel: str = ""
    end_hotel: str = ""
    return_transport: str = ""
    return_duration: str = ""
    items: list[dict | str] = []


class BudgetIn(BaseModel):
    label: str
    amount: float
    currency: str = "TWD"


class MockLoginIn(BaseModel):
    name: str = ""
    email: str = ""
    preset: str = "owner"


class DocumentVisibilityIn(BaseModel):
    visibility: str


class StorageBackend:
    """Abstract file storage boundary for local disk and private R2 object storage."""

    def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        raise NotImplementedError

    def read(self, key: str) -> bytes:
        raise NotImplementedError

    def delete(self, key: str) -> None:
        raise NotImplementedError


class LocalStorage(StorageBackend):
    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        safe_key = Path(key).name
        return self.root / safe_key

    def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        target = self._path(key)
        target.write_bytes(data)
        return str(target)

    def read(self, key: str) -> bytes:
        target = self._path(key)
        if not target.is_file():
            raise HTTPException(404, "File not found in storage")
        return target.read_bytes()

    def delete(self, key: str) -> None:
        target = self._path(key)
        if target.is_file():
            target.unlink()


class R2Storage(StorageBackend):
    """Cloudflare R2 S3-compatible private bucket storage."""

    def __init__(self):
        try:
            import boto3  # type: ignore
        except ImportError as exc:
            raise RuntimeError("boto3 is required when STORAGE_BACKEND=r2") from exc
        self.bucket = os.environ["R2_BUCKET"]
        self.prefix = os.getenv("R2_UPLOADS_PREFIX", "uploads/").strip("/") + "/"
        self.client = boto3.client(
            "s3",
            endpoint_url=os.environ["R2_ENDPOINT"],
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto",
        )

    def _key(self, key: str) -> str:
        return f"{self.prefix}{Path(key).name}"

    def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        full_key = self._key(key)
        self.client.put_object(Bucket=self.bucket, Key=full_key, Body=data, ContentType=content_type)
        return full_key

    def read(self, key: str) -> bytes:
        resp = self.client.get_object(Bucket=self.bucket, Key=self._key(key))
        return resp["Body"].read()

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=self._key(key))


def build_storage() -> StorageBackend:
    backend = os.getenv("STORAGE_BACKEND", "local").lower()
    if backend == "r2":
        return R2Storage()
    return LocalStorage(UPLOADS)


storage: StorageBackend = build_storage()

MOCK_PERSONAS = {
    "owner": {"name": "爸爸（模擬）", "email": "dad@family.local", "google_sub": "mock-google-owner"},
    "member": {"name": "媽媽（模擬）", "email": "mom@family.local", "google_sub": "mock-google-member"},
    "guest": {"name": "小華（模擬）", "email": "guest@family.local", "google_sub": "mock-google-guest"},
}


def get_current_user(request: Request) -> dict | None:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        return None
    with db() as con:
        row = con.execute(
            """SELECT u.id, u.email, u.name, u.avatar_url, u.google_sub, u.onboarding_status, s.expires_at
               FROM sessions s JOIN users u ON u.id = s.user_id
               WHERE s.token = ?""",
            (token,),
        ).fetchone()
        if not row:
            return None
        if row["expires_at"] < now():
            con.execute("DELETE FROM sessions WHERE token=?", (token,))
            return None
    return {k: row[k] for k in ("id", "email", "name", "avatar_url", "google_sub", "onboarding_status")}


def seed_member_from_user_profile(con, user_id: str, member_id: str, trip_id: str):
    """Copy user's reusable personal defaults into both member profile and initial trip constraints."""
    user_rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='user' AND member_id=?", (user_id,))]
    stamp = now()
    for row in user_rows:
        con.execute(
            "INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), "profile", member_id, None, row["category"], row["item_key"], row["label"], row["severity"], row["source"], row["notes"], stamp, stamp),
        )
        if row["category"] in {"diet", "lodging", "transport", "activity", "metadata"}:
            con.execute(
                "INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), "trip", member_id, trip_id, row["category"], row["item_key"], row["label"], row["severity"], row["source"], row["notes"], stamp, stamp),
            )


def require_user(request: Request) -> dict:
    user = get_current_user(request)
    if not user:
        raise HTTPException(401, "Authentication required")
    return user


def require_trip_member(trip_id: str, user: dict) -> dict:
    trip_or_404(trip_id)
    with db() as con:
        row = con.execute(
            "SELECT * FROM members WHERE trip_id=? AND user_id=?",
            (trip_id, user["id"]),
        ).fetchone()
    if not row:
        raise HTTPException(403, "Not a member of this trip")
    return dict(row)


def require_member_access(member_id: str, user: dict) -> dict:
    with db() as con:
        member = con.execute("SELECT * FROM members WHERE id=?", (member_id,)).fetchone()
        if not member:
            raise HTTPException(404, "Member not found")
        if member["user_id"] == user["id"]:
            return dict(member)
        owner = con.execute(
            "SELECT id FROM members WHERE trip_id=? AND user_id=? AND role='owner'",
            (member["trip_id"], user["id"]),
        ).fetchone()
        if owner:
            return dict(member)
    raise HTTPException(403, "Not allowed to access this member profile")


def can_view_document(doc: dict, viewer: dict | None) -> bool:
    if not viewer:
        return True
    vis = doc.get("visibility") or "private"
    return vis == "trip_shared" or doc.get("uploader_id") == viewer["id"] or viewer.get("role") == "owner"


def trip_or_404(trip_id):
    with db() as con:
        row = con.execute("SELECT * FROM trips WHERE id=?", (trip_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Trip not found")
    return dict(row)


def compute_date_analysis(trip: dict, members: list[dict], constraints: list[dict], companion_links: list[dict]) -> dict:
    """Compute per-day attendance, max-attendance dates, and completely-unavailable members, propagating companion bindings."""
    start_s, end_s = trip.get("start_date") or "", trip.get("end_date") or ""
    if not start_s or not end_s:
        return {"days": [], "best_dates": [], "max_available_count": 0, "completely_unavailable": [], "effective_unavailable": {}}
    try:
        cur = datetime.fromisoformat(start_s).date()
        last = datetime.fromisoformat(end_s).date()
    except ValueError:
        return {"days": [], "best_dates": [], "max_available_count": 0, "completely_unavailable": [], "effective_unavailable": {}}
    all_days = []
    while cur <= last and len(all_days) < 90:
        all_days.append(cur.isoformat())
        cur += timedelta(days=1)

    adj: dict[str, set[str]] = {m["id"]: set() for m in members}
    for link in companion_links:
        a, b = link["member_a_id"], link["member_b_id"]
        if a in adj and b in adj:
            adj[a].add(b)
            adj[b].add(a)
    for m in members:
        mgr = m.get("managed_by_member_id")
        if mgr and mgr in adj and m["id"] in adj:
            adj[mgr].add(m["id"])
            adj[m["id"]].add(mgr)

    direct_unavail: dict[str, set[str]] = {m["id"]: set() for m in members}
    direct_maybe: dict[str, set[str]] = {m["id"]: set() for m in members}
    for row in constraints:
        if row["scope"] == "trip" and row["category"] == "metadata":
            try:
                meta = json.loads(row["notes"] or "{}")
            except json.JSONDecodeError:
                meta = {}
            mid = row["member_id"]
            if mid in direct_unavail:
                direct_unavail[mid].update(meta.get("unavailable_dates") or [])
                direct_maybe[mid].update(meta.get("maybe_dates") or [])

    # Propagate unavailability across connected companion groups
    effective_unavail: dict[str, list[str]] = {}
    for m in members:
        mid = m["id"]
        visited = {mid}
        stack = [mid]
        merged = set(direct_unavail.get(mid, set()))
        while stack:
            node = stack.pop()
            for nxt in adj.get(node, set()):
                if nxt not in visited:
                    visited.add(nxt)
                    stack.append(nxt)
                    merged.update(direct_unavail.get(nxt, set()))
        effective_unavail[mid] = sorted(merged)

    active_members = [m for m in members if m.get("participation_status", "active") != "declined"]
    day_stats = []
    max_avail = 0
    for d in all_days:
        avail_names, maybe_names, unavail_names = [], [], []
        for m in active_members:
            mid = m["id"]
            if d in effective_unavail.get(mid, []):
                unavail_names.append(m["name"])
            elif d in direct_maybe.get(mid, set()):
                maybe_names.append(m["name"])
            else:
                avail_names.append(m["name"])
        if len(avail_names) > max_avail:
            max_avail = len(avail_names)
        day_stats.append({
            "date": d,
            "available_count": len(avail_names),
            "maybe_count": len(maybe_names),
            "unavailable_count": len(unavail_names),
            "available_names": avail_names,
            "maybe_names": maybe_names,
            "unavailable_names": unavail_names,
        })

    best_dates = [x["date"] for x in day_stats if x["available_count"] == max_avail and max_avail > 0]
    completely_unavailable = []
    for m in members:
        mid = m["id"]
        if m.get("participation_status") == "declined":
            continue
        unavail_set = set(effective_unavail.get(mid, []))
        if all_days and all(d in unavail_set for d in all_days):
            completely_unavailable.append({"member_id": mid, "name": m["name"], "participation_status": m.get("participation_status", "active")})

    return {
        "days": day_stats,
        "best_dates": best_dates,
        "max_available_count": max_avail,
        "completely_unavailable": completely_unavailable,
        "effective_unavailable": effective_unavail,
    }


def trip_payload(trip_id, viewer: dict | None = None):
    trip = trip_or_404(trip_id)
    with db() as con:
        members = [dict(r) for r in con.execute("SELECT * FROM members WHERE trip_id=? ORDER BY created_at", (trip_id,))]
        preferences = [dict(r) for r in con.execute("SELECT * FROM preferences WHERE trip_id=?", (trip_id,))]
        profiles = [dict(r) for r in con.execute("SELECT * FROM profiles WHERE member_id IN (SELECT id FROM members WHERE trip_id=?)", (trip_id,))]
        ideas = [dict(r) for r in con.execute("SELECT * FROM ideas WHERE trip_id=? ORDER BY created_at DESC", (trip_id,))]
        days = [dict(r) for r in con.execute("SELECT * FROM days WHERE trip_id=? ORDER BY day_date", (trip_id,))]
        raw_docs = [dict(r) for r in con.execute("SELECT id, trip_id, filename, summary, uploader_id, visibility, mime_type, size_bytes, created_at FROM documents WHERE trip_id=? ORDER BY created_at DESC", (trip_id,))]
        documents = [d for d in raw_docs if can_view_document(d, viewer)]
        budgets = [dict(r) for r in con.execute("SELECT * FROM budgets WHERE trip_id=? ORDER BY created_at", (trip_id,))]
        constraints = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE trip_id=? OR (scope='profile' AND member_id IN (SELECT id FROM members WHERE trip_id=?)) ORDER BY category, item_key", (trip_id, trip_id))]
        companion_links = [dict(r) for r in con.execute("SELECT * FROM companion_links WHERE trip_id=? ORDER BY created_at", (trip_id,))]
    for day in days:
        day["items"] = normalize_day_items(json.loads(day["items"] or "[]"))
    for preference in preferences:
        try:
            details = json.loads(preference["notes"] or "{}")
            if isinstance(details, dict):
                preference.update({key: details.get(key, "") for key in ["trip_goal", "exception", "flexibility", "compromise", "trip_start_date", "trip_end_date", "trip_budget_range", "trip_walking", "trip_goals"]})
        except json.JSONDecodeError:
            preference.update({"trip_goal": "", "exception": preference.get("notes", ""), "flexibility": "flexible", "compromise": "", "trip_start_date": "", "trip_end_date": "", "trip_budget_range": "medium", "trip_walking": preference.get("walking"), "trip_goals": []})
    for profile in profiles:
        profile["food_preferences"] = json.loads(profile["food_preferences"] or "[]")
    date_analysis = compute_date_analysis(trip, members, constraints, companion_links)
    return {"trip": trip, "members": members, "profiles": profiles, "trip_expectations": preferences, "preferences": preferences, "constraints": constraints, "constraint_meanings": CONSTRAINT_MEANINGS, "companion_links": companion_links, "date_analysis": date_analysis, "ideas": ideas, "days": days, "documents": documents, "budgets": budgets}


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
    return {"ok": True, "ai_provider": os.getenv("AI_PROVIDER", "mock"), "dev_mock_auth": DEV_MOCK_AUTH}


@app.get("/api/auth/me")
def auth_me(request: Request):
    user = get_current_user(request)
    return {"authenticated": bool(user), "user": user, "dev_mock_auth": DEV_MOCK_AUTH}


@app.post("/api/auth/mock-login")
def mock_login(request: Request, response: Response, payload: MockLoginIn | None = None):
    if not DEV_MOCK_AUTH:
        raise HTTPException(403, "Mock auth is disabled")
    body = payload or MockLoginIn()
    persona = MOCK_PERSONAS.get(body.preset, MOCK_PERSONAS["owner"])
    email = (body.email.strip() or persona["email"]).lower()
    name = body.name.strip() or persona["name"]
    google_sub = persona["google_sub"] if email == persona["email"] else f"mock-google-{uuid.uuid5(uuid.NAMESPACE_DNS, email)}"
    stamp = now()
    with db() as con:
        existing = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if existing:
            user_id = existing["id"]
            con.execute("UPDATE users SET name=? WHERE id=?", (name, user_id))
        else:
            user_id = str(uuid.uuid4())
            con.execute(
                "INSERT INTO users (id, email, name, avatar_url, google_sub, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (user_id, email, name, "", google_sub, stamp),
            )
        token = secrets.token_urlsafe(32)
        expires = (datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS)).isoformat()
        con.execute("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", (token, user_id, stamp, expires))
        user = dict(con.execute("SELECT id, email, name, avatar_url, google_sub, onboarding_status FROM users WHERE id=?", (user_id,)).fetchone())
    is_secure = request.url.scheme == "https" or os.getenv("COOKIE_SECURE", "").lower() == "true"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_secure,
        max_age=SESSION_TTL_DAYS * 86400,
        path="/",
    )
    return {"ok": True, "user": user}


@app.patch("/api/me")
def update_me(request: Request, payload: UserUpdateIn):
    user = require_user(request)
    with db() as con:
        if payload.name is not None and payload.name.strip():
            con.execute("UPDATE users SET name=? WHERE id=?", (payload.name.strip(), user["id"]))
        if payload.onboarding_status in {"pending", "completed", "skipped"}:
            con.execute("UPDATE users SET onboarding_status=? WHERE id=?", (payload.onboarding_status, user["id"]))
        updated = dict(con.execute("SELECT id, email, name, avatar_url, google_sub, onboarding_status FROM users WHERE id=?", (user["id"],)).fetchone())
    return {"ok": True, "user": updated}


@app.post("/api/me/onboarding-skip")
def skip_onboarding(request: Request):
    user = require_user(request)
    with db() as con:
        con.execute("UPDATE users SET onboarding_status='skipped' WHERE id=?", (user["id"],))
        updated = dict(con.execute("SELECT id, email, name, avatar_url, google_sub, onboarding_status FROM users WHERE id=?", (user["id"],)).fetchone())
    return {"ok": True, "user": updated}


@app.get("/api/me/profile")
def get_my_profile(request: Request):
    user = require_user(request)
    with db() as con:
        rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='user' AND member_id=? ORDER BY category, item_key", (user["id"],))]
    return {"user": user, "constraints": rows}


@app.put("/api/me/profile")
def update_my_profile(request: Request, payload: ConstraintsIn):
    user = require_user(request)
    if any(item.severity not in {"neutral", "avoid", "unacceptable"} for item in payload.constraints):
        raise HTTPException(422, "Invalid constraint severity")
    with db() as con:
        con.execute("DELETE FROM constraints WHERE scope='user' AND member_id=? AND trip_id IS NULL", (user["id"],))
        stamp = now()
        for item in payload.constraints:
            con.execute(
                "INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), "user", user["id"], None, item.category, item.item_key, item.label, item.severity, item.source, item.notes, stamp, stamp),
            )
        metadata = {
            "walking_min": payload.walking_min,
            "walking_max": payload.walking_max,
            "walking_occasional_max": payload.walking_occasional_max,
        }
        con.execute(
            "INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), "user", user["id"], None, "metadata", "questionnaire", "個人通例基本資料", "neutral", "preset", json.dumps(metadata, ensure_ascii=False), stamp, stamp),
        )
        con.execute("UPDATE users SET onboarding_status='completed' WHERE id=?", (user["id"],))
        updated = dict(con.execute("SELECT id, email, name, avatar_url, google_sub, onboarding_status FROM users WHERE id=?", (user["id"],)).fetchone())
    return {"ok": True, "user": updated, "count": len(payload.constraints)}


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        with db() as con:
            con.execute("DELETE FROM sessions WHERE token=?", (token,))
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"ok": True}


@app.get("/api/trips")
def list_my_trips(request: Request):
    user = require_user(request)
    with db() as con:
        rows = con.execute(
            """SELECT t.id, t.name, t.destination, t.start_date, t.end_date, t.currency, t.invite_code,
                      m.id AS member_id, m.name AS member_name, m.role
               FROM members m JOIN trips t ON t.id = m.trip_id
               WHERE m.user_id = ?
               ORDER BY t.created_at DESC""",
            (user["id"],),
        ).fetchall()
    return {"trips": [dict(r) for r in rows]}


@app.post("/api/trips")
def create_trip(request: Request, payload: TripCreate):
    user = require_user(request)
    trip_id = str(uuid.uuid4())
    member_id = str(uuid.uuid4())
    invite = secrets.token_urlsafe(5).upper()
    member_name = payload.member_name.strip() or user["name"]
    date_status = payload.date_status if payload.date_status in {"pending", "confirmed"} else ("confirmed" if payload.start_date and payload.end_date else "pending")
    with db() as con:
        con.execute("INSERT INTO trips (id, name, destination, start_date, end_date, timezone, currency, invite_code, created_at, date_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (trip_id, payload.name, payload.destination, payload.start_date, payload.end_date, payload.timezone, payload.currency, invite, now(), date_status))
        con.execute("INSERT INTO members (id, trip_id, name, email, role, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)", (member_id, trip_id, member_name, user["email"], "owner", now(), user["id"]))
        con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (member_id, 5000, "[]", "flexible", "flexible", "medium", "none", now(), now()))
        seed_member_from_user_profile(con, user["id"], member_id, trip_id)
    return {"trip_id": trip_id, "member_id": member_id, "invite_code": invite}


@app.post("/api/join")
def join_trip(request: Request, payload: JoinRequest):
    user = require_user(request)
    with db() as con:
        trip = con.execute("SELECT id FROM trips WHERE invite_code=?", (payload.invite_code.strip().upper(),)).fetchone()
        if not trip:
            raise HTTPException(404, "Invite code not found")
        existing = con.execute("SELECT id FROM members WHERE trip_id=? AND user_id=?", (trip["id"], user["id"])).fetchone()
        if existing:
            return {"trip_id": trip["id"], "member_id": existing["id"]}
        member_id = str(uuid.uuid4())
        member_name = payload.member_name.strip() or user["name"]
        con.execute("INSERT INTO members (id, trip_id, name, email, role, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)", (member_id, trip["id"], member_name, user["email"], "member", now(), user["id"]))
        con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (member_id, 5000, "[]", "flexible", "flexible", "medium", "none", now(), now()))
        seed_member_from_user_profile(con, user["id"], member_id, trip["id"])
    return {"trip_id": trip["id"], "member_id": member_id}


@app.get("/api/trips/{trip_id}")
def get_trip(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    return trip_payload(trip_id, viewer)


@app.post("/api/trips/{trip_id}/preferences")
def save_preference(request: Request, trip_id: str, payload: PreferenceIn):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (payload.member_id, trip_id)).fetchone()
        if not member:
            raise HTTPException(403, "Member does not belong to this trip")
        con.execute("DELETE FROM preferences WHERE trip_id=? AND member_id=?", (trip_id, payload.member_id))
        details = json.dumps({"trip_goal": payload.trip_goal, "exception": payload.exception, "flexibility": payload.flexibility, "compromise": payload.compromise, "trip_start_date": payload.trip_start_date, "trip_end_date": payload.trip_end_date, "trip_budget_range": payload.trip_budget_range, "trip_walking": payload.trip_walking if payload.trip_walking is not None else payload.walking, "trip_goals": payload.trip_goals}, ensure_ascii=False)
        con.execute("INSERT INTO preferences VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.member_id, payload.trip_walking if payload.trip_walking is not None else payload.walking, payload.budget, payload.diet, payload.lodging, payload.available_dates, details, now()))
    return {"ok": True}


@app.put("/api/members/{member_id}/profile")
def save_profile(request: Request, member_id: str, payload: ProfileIn):
    user = require_user(request)
    require_member_access(member_id, user)
    with db() as con:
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
            "preferred_days": payload.preferred_days,
            "start_date": payload.start_date, "end_date": payload.end_date,
            "unavailable_dates": payload.unavailable_dates, "maybe_dates": payload.maybe_dates,
        }
        con.execute("INSERT INTO constraints VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), scope, member_id, trip_id, "metadata", "questionnaire", "問卷基本資料", "neutral", "preset", json.dumps(metadata, ensure_ascii=False), stamp, stamp))
    return {"ok": True, "count": len(payload.constraints)}


@app.get("/api/members/{member_id}/profile/questionnaire")
def get_profile_questionnaire(request: Request, member_id: str):
    user = require_user(request)
    require_member_access(member_id, user)
    with db() as con:
        rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='profile' AND member_id=? ORDER BY category, item_key", (member_id,))]
    return {"options": QUESTIONNAIRE_OPTIONS, "constraints": rows}


@app.put("/api/members/{member_id}/profile/constraints")
def update_profile_constraints(request: Request, member_id: str, payload: ConstraintsIn):
    user = require_user(request)
    require_member_access(member_id, user)
    return save_constraint_rows("profile", member_id, None, payload)


@app.get("/api/trips/{trip_id}/questionnaire")
def get_trip_questionnaire(request: Request, trip_id: str):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        rows = [dict(r) for r in con.execute("SELECT * FROM constraints WHERE scope='trip' AND trip_id=? ORDER BY member_id, category, item_key", (trip_id,))]
    return {"options": QUESTIONNAIRE_OPTIONS, "trip": trip_or_404(trip_id), "constraints": rows}


@app.put("/api/trips/{trip_id}/members/{member_id}/constraints")
def update_trip_constraints(request: Request, trip_id: str, member_id: str, payload: ConstraintsIn):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        member = con.execute("SELECT id, user_id FROM members WHERE id=? AND trip_id=?", (member_id, trip_id)).fetchone()
    if not member:
        raise HTTPException(403, "Member does not belong to this trip")
    res = save_constraint_rows("trip", member_id, trip_id, payload)
    if payload.sync_to_user_profile and member["user_id"] == user["id"]:
        reusable = [c for c in payload.constraints if c.category in {"diet", "lodging", "transport", "activity"}]
        profile_payload = ConstraintsIn(
            constraints=reusable,
            walking_min=payload.walking_min,
            walking_max=payload.walking_max,
            walking_occasional_max=payload.walking_occasional_max,
        )
        save_constraint_rows("profile", member_id, None, profile_payload)
        update_my_profile(request, profile_payload)
        res["synced_to_user_profile"] = True
    return res


@app.post("/api/trips/{trip_id}/date-range-proposals")
def propose_date_range(request: Request, trip_id: str, payload: DateProposalIn):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        member = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (payload.member_id, trip_id)).fetchone()
        if not member:
            raise HTTPException(403, "Member does not belong to this trip")
        con.execute("INSERT INTO date_range_proposals VALUES (?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.member_id, payload.start_date, payload.end_date, payload.note, "open", now()))
    return {"ok": True}


@app.put("/api/trips/{trip_id}/date-range")
def update_date_range(request: Request, trip_id: str, payload: DateRangeUpdate):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    if viewer["role"] != "owner":
        raise HTTPException(403, "Only the trip owner can update the date range")
    status = payload.date_status if payload.date_status in {"pending", "confirmed"} else "confirmed"
    with db() as con:
        con.execute("UPDATE trips SET start_date=?, end_date=?, date_status=? WHERE id=?", (payload.start_date, payload.end_date, status, trip_id))
    return {"ok": True, "date_status": status}


@app.post("/api/trips/{trip_id}/companions")
def add_companion(request: Request, trip_id: str, payload: CompanionCreateIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    stamp = now()
    with db() as con:
        if payload.mode == "dependent":
            name = payload.name.strip()
            if not name:
                raise HTTPException(400, "Companion name is required")
            dep_id = str(uuid.uuid4())
            con.execute(
                "INSERT INTO members (id, trip_id, name, email, role, created_at, user_id, participation_status, managed_by_member_id, relation_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (dep_id, trip_id, name, "", "member", stamp, None, "active", viewer["id"], payload.relation.strip() or "受照顧旅伴"),
            )
            con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (dep_id, 3000, "[]", "flexible", "flexible", "medium", "none", stamp, stamp))
            link_id = str(uuid.uuid4())
            con.execute(
                "INSERT INTO companion_links (id, trip_id, member_a_id, member_b_id, relation, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (link_id, trip_id, viewer["id"], dep_id, payload.relation.strip() or "必須同行", viewer["id"], stamp),
            )
            return {"ok": True, "link_id": link_id, "member_id": dep_id}
        else:
            target = con.execute("SELECT id FROM members WHERE id=? AND trip_id=?", (payload.target_member_id, trip_id)).fetchone()
            if not target or payload.target_member_id == viewer["id"]:
                raise HTTPException(400, "Invalid target companion")
            existing = con.execute(
                "SELECT id FROM companion_links WHERE trip_id=? AND ((member_a_id=? AND member_b_id=?) OR (member_a_id=? AND member_b_id=?))",
                (trip_id, viewer["id"], payload.target_member_id, payload.target_member_id, viewer["id"]),
            ).fetchone()
            if existing:
                return {"ok": True, "link_id": existing["id"]}
            link_id = str(uuid.uuid4())
            con.execute(
                "INSERT INTO companion_links (id, trip_id, member_a_id, member_b_id, relation, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (link_id, trip_id, viewer["id"], payload.target_member_id, payload.relation.strip() or "必須同行", viewer["id"], stamp),
            )
            return {"ok": True, "link_id": link_id}


@app.delete("/api/trips/{trip_id}/companions/{link_id}")
def delete_companion_link(request: Request, trip_id: str, link_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    with db() as con:
        link = con.execute("SELECT * FROM companion_links WHERE id=? AND trip_id=?", (link_id, trip_id)).fetchone()
        if not link:
            raise HTTPException(404, "Companion link not found")
        if viewer["role"] != "owner" and viewer["id"] not in {link["member_a_id"], link["member_b_id"], link["created_by"]}:
            raise HTTPException(403, "Not allowed to remove this companion link")
        con.execute("DELETE FROM companion_links WHERE id=?", (link_id,))
        for mid in (link["member_a_id"], link["member_b_id"]):
            dep = con.execute("SELECT id, managed_by_member_id FROM members WHERE id=?", (mid,)).fetchone()
            if dep and dep["managed_by_member_id"]:
                con.execute("DELETE FROM members WHERE id=?", (mid,))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/members/{member_id}/stay-request")
def member_stay_request(request: Request, trip_id: str, member_id: str, payload: StayRequestIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    if viewer["id"] != member_id and viewer["role"] != "owner":
        raise HTTPException(403, "Not allowed to update another member's participation")
    if payload.action not in {"request_stay", "leave", "rejoin"}:
        raise HTTPException(422, "Invalid action")
    next_status = {"request_stay": "stay_requested", "leave": "declined", "rejoin": "active"}[payload.action]
    with db() as con:
        con.execute("UPDATE members SET participation_status=?, stay_note=? WHERE id=? AND trip_id=?", (next_status, payload.note.strip(), member_id, trip_id))
    return {"ok": True, "participation_status": next_status}


@app.post("/api/trips/{trip_id}/members/{member_id}/stay-decision")
def owner_stay_decision(request: Request, trip_id: str, member_id: str, payload: StayDecisionIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    if viewer["role"] != "owner":
        raise HTTPException(403, "Only trip owner can approve stay requests")
    next_status = "active" if payload.approve else "declined"
    with db() as con:
        con.execute("UPDATE members SET participation_status=? WHERE id=? AND trip_id=?", (next_status, member_id, trip_id))
    return {"ok": True, "participation_status": next_status}


@app.get("/api/trips/{trip_id}/conflicts")
def get_conflicts(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    data = trip_payload(trip_id, viewer)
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
def add_idea(request: Request, trip_id: str, payload: IdeaIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    member_id = payload.member_id or viewer["id"]
    with db() as con:
        con.execute("INSERT INTO ideas VALUES (?, ?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, member_id, payload.title, payload.url, payload.notes, "open", now()))
    return {"ok": True}


def normalize_day_items(raw_items) -> list[dict]:
    out = []
    for item in raw_items or []:
        if isinstance(item, str):
            out.append({"id": str(uuid.uuid4()), "time": "", "place": item, "transport": "", "duration": "", "stay_duration": "", "notes": ""})
        elif isinstance(item, dict):
            out.append({
                "id": str(item.get("id") or uuid.uuid4()),
                "time": str(item.get("time") or ""),
                "place": str(item.get("place") or item.get("title") or ""),
                "transport": str(item.get("transport") or ""),
                "duration": str(item.get("duration") or ""),
                "stay_duration": str(item.get("stay_duration") or ""),
                "notes": str(item.get("notes") or ""),
            })
    return out


@app.post("/api/trips/{trip_id}/days")
def add_day(request: Request, trip_id: str, payload: DayIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    day_id = str(uuid.uuid4())
    stamp = now()
    items = normalize_day_items(payload.items)
    with db() as con:
        con.execute(
            "INSERT INTO days (id, trip_id, day_date, title, items, created_at, start_hotel, end_hotel, return_transport, return_duration, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (day_id, trip_id, payload.day_date, payload.title, json.dumps(items, ensure_ascii=False), stamp, payload.start_hotel, payload.end_hotel, payload.return_transport, payload.return_duration, viewer["name"], stamp),
        )
    return {"ok": True, "day_id": day_id}


@app.put("/api/trips/{trip_id}/days/{day_id}")
def update_day(request: Request, trip_id: str, day_id: str, payload: DayIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    items = normalize_day_items(payload.items)
    stamp = now()
    with db() as con:
        existing = con.execute("SELECT id FROM days WHERE id=? AND trip_id=?", (day_id, trip_id)).fetchone()
        if not existing:
            raise HTTPException(404, "Day not found")
        con.execute(
            "UPDATE days SET day_date=?, title=?, items=?, start_hotel=?, end_hotel=?, return_transport=?, return_duration=?, updated_by=?, updated_at=? WHERE id=? AND trip_id=?",
            (payload.day_date, payload.title, json.dumps(items, ensure_ascii=False), payload.start_hotel, payload.end_hotel, payload.return_transport, payload.return_duration, viewer["name"], stamp, day_id, trip_id),
        )
    return {"ok": True}


@app.delete("/api/trips/{trip_id}/days/{day_id}")
def delete_day(request: Request, trip_id: str, day_id: str):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        existing = con.execute("SELECT id FROM days WHERE id=? AND trip_id=?", (day_id, trip_id)).fetchone()
        if not existing:
            raise HTTPException(404, "Day not found")
        con.execute("DELETE FROM days WHERE id=? AND trip_id=?", (day_id, trip_id))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/days/ai-draft")
def ai_draft_days(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    data = trip_payload(trip_id, viewer)
    trip = data["trip"]
    start_s = trip.get("start_date") or "2027-04-01"
    ideas_txt = "、".join(i["title"] for i in data["ideas"]) or f"{trip['destination']} 經典景點"
    sys_msg = (
        "你是家庭旅遊行程時間軸規劃師。請只輸出 JSON 陣列（不要任何 markdown 或多餘文字），"
        "每個元素代表一天，欄位包含：day_date (YYYY-MM-DD), title, start_hotel, end_hotel, "
        "return_transport, return_duration, items (陣列，每站含 time, place, transport, duration, stay_duration, notes)。"
        "其中 duration 是交通預估時間，stay_duration 是該景點/餐廳預估停留時間。必須遵守硬限制並盡量少走路、少換飯店。"
    )
    user_msg = f"旅程簡報：\n{plan_brief(data)}\n\n請排出 2 至 3 天的時間軸草案（從 {start_s} 開始），包含出發飯店、站點間交通方式與預估時間、每個景點的預估停留時間、以及返回飯店交通。"
    provider = os.getenv("AI_PROVIDER", "mock")
    drafted = None
    used_provider = provider
    try:
        if provider == "ollama":
            raw, _ = local_ai(sys_msg, user_msg)
        elif provider == "gemini":
            raw, _ = gemini_ai(sys_msg, user_msg)
        elif provider == "claude":
            raw, _ = claude_ai(sys_msg, user_msg)
        else:
            raw = ""
        if raw:
            start_idx = raw.find("[")
            end_idx = raw.rfind("]")
            if start_idx != -1 and end_idx > start_idx:
                parsed = json.loads(raw[start_idx:end_idx + 1])
                if isinstance(parsed, list) and parsed:
                    drafted = parsed
    except Exception as exc:
        print(f"AI timeline draft error ({provider}): {type(exc).__name__}: {exc}")
        used_provider = "fallback"

    if not drafted:
        used_provider = "fallback"
        try:
            d0 = datetime.fromisoformat(start_s).date()
        except ValueError:
            d0 = datetime(2027, 4, 1).date()
        d1 = (d0 + timedelta(days=1)).isoformat()
        drafted = [
            {
                "day_date": d0.isoformat(),
                "title": f"Day 1｜{trip['destination']} 市區輕鬆抵達",
                "start_hotel": "出發地 / 廣島機場",
                "end_hotel": "廣島站周邊飯店",
                "return_transport": "步行返回飯店",
                "return_duration": "約 5 分鐘",
                "items": [
                    {"time": "14:30", "place": "廣島站周邊飯店 Check-in", "transport": "機場利木津巴士", "duration": "約 50 分鐘", "stay_duration": "約 30 分鐘", "notes": "先放行李休息"},
                    {"time": "16:30", "place": f"市區散步（{ideas_txt[:24]}）", "transport": "步行／路面電車", "duration": "約 15 分鐘", "stay_duration": "約 90 分鐘", "notes": "依長輩體力調整"},
                    {"time": "18:30", "place": "車站周邊晚餐（廣島燒）", "transport": "步行", "duration": "約 10 分鐘", "stay_duration": "約 75 分鐘", "notes": "留意成員飲食禁忌"},
                ],
            },
            {
                "day_date": d1,
                "title": "Day 2｜經典景點慢遊",
                "start_hotel": "廣島站周邊飯店",
                "end_hotel": "廣島站周邊飯店",
                "return_transport": "JR＋渡輪返回廣島站",
                "return_duration": "約 45 分鐘",
                "items": [
                    {"time": "09:30", "place": "嚴島神社／海邊商店街", "transport": "JR 山陽本線＋宮島渡輪", "duration": "約 45 分鐘", "stay_duration": "約 120 分鐘", "notes": "平緩路線為主，保留休息時間"},
                    {"time": "12:30", "place": "商店街午餐（備有非海鮮選項）", "transport": "步行", "duration": "約 8 分鐘", "stay_duration": "約 60 分鐘", "notes": "避開需長時間排隊店家"},
                    {"time": "14:30", "place": "海濱散步與伴手禮", "transport": "步行", "duration": "約 10 分鐘", "stay_duration": "約 90 分鐘", "notes": "傍晚前搭船返回市區"},
                ],
            },
        ]

    stamp = now()
    editor_label = f"{viewer['name']}（AI 草案）"
    with db() as con:
        con.execute("DELETE FROM days WHERE trip_id=?", (trip_id,))
        for d in drafted:
            items = normalize_day_items(d.get("items") or [])
            con.execute(
                "INSERT INTO days (id, trip_id, day_date, title, items, created_at, start_hotel, end_hotel, return_transport, return_duration, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), trip_id, str(d.get("day_date") or start_s), str(d.get("title") or "AI 建議行程"), json.dumps(items, ensure_ascii=False), stamp, str(d.get("start_hotel") or ""), str(d.get("end_hotel") or ""), str(d.get("return_transport") or ""), str(d.get("return_duration") or ""), editor_label, stamp),
            )
    return {"ok": True, "provider": used_provider, "count": len(drafted)}


@app.post("/api/trips/{trip_id}/budgets")
def add_budget(request: Request, trip_id: str, payload: BudgetIn):
    user = require_user(request)
    require_trip_member(trip_id, user)
    with db() as con:
        con.execute("INSERT INTO budgets VALUES (?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, payload.label, payload.amount, payload.currency, now()))
    return {"ok": True}


@app.post("/api/trips/{trip_id}/documents")
async def upload_document(request: Request, trip_id: str, file: UploadFile = File(...)):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    safe_name = Path(file.filename or "upload").name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(400, f"Unsupported file type: {ext or 'unknown'}. Allowed: {', '.join(sorted(ALLOWED_DOC_EXTENSIONS))}")
    content = await file.read()
    if not content:
        raise HTTPException(400, "Empty file")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)}MB limit")
    document_id = str(uuid.uuid4())
    storage_key = f"{uuid.uuid4()}{ext}"
    mime_type = file.content_type or "application/octet-stream"
    stored_path = storage.save(storage_key, content, mime_type)
    with db() as con:
        con.execute(
            """INSERT INTO documents
               (id, trip_id, filename, path, summary, created_at, uploader_id, visibility, storage_key, mime_type, size_bytes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (document_id, trip_id, safe_name, stored_path, "尚未摘要。可使用 AI 摘要功能。", now(), viewer["id"], "private", storage_key, mime_type, len(content)),
        )
    return {"ok": True, "document_id": document_id, "visibility": "private"}


@app.patch("/api/trips/{trip_id}/documents/{doc_id}")
def update_document_visibility(request: Request, trip_id: str, doc_id: str, payload: DocumentVisibilityIn):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    if payload.visibility not in {"private", "trip_shared"}:
        raise HTTPException(422, "Invalid visibility")
    with db() as con:
        doc = con.execute("SELECT * FROM documents WHERE id=? AND trip_id=?", (doc_id, trip_id)).fetchone()
        if not doc:
            raise HTTPException(404, "Document not found")
        if doc["uploader_id"] != viewer["id"] and viewer["role"] != "owner":
            raise HTTPException(403, "Only uploader or trip owner can change visibility")
        con.execute("UPDATE documents SET visibility=? WHERE id=?", (payload.visibility, doc_id))
    return {"ok": True, "document_id": doc_id, "visibility": payload.visibility}


@app.get("/api/trips/{trip_id}/documents/{doc_id}/download")
def download_document(request: Request, trip_id: str, doc_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    with db() as con:
        doc = con.execute("SELECT * FROM documents WHERE id=? AND trip_id=?", (doc_id, trip_id)).fetchone()
    if not doc:
        raise HTTPException(404, "Document not found")
    doc_dict = dict(doc)
    if not can_view_document(doc_dict, viewer):
        raise HTTPException(403, "Not allowed to view this document")
    key = doc_dict.get("storage_key")
    if key:
        data = storage.read(key)
    else:
        legacy_path = Path(doc_dict["path"])
        if not legacy_path.is_file():
            raise HTTPException(404, "File not found")
        data = legacy_path.read_bytes()
    media_type = doc_dict.get("mime_type") or "application/octet-stream"
    return FastAPIResponse(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{doc_dict["filename"]}"'},
    )


@app.delete("/api/trips/{trip_id}/documents/{doc_id}")
def delete_document(request: Request, trip_id: str, doc_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    with db() as con:
        doc = con.execute("SELECT * FROM documents WHERE id=? AND trip_id=?", (doc_id, trip_id)).fetchone()
        if not doc:
            raise HTTPException(404, "Document not found")
        if doc["uploader_id"] != viewer["id"] and viewer["role"] != "owner":
            raise HTTPException(403, "Only uploader or trip owner can delete this document")
        con.execute("DELETE FROM documents WHERE id=?", (doc_id,))
    if doc["storage_key"]:
        storage.delete(doc["storage_key"])
    elif doc["path"] and Path(doc["path"]).is_file():
        Path(doc["path"]).unlink()
    return {"ok": True}


def local_ai(system, prompt):
    base = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    options = {"num_ctx": int(os.getenv("OLLAMA_NUM_CTX", "8192")), "num_predict": int(os.getenv("OLLAMA_NUM_PREDICT", "1800")), "temperature": 0.4}
    messages = [{"role": "system", "content": system}, {"role": "user", "content": prompt}]
    body = json.dumps({"model": os.getenv("OLLAMA_MODEL", "qwen2.5:7b"), "messages": messages, "stream": False, "think": False, "options": options}).encode()
    req = urllib.request.Request(base + "/api/chat", data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as response:
        result = json.loads(response.read())
    return result.get("message", {}).get("content", ""), os.getenv("OLLAMA_MODEL", "local")


def gemini_ai(system, prompt):
    key = os.getenv("GEMINI_API_KEY", "")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
    body = json.dumps({
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 1800},
    }).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=90) as response:
        result = json.loads(response.read())
    parts = result["candidates"][0]["content"]["parts"]
    return "".join(p.get("text", "") for p in parts), model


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
    if not data["ideas"]:
        return "目前還沒有收集靈感，先去新增幾個想去的地點再來整理吧。", "demo"
    ideas = "、".join(i["title"] for i in data["ideas"])
    return f"{names}的初步共識建議：已收到 {len(data['ideas'])} 個想去的地方（{ideas}）。建議先確認出發日期、步行量與住宿位置，再核對交通和票價。", "demo"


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


def _collect_group_summary(data, active_members):
    trip = data["trip"]
    currency = trip["currency"]
    hard_excludes, hard_includes = {}, {}
    walk_mins, walk_maxs, walk_occ_maxs = [], [], []
    budget_mins, budget_maxs, pref_days = [], [], []
    member_settings = {}
    for member in active_members:
        items, meta = merged_member_settings(data, member["id"])
        member_settings[member["id"]] = (items, meta)
        for row in items.values():
            if row["severity"] != "unacceptable":
                continue
            polarity = CATEGORY_POLARITY.get(row["category"], "exclude")
            target = hard_excludes if polarity == "exclude" else hard_includes
            target.setdefault(row["label"], []).append(member["name"])
        if meta.get("walking_min"):
            walk_mins.append(int(meta["walking_min"]))
        if meta.get("walking_max"):
            walk_maxs.append(int(meta["walking_max"]))
        if meta.get("walking_occasional_max"):
            walk_occ_maxs.append(int(meta["walking_occasional_max"]))
        if meta.get("budget_min"):
            budget_mins.append(int(meta["budget_min"]))
        if meta.get("budget_max"):
            budget_maxs.append(int(meta["budget_max"]))
        if meta.get("preferred_days"):
            pref_days.append((member["name"], int(meta["preferred_days"])))

    lines = ["## 群組交集與衝突預檢"]
    if hard_excludes:
        lines.append("- 全員硬限制（絕對不能出現）：" + "、".join(f"{lbl}（{'/'.join(names)}）" for lbl, names in hard_excludes.items()))
    if hard_includes:
        lines.append("- 全員硬需求（一定要有）：" + "、".join(f"{lbl}（{'/'.join(names)}）" for lbl, names in hard_includes.items()))
    if walk_maxs:
        tightest_max = min(walk_maxs)
        occ = f"，偶爾上限 {min(walk_occ_maxs)} 步" if walk_occ_maxs else ""
        lines.append(f"- 群組每日步數上限（取最嚴格成員）：不超過 {tightest_max} 步{occ}")
        if walk_mins and max(walk_mins) > tightest_max:
            lines.append(f"- 步數落差提醒（待討論）：有人期望至少 {max(walk_mins)} 步，但有人上限為 {tightest_max} 步")
    if budget_mins or budget_maxs:
        b_low = max(budget_mins) if budget_mins else None
        b_high = min(budget_maxs) if budget_maxs else None
        if b_low is not None and b_high is not None:
            if b_low <= b_high:
                lines.append(f"- 群組共同費用預算交集：{b_low}–{b_high} {currency}")
            else:
                lines.append(f"- 預算衝突（待討論）：成員最高下限 {b_low} {currency} 高於最低上限 {b_high} {currency}，預算區間無交集")
        elif b_high is not None:
            lines.append(f"- 群組共同費用預算上限：{b_high} {currency}")
        elif b_low is not None:
            lines.append(f"- 群組共同費用預算下限：{b_low} {currency}")
    if len({d for _, d in pref_days}) > 1:
        lines.append("- 天數偏好差異（待討論）：" + "、".join(f"{n} {d} 天" for n, d in pref_days))

    date_analysis = data.get("date_analysis") or {}
    if date_analysis.get("days"):
        best_dates = date_analysis.get("best_dates") or []
        max_avail = date_analysis.get("max_available_count", 0)
        lines.append(f"- 日期可行性（已含同伴綁定傳遞）：最多 {max_avail}/{len(active_members)} 位可配合，最佳日期共 {len(best_dates)} 天" + (f"（{'、'.join(best_dates[:10])}{'…' if len(best_dates) > 10 else ''}）" if best_dates else ""))
        comp_unavail = date_analysis.get("completely_unavailable") or []
        if comp_unavail:
            lines.append("- 全區間皆無法配合的成員（待討論）：" + "、".join(m["name"] for m in comp_unavail))
    return lines, member_settings


def plan_brief(data):
    trip = data["trip"]
    lines = [
        "## 旅程基本資訊",
        f"旅程：{trip['name']}",
        f"目的地：{trip['destination']}",
        f"日期範圍：{trip['start_date'] or '未定'} 至 {trip['end_date'] or '未定'}",
        f"幣別：{trip['currency']}",
    ]
    active_members = [m for m in data["members"] if m.get("participation_status", "active") != "declined"]
    declined_members = [m for m in data["members"] if m.get("participation_status", "active") == "declined"]
    if declined_members:
        lines.append("已婉拒參加（不納入行程限制）：" + "、".join(m["name"] for m in declined_members))

    group_lines, member_settings = _collect_group_summary(data, active_members)
    if len(group_lines) > 1:
        lines.append("")
        lines.extend(group_lines)

    expectations = {p["member_id"]: p for p in data["trip_expectations"]}
    date_analysis = data.get("date_analysis") or {}
    effective_unavail_map = date_analysis.get("effective_unavailable") or {}

    lines.append("\n## 成員個別條件")
    for member in active_members:
        items, meta = member_settings[member["id"]]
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
        if meta.get("preferred_days"):
            lines.append(f"- 偏好旅遊天數：{meta['preferred_days']} 天")
        if meta.get("budget_min") or meta.get("budget_max"):
            lines.append(f"- 每人共同費用預算：{meta.get('budget_min', '?')}–{meta.get('budget_max', '?')} {trip['currency']}（含機票、住宿、交通、餐費、門票）")
        eff_unavail = effective_unavail_map.get(member["id"], meta.get("unavailable_dates") or [])
        if eff_unavail:
            lines.append(f"- 無法配合日期（硬限制，含同伴綁定）：{'、'.join(sorted(eff_unavail))}")
        if meta.get("maybe_dates"):
            lines.append(f"- 勉強可以的日期：{'、'.join(sorted(meta['maybe_dates']))}")
        exp = expectations.get(member["id"])
        if exp:
            for key, label in [("trip_goal", "本次期望"), ("exception", "本次例外"), ("compromise", "願意妥協"), ("diet", "飲食備註"), ("lodging", "住宿備註")]:
                if exp.get(key):
                    lines.append(f"- {label}：{exp[key]}")
    if data["ideas"]:
        lines.append("\n## 成員提出的想法")
        lines += [f"- {i['title']}" + (f"：{i['notes']}" if i["notes"] else "") + (f" {i['url']}" if i["url"] else "") for i in data["ideas"]]
    if data["days"]:
        lines.append("\n## 已排定的行程")
        lines += [f"- {d['day_date']} {d['title']}：{'、'.join(map(str, d['items']))}" for d in data["days"]]
    if data["budgets"]:
        lines.append("\n## 預算項目")
        lines += [f"- {b['label']} {b['amount']} {b['currency']}" for b in data["budgets"]]
    # Only include trip_shared documents so private documents never leak into shared ai_runs
    summaries = [d for d in data["documents"] if d.get("visibility") == "trip_shared" and d["summary"] and not d["summary"].startswith("尚未摘要")]
    if summaries:
        lines.append("\n## 共享文件摘要")
        lines += [f"- {d['filename']}：{d['summary']}" for d in summaries]
    return "\n".join(lines)


@app.post("/api/trips/{trip_id}/ai/plan")
def generate_plan(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    data = trip_payload(trip_id, viewer)
    prompt = plan_brief(data) + "\n\n" + PLAN_FORMAT
    provider = os.getenv("AI_PROVIDER", "mock")
    if not data["ideas"]:
        return {"provider": "guide", "model": "guide", "result": "目前還沒有收集靈感，先去新增幾個想去的地點再來整理吧。"}
    try:
        if provider == "ollama":
            result, model = local_ai(PLAN_SYSTEM, prompt)
        elif provider == "gemini":
            result, model = gemini_ai(PLAN_SYSTEM, prompt)
        elif provider == "claude":
            result, model = claude_ai(PLAN_SYSTEM, prompt)
        else:
            result, model = mock_ai(data)
    except Exception as exc:
        print(f"AI plan error ({provider}): {type(exc).__name__}: {exc}")
        result = "目前無法連線到 AI 服務，暫時無法自動整理。\n\n建議您先與家人確認出發日期、步行量與住宿位置，稍後再試一次。"
        model = "unavailable"
        provider = "unavailable"
    with db() as con:
        con.execute("INSERT INTO ai_runs VALUES (?, ?, ?, ?, ?, ?, ?)", (str(uuid.uuid4()), trip_id, provider, model, "plan", result, now()))
    return {"provider": provider, "model": model, "result": result}


@app.get("/api/trips/{trip_id}/export")
def export_trip(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    data = trip_payload(trip_id, viewer)
    trip = data["trip"]
    lines = [f"# {trip['name']}", f"\n目的地：{trip['destination']}", f"日期：{trip['start_date']} - {trip['end_date']}", f"邀請碼：{trip['invite_code']}", "\n## 成員"]
    lines += [f"- {m['name']}" for m in data["members"]]
    lines.append("\n## 想法")
    lines += [f"- {i['title']} {i['url']}\n  {i['notes']}" for i in data["ideas"]]
    lines.append("\n## 每日行程")
    lines += [f"### {d['day_date']} {d['title']}\n" + "\n".join(f"- {item}" for item in d["items"]) for d in data["days"]]
    return {"json": data, "markdown": "\n".join(lines)}


@app.delete("/api/trips/{trip_id}")
def delete_trip(request: Request, trip_id: str):
    user = require_user(request)
    viewer = require_trip_member(trip_id, user)
    if viewer["role"] != "owner":
        raise HTTPException(403, "Only trip owner can delete this trip")
    with db() as con:
        docs = [dict(r) for r in con.execute("SELECT path, storage_key FROM documents WHERE trip_id=?", (trip_id,))]
        for table in ["members", "preferences", "ideas", "days", "documents", "budgets", "ai_runs", "constraints", "date_range_proposals", "companion_links"]:
            con.execute(f"DELETE FROM {table} WHERE trip_id=?", (trip_id,))
        con.execute("DELETE FROM trips WHERE id=?", (trip_id,))
    for doc in docs:
        if doc.get("storage_key"):
            storage.delete(doc["storage_key"])
        elif doc.get("path") and Path(doc["path"]).is_file():
            Path(doc["path"]).unlink()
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
