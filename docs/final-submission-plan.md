# แผนงานส่ง Final (8 ธ.ค. 2026): Report, Slides, Video

อ้างอิงเกณฑ์: Google Doc ของวิชา ฉบับ "Update 28 Nov 2026" (ใหม่กว่า PDF) ข้อ 4.5, 4.6, 4.7 และ Section 5
https://docs.google.com/document/d/1eBUKyIknXkPH_oJqtiS-Vm4aKlzjjkmrdMn4oYDUgSw/edit

ก่อนนำเสนอ
1. **จองรอบนำเสนอ** ใน presentation booking sheet (อ. 8 ธ.ค. 09:00–12:00, 3 ห้อง, ใช้บัญชี @chula.ac.th) มาก่อนเวลา 10 นาที
2. **Self-assessment** ข้อ 16–60 ใน assignment "Embedded System Final Project" บน MyCourseVille **ภายใน 23:59 คืนก่อนรอบนำเสนอ (จ. 7 ธ.ค.)** ให้คะแนนตัวเองตาม Section 5 **ทุกข้อต้องมีหลักฐาน** (ไฟล์/บรรทัดใน Git, เวลาในวิดีโอ หรือค่าที่วัดได้) ไม่มีหลักฐานจะถูกลด ส่วน VI (Video/Report) แก้ได้ถึง 06:00 พ. 9 ธ.ค.

ส่งทาง MyCourseVille ภายใน อ. 8 ธ.ค. 23:59 (ไม่หักถึง พ. 9 ธ.ค. 06:00, หลังจากนั้น −5/วัน)

1. Slides  2. Report PDF ≤ 10 หน้า  3. Video 3–5 นาที (YouTube unlisted ได้)  4. Source archive + Git link  5. Peer eval "Final Project Peer Evaluation (รายบุคคล)" ทุกคน ภายใน 06:00 พ. 9 ธ.ค.

หมายเหตุ peer factor 0.8–1.0 ดูจาก peer eval + Git history สมาชิกที่ไม่มีผลงานตรวจสอบได้อาจได้ 0

---

## 1. Report (≤ 10 หน้า, 6 คะแนน)

ไม่นับหน้า: ปก, สารบัญ, คำนำ, references, appendix → ตารางยาว/โค้ด/log ย้ายไป appendix ได้
เกณฑ์ให้ 1 คะแนนต่อส่วน (ข้อ VI) แต่เนื้อหาเดียวกันยังถูกใช้ให้คะแนนข้อ I, II, II′, IV ด้วย จึงต้องมีตัวเลขจริง
เกินหน้า 10 ไม่ถูกตรวจ: ตั้งเป้า 9.5 หน้า

| # | หัวข้อ | หน้า | เกณฑ์ที่เกี่ยว |
| --- | --- | --- | --- |
| 1 | Introduction and Problem Statement | 1 | VI-1, I (5) |
| 2 | Related Work and Similar Solutions | 1 | VI-2, IV Analysis |
| 3 | System Design | 3 | VI-3, II (5), II′ (10) |
| 4 | Test Results and Performance Metrics | 2.5 | VI-4, IV (10), III Field/Robustness |
| 5 | Discussion and Conclusion | 1 | VI-5, IV Analysis |
| 6 | Team Roles, Git, AI Declaration | 1 | VI-6, 4.6 |

### 1. Introduction and Problem Statement (1 หน้า)

