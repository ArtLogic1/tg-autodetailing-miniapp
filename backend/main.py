import asyncio
import sqlite3
import json
import hmac
import hashlib
import re
from urllib.parse import parse_qsl
from datetime import datetime, timedelta, timezone
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn
from aiogram import Bot, Dispatcher, types
from aiogram.filters import CommandStart
from aiogram.types import (
    InlineKeyboardMarkup,
    InlineKeyboardButton,
    WebAppInfo,
    MenuButtonWebApp
)

if __package__:
    from .config import (
        ADMIN_CHAT_ID,
        ADMIN_IDS,
        BOT_TOKEN,
        DATABASE_PATH,
        LOCAL_ADMIN_NAME,
        WEBAPP_URL,
    )
else:
    from config import (
        ADMIN_CHAT_ID,
        ADMIN_IDS,
        BOT_TOKEN,
        DATABASE_PATH,
        LOCAL_ADMIN_NAME,
        WEBAPP_URL,
    )

TZ_UTC5 = timezone(timedelta(hours=5))

bot = Bot(token=BOT_TOKEN)
dp = Dispatcher()

DEFAULT_SERVICES = [
    ("barber", "Мужская стрижка + укладка", 6000, "45 мин"),
    ("barber", "Моделирование бороды", 4000, "30 мин"),
    ("barber", "Комплекс: Стрижка + Борода", 9000, "60 мин"),
    ("barber", "Черная маска и уход за кожей", 3500, "20 мин"),
    ("detailing", "Трехфазная комплексная мойка (кузов + салон)", 5000, "50 мин"),
    ("detailing", "Детейлинг-мойка + кварцевое покрытие", 9000, "70 мин"),
    ("detailing", "Химчистка салона с разбором", 35000, "240 мин"),
    ("detailing", "Полировка кузова + Керамика 9H", 75000, "360 мин"),
    ("detailing", "Мойка двигателя паром + консервация", 8000, "45 мин"),
]

LEGACY_DETAILING_NAMES = [
    "Трехфазная детейлинг-мойка",
    "Полная химчистка салона",
    "Полировка кузова + Керамика",
    "Замена масла и диагностика ходовой",
]

MIN_DETAILING_SERVICES = 5

def now_kz() -> datetime:
    return datetime.now(TZ_UTC5).replace(tzinfo=None)

def get_db():
    conn = sqlite3.connect(DATABASE_PATH, timeout=15)
    conn.execute("PRAGMA journal_mode=WAL")
    return conn

