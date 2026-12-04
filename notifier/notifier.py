#!/usr/bin/env python3
"""Telegram Notifier: ฟัง events/ ใน Firebase แล้วส่งแจ้งเตือนเข้ากลุ่ม (เจ้าของ: Nantapong)

รันบน Pi เป็น process แยกจาก Gateway (systemd: smartbed-notifier)

  T2 event ใหม่ -> ส่งข้อความพร้อมปุ่ม "รับทราบ" (ตอนเริ่มไม่ส่ง event เก่า: มี ack แล้ว หรือ ts < เวลาเริ่ม)
  T3 กดปุ่ม -> เขียน events/<id>/ack = {by, ts} ด้วย transaction (มี ack แล้วไม่เขียนทับ)
     แล้วแก้ข้อความเป็น "✅ รับทราบโดย ..." และเอาปุ่มออก
     ack ที่มาจาก Dashboard ก็แก้ข้อความ Telegram เหมือนกัน (จำ event_id -> message_id ใน notifier.db)
  T4 critical ที่ยังไม่มี ack ส่งซ้ำทุก notify.repeat_critical_s สูงสุด notify.repeat_critical_max ครั้ง
     warn ส่งครั้งเดียว
  T5 log latency ลง notifier/latency.csv

Thread: listener ของ firebase-admin เรียก callback ใน thread ของมันเอง เราจึงไม่ทำงานใน thread นั้น
แค่จดเวลาที่ได้รับแล้วส่งเข้า event loop ของ telegram ด้วย asyncio.run_coroutine_threadsafe
ทุกอย่างหลังจากนั้น (SQLite, ส่ง Telegram) ทำใน event loop thread เดียว จึงไม่ต้องใช้ lock

ใช้:
  python notifier/notifier.py              # รันจริง (อ่าน .env ที่ root ของ repo)
  python notifier/notifier.py --find-chat  # ช่วยหา TELEGRAM_CHAT_ID: พิมพ์ /start ในกลุ่มแล้วดู log
"""
from __future__ import annotations  # type hint แบบ str | None บน Python 3.9 (เครื่อง dev)

import argparse
import asyncio
import csv
import logging
import os
import sqlite3
import threading
import time
from pathlib import Path

import yaml
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.error import BadRequest, TelegramError
from telegram.ext import Application, CallbackQueryHandler, MessageHandler, filters

from messages import acked_suffix, format_event, repeat_prefix

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CONFIG = yaml.safe_load((ROOT / "shared" / "config.yaml").read_text(encoding="utf-8"))

# ค่าจาก shared/config.yaml (ห้ามเขียนตัวเลขตายในโค้ด)
REPEAT_S = CONFIG["notify"]["repeat_critical_s"]      # 120 วินาที
REPEAT_MAX = CONFIG["notify"]["repeat_critical_max"]  # ส่งซ้ำได้อีก 5 ครั้งหลังข้อความแรก
MSG_CFG = {"dwell_limit_min": CONFIG["pressure"]["dwell_limit_min"],
           "offline_s": CONFIG["network"]["offline_s"],
           "fever_c": CONFIG["temperature"]["fever_c"]}

# ค่าของ notifier เอง
DB_PATH = HERE / "notifier.db"        # mapping event_id -> message_id (*.db อยู่ใน .gitignore)
LATENCY_CSV = HERE / "latency.csv"    # T5 (อยู่ใน .gitignore)
LATENCY_FIELDS = ["event_id", "type", "severity", "event_ts", "notifier_received_ms",
                  "telegram_sent_ms", "latency_ms"]
SCHED_EVERY_S = 5                     # รอบเช็กส่งซ้ำ / ส่งใหม่ที่เคยพลาด
SEND_RETRY_S = 10                     # ส่งครั้งแรกไม่สำเร็จ ลองใหม่ทุกกี่วินาที
ACK_BUTTON = "รับทราบ"
DELETED = "__deleted__"               # acked_by พิเศษ: event ถูกลบจาก Firebase หยุดส่งซ้ำ
LISTENER_CLOSE_S = 1.0                # ตอนปิด รอ Firebase listener ปิดนานสุดเท่านี้
LISTENER_CHECK_S = 5                  # เช็กทุกกี่วินาทีว่า Firebase listener ยังทำงานอยู่ไหม

log = logging.getLogger("notifier")


def now_ms() -> int:
    return int(time.time() * 1000)