- ปัญหา: แผลกดทับในผู้ป่วยติดเตียง ต้องพลิกตัวทุก ~2 ชม., ผู้ดูแลคนเดียวดูหลายเตียง, สำลัก/ไอขณะนอนราบ, ผู้ป่วยเรียกคนช่วยไม่ได้
- หลักฐาน (I: Evidence 2 คะแนน): สถิติอุบัติการณ์แผลกดทับ (อ้างอิง), **สัมภาษณ์ผู้ดูแลจริง** (ใส่ถ้าทำแล้ว: ใคร, ได้ข้อมูลอะไร)
- ผู้ใช้เป้าหมาย: ผู้ดูแล/พยาบาลที่บ้านหรือ nursing home
- เป้าหมายที่วัดได้ (ใช้เทียบในข้อ 4–5): choke → Telegram ≤ 3 s, pull cord → Telegram ≤ 2 s, delivery ≥ 99% ที่ loss 30%, recall choke ≥ 90%, uptime ≥ 99% ใน 24 ชม.
- ขอบเขต: โมเดลเตียง 1:6, ไม่ใช่อุปกรณ์การแพทย์

### 2. Related Work and Similar Solutions (1 หน้า, ต้องมี references)

ตารางเทียบ 3–4 ระบบ (ราคา, เซนเซอร์, แจ้งเตือน, ปรับเตียงอัตโนมัติ, AI) เทียบกับของเรา:
- ที่นอนลมแบบ alternating pressure (ราคาถูก ไม่มีข้อมูล ไม่มีแจ้งเตือน)
- ระบบ pressure mapping เชิงพาณิชย์ (เช่น แผ่นวัดแรงกดที่ใช้ใน รพ.) และเตียงไฟฟ้าที่มี bed-exit alarm
- งานวิจัย/โปรเจคที่ใช้ FSR หรือ load cell ตรวจท่านอน
- จุดต่างของเรา: แรงกดสะสมต่อจุด + ยกพนักพิงอัตโนมัติ + ตรวจเสียงสำลักบน MCU + สายดึงฉุกเฉิน + store-and-forward ราคา < X บาท
- ใช้ตารางนี้ซ้ำในข้อ 5 (เกณฑ์ IV Analysis 3 คะแนนต้องเทียบ "ด้วยตัวเลขที่วัดได้")

### 3. System Design (3 หน้า)

3.1 Overview (0.5 หน้า)
- **รูป architecture เต็มหน้ากว้าง**: Node1 / Node2 → UDP+ACK → Gateway (Pi 4) → HTTPS → Firebase RTDB → Dashboard / Telegram
- ทำไม ESP32-S3 + Pi (ข้อความใน CLAUDE.md), Scalability (II: 3 คะแนน = 2 physical node พร้อมกัน ✅, envelope มี `node` id)

3.2 Sensor Nodes (0.75 หน้า)
- Node1: FSR402 × 6 ตามจุดกดทับ (fsr_order), เฉลี่ย 4 ครั้ง ทุก 1 s, dwell สะสม; สายดึง GPIO10 ISR → task notification (E2)
- Node2: INMP441 I2S → TinyML 4 คลาส (E7: ข้อมูลฝึก, ขนาดโมเดล, เวลา inference), MLX90614 driver SMBus + PEC CRC-8 (E8), FreeRTOS tasks ถ้าทำ E1
- ตารางขาไฟ (ย่อ) หรือย้าย wiring เต็มไป appendix

3.3 Message Format and Reliable Communication (0.5 หน้า)
- envelope JSON ≤ 512 B, ตาราง type (fsr/emergency/audio/temp/hb/ack)
- ACK 300 ms, retry 5 (emergency ไม่จำกัด), คิว 20, dedup seq 50, offline 30 s (E4)
- เหตุผลเลือก UDP+ACK แทน MQTT (สั้นๆ)

3.4 Gateway (0.75 หน้า)
- DHT22 + MQ-135 (ADS1115), มอเตอร์ JGY-370 + VNH7040 + limit switch × 2 + timeout 5 s (M7 safety)
- rules: choke ≥ 0.40 → ยกพนักพิง (M4 closed loop), pressure > 120 นาที → แจ้ง + ยก, fever, node_offline, sensor/motor fault
- SQLite outbox store-and-forward (E4), systemd auto-restart, การตัดสินใจอยู่ที่ Gateway ไม่ต้องพึ่ง Cloud

