# ผล Failure Test วันที่ 4 ธ.ค. 2026 (ของจริง: Pi + Node1 + Node2 + iPhone Hotspot)

ที่มา: `journalctl` ของ smartbed-gateway / smartbed-notifier / NetworkManager บน Pi, `notifier/latency.csv`, `beds/bed01/history` และ `events` ใน Firebase
Sirapop ใช้เติมตารางส่วน 3 ใน `docs/test-plan.md` ได้เลย

## สรุป

| # | กรณี | ผล | บั๊กที่เจอและแก้แล้ว |
| --- | --- | --- | --- |
| F1 | ปิด Hotspot ~1 นาที | ผ่าน (รอบ 2) | notifier หยุดฟัง Firebase เงียบๆ; แจ้งซ้ำ 2 ข้อความ |
| F2 | ตัดอินเทอร์เน็ต 70 s (Wi-Fi ยังอยู่) | ผ่าน | - |
| F3 | ถอด MLX90614 | ผ่าน | - |
| F4 | ดึงปลั๊ก Pi | ผ่านบางส่วน | SQLite outbox ใช้ข้าม thread; Pi ต่อ iPhone Hotspot ไม่ได้เมื่อใช้อะแดปเตอร์ (ยังไม่รู้สาเหตุ) |
| F5 | มอเตอร์ไม่ถึง limit (แกนหลวม) | ผ่าน | - (ปัญหากลไก ต้องแก้ข้อต่อแกน) |

## F1 Wi-Fi หลุด (ปิด Hotspot)

รอบ 1 (19:59)
- Pi หลุด 19:59:06, Gateway แจ้ง `node_offline` node1/node2 19:59:38 (+32 s ตามเกณฑ์ 30 s)
- Pi ต่อกลับเอง 20:00:55, node2 online 20:00:55, node1 online 20:01:07, outbox ส่งค้าง 47 ข้อความ 1.5 s หลังเน็ตกลับ
- **ไม่ผ่าน:** `node_offline` ไม่ถึง Telegram เพราะ Firebase listener ของ notifier พยายามต่อใหม่ตอน DNS ยังล้ม แล้ว thread ตาย (20:00:48) notifier ยังรันแต่ไม่ได้ event อีกเลย
- แก้: `Notifier._watch_listener` เช็กทุก 5 s ถ้า listener ตายให้เปิดใหม่

รอบ 2 (20:08)
- Pi หลุด 20:08:48, `node_offline` 20:09:19 (+31 s), Pi กลับ 20:10:07, node2 20:10:07, node1 20:10:48, outbox ส่งค้าง 39 ข้อความ
- Telegram ได้ `node_offline` ทั้งสองตัว 20:10:52–53 (หลังเน็ตกลับ ~45 s เพราะ listener ของ firebase-admin รอรอบต่อใหม่)
- **เจอบั๊กใหม่:** node1 ถูกส่ง 2 ข้อความ (worker กับ scheduler ส่งซ้อนตอน Telegram ตอบช้า) แก้ด้วย `Notifier.sending`

## F2 ตัดอินเทอร์เน็ต

- วิธี: nftables บน Pi ทิ้งแพ็กเก็ตที่ออกนอกวง 172.20.10.0/28 นาน 70 s (iPhone ปิด Cellular แล้ว Hotspot ปิดด้วย, ลบ default route แล้ว NetworkManager ใส่คืนเองใน ~40 s จึงใช้ไม่ได้)
- ตัด 20:22:34, คืน 20:23:44
- ไอใส่ Node2 ระหว่างตัด: choke conf 0.79 20:22:47 → Gateway สร้าง event และสั่งยกเตียงทันทีโดยไม่ต้องพึ่ง Cloud (ถูกปฏิเสธเพราะมอเตอร์อยู่ใน fault ซึ่งถูกต้อง)
- outbox สะสมสูงสุด 73 ข้อความ ส่งหมดเมื่อเน็ตกลับ 20:23:46, history ช่วงตัดครบ (77 แถว)
- Telegram ได้ choke 20:23:49.9 = **4 s หลังเน็ตกลับ** (latency.csv บันทึก 62 s เพราะนับจากเวลาเกิด event)

## F3 ถอดเซนเซอร์ (MLX90614)

- ถอด 19:53:15, Node2 ขึ้น FAULT 19:53:25, Gateway สร้าง `sensor_fault` 19:53:35, Telegram +2.05 s
- `body_c` ส่งเป็น `null` ไม่ใช่ค่าขยะ, เสียบกลับแล้วหายเอง 19:54:00

## F4 ไฟดับ (ดึงปลั๊ก Pi)

- **ไม่ผ่าน (ครั้งที่ 1, อะแดปเตอร์ไฟปกติ):** Pi บูตได้ (ไฟ ACT กะพริบ) แต่ไม่ต่อ iPhone Hotspot เลยนาน > 30 นาที ทั้งที่ ESP32 ทั้งสองต่อได้ ปิด-เปิด Hotspot แล้วก็ไม่ช่วย (บ่ายวันเดียวกันเคยเกิดแบบเดียวกัน) journal เป็น volatile จึงไม่มี log ของรอบนั้น
- ครั้งที่ 2 (จ่ายไฟจาก Mac ผ่าน USB-C): ต่อ Wi-Fi ได้ทันที ตั้งแต่ kernel เริ่มถึงข้อมูลไหลใช้ ~25 s
  - NetworkManager ต่อ "iPhone" เอง, gateway + notifier ขึ้นเองด้วย systemd
  - outbox รอดไฟดับ: "5 item(s) left from last run, will resend"
  - Gateway ลดเตียงลงราบเองตอนเริ่ม (reached flat 2.89 s), node1/node2 online ภายใน 2 s หลัง Gateway เริ่ม
- **เจอบั๊ก:** `sqlite3.InterfaceError` ใน outbox ตอนบูต (thread มอเตอร์เรียก `outbox.put` พร้อม event loop) ข้อความนั้นหาย แก้ด้วย lock ใน `gateway/store_forward.py` (stress test: เดิม error 1243 ครั้ง, ใหม่ 0)
- `vcgencmd get_throttled` = `0x50005` (กำลัง under-voltage ตอนใช้ไฟจาก Mac)
- มาตรการ: เปิด USB-C gadget ไว้ ssh ผ่านสายได้เมื่อ Wi-Fi ใช้ไม่ได้, เปิด persistent journal เพื่อเก็บ log ครั้งต่อไป, วัน demo ควรใช้เราเตอร์พกพาแทน iPhone Hotspot

## F5 limit switch / มอเตอร์ไม่ถึงตำแหน่ง

- แกนมอเตอร์หลวม ยกไม่ถึง limit บน → timeout 5 s → state `fault` + event `motor_fault` (19:30, 19:32, 19:34, 19:38)
- ระหว่าง fault คำสั่งยกถูกปฏิเสธ (`backrest up refused: fault`) ต้อง `reset` ก่อน
