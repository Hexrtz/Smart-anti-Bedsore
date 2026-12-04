#!/usr/bin/env python3
"""คำนวณตัวเลขสำหรับรายงาน (Quantitative Metrics) จากข้อมูลจริง

รันบน Pi (ต้องใช้ service account ที่ /etc/smartbed/sa.json):
  cd ~/Smart-anti-Bedsore && source .venv/bin/activate
  python tools/metrics.py --since "2026-12-04 19:13"                  # ถึงตอนนี้
  python tools/metrics.py --since "2026-12-04 19:13" --until "2026-12-05 19:13"

ได้ตาราง Markdown 4 ส่วน วางลงรายงาน / docs/test-plan.md ได้เลย
  1) Uptime ของ gateway / node1 / node2
     ดูจาก beds/<bed>/history: gateway เขียน env ทุก env_every_s, node ส่ง hb ทุก hb_every_s
     ช่องว่างระหว่างแถวที่นานเกิน --gap (ค่าเริ่ม network.offline_s = 30 s) นับเป็นเวลาที่ล่ม
     uptime = 1 - เวลาที่ล่ม / ช่วงเวลาที่วัด
  2) Delivery จริงของ node (ACK/retry) จากตัวนับใน hb: sent, acked, dropped
     ตัวนับรีเซ็ตเมื่อ node รีบูต จึงรวมทีละช่วง delivery = acked / sent
  3) RSSI ของ Wi-Fi ที่ node (จาก hb)
  4) Latency แจ้งเตือน Telegram จาก notifier/latency.csv (event ts -> Telegram ส่งสำเร็จ)
"""
import argparse
import csv
import os
import statistics
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "gateway"))
from settings import BED_ID, CONFIG, FIREBASE_DB_URL, FIREBASE_SA_PATH  # noqa: E402

RATES = CONFIG["rates"]
LATENCY_CSV = ROOT / "notifier" / "latency.csv"
# แถวใน history ที่บอกว่า "ยังมีชีวิตอยู่" ของแต่ละแหล่ง
ALIVE_TYPES = {"gateway": {"env"}, "node1": {"hb", "fsr"}, "node2": {"hb", "temp", "audio"}}


def parse_time(s: str) -> int:
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").timestamp() * 1000)


def fmt_ms(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000).strftime("%d/%m %H:%M:%S")


def fmt_dur(s: float) -> str:
    s = int(round(s))
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    return f"{h}h {m:02d}m {sec:02d}s" if h else f"{m}m {sec:02d}s"


def stats(values):
    """(n, mean, min, max) หรือ None ถ้าไม่มีค่า"""
    if not values:
        return None
    return len(values), statistics.mean(values), min(values), max(values)


# ---------------------------------------------------------------- ดึงข้อมูล

def fetch_history(db, since: int, until: int) -> list[dict]:
    rows = []
    day = datetime.fromtimestamp(since / 1000).date()
    last = datetime.fromtimestamp(until / 1000).date()
    while day <= last:
        ref = db.reference(f"beds/{BED_ID}/history/{day:%Y-%m-%d}")
        try:   # ต้องมี ".indexOn": ["ts"] ใน Rules (database.rules.json) ถึงจะกรองฝั่ง server ได้
            data = ref.order_by_child("ts").start_at(since).end_at(until).get() or {}
        except Exception:  # noqa: BLE001  ยังไม่ได้ deploy rules: โหลดทั้งวันแล้วกรองเอง
            data = ref.get() or {}
        rows += [r for r in data.values()
                 if isinstance(r, dict) and isinstance(r.get("ts"), (int, float)) and since <= r["ts"] <= until]
        day += timedelta(days=1)
    rows.sort(key=lambda r: r["ts"])
    return rows


# ---------------------------------------------------------------- คำนวณ

def uptime(rows, source: str, since: int, until: int, gap_s: float):
    ts = [r["ts"] for r in rows if r.get("node") == source and r.get("type") in ALIVE_TYPES[source]]
    window = (until - since) / 1000
    if not ts:
        return {"rows": 0, "uptime": 0.0, "down_s": window, "outages": [(since, until)]}
    points = [since] + ts + [until]
    down, outages = 0.0, []
    for a, b in zip(points, points[1:]):
        gap = (b - a) / 1000
        if gap > gap_s:
            down += gap
            outages.append((a, b))
    return {"rows": len(ts), "uptime": 1 - down / window, "down_s": down, "outages": outages}


def delivery(rows, node: str):
    """รวมตัวนับ sent/acked/dropped จาก hb โดยจัดการตอน node รีบูต (ตัวนับลดลง = เริ่มช่วงใหม่)"""
    hbs = [r["data"] for r in rows if r.get("node") == node and r.get("type") == "hb"
           and isinstance(r.get("data"), dict) and "sent" in r["data"]]
    if len(hbs) < 2:
        return None
    total = {"sent": 0, "acked": 0, "dropped": 0}
    first = prev = hbs[0]
    resets = 0
    for cur in hbs[1:]:
        if cur["sent"] < prev["sent"]:          # รีบูต: ปิดช่วงเก่า เริ่มช่วงใหม่จากศูนย์
            for k in total:
                total[k] += prev.get(k, 0) - first.get(k, 0)
            first = {k: 0 for k in total}
            resets += 1
        prev = cur
    for k in total:
        total[k] += prev.get(k, 0) - first.get(k, 0)
    # rssi = 0 คือ hb ที่สร้างตอน Wi-Fi หลุด (ESP32 คืน 0) แล้วค้างในคิวส่งทีหลัง ไม่ใช่สัญญาณจริง
    rssi = [d["rssi"] for d in hbs if isinstance(d.get("rssi"), (int, float)) and d["rssi"] < 0]
    return {**total, "resets": resets, "hb": len(hbs), "rssi": stats(rssi)}