3.5 Cloud, Dashboard, Notification (0.5 หน้า)
- Firebase RTDB โครงสร้าง `live/ history/ events/ commands/`, service account + HTTPS + rules (E5)
- Dashboard: screenshot 1 รูป (heatmap แรงกด, vitals, กราฟ history, ปุ่มยก/ลด) (M5)
- Telegram: ปุ่มรับทราบ, ส่งซ้ำ critical (M6), เหตุผลที่เปลี่ยนจาก LINE (LINE Notify ปิดบริการ)

ตาราง Embedded Depth ที่เลือก (II′): E2, E4, E5, E7, E8 (+E1 สำรอง) แต่ละข้อ 1 บรรทัด: ทำอะไร + ไฟล์ที่อยู่

### 4. Test Results and Performance Metrics (2.5 หน้า)

4.1 Test Plan (0.75 หน้า) จาก `docs/test-plan.md` (Sirapop)
- ตาราง Normal (N1–N3), Edge (E1), Failure (F1–F5) พร้อมขั้นตอนย่อ + ผล
- ผล failure จาก `docs/evidence/2026-12-04_failure_tests.md` (ใส่ตารางสรุปตัวเต็มใน appendix)

4.2 Quantitative Metrics (1.25 หน้า) ทุกค่าต้องมี **วิธีวัด + n + mean + min/max**

| Metric | วิธีวัด | สถานะ |
| --- | --- | --- |
| End-to-end latency choke → Telegram | `notifier/latency.csv` (event ts → Telegram ส่งสำเร็จ) | ✅ n=10 mean 3.83 s (1.25–7.76), เว้นระยะ n=7 mean 2.67 s |
| Latency pull cord → Telegram | เหมือนกัน | ❌ ยังไม่วัด |
| Packet delivery node → gateway | ตัวนับ sent/acked ใน hb (`tools/metrics.py`) + simulator loss 30% | ✅ จริง: node1 94.19%, node2 99.42% / ❌ loss 30% (Sirapop) |
| AI accuracy (precision/recall) | ไอ/สำลัก/พูด/เงียบ N รอบต่อคลาส นับ confusion matrix | ❌ ต้องทดสอบแยกรอบ |
| Uptime ต่อเนื่อง | `tools/metrics.py --since` ช่วง 24 ชม. | ❌ รอแหล่งจ่ายไฟใหม่ |
| Sensor accuracy | MLX90614 เทียบเทอร์โมมิเตอร์ (ไม่มีปรอท ใช้ปรอทดิจิทัล/วัดหน้าผากแทนได้) | ❌ |
| RSSI (ประกอบ) | hb | ✅ node1 ≈ −52, node2 ≈ −58 dBm |

ได้ 3 คะแนน = มีอย่างน้อย 3 metric จริง, +1 = มี mean/min/max (ตอนนี้มี latency + delivery; ต้องเพิ่ม AI recall หรือ uptime ให้ครบ 3 อย่างน้อย)

4.3 Field Testing / Robustness (0.5 หน้า)
- รัน 24 ชม. ต่อเนื่อง (III Field 2 คะแนน), ถ้าทดสอบกับผู้ดูแลจริงได้ = 3
- Robustness: กลับมาเองหลัง Wi-Fi/ไฟดับ (F1, F4) และข้อจำกัดเรื่องแหล่งจ่ายไฟที่เจอ

### 5. Discussion and Conclusion (1 หน้า)