def in_daemon_thread(fn, *args) -> asyncio.Future:
    """เหมือน asyncio.to_thread แต่รัน fn ใน daemon thread

    ต่างกันตรงที่ตอนออกโปรแกรม Python ไม่รอ daemon thread (thread ของ to_thread ต้องรอจนจบ)
    และ thread ที่ fn สร้างจะเป็น daemon ด้วย เพราะ threading.Thread สืบค่า daemon จาก thread ที่สร้างมัน
    ใช้กับงานของ firebase-admin ที่อาจค้างใน recv() ได้นานถึง ~30 วินาที
    """
    loop = asyncio.get_running_loop()
    fut = loop.create_future()

    def deliver(ok: bool, value):
        if not fut.done():                    # คนรอเลิกรอไปแล้ว (wait_for หมดเวลา) ก็ไม่ต้องใส่ผล
            if ok:
                fut.set_result(value)
            else:
                fut.set_exception(value)

    def runner():
        try:
            ok, value = True, fn(*args)
        except Exception as e:                # ส่ง error กลับไปให้ฝั่ง await จัดการ
            ok, value = False, e
        try:
            loop.call_soon_threadsafe(deliver, ok, value)
        except RuntimeError:
            pass                              # event loop ปิดไปแล้ว ไม่มีใครรอผลนี้

    threading.Thread(target=runner, name=f"daemon-{fn.__name__}", daemon=True).start()
    return fut


def load_env() -> None:
    """อ่าน .env ที่ root (KEY=VALUE) ใส่ os.environ ถ้ายังไม่มี เหมือน gateway/settings.py"""
    path = ROOT / ".env"
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def need_env(*keys: str) -> dict:
    missing = [k for k in keys if not os.environ.get(k)]
    if missing:
        raise SystemExit(f".env ขาดค่า: {', '.join(missing)} (ดู .env.example)")
    return {k: os.environ[k] for k in keys}


# ====================================================================== Firebase

class FirebaseStore:
    """ห่อ firebase-admin ทุกเมธอด blocking ให้เรียกผ่าน asyncio.to_thread"""

    def __init__(self, db_url: str, sa_path: str, bed_id: str):
        import firebase_admin
        from firebase_admin import credentials, db
        firebase_admin.initialize_app(credentials.Certificate(sa_path),
                                      {"databaseURL": db_url, "httpTimeout": 10})
        self.db = db
        self.events_path = f"beds/{bed_id}/events"

    def listen_events(self, callback):
        """callback(event_type, path, data) ถูกเรียกใน thread ของ firebase-admin"""
        return self.db.reference(self.events_path).listen(
            lambda ev: callback(ev.event_type, ev.path, ev.data))

    def ack(self, event_id: str, by: str, ts: int):
        """เขียน ack ด้วย transaction คืน (ack ที่อยู่ใน Firebase ตอนจบ, เราเป็นคนเขียนไหม)

        Admin SDK ข้าม Database Rules จึงต้องกันเขียนทับเองตรงนี้:
        ถ้ามี ack อยู่แล้ว คืนค่าเดิมกลับไป (ไม่เปลี่ยนอะไร) ถ้าไม่มี event นี้ คืน None
        """
        mine = {"by": by, "ts": ts}

        def txn(cur):
            if not isinstance(cur, dict) or cur.get("ack"):
                return cur
            return {**cur, "ack": mine}

        result = self.db.reference(f"{self.events_path}/{event_id}").transaction(txn)
        if not isinstance(result, dict) or not result.get("ack"):
            return None, False
        return result["ack"], result["ack"] == mine


# ====================================================================== SQLite