def latencies(since: int, until: int):
    if not LATENCY_CSV.exists():
        return {}
    out: dict[str, list[float]] = {}
    with LATENCY_CSV.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            try:
                ts, lat = int(r["event_ts"]), int(r["latency_ms"])
            except (KeyError, ValueError):
                continue
            if since <= ts <= until:
                out.setdefault(r["type"], []).append(lat / 1000)
    return out


# ---------------------------------------------------------------- แสดงผล

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--since", required=True, help='เวลาเริ่ม "YYYY-MM-DD HH:MM" (เวลาไทย)')
    ap.add_argument("--until", help="เวลาจบ (ค่าเริ่ม = ตอนนี้)")
    ap.add_argument("--gap", type=float, default=CONFIG["network"]["offline_s"],
                    help="ช่องว่างนานกว่านี้ (วินาที) นับว่าล่ม")
    args = ap.parse_args()

    since = parse_time(args.since)
    until = parse_time(args.until) if args.until else int(time.time() * 1000)
    if until <= since:
        sys.exit("--until ต้องหลัง --since")

    import firebase_admin
    from firebase_admin import credentials, db
    firebase_admin.initialize_app(credentials.Certificate(FIREBASE_SA_PATH), {"databaseURL": FIREBASE_DB_URL})

    t0 = time.time()
    rows = fetch_history(db, since, until)
    window = (until - since) / 1000
    print(f"# Metrics: {fmt_ms(since)} ถึง {fmt_ms(until)} ({fmt_dur(window)})\n")
    print(f"ข้อมูล {len(rows):,} แถวจาก history/ (ดึงใน {time.time() - t0:.1f} s), "
          f"ล่ม = ไม่มีข้อมูลนานกว่า {args.gap:.0f} s\n")

    print("## 1. Uptime\n")
    print("| แหล่ง | แถวที่ใช้ | uptime | เวลาที่ล่ม | ครั้งที่ล่ม | นานสุด |")
    print("| --- | --- | --- | --- | --- | --- |")
    all_outages = []
    for src in ALIVE_TYPES:
        u = uptime(rows, src, since, until, args.gap)
        longest = max(((b - a) / 1000 for a, b in u["outages"]), default=0)
        print(f"| {src} | {u['rows']:,} | {u['uptime'] * 100:.2f}% | {fmt_dur(u['down_s'])} | "
              f"{len(u['outages'])} | {fmt_dur(longest)} |")
        all_outages += [(src, a, b) for a, b in u["outages"]]
    if all_outages:
        print("\nช่วงที่ล่ม (ใช้อธิบายในรายงาน):\n")
        for src, a, b in sorted(all_outages, key=lambda x: x[1])[:20]:
            print(f"- {src}: {fmt_ms(a)} ถึง {fmt_ms(b)} ({fmt_dur((b - a) / 1000)})")

    print("\n## 2. Delivery จริงของ node (ACK/retry จากตัวนับใน hb)\n")
    print("| node | sent | acked | dropped | delivery | รีบูต | hb ที่ใช้ |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    rssi_rows = []
    for node in ("node1", "node2"):
        d = delivery(rows, node)
        if not d:
            print(f"| {node} | - | - | - | ไม่มี hb พอ | - | - |")
            continue
        pct = f"{d['acked'] / d['sent'] * 100:.2f}%" if d["sent"] else "-"
        print(f"| {node} | {d['sent']:,} | {d['acked']:,} | {d['dropped']:,} | {pct} | {d['resets']} | {d['hb']:,} |")
        if d["rssi"]:
            rssi_rows.append((node, d["rssi"]))
    print("\nหมายเหตุ: dropped รวมข้อความที่ทิ้งตอนคิวเต็ม (20) ระหว่างที่ Gateway ปิดหรือ Wi-Fi หลุดด้วย "
          "ถ้าจะวัดเฉพาะคุณภาพลิงก์ ให้เลือกช่วงที่ Gateway เปิดตลอด")

    print("\n## 3. Wi-Fi RSSI ที่ node (dBm)\n")
    print("| node | n | mean | min | max |")
    print("| --- | --- | --- | --- | --- |")
    for node, (n, mean, lo, hi) in rssi_rows:
        print(f"| {node} | {n:,} | {mean:.1f} | {lo} | {hi} |")

    print("\n## 4. Latency แจ้งเตือน: event -> Telegram ส่งสำเร็จ (วินาที)\n")
    lat = latencies(since, until)
    if not lat:
        print(f"(ไม่มีข้อมูลใน {LATENCY_CSV.relative_to(ROOT)} ช่วงนี้)")
    else:
        print("| type | n | mean | min | max |")
        print("| --- | --- | --- | --- | --- |")
        for t, v in sorted(lat.items()):
            n, mean, lo, hi = stats(v)
            print(f"| {t} | {n} | {mean:.2f} | {lo:.2f} | {hi:.2f} |")
        print("\nหมายเหตุ: event_ts คือเวลาที่ Gateway สร้าง event ยังไม่รวมเวลาตั้งแต่ Node ตรวจพบจนถึง Gateway")


if __name__ == "__main__":
    main()