- เทียบผลกับเป้าหมายในข้อ 1 เป็นตาราง เป้า / วัดได้ / ผ่าน? (เช่น choke latency mean 3.83 s เกินเป้า 3 s เพราะ event ติดกันเข้าคิว; ถ้าเว้นระยะ 2.67 s ผ่าน)
- เทียบกับระบบในข้อ 2 ด้วยตัวเลขของเรา (ราคา, latency, ฟีเจอร์)
- บทเรียนจาก failure test: บั๊ก 3 ตัวที่เจอ (notifier listener, แจ้งซ้ำ, SQLite ข้าม thread) และปัญหาแหล่งจ่ายไฟ
- ข้อจำกัด: โมเดล 1:6, ข้อมูลเสียงไม่มาก, ไม่มีเครื่องมืออ้างอิงอุณหภูมิ, iPhone Hotspot
- งานต่อ: ใช้ load cell แทน FSR, แจ้งพลิกตัวเป็นรายจุด, ทดสอบกับผู้ใช้จริง

### 6. Team, Git, AI Declaration (1 หน้า)

- ตารางบทบาท 4 คน (CLAUDE.md "ทีม") + ส่วนที่แต่ละคนทำจริง + จำนวน commit (`git shortlog -sn --all`)
- Git link: https://github.com/Hexrtz/Smart-anti-Bedsore
- AI declaration: สรุปจาก `docs/ai-usage.md` (เครื่องมือ, ส่วนของระบบ, การตรวจสอบ) ตามข้อ 4.6
- อ้างอิงไลบรารี/โค้ดของคนอื่น: firebase-admin, python-telegram-bot, TFLite Micro / tflm_esp32, ArduinoJson ฯลฯ

### Appendix (ไม่นับหน้า)

A. ตารางขาไฟเต็ม (wiring)  B. Schema JSON เต็ม  C. ผล failure test ละเอียด  D. Confusion matrix + ข้อมูลฝึกโมเดล  E. BOM + ราคา  F. ภาพการประกอบ/กล่อง

### รูปที่ต้องเตรียม

1. Architecture diagram  2. รูปเตียงจริง + จุด FSR  3. Screenshot Dashboard  4. Screenshot Telegram  5. กราฟ latency (box plot หรือแท่ง min/mean/max)  6. Confusion matrix  7. กราฟ uptime/timeline 24 ชม.

---

## 2. Slides บน Figma (รอบละ 10 นาที = นำเสนอ + demo ~7 นาที แล้ว Q&A ~3 นาที)

ใช้ Figma Slides (หรือ frame 1920×1080) ฟอนต์ไทยอ่านง่าย (เช่น IBM Plex Sans Thai / Noto Sans Thai), ตัวอักษรน้อย รูปเยอะ (ข้อ Delivery: "minimal reading from slides")
ผู้ตรวจสุ่มคนนำเสนอได้ ทุกคนต้องซ้อมทุกส่วน

| # | สไลด์ | เวลา | เนื้อหา |
| --- | --- | --- | --- |
| 1 | Title | 0:10 | ชื่อโปรเจค, ทีม 4 คน + บทบาท, CEDT |
| 2 | Problem | 0:30 | แผลกดทับ + สำลัก + เรียกคนไม่ได้, ตัวเลข 1–2 ตัว, ผู้ใช้ |
| 3 | Architecture | 0:40 | diagram เดียวกับรายงาน + รูปเตียงจริง |
| 4 | Nodes + AI closed loop | 0:40 | Node1/Node2 + เสียง → TinyML → choke ≥ 0.40 → ยกพนักพิง |
| 5 | Embedded depth | 0:30 | E2, E4, E5, E7, E8 ไอคอนละ 1 บรรทัด |
| 6 | **Live demo** | 3:00 | (ดูแผน demo ข้างล่าง) |
| 7 | Results + failure tests | 1:00 | ตาราง metric (mean/min/max) + F1–F5 |
| 8 | Comparison + Conclusion | 0:30 | เทียบระบบที่มีขาย, ข้อจำกัด, Git link + QR |
| | รวม | ~7:00 | Q&A ~3 นาทีต่อจากนี้ |

สไลด์สำรอง (ซ่อนไว้): wiring, message format, schema Firebase, ข้อมูลฝึกโมเดล สำหรับตอบ Q&A