class LocalState:
    """จำว่า event ไหนส่งไปแล้ว ส่งกี่ครั้ง และ message_id อะไรบ้าง (ใช้ใน event loop thread เท่านั้น)"""

    def __init__(self, path: Path):
        self.con = sqlite3.connect(path)
        self.con.row_factory = sqlite3.Row
        self.con.executescript("""
            CREATE TABLE IF NOT EXISTS alerts(
              event_id TEXT PRIMARY KEY, type TEXT, severity TEXT, event_ts INTEGER,
              received_ms INTEGER, text TEXT,
              sends INTEGER NOT NULL DEFAULT 0,   -- ส่งสำเร็จกี่ข้อความ (ครั้งแรก + ส่งซ้ำ)
              last_try_ms INTEGER,                -- ส่งครั้งล่าสุด (สำเร็จหรือพลาด)
              acked_by TEXT);                     -- NULL = ยังไม่มีคนรับทราบ
            CREATE TABLE IF NOT EXISTS messages(
              chat_id TEXT, message_id INTEGER, event_id TEXT, text TEXT,
              PRIMARY KEY(chat_id, message_id));
        """)
        self.con.commit()

    def get(self, event_id: str):
        return self.con.execute("SELECT * FROM alerts WHERE event_id=?", (event_id,)).fetchone()

    def add(self, event_id, ev, received_ms, text):
        self.con.execute("INSERT INTO alerts(event_id,type,severity,event_ts,received_ms,text) "
                         "VALUES(?,?,?,?,?,?)",
                         (event_id, ev.get("type"), ev.get("severity"), ev.get("ts"), received_ms, text))
        self.con.commit()

    def sent(self, event_id, chat_id, message_id, text, at_ms):
        self.con.execute("INSERT OR REPLACE INTO messages VALUES(?,?,?,?)",
                         (str(chat_id), message_id, event_id, text))
        self.con.execute("UPDATE alerts SET sends=sends+1, last_try_ms=? WHERE event_id=?", (at_ms, event_id))
        self.con.commit()

    def tried(self, event_id, at_ms):
        self.con.execute("UPDATE alerts SET last_try_ms=? WHERE event_id=?", (at_ms, event_id))
        self.con.commit()

    def set_acked(self, event_id, by):
        self.con.execute("UPDATE alerts SET acked_by=? WHERE event_id=?", (by, event_id))
        self.con.commit()

    def messages(self, event_id):
        return self.con.execute("SELECT * FROM messages WHERE event_id=?", (event_id,)).fetchall()

    def open_alerts(self):
        return self.con.execute("SELECT * FROM alerts WHERE acked_by IS NULL").fetchall()


# ====================================================================== Notifier