def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS bookings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                niche TEXT,
                user_id INTEGER,
                client_name TEXT,
                phone TEXT,
                specialist TEXT,
                services TEXT,
                date_iso TEXT,
                date TEXT,
                time TEXT,
                total INTEGER,
                status TEXT,
                reminded INTEGER DEFAULT 0
            )
        """)
        cols = [r[1] for r in conn.execute("PRAGMA table_info(bookings)").fetchall()]
        if "user_id" not in cols:
            conn.execute("ALTER TABLE bookings ADD COLUMN user_id INTEGER")
        if "date_iso" not in cols:
            conn.execute("ALTER TABLE bookings ADD COLUMN date_iso TEXT")
        if "reminded" not in cols:
            conn.execute("ALTER TABLE bookings ADD COLUMN reminded INTEGER DEFAULT 0")

        conn.execute("""
            CREATE TABLE IF NOT EXISTS services (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                niche TEXT,
                name TEXT,
                price INTEGER,
                duration TEXT
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS blocked_slots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                niche TEXT,
                specialist TEXT,
                date_iso TEXT,
                time TEXT,
                UNIQUE(niche, specialist, date_iso, time)
            )
        """)
        count = conn.execute("SELECT COUNT(*) FROM services").fetchone()[0]
        if count == 0:
            conn.executemany(
                "INSERT INTO services (niche, name, price, duration) VALUES (?, ?, ?, ?)",
                DEFAULT_SERVICES
            )

        detailing_count = conn.execute(
            "SELECT COUNT(*) FROM services WHERE niche = 'detailing'"
        ).fetchone()[0]
        if detailing_count < MIN_DETAILING_SERVICES:
            for legacy_name in LEGACY_DETAILING_NAMES:
                conn.execute(
                    "DELETE FROM services WHERE niche = 'detailing' AND name = ?",
                    (legacy_name,)
                )
            existing_names = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM services WHERE niche = 'detailing'"
                ).fetchall()
            }
            for item in DEFAULT_SERVICES:
                if item[0] == "detailing" and item[1] not in existing_names:
                    conn.execute(
                        "INSERT INTO services (niche, name, price, duration) VALUES (?, ?, ?, ?)",
                        item
                    )

def verify_init_data(init_data: str) -> dict | None:
    if not init_data:
        return None
    try:
        parsed = dict(parse_qsl(init_data, keep_blank_values=True))
        received_hash = parsed.pop("hash", None)
        if not received_hash:
            return None
        data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(parsed.items()))
        secret_key = hmac.new(b"WebAppData", BOT_TOKEN.encode(), hashlib.sha256).digest()
        calculated_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(calculated_hash, received_hash):
            return None
        user_raw = parsed.get("user")
        return json.loads(user_raw) if user_raw else None
    except Exception:
        return None

def get_caller(request: Request) -> tuple[int | None, bool, str]:
    init_data = request.headers.get("X-Telegram-Init-Data", "")
    verified_user = verify_init_data(init_data)
    if verified_user:
        uid = int(verified_user.get("id"))
        full_name = f"{verified_user.get('first_name', '')} {verified_user.get('last_name', '')}".strip()
        return uid, (uid in ADMIN_IDS), (full_name or "Клиент")
    is_proxied = bool(
        request.headers.get("cf-connecting-ip")
        or request.headers.get("x-forwarded-for")
    )
    client_host = request.client.host if request.client else ""
    if client_host in ("127.0.0.1", "localhost", "::1") and not is_proxied and not init_data:
        return ADMIN_CHAT_ID, True, LOCAL_ADMIN_NAME
    return None, False, "Клиент"

def require_admin(request: Request):
    _, is_admin, _ = get_caller(request)
    if not is_admin:
        raise HTTPException(status_code=403, detail="Доступ только для администратора")

def normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 11 and digits[0] in ("7", "8"):
        return "7" + digits[1:]
    return ""

def is_slot_in_past(date_iso: str | None, time_str: str | None) -> bool:
    if not date_iso or not time_str:
        return False
    try:
        slot_dt = datetime.strptime(f"{date_iso} {time_str}", "%Y-%m-%d %H:%M")
        return slot_dt < now_kz()
    except Exception:
        return False

async def reminder_worker():
    while True:
        try:
            now = now_kz()
            with get_db() as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT * FROM bookings WHERE reminded = 0 AND user_id IS NOT NULL"
                ).fetchall()
                for r in rows:
                    if not r["date_iso"] or not r["time"]:
                        continue
                    slot_dt = datetime.strptime(f"{r['date_iso']} {r['time']}", "%Y-%m-%d %H:%M")
                    diff = slot_dt - now
                    if timedelta(minutes=0) < diff <= timedelta(hours=2):
                        conn.execute("UPDATE bookings SET reminded = 1 WHERE id = ?", (r["id"],))
                        try:
                            await bot.send_message(
                                chat_id=r["user_id"],
                                text=(
                                    f"⏰ Напоминание о записи!\n\n"
                                    f"Ждем ваш автомобиль сегодня в {r['time']}.\n"
                                    f"🛠 Бокс: {r['specialist']}\n"
                                    f"💰 Сумма: {r['total']:,} ₸"
                                )
                            )
                        except Exception:
                            pass
        except Exception:
            pass
        await asyncio.sleep(60)

class BookingCreate(BaseModel):
    niche: str
    clientName: str
    phone: str
    specialist: str
    services: list[str]
    dateIso: str
    date: str
    time: str
    total: int
    userId: int | None = None

class ServiceCreate(BaseModel):
    niche: str
    name: str
    price: int
    duration: str

class ServiceUpdate(BaseModel):
    price: int

class SlotToggle(BaseModel):
    niche: str
    specialist: str
    dateIso: str
    slots: list[str]

@dp.message(CommandStart())
async def cmd_start(message: types.Message):
    kb = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🚗 Открыть онлайн-запись", web_app=WebAppInfo(url=WEBAPP_URL))]
    ])
    await message.answer(
        f"Привет, {message.from_user.first_name}! 👋\n\n"
        f"Добро пожаловать в APEX DETAILING & WASH — премиальную автомойку и детейлинг-центр.\n"
        f"Запишите свой автомобиль на мойку, химчистку или полировку: нажмите кнопку ниже "
        f"или синюю кнопку «Записаться» слева от поля ввода:",
        reply_markup=kb
    )

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    try:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(
                text="Записаться",
                web_app=WebAppInfo(url=WEBAPP_URL)
            )
        )
    except Exception:
        pass
    polling_task = asyncio.create_task(dp.start_polling(bot))
    reminder_task = asyncio.create_task(reminder_worker())
    yield
    polling_task.cancel()
    reminder_task.cancel()

app = FastAPI(lifespan=lifespan)

@app.get("/api/me")
async def get_me(request: Request):
    uid, is_admin, name = get_caller(request)
    return {"userId": uid, "isAdmin": is_admin, "name": name}

@app.get("/api/services")
async def get_services():
    with get_db() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM services ORDER BY id ASC").fetchall()
        return [dict(r) for r in rows]

@app.post("/api/services")
async def add_service(data: ServiceCreate, request: Request):
    require_admin(request)
    with get_db() as conn:
        cursor = conn.execute(
            "INSERT INTO services (niche, name, price, duration) VALUES (?, ?, ?, ?)",
            (data.niche, data.name, data.price, data.duration)
        )
        return {"id": cursor.lastrowid, "status": "ok"}

@app.put("/api/services/{service_id}")
async def update_service_price(service_id: int, data: ServiceUpdate, request: Request):
    require_admin(request)
    with get_db() as conn:
        conn.execute(
            "UPDATE services SET price = ? WHERE id = ?",
            (data.price, service_id)
        )
    return {"status": "updated"}

@app.delete("/api/services/{service_id}")
async def delete_service(service_id: int, request: Request):
    require_admin(request)
    with get_db() as conn:
        conn.execute("DELETE FROM services WHERE id = ?", (service_id,))
    return {"status": "deleted"}

@app.get("/api/blocked_slots")
async def get_blocked_slots():
    with get_db() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT niche, specialist, date_iso, time FROM blocked_slots").fetchall()
        return [dict(r) for r in rows]

@app.post("/api/blocked_slots/toggle")
async def toggle_blocked_slots(data: SlotToggle, request: Request):
    require_admin(request)
    with get_db() as conn:
        for slot_time in data.slots:
            exists = conn.execute(
                "SELECT id FROM blocked_slots WHERE niche = ? AND specialist = ? AND date_iso = ? AND time = ?",
                (data.niche, data.specialist, data.dateIso, slot_time)
            ).fetchone()
            if exists:
                conn.execute("DELETE FROM blocked_slots WHERE id = ?", (exists[0],))
            else:
                conn.execute(
                    "INSERT OR IGNORE INTO blocked_slots (niche, specialist, date_iso, time) VALUES (?, ?, ?, ?)",
                    (data.niche, data.specialist, data.dateIso, slot_time)
                )
    return {"status": "ok"}

@app.get("/api/bookings")
async def get_bookings(request: Request):
    caller_id, is_admin, _ = get_caller(request)
    caller_phone = normalize_phone(request.headers.get("X-Client-Phone", ""))
    with get_db() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM bookings ORDER BY id DESC").fetchall()
        result = []
        for r in rows:
            date_iso = r["date_iso"] or now_kz().strftime("%Y-%m-%d")
            past = is_slot_in_past(date_iso, r["time"])
            owns_by_id = caller_id and r["user_id"] == caller_id
            owns_by_phone = caller_phone and normalize_phone(r["phone"]) == caller_phone
            can_see_details = is_admin or owns_by_id or owns_by_phone

            result.append({
                "id": r["id"],
                "niche": r["niche"],
                "userId": r["user_id"] if can_see_details else None,
                "clientName": r["client_name"] if can_see_details else "Занято",
                "phone": r["phone"] if can_see_details else "",
                "specialist": r["specialist"],
                "services": json.loads(r["services"]) if can_see_details else [],
                "dateIso": date_iso,
                "date": r["date"],
                "time": r["time"],
                "total": r["total"] if can_see_details else 0,
                "status": "Завершено" if past else r["status"],
                "isArchived": past
            })
        return result

@app.post("/api/bookings")
async def create_booking(data: BookingCreate, request: Request):
    caller_id, is_admin, verified_name = get_caller(request)
    clean_phone = normalize_phone(data.phone)
    if not clean_phone:
        raise HTTPException(status_code=400, detail="Введите корректный 11-значный номер телефона")

    if is_slot_in_past(data.dateIso, data.time):
        raise HTTPException(status_code=400, detail="Выбранное время уже прошло")

    effective_uid = caller_id or data.userId

    with get_db() as conn:
        conn.row_factory = sqlite3.Row
        blocked = conn.execute(
            "SELECT id FROM blocked_slots WHERE niche = ? AND specialist = ? AND date_iso = ? AND time = ?",
            (data.niche, data.specialist, data.dateIso, data.time)
        ).fetchone()
        if blocked:
            raise HTTPException(status_code=400, detail="Этот слот закрыт администратором")

        taken = conn.execute(
            "SELECT id FROM bookings WHERE niche = ? AND specialist = ? AND date_iso = ? AND time = ?",
            (data.niche, data.specialist, data.dateIso, data.time)
        ).fetchone()
        if taken:
            raise HTTPException(status_code=400, detail="Это время только что заняли. Выберите другое.")

        if not is_admin:
            existing_rows = conn.execute(
                "SELECT date_iso, time, phone, user_id FROM bookings WHERE niche = ?",
                (data.niche,)
            ).fetchall()
            active_user_bookings = 0
            for row in existing_rows:
                if not is_slot_in_past(row["date_iso"], row["time"]):
                    same_phone = normalize_phone(row["phone"]) == clean_phone
                    same_uid = effective_uid and row["user_id"] == effective_uid
                    if same_phone or same_uid:
                        active_user_bookings += 1
            if active_user_bookings >= 2:
                raise HTTPException(
                    status_code=400,
                    detail="Максимум 2 активные записи одновременно. Отмените старую запись, чтобы создать новую."
                )

        final_name = verified_name if caller_id else (data.clientName or "Клиент")
        cursor = conn.execute(
            """
            INSERT INTO bookings (niche, user_id, client_name, phone, specialist, services, date_iso, date, time, total, status, reminded)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                data.niche,
                effective_uid,
                final_name,
                data.phone,
                data.specialist,
                json.dumps(data.services, ensure_ascii=False),
                data.dateIso,
                data.date,
                data.time,
                data.total,
                "Подтверждено"
            )
        )
        booking_id = cursor.lastrowid

    services_str = ", ".join(data.services)
    text = (
        f"✅ Новая запись #{booking_id}!\n\n"
        f"🚗 Авто/Клиент: {final_name}\n"
        f"📞 Телефон: {data.phone}\n"
        f"🛠 Бокс: {data.specialist}\n"
        f"🧽 Услуги: {services_str}\n"
        f"📅 Время заезда: {data.date} в {data.time}\n"
        f"💰 Сумма: {data.total:,} ₸"
    )

    if effective_uid:
        try:
            await bot.send_message(chat_id=effective_uid, text=text)
        except Exception:
            pass

    if ADMIN_CHAT_ID and ADMIN_CHAT_ID != effective_uid:
        try:
            await bot.send_message(chat_id=ADMIN_CHAT_ID, text=text)
        except Exception:
            pass

    return {"id": booking_id, "status": "ok"}

