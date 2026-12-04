#!/usr/bin/env python3
"""ยิง event ทดสอบเข้า Firebase ด้วยโครงเดียวกับ Gateway จริง (gateway/cloud.py event()) ใช้ทดสอบ notifier

  python notifier/fire_event.py choke                 # critical (จะถูกส่งซ้ำทุก 2 นาทีจนกว่าจะรับทราบ)
  python notifier/fire_event.py pressure              # warn ส่งครั้งเดียว
  python notifier/fire_event.py all                   # ครบ 7 ชนิด ห่างกัน 1 วินาที
  python notifier/fire_event.py unknown               # detail มี field แปลก ๆ ต้องไม่ crash
  python notifier/fire_event.py --ack <event_id>      # จำลอง Dashboard กดรับทราบ

อ่าน FIREBASE_DB_URL, FIREBASE_SA_PATH, BED_ID จาก .env ที่ root (ไม่พิมพ์ค่าออกมา)
อย่ารันตอน Gateway จริงทำงานกับเตียงจริง: event ทดสอบจะไปปนใน events/ และเด้งเข้ากลุ่ม Telegram
"""
from __future__ import annotations

import argparse
import os
import sys
import time

from notifier import CONFIG, load_env, need_env

# detail ตาม gateway/rules.py และ gateway/main.py
SAMPLES = {
    "choke":        ("critical", {"conf": 0.91}),
    "pull_cord":    ("critical", {"node": "node1"}),
    "motor_fault":  ("critical", {"action": "up", "cause": "choke"}),
    "pressure":     ("warn", {"points": ["hip_l", "heel_r"], "action": "raise"}),
    "fever":        ("warn", {"body_c": 38.2}),
    "node_offline": ("warn", {"node": "node2"}),
    "sensor_fault": ("warn", {"source": "node2", "sensors": ["mlx90614"]}),
    "unknown":      ("warn", {"foo": 1, "bar": [1, 2], "nested": {"a": "<b>"}}),
}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("type", nargs="?", choices=[*SAMPLES, "all"])
    ap.add_argument("--ack", metavar="EVENT_ID", help="เขียน ack แบบที่ Dashboard จะเขียน")
    ap.add_argument("--by", default="dashboard-test", help="ชื่อผู้รับทราบตอนใช้ --ack")
    args = ap.parse_args()
    if not args.type and not args.ack:
        ap.error("ระบุ type หรือ --ack")

    load_env()
    env = need_env("FIREBASE_DB_URL", "FIREBASE_SA_PATH")
    import firebase_admin
    from firebase_admin import credentials, db
    firebase_admin.initialize_app(credentials.Certificate(env["FIREBASE_SA_PATH"]),
                                  {"databaseURL": env["FIREBASE_DB_URL"]})
    events = db.reference(f"beds/{os.environ.get('BED_ID', CONFIG['bed_id'])}/events")

    if args.ack:
        if events.child(args.ack).get() is None:
            sys.exit(f"ไม่พบ event {args.ack}")
        events.child(args.ack).child("ack").set({"by": args.by, "ts": int(time.time() * 1000)})
        print(f"ack {args.ack} by {args.by}")
        return

    names = [n for n in SAMPLES if n != "unknown"] if args.type == "all" else [args.type]
    for i, name in enumerate(names):
        if i:
            time.sleep(1)
        severity, detail = SAMPLES[name]
        ref = events.push({"type": name, "severity": severity, "ts": int(time.time() * 1000), "detail": detail})
        print(f"{name:13s} {severity:8s} id={ref.key}")


if __name__ == "__main__":
    main()