class Notifier:
    def __init__(self, store, state: LocalState, chat_id: str, bed_id: str):
        self.store, self.state = store, state
        self.chat_id, self.bed_id = str(chat_id), bed_id
        self.start_ms = now_ms()     # event ที่ ts เก่ากว่านี้ไม่ส่ง (T2)
        self.bot = None
        self.loop: asyncio.AbstractEventLoop | None = None
        self.queue: asyncio.Queue | None = None
        self.tasks: list[asyncio.Task] = []
        self.listener = None
        self.closing = False
        self.sending: set[str] = set()   # event ที่กำลังรอ Telegram ตอบอยู่ (กัน worker กับ scheduler ส่งซ้อน)

    # ---------- เริ่ม/หยุด (เรียกจาก post_init / post_shutdown ของ telegram Application) ----------
    async def start(self, bot):
        self.bot = bot
        self.loop = asyncio.get_running_loop()
        self.queue = asyncio.Queue()
        self.tasks = [asyncio.create_task(self._worker()), asyncio.create_task(self._scheduler()),
                      asyncio.create_task(self._watch_listener())]
        # สร้าง listener จาก daemon thread: thread ที่ firebase-admin สร้างต่อจะเป็น daemon ตามไปด้วย
        self.listener = await in_daemon_thread(self.store.listen_events, self._from_firebase_thread)
        log.info("listening beds/%s/events (start_ms=%d, repeat %ds x%d)",
                 self.bed_id, self.start_ms, REPEAT_S, REPEAT_MAX)

    async def stop(self):
        """ปิดให้เสร็จใน ~1-2 วินาที (ไม่ให้เหลือ task ค้างตอน event loop ถูกปิด)"""
        self.closing = True
        # 1) ยกเลิก task แล้ว "รอ" ให้จบจริง: ถ้าไม่รอ loop ปิดตอน task ยัง pending
        #    -> log "Task was destroyed but it is pending"  (return_exceptions=True กลืน CancelledError)
        for t in self.tasks:
            t.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks = []
        # 2) listener.close() ของ firebase-admin = ปิด HTTP stream แล้ว join thread ของมัน
        #    แต่ thread นั้นค้างอยู่ใน recv() จนกว่า Firebase จะส่ง keep-alive รอบถัดไป (ทุก ~30 วินาที)
        #    จึงรอแค่ LISTENER_CLOSE_S ถ้ายังไม่จบก็ปล่อยไป: thread เป็น daemon (ดู in_daemon_thread)
        #    โปรแกรมออกได้เลยและ OS ปิด socket ให้เอง
        if self.listener:
            try:
                await asyncio.wait_for(in_daemon_thread(self.listener.close), LISTENER_CLOSE_S)
            except asyncio.TimeoutError:
                log.info("Firebase listener ยังไม่ปิดภายใน %.1fs ปล่อยให้ OS ปิดตอนออกโปรแกรม", LISTENER_CLOSE_S)
            self.listener = None
        log.info("notifier stopped")

    # ---------- รับจาก Firebase ----------
    def _from_firebase_thread(self, event_type, path, data):
        """รันใน thread ของ firebase-admin: จดเวลา แล้วส่งเข้า event loop อย่างเดียว"""
        if self.closing:
            return                                    # กำลังปิด ไม่รับข้อมูลใหม่
        received = now_ms()
        try:
            asyncio.run_coroutine_threadsafe(self.queue.put((event_type, path, data, received)), self.loop)
        except RuntimeError:
            pass                                      # event loop ปิดไปแล้ว (ระหว่างปิดโปรแกรม)

    async def _watch_listener(self):
        """เปิด Firebase listener ใหม่ถ้ามันตาย

        firebase-admin ต่อ stream ใหม่เองตอนเน็ตสะดุด แต่ถ้าต่อใหม่ไม่สำเร็จ (เช่น DNS ล้มตอน Wi-Fi หลุด)
        thread ของมันจะ crash แล้วหยุดเงียบ ๆ notifier จะไม่ได้ event ใหม่อีกเลย (เจอตอน failure test F1)
        listener ใหม่จะได้ put "/" ทั้งก้อนก่อน event ที่เกิดระหว่างหลุดและยังไม่ได้ส่งจึงถูกส่งตามปกติ
        """
        while True:
            await asyncio.sleep(LISTENER_CHECK_S)
            thread = getattr(self.listener, "_thread", None)   # ListenerRegistration._thread ของ firebase-admin
            if self.closing or thread is None or thread.is_alive():
                continue
            log.warning("Firebase listener หยุดทำงาน (เน็ตหลุด) เปิดใหม่")
            try:
                self.listener = await in_daemon_thread(self.store.listen_events, self._from_firebase_thread)
                log.info("Firebase listener กลับมาแล้ว")
            except Exception as e:                    # เน็ตยังไม่กลับ: ลองใหม่รอบหน้า
                log.warning("เปิด listener ใหม่ไม่ได้: %s (ลองใหม่ใน %ds)", e, LISTENER_CHECK_S)

    async def _worker(self):
        """ประมวลผลการเปลี่ยนแปลงทีละอันตามลำดับ (ack จะไม่แซงการส่งข้อความของ event เดียวกัน)"""
        while True:
            event_type, path, data, received = await self.queue.get()
            try:
                await self.on_change(event_type, path, data, received)
            except Exception:
                log.exception("on_change %s %s", event_type, path)

    async def on_change(self, event_type: str, path: str, data, received: int):
        """แยกการเปลี่ยนแปลงของ events/ เป็นราย event

        put  "/"            data = events ทั้งหมด (ตอนเริ่ม listen และตอนต่อเน็ตใหม่)
        put  "/<id>"        data = event ใหม่ทั้งก้อน หรือ None (ถูกลบ)
        put  "/<id>/ack"    data = {by, ts}  (เช่น Dashboard กดรับทราบ)
        patch "/" หรือ "/<id>"  data = dict ของ field ที่เปลี่ยน
        """
        parts = [p for p in path.split("/") if p]
        if event_type == "put" and not parts:
            snapshot = data if isinstance(data, dict) else {}
            for eid, ev in snapshot.items():
                await self.on_event(eid, ev, received)
            for row in self.state.open_alerts():          # event ที่เราเคยส่งแต่หายไปจาก Firebase
                if row["event_id"] not in snapshot:
                    self.state.set_acked(row["event_id"], DELETED)
            return
        if event_type == "patch":
            for key, val in (data or {}).items():
                sub = parts + [p for p in key.split("/") if p]
                await self._apply(sub, val, received)
            return
        await self._apply(parts, data, received)

    async def _apply(self, parts: list[str], val, received: int):
        if len(parts) == 1:
            eid = parts[0]
            if val is None:
                if self.state.get(eid):
                    self.state.set_acked(eid, DELETED)
                return
            if isinstance(val, dict) and self.state.get(eid) is None and ("type" not in val or "ts" not in val):
                val = None    # patch บาง field ของ event ที่เราไม่รู้จัก ไม่ใช่ event ใหม่ (ข้าม)
            if isinstance(val, dict):
                await self.on_event(eid, val, received)
        elif len(parts) == 2 and parts[1] == "ack" and val:
            await self.mark_acked(parts[0], val)

    async def on_event(self, eid: str, ev, received: int):
        if not isinstance(ev, dict):
            return
        ack = ev.get("ack")
        if self.state.get(eid):                       # เคยส่งแล้ว: สนใจแค่ ack
            if ack:
                await self.mark_acked(eid, ack)
            return
        if ack:
            return                                    # มีคนรับทราบแล้ว ไม่ต้องส่ง
        ts = ev.get("ts")
        if not isinstance(ts, (int, float)) or ts < self.start_ms:
            return                                    # event เก่ากว่าตอนเริ่มโปรแกรม (T2)
        text = format_event(eid, ev, self.bed_id, MSG_CFG)
        self.state.add(eid, ev, received, text)
        log.info("new event %s %s (%s)", eid, ev.get("type"), ev.get("severity"))
        await self._send(eid, text, first=True)

    # ---------- ส่ง Telegram ----------
    async def _send(self, eid: str, text: str, first: bool) -> bool:
        kb = InlineKeyboardMarkup([[InlineKeyboardButton(ACK_BUTTON, callback_data=f"ack:{eid}")]])
        self.sending.add(eid)
        try:
            msg = await self.bot.send_message(self.chat_id, text, parse_mode="HTML", reply_markup=kb)
        except TelegramError as e:
            log.warning("send %s failed: %s (ลองใหม่ใน %ds)", eid, e, SEND_RETRY_S)
            self.state.tried(eid, now_ms())
            return False
        finally:
            self.sending.discard(eid)
        sent_ms = now_ms()                            # เวลาที่ Telegram API ตอบว่าส่งสำเร็จ
        self.state.sent(eid, msg.chat_id, msg.message_id, text, sent_ms)
        row = self.state.get(eid)
        if row["sends"] == 1:
            self._log_latency(row, sent_ms)
        if row["acked_by"] and row["acked_by"] != DELETED:   # มีคนรับทราบระหว่างที่กำลังส่ง
            await self._edit_acked(msg.chat_id, msg.message_id, text, row["acked_by"], None)
        return True

    async def _scheduler(self):
        """T4 ส่งซ้ำ critical ที่ยังไม่มี ack และส่งใหม่ข้อความแรกที่เคยพลาด (เช่นเน็ตหลุด)"""
        while True:
            await asyncio.sleep(SCHED_EVERY_S)
            try:
                for row in self.state.open_alerts():
                    # กำลังส่งอยู่ (เช่นเน็ตเพิ่งกลับ Telegram ตอบช้า) ยังนับ sends = 0 ถ้าไม่ข้ามจะส่งซ้ำ (เจอตอน F1 รอบ 2)
                    if row["event_id"] in self.sending:
                        continue
                    since = (now_ms() - (row["last_try_ms"] or 0)) / 1000
                    if row["sends"] == 0 and since >= SEND_RETRY_S:
                        await self._send(row["event_id"], row["text"], first=True)
                    elif (row["severity"] == "critical" and 1 <= row["sends"] <= REPEAT_MAX
                          and since >= REPEAT_S):
                        n = row["sends"]              # ส่งไปแล้ว n ข้อความ = ครั้งนี้คือส่งซ้ำครั้งที่ n
                        log.info("repeat %s %d/%d", row["event_id"], n, REPEAT_MAX)
                        await self._send(row["event_id"], repeat_prefix(n, REPEAT_MAX) + row["text"], first=False)
            except Exception:
                log.exception("scheduler")

    def _log_latency(self, row, sent_ms: int):
        new = not LATENCY_CSV.exists()
        with LATENCY_CSV.open("a", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            if new:
                w.writerow(LATENCY_FIELDS)
            w.writerow([row["event_id"], row["type"], row["severity"], row["event_ts"],
                        row["received_ms"], sent_ms, sent_ms - row["event_ts"]])

    # ---------- รับทราบ ----------
    async def mark_acked(self, eid: str, ack) -> None:
        """ใช้ทั้งปุ่มใน Telegram และ ack จาก Dashboard เช็กและตั้งค่าก่อน await จึงแก้ข้อความแค่ครั้งเดียว"""
        row = self.state.get(eid)
        if row is None or row["acked_by"]:
            return
        by = ack.get("by", "?") if isinstance(ack, dict) else str(ack)
        ts = ack.get("ts") if isinstance(ack, dict) else None
        self.state.set_acked(eid, str(by))
        log.info("acked %s by %s", eid, by)
        for m in self.state.messages(eid):
            await self._edit_acked(m["chat_id"], m["message_id"], m["text"], by, ts)

    async def _edit_acked(self, chat_id, message_id, text, by, ts):
        try:
            await self.bot.edit_message_text(text + acked_suffix(by, ts), chat_id=chat_id,
                                             message_id=message_id, parse_mode="HTML", reply_markup=None)
        except BadRequest as e:
            if "not modified" not in str(e).lower():
                log.warning("edit %s failed: %s", message_id, e)
        except TelegramError as e:
            log.warning("edit %s failed: %s", message_id, e)

    async def on_button(self, update, context):
        """ปุ่ม "รับทราบ" (callback_data = ack:<event_id>)"""
        q = update.callback_query
        if q.message is None or str(q.message.chat.id) != self.chat_id:
            await q.answer()                          # ไม่รับปุ่มจากแชทอื่น
            return
        eid = q.data.split(":", 1)[1]
        user = q.from_user
        by = user.username or user.full_name or str(user.id)
        try:
            ack, mine = await asyncio.to_thread(self.store.ack, eid, by, now_ms())
        except Exception as e:
            log.warning("ack %s failed: %s", eid, e)
            await q.answer("บันทึกไม่สำเร็จ ลองกดใหม่อีกครั้ง", show_alert=True)
            return
        if ack is None:
            await q.answer("ไม่พบเหตุการณ์นี้ใน Firebase", show_alert=True)
            return
        if self.state.get(eid) is None:               # ข้อความที่ notifier.db ไม่รู้จัก แก้เฉพาะข้อความนี้
            await self._edit_acked(q.message.chat.id, q.message.message_id,
                                   q.message.text_html or "", ack.get("by"), ack.get("ts"))
        await self.mark_acked(eid, ack)
        await q.answer("รับทราบแล้ว" if mine else f"{ack.get('by')} รับทราบไปก่อนแล้ว")


# ====================================================================== main

def run(find_chat: bool):
    load_env()
    token = need_env("TELEGRAM_BOT_TOKEN")["TELEGRAM_BOT_TOKEN"]
    builder = Application.builder().token(token).connect_timeout(10).read_timeout(10).write_timeout(10)

    if find_chat:
        async def show(update, context):
            c = update.effective_chat
            log.info("chat_id=%s type=%s title=%s", c.id, c.type, c.title or c.full_name)
        app = builder.build()
        app.add_handler(MessageHandler(filters.ALL, show))
        log.info("พิมพ์ /start ในกลุ่มที่เพิ่มบอทไว้ แล้วดู chat_id ที่นี่ (Ctrl+C เพื่อออก)")
        app.run_polling(allowed_updates=Update.ALL_TYPES)
        return

    env = need_env("TELEGRAM_CHAT_ID", "FIREBASE_DB_URL", "FIREBASE_SA_PATH")
    bed_id = os.environ.get("BED_ID", CONFIG["bed_id"])
    store = FirebaseStore(env["FIREBASE_DB_URL"], env["FIREBASE_SA_PATH"], bed_id)
    notifier = Notifier(store, LocalState(DB_PATH), env["TELEGRAM_CHAT_ID"], bed_id)

    async def post_init(app):
        await notifier.start(app.bot)

    async def post_shutdown(app):
        await notifier.stop()

    app = builder.post_init(post_init).post_shutdown(post_shutdown).build()
    app.add_handler(CallbackQueryHandler(notifier.on_button, pattern=r"^ack:"))
    # ไม่ทิ้ง update ที่ค้าง: ถ้ามีคนกดรับทราบตอน notifier ดับ จะได้ประมวลผลตอนกลับมา
    app.run_polling(allowed_updates=["callback_query"])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--find-chat", action="store_true", help="พิมพ์ chat_id ของข้อความที่บอทได้รับ")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args()
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)   # httpx log URL ที่มี token อยู่ด้วย ห้ามพิมพ์
    run(args.find_chat)


if __name__ == "__main__":
    main()