@app.delete("/api/bookings/{booking_id}")
async def delete_booking(booking_id: int, request: Request):
    caller_id, is_admin, _ = get_caller(request)
    caller_phone = normalize_phone(request.headers.get("X-Client-Phone", ""))
    with get_db() as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not row:
            return {"status": "not_found"}
        owns_by_id = caller_id and row["user_id"] == caller_id
        owns_by_phone = caller_phone and normalize_phone(row["phone"]) == caller_phone
        if not (is_admin or owns_by_id or owns_by_phone):
            raise HTTPException(status_code=403, detail="Нельзя отменить чужую запись")
        conn.execute("DELETE FROM bookings WHERE id = ?", (booking_id,))

    try:
        cancelled_services = ", ".join(json.loads(row["services"] or "[]"))
    except Exception:
        cancelled_services = ""

    cancel_text = (
        f"❌ Запись #{booking_id} отменена!\n\n"
        f"🚗 Авто/Клиент: {row['client_name']} ({row['phone']})\n"
        f"🛠 Бокс: {row['specialist']}\n"
        f"🧽 Услуги: {cancelled_services or '—'}\n"
        f"📅 Освободилось время заезда: {row['date']} в {row['time']}"
    )
    if ADMIN_CHAT_ID:
        try:
            await bot.send_message(chat_id=ADMIN_CHAT_ID, text=cancel_text)
        except Exception:
            pass

    return {"status": "deleted"}

dist_dir = Path(__file__).resolve().parent.parent / "dist"
if dist_dir.exists():
    app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="static")

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8003)