แผน demo สด (Demonstration 2 คะแนน: "clear plan and explanation of the setup and procedure")
1. โชว์ Dashboard บนจอ + Telegram บนมือถือ (เปิด Hotspot ของตัวเองตามข้อ 4.5)
2. กด FSR จุดสะโพก → heatmap ขยับ
3. ไอใส่ Node2 3 ครั้ง → เตียงยก + Telegram choke → กด "รับทราบ"
4. ดึงสายฉุกเฉิน → Telegram ทันที
5. กดลดเตียงจาก Dashboard
เตรียม: วิดีโอ demo สำรอง, แหล่งจ่ายไฟ Pi 5V 3A, เตียงอยู่ท่าราบ, ซ้อมจับเวลาให้ไม่เกิน 3 นาที

---

## 3. Video 3–5 นาที (4 คะแนน)

เกณฑ์: Content 2 (บอกชื่อสมาชิก + มหาวิทยาลัย, ภาพรวมโปรเจค, โชว์ระบบทำงานจริง, อธิบายชิ้นส่วนหลัก)
Quality 2 (ภาพเสียงชัด ตัดต่อเรียบร้อย, อัปขึ้น YouTube/Facebook/TikTok แบบ public หรือ unlisted)
ใช้เป็นวิดีโอ demo สำรองตอนนำเสนอได้ด้วย

| เวลา | ฉาก | สิ่งที่ถ่าย |
| --- | --- | --- |
| 0:00–0:20 | Intro | ชื่อโปรเจค, สมาชิก 4 คน (หน้า/ชื่อ/บทบาท), "Chulalongkorn University, CEDT" |
| 0:20–0:50 | Problem | ภาพ/ข้อความปัญหาแผลกดทับและการสำลัก |
| 0:50–1:40 | System overview | architecture diagram + ถ่ายใกล้ Node1, Node2, Gateway, มอเตอร์ พร้อมเสียงบรรยาย |
| 1:40–3:20 | Demo | กด FSR → Dashboard, ไอ → เตียงยก + Telegram, ดึงสาย → Telegram, สั่งเตียงจาก Dashboard (ถ่ายเตียง + จอ + มือถือในเฟรมเดียวหรือ split screen) |
| 3:20–4:00 | Reliability | ปิด Hotspot → offline → กลับมาเอง, ตัดเน็ต → ข้อมูลไม่หาย (ตัดจาก failure test) |
| 4:00–4:30 | Results + ปิด | ตัวเลข latency/delivery/uptime, Git link |

เตรียม: ขาตั้งกล้อง/มือถือ, ไมค์ (เสียงบรรยายอัดแยกแล้วใส่ทีหลังได้), ใส่ซับไตเติล, จอ Dashboard ซูมให้อ่านออก
ตัดต่อ: CapCut / DaVinci Resolve / iMovie แล้วอัป YouTube แบบ Unlisted ทดสอบเปิดลิงก์จากบัญชีอื่นก่อนส่ง

---

## 4. ตารางงานที่เสนอ (ปรับตามที่ทีมตกลง)

| วัน | งาน |
| --- | --- |
| ส. 5 | **จองรอบนำเสนอ**, อะแดปเตอร์ Pi, แก้แกนมอเตอร์, เริ่มรัน 24 ชม., Sirapop commit test plan, วัด pull cord + AI recall |
| อา. 6 | ครบ 24 ชม. → `tools/metrics.py`, ถ่ายวิดีโอ, ร่าง report, ทำ slides |
| จ. 7 | report เสร็จ, ตัดต่อวิดีโอ, **self-assessment ก่อน 23:59** (พร้อมหลักฐานทุกข้อ), ซ้อมนำเสนอ 7 นาที + demo บนเตียงจริงพร้อม Hotspot |
| อ. 8 | นำเสนอ, ส่งทุกอย่างก่อน 23:59 |
