# notifier/

**เจ้าของ:** Nantapong Srihattaphadungkit
**งานทั้งหมด:** https://claude.ai/artifact/97auhoAfpfSnvjgzeFN7gk

Telegram Bot รันบน Pi เป็น process แยกจาก Gateway (systemd: `smartbed-notifier`) ฟัง `beds/bed01/events/` ใน Firebase แล้วแจ้งเตือนเข้ากลุ่ม

| ไฟล์ | หน้าที่ |
| --- | --- |
| `notifier.py` | โปรแกรมหลัก: ฟัง events, ส่ง Telegram, ปุ่มรับทราบ, ส่งซ้ำ, latency log |
| `messages.py` | แปลง event เป็นข้อความภาษาไทย (แก้ข้อความที่นี่) |
| `fire_event.py` | ยิง event ทดสอบ (โครงเดียวกับ Gateway จริง) และจำลอง Dashboard ack |
| `smartbed-notifier.service` | systemd unit |
| `notifier.db`, `latency.csv` | สร้างตอนรัน อยู่ใน `.gitignore` |

## การทำงาน

- **T2 แจ้ง event ใหม่:** ส่งข้อความพร้อมปุ่ม "รับทราบ" ตอนเริ่มจะไม่ส่ง event เก่า (มี `ack` แล้ว หรือ `ts` เก่ากว่าตอนเริ่มโปรแกรม)
- **T3 รับทราบ:** กดปุ่มแล้วเขียน `events/<id>/ack = {by: username Telegram, ts}` ด้วย transaction ถ้ามี ack อยู่แล้วจะไม่เขียนทับ (Admin SDK ข้าม Rules จึงกันในโค้ด) แล้วแก้ข้อความเป็น "✅ รับทราบโดย ..." และเอาปุ่มออก ถ้า ack มาจาก Dashboard ก็แก้ข้อความ Telegram เหมือนกัน (จำ `event_id → message_id` ใน `notifier.db` ไม่ได้เขียนลง Firebase)
- **T4 ส่งซ้ำ:** critical ที่ยังไม่มี ack ส่งซ้ำทุก `notify.repeat_critical_s` (120 s) สูงสุด `notify.repeat_critical_max` (5) ครั้ง ค่าทั้งสองอ่านจาก `shared/config.yaml` ส่วน warn ส่งครั้งเดียว
- **T5 latency:** `latency.csv` = `event_id, type, severity, event_ts, notifier_received_ms, telegram_sent_ms, latency_ms` (`latency_ms = telegram_sent_ms − event_ts` โดย `telegram_sent_ms` คือเวลาที่ Telegram API ตอบว่าส่งสำเร็จ) บันทึกเฉพาะข้อความแรกของแต่ละ event

## ตั้งค่า (ครั้งแรก)

1. สร้างบอทกับ @BotFather (`/newbot`) จะได้ token
2. สร้างกลุ่ม แล้วเพิ่มบอทเข้ากลุ่ม
3. ใส่ใน `.env` ที่ root ของ repo (ชื่อตัวแปรอยู่ใน `.env.example`): `TELEGRAM_BOT_TOKEN=...` แล้วหา chat id:
   ```bash
   python notifier/notifier.py --find-chat
   ```
   พิมพ์ `/start` ในกลุ่ม log จะขึ้น `chat_id=-100...` นำไปใส่ `TELEGRAM_CHAT_ID=` แล้ว Ctrl+C
4. `.env` ต้องมี `FIREBASE_DB_URL`, `FIREBASE_SA_PATH` ด้วย (ใช้ค่าเดียวกับ Gateway)

## ติดตั้งบน Pi

```bash
cd ~/Smart-anti-Bedsore && source .venv/bin/activate
pip install --index-url https://pypi.org/simple -r notifier/requirements.txt
python notifier/notifier.py          # ลองรันมือก่อน เห็น "listening beds/bed01/events" = พร้อม
sudo cp notifier/smartbed-notifier.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now smartbed-notifier
journalctl -u smartbed-notifier -f
```

## ทดสอบบนเครื่องตัวเอง (ไม่ต้องมี Pi)

ใช้ `.env` ที่มีค่า Firebase และ Telegram แล้วเปิด 2 terminal

```bash
python notifier/notifier.py                          # terminal 1
python notifier/fire_event.py choke                  # terminal 2: critical, จะส่งซ้ำทุก 2 นาที
python notifier/fire_event.py all                    # ครบ 7 ชนิด
python notifier/fire_event.py --ack=<event_id>       # จำลอง Dashboard รับทราบ
```

`tools/firebase_seed.py --event ...` ก็ใช้ได้ แต่ seed ใช้ detail โครงเก่า (เช่น pressure `{node, point, dwell_min}`) ข้อความจะแสดง field พวกนั้นเป็น `key: value`

**ข้อควรระวัง:** อย่ายิง event ทดสอบตอน Gateway จริงทำงานกับคนไข้ และอย่ารัน notifier 2 ที่พร้อมกันด้วย token เดียว (Telegram ให้ polling ได้ที่เดียว จะขึ้น `Conflict`)
