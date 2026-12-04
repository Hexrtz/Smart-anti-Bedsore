# ผล Failure Test วันที่ 4 ธ.ค. 2026 (ของจริง: Pi + Node1 + Node2 + iPhone Hotspot)

ที่มา: `journalctl` ของ smartbed-gateway / smartbed-notifier / NetworkManager บน Pi, `notifier/latency.csv`, `beds/bed01/history` และ `events` ใน Firebase
Sirapop ใช้เติมตารางส่วน 3 ใน `docs/test-plan.md` ได้เลย

## สรุป

| # | กรณี | ผล | บั๊กที่เจอและแก้แล้ว |
| --- | --- | --- | --- |
| F1 | ปิด Hotspot ~1 นาที | ผ่าน (รอบ 2) | notifier หยุดฟัง Firebase เงียบๆ; แจ้งซ้ำ 2 ข้อความ |
| F2 | ตัดอินเทอร์เน็ต 70 s (Wi-Fi ยังอยู่) | ผ่าน | - |
| F3 | ถอด MLX90614 | ผ่าน | - |
| F4 | ดึงปลั๊ก Pi | ผ่านเมื่อไฟพอ | SQLite outbox ใช้ข้าม thread; อะแดปเตอร์ไฟจ่ายไม่พอ ทำให้ Pi บูตวน, Wi-Fi ไม่ขึ้น, ไฟล์ระบบค้าง (ต้องเปลี่ยนอะแดปเตอร์) |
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
- มาตรการ: เปิด USB-C gadget ไว้ ssh ผ่านสายได้เมื่อ Wi-Fi ใช้ไม่ได้, เปิด persistent journal เพื่อเก็บ log ครั้งต่อไป

### F4 วินิจฉัยต่อ (21:15–22:45): ต้นเหตุคือแหล่งจ่ายไฟ

| เวลา | ทำอะไร | ผล |
| --- | --- | --- |
| ~21:16 | สลับกลับไปใช้อะแดปเตอร์เดิม | Pi ไม่ขึ้นบน Wi-Fi (ping ไม่ตอบ > 5 นาที) |
| ~21:55 | ถอดไฟ MQ-135 และ DHT22 (ฮีตเตอร์ MQ-135 ~150 mA) แล้วบูตด้วยอะแดปเตอร์ | ไฟแดง (PWR) ติดตลอด แต่ยังไม่ขึ้น Wi-Fi จึงไม่ใช่เซนเซอร์ดึงไฟ |
| ~22:05 | สายอีกเส้นเสียบตรง Mac | ไฟแดงดับเป็นช่วง (แรงดัน < ~4.63 V), ไฟเขียวไม่กะพริบ = บูตไม่ขึ้น |
| ~22:20 | อ่านการ์ดบน Mac (`debugfs -c`, `e2fsck -n`) | `/var/log/journal` ว่าง และ ext4 ยังมี journal ค้างจาก 21:15 แปลว่าตั้งแต่นั้นไม่มีรอบไหน mount rootfs ได้เลย; error อยู่ที่ไฟล์ที่ `git pull` เขียนค้าง (`.git/objects`, `docs/evidence`) |
| ~22:22 | `e2fsck -f -y` บน Mac | เล่น journal แล้วเหลือแค่ free blocks/inodes count ผิด แก้แล้ว ไม่มีไฟล์เสีย |
| 22:24 | บูตด้วยสาย USB-C เส้นเดิมจาก Mac | ขึ้นปกติ, `git fsck` ผ่าน, `.env`/`sa.json`/`outbox.db` ครบ |
| ~22:30 | สลับไปอะแดปเตอร์อีกครั้ง | Pi ไม่ขึ้น |
| 22:40 | กลับมาใช้ไฟจาก Mac แล้วดู persistent journal | ระหว่างใช้อะแดปเตอร์มี **2 boot ติดกัน** (`journalctl --list-boots` -2, -1) แต่ละรอบ log จบที่ ~11 s หลังเปิดเครื่อง ไม่มีข้อความปิดเครื่อง = ไฟตกจน Pi รีเซ็ตแล้วบูตวน (brownout) |

- แม้ใช้ไฟจาก Mac ก็ยังมี `hwmon: Undervoltage detected!` และ `get_throttled = 0x50005`
- ข้อจำกัดของหลักฐาน: journald เขียนลงการ์ดทุก 5 นาที (ค่าเริ่ม) จุดที่ log จบจึงอาจเร็วกว่าเวลาไฟดับจริง แต่ไม่มีรอบไหนบูตถึงขั้นต่อ Wi-Fi
- สรุป: อาการ "ต่อ Wi-Fi ไม่ได้หลังไฟดับ", "บูตไม่ขึ้น" และ "ไฟล์ระบบค้าง" มาจากสาเหตุเดียวคือ **อะแดปเตอร์จ่ายไฟให้ Pi 4 ไม่พอ** ไม่ใช่โค้ด, iPhone Hotspot หรือ SD card
- แก้: ใช้อะแดปเตอร์ 5.1 V 3 A สำหรับ Pi 4, ปิดเครื่องด้วย `sudo poweroff` ก่อนถอดปลั๊ก (ยกเว้นตอนทดสอบไฟดับ), ทดสอบซ้ำ F4 3 รอบหลังเปลี่ยนอะแดปเตอร์และต้องได้ `get_throttled = 0x0`
- ยังต้องทำ: เริ่มรัน uptime 24 ชม. หลังได้อะแดปเตอร์ใหม่

## F5 limit switch / มอเตอร์ไม่ถึงตำแหน่ง

- แกนมอเตอร์หลวม ยกไม่ถึง limit บน → timeout 5 s → state `fault` + event `motor_fault` (19:30, 19:32, 19:34, 19:38)
- ระหว่าง fault คำสั่งยกถูกปฏิเสธ (`backrest up refused: fault`) ต้อง `reset` ก่อน
