"""แปลง event จาก Firebase (beds/<bed>/events/<id>) เป็นข้อความ Telegram (HTML)

ฟังก์ชันในไฟล์นี้ไม่ต่อเน็ตและไม่มี state ทดสอบแยกได้ง่าย
detail ใช้โครงที่ Gateway จริงเขียน (gateway/rules.py, gateway/main.py):
  choke {conf}, pressure {points:[...], action}, pull_cord {node}, node_offline {node},
  fever {body_c}, sensor_fault {source, sensors:[...]}, motor_fault {action, cause}
field ที่ไม่รู้จัก (เช่นจาก firebase_seed.py ที่ใช้โครงเก่า) แสดงเป็น "key: value" ไม่ crash
"""
from __future__ import annotations

import html
from datetime import datetime

# ---------------------------------------------------------------- ข้อความที่แก้ได้

POINT_TH = {
    "shoulder_l": "ไหล่ซ้าย", "shoulder_r": "ไหล่ขวา",
    "hip_l": "สะโพกซ้าย", "hip_r": "สะโพกขวา",
    "heel_l": "ส้นเท้าซ้าย", "heel_r": "ส้นเท้าขวา",
}

TITLE = {  # (อีโมจิ, หัวข้อ)
    "choke":        ("🚨", "ตรวจพบเสียงสำลัก"),
    "pull_cord":    ("🚨", "ผู้ป่วยดึงสายขอความช่วยเหลือ"),
    "motor_fault":  ("🚨", "มอเตอร์พนักพิงขัดข้อง"),
    "pressure":     ("⚠️", "แรงกดทับนานเกินกำหนด"),
    "fever":        ("⚠️", "อุณหภูมิร่างกายสูง"),
    "node_offline": ("⚠️", "Node ขาดการติดต่อ"),
    "sensor_fault": ("⚠️", "เซนเซอร์ผิดปกติ"),
}

ACTION_TH = {"up": "ยกพนักพิงขึ้น", "down": "ลดพนักพิงลง", "reset": "รีเซ็ตมอเตอร์"}
PRESSURE_ACTION_TH = {"raise": "ระบบยกพนักพิงอัตโนมัติ", "notify": "แจ้งเตือนอย่างเดียว (ต้องพลิกตัวผู้ป่วย)"}
SEVERITY_TH = {"critical": "วิกฤต", "warn": "เตือน"}


def _e(v) -> str:
    """escape ทุกค่าที่มาจาก Firebase ก่อนใส่ใน HTML ของ Telegram"""
    return html.escape(str(v), quote=False)


def fmt_time(ms) -> str:
    """เวลาท้องถิ่นของเครื่อง (บน Pi = เวลาไทย) วันนี้แสดงแค่เวลา วันอื่นมี dd/mm"""
    try:
        t = datetime.fromtimestamp(int(ms) / 1000)
    except (TypeError, ValueError, OverflowError, OSError):
        return "?"
    return t.strftime("%H:%M:%S") if t.date() == datetime.now().date() else t.strftime("%d/%m %H:%M:%S")


def _cause_th(cause) -> str:
    """cause ของ motor_fault คือเหตุที่สั่งมอเตอร์ เช่น choke, pressure, dashboard:<by>"""
    c = str(cause)
    if c == "choke":
        return "ยกอัตโนมัติจากเสียงสำลัก"
    if c == "pressure":
        return "ยกอัตโนมัติจากแรงกดทับ"
    if c.startswith("dashboard:"):
        return f"สั่งจาก Dashboard โดย {c.split(':', 1)[1]}"
    return c


def _detail_lines(etype: str, d: dict, cfg: dict) -> list[str]:
    """บรรทัดรายละเอียดตาม type ตัด field ที่ใช้แล้วออกจาก d (ที่เหลือแสดงแบบ key: value)"""
    out = []
    if etype == "choke" and "conf" in d:
        conf = d.pop("conf")
        try:
            out.append(f"ความมั่นใจของโมเดล: {float(conf) * 100:.0f}%")
        except (TypeError, ValueError):
            out.append(f"ความมั่นใจของโมเดล: {_e(conf)}")
        out.append("ระบบสั่งยกพนักพิงอัตโนมัติ")
    elif etype == "pressure":
        if isinstance(d.get("points"), list):
            pts = d.pop("points")
            out.append("จุด: " + ", ".join(_e(POINT_TH.get(p, p)) for p in pts))
        out.append(f"กดทับต่อเนื่องเกิน {cfg['dwell_limit_min']} นาที")
        if "action" in d:
            a = d.pop("action")
            out.append(_e(PRESSURE_ACTION_TH.get(a, f"action: {a}")))
    elif etype == "pull_cord" and "node" in d:
        out.append(f"จาก: {_e(d.pop('node'))}")
    elif etype == "node_offline" and "node" in d:
        out.append(f"Node: {_e(d.pop('node'))} (ไม่ได้ยินเกิน {cfg['offline_s']} วินาที)")
    elif etype == "fever" and "body_c" in d:
        out.append(f"อุณหภูมิ: {_e(d.pop('body_c'))} °C (เกณฑ์ {cfg['fever_c']} °C)")
    elif etype == "sensor_fault":
        if "source" in d:
            out.append(f"ที่: {_e(d.pop('source'))}")
        if isinstance(d.get("sensors"), list):
            out.append("เซนเซอร์: " + ", ".join(_e(s) for s in d.pop("sensors")))
    elif etype == "motor_fault":
        if "action" in d:
            a = d.pop("action")
            out.append(f"คำสั่ง: {_e(ACTION_TH.get(a, a))}")
        if "cause" in d:
            out.append(f"ที่มา: {_e(_cause_th(d.pop('cause')))}")
        out.append("มอเตอร์หยุดและอยู่ในสถานะ fault ต้องตรวจเตียงแล้วรีเซ็ต")
    return out


def format_event(event_id: str, ev: dict, bed_id: str, cfg: dict) -> str:
    """ข้อความแจ้งเตือนหลัก (HTML) cfg ต้องมี dwell_limit_min, offline_s, fever_c"""
    etype = str(ev.get("type", "?"))
    sev = str(ev.get("severity", "?"))
    icon, title = TITLE.get(etype, ("ℹ️", f"เหตุการณ์ {etype}"))
    lines = [f"{icon} <b>{_e(title)}</b>"]

    raw = ev.get("detail")
    if isinstance(raw, dict):
        d = dict(raw)
        lines += _detail_lines(etype, d, cfg)
        lines += [f"{_e(k)}: {_e(v)}" for k, v in d.items()]   # field ที่ไม่รู้จัก
    elif raw is not None:
        lines.append(f"detail: {_e(raw)}")

    lines.append(f"\nระดับ: {_e(SEVERITY_TH.get(sev, sev))} · เตียง {_e(bed_id)} · {fmt_time(ev.get('ts'))}")
    return "\n".join(lines)


def repeat_prefix(n: int, total: int) -> str:
    return f"🔁 <b>แจ้งซ้ำครั้งที่ {n}/{total}</b> ยังไม่มีใครรับทราบ\n\n"


def acked_suffix(by, ts_ms=None) -> str:
    when = f" เวลา {fmt_time(ts_ms)}" if ts_ms else ""
    return f"\n\n✅ รับทราบโดย {_e(by)}{when}"
