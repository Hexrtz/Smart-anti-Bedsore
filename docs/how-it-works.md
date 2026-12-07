# ระบบทำงานอย่างไร (ไว้อ่านเตรียมตอบ Q&A)

อธิบายทุกส่วนของโปรเจค Smart Anti-Bedsore Bed ตั้งแต่เซนเซอร์ไปจนถึง Telegram
มีตำแหน่งไฟล์และเลขบรรทัดกำกับ ถ้ากรรมการถามเรื่องไหนจะเปิดโค้ดให้ดูได้ทันที
ตัวเลขทุกค่ามาจาก `shared/config.yaml` และผลทดสอบจริงใน `docs/evidence/` (อัปเดต 7 ธ.ค. 2026)

---

## ศัพท์เฉพาะที่ต้องรู้ก่อนอ่าน

อ่านหน้านี้ก่อน ศัพท์เหล่านี้ใช้ทั้งเล่มและเป็นคำที่กรรมการมักถาม จัดเป็นหมวดตามส่วนของระบบ

### ก. ฮาร์ดแวร์และเซนเซอร์

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| ESP32-S3 | ไมโครคอนโทรลเลอร์ (คอมพิวเตอร์ชิปเดียวตัวเล็ก) มี Wi-Fi ในตัว 2 core | Node1 และ Node2 |
| N16R8 | รุ่นย่อยของ ESP32-S3 ที่มี flash 16 MB + PSRAM 8 MB | Node2 (ต้องใช้ RAM มากสำหรับ AI) |
| Raspberry Pi 4 | คอมพิวเตอร์บอร์ดเดียว รัน Linux ได้ | Gateway |
| Node | อุปกรณ์ปลายทางที่ติดอยู่ที่เตียง อ่านเซนเซอร์แล้วส่งข้อมูล | Node1, Node2 |
| Gateway | ตัวกลางที่รับข้อมูลจาก Node ตัดสินใจ แล้วส่งต่อขึ้น Cloud | Pi 4 |
| GPIO | ขาสัญญาณดิจิทัลของบอร์ด ตั้งเป็นขาเข้าหรือขาออกได้ | ทุกบอร์ด |
| ADC | ตัวแปลงแรงดัน analog เป็นตัวเลข ESP32 ได้ 0–4095 (12 บิต) | อ่าน FSR |
| ADS1115 | ชิป ADC ภายนอก 16 บิต ต่อผ่าน I2C (Pi ไม่มี ADC ในตัว) | อ่าน MQ-135 |
| FSR402 | Force Sensitive Resistor ตัวต้านทานที่ค่าลดลงเมื่อถูกกด | วัดแรงกด 6 จุด |
| voltage divider | วงจรแบ่งแรงดันด้วยตัวต้านทาน 2 ตัว | FSR + 10k, MQ-135 10k/20k |
| INMP441 | ไมโครโฟนดิจิทัล ส่งเสียงทาง I2S | ฟังเสียงไอ |
| MLX90614 | เซนเซอร์อุณหภูมิอินฟราเรด วัดได้โดยไม่ต้องสัมผัส | วัดอุณหภูมิร่างกาย |
| DHT22 | เซนเซอร์อุณหภูมิและความชื้นของห้อง | Gateway |
| MQ-135 | เซนเซอร์ก๊าซ/คุณภาพอากาศ ให้สัญญาณ analog | Gateway |
| Actuator | อุปกรณ์ที่ทำให้เกิดการเคลื่อนที่ (ตรงข้ามกับเซนเซอร์) | มอเตอร์ยกพนักพิง |
| JGY-370 | มอเตอร์ DC 6 V มีเฟืองหนอนทดรอบ 10 rpm | ยกพนักพิง |
| worm gear (เฟืองหนอน) | เฟืองที่หมุนได้ทางเดียว ล็อกตัวเอง แรงจากเตียงดันกลับไม่ได้ | ไฟดับเตียงไม่ร่วง |
| H-bridge | วงจรสวิตช์ 4 ตัวที่กลับขั้วไฟให้มอเตอร์หมุนได้สองทาง | บอร์ด PRIK-KEE-NOO (ชิป VNH7040) |
| PWM / duty cycle | เปิดปิดไฟถี่ๆ สัดส่วนเวลาที่เปิด (duty) = ความแรง/ความเร็ว | มอเตอร์ 50% @ 1 kHz |
| ramp | ค่อยๆ เพิ่มความเร็วตอนเริ่ม ไม่กระชาก | 0.3 s |
| Limit switch | สวิตช์ที่ถูกกดเมื่อกลไกไปถึงปลายทาง | ตำแหน่งราบ / 45° |
| NC (Normally Closed) | สวิตช์ที่ปกติวงจรปิด กดแล้วเปิด ถ้าสายหลุดจะอ่านได้เหมือนถูกกด | ใช้เพื่อความปลอดภัย |
| pull-up | ตัวต้านทานดึงขาให้เป็น HIGH ตอนไม่มีอะไรต่อ | limit switch, สายดึง |
| debounce | กรองสัญญาณสวิตช์ที่เด้งไปมาช่วงสั้นๆ ตอนกด | สายดึง 20 ms |
| strapping pin | ขาที่บอร์ดใช้ตัดสินโหมดตอนบูต ห้ามใช้ต่ออุปกรณ์ | ESP32 GPIO 0, 3, 45, 46 |
| PSRAM | RAM ภายนอกชิป ใหญ่แต่ช้ากว่า RAM ภายใน | เก็บเสียง 2 s |

### ข. โปรโตคอลการสื่อสารระหว่างชิป

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| I2C | บัส 2 สาย (SDA ข้อมูล, SCL นาฬิกา) ต่ออุปกรณ์หลายตัวด้วย address | ADS1115 (0x48) |
| SMBus | I2C แบบมีกฎเพิ่ม เช่น PEC | MLX90614 (0x5A) |
| PEC (Packet Error Code) | ไบต์ตรวจข้อผิดพลาดท้ายข้อมูล คำนวณแบบ CRC-8 | ตรวจว่าค่าอุณหภูมิไม่เพี้ยน |
| CRC | วิธีคำนวณตัวเลขตรวจสอบจากข้อมูล ถ้าข้อมูลเปลี่ยนแม้ 1 บิต ค่าจะไม่ตรง | PEC ของ MLX90614 |
| repeated start | ส่งสัญญาณเริ่มใหม่โดยไม่ปล่อยบัส I2C ระหว่างเขียนคำสั่งแล้วอ่าน | driver MLX90614 |
| I2S | บัสสำหรับส่งเสียงดิจิทัล (SCK, WS, SD) | INMP441 |
| DMA | ให้ฮาร์ดแวร์ย้ายข้อมูลเข้าหน่วยความจำเอง CPU ไม่ต้องทำ | ไมค์ I2S |
| 1-wire timing | สัญญาณสายเดียวที่จับเวลาระดับไมโครวินาที | DHT22 (ให้ kernel driver อ่าน) |
| sysfs | ไฟล์พิเศษใน Linux ที่อ่านค่าจาก driver ได้เหมือนอ่านไฟล์ | อ่าน DHT22 |
| driver | โค้ดที่คุยกับฮาร์ดแวร์โดยตรง | MLX90614 driver เขียนเอง (E8) |

### ค. เครือข่ายและความน่าเชื่อถือ

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| UDP | วิธีส่งข้อมูลบนเครือข่ายแบบส่งแล้วจบ ไม่รับประกันว่าถึง เบาและเร็ว | Node → Gateway พอร์ต 5005 |
| TCP | วิธีส่งที่รับประกันการถึงและลำดับ แต่ต้องเปิด connection | ไม่ได้ใช้ระหว่าง Node |
| MQTT | โปรโตคอลส่งข้อความผ่านตัวกลาง (broker) นิยมใน IoT | ทางเลือกที่เราไม่ได้เลือก |
| packet | ข้อมูลหนึ่งก้อนที่ส่งบนเครือข่าย | ข้อความ JSON ≤ 512 B |
| JSON | รูปแบบข้อความ `{"key": value}` ที่คนอ่านได้และโปรแกรมแปลงง่าย | ทุกข้อความ |
| Schema | กฎว่าข้อความต้องมีช่องอะไร เป็นชนิดอะไร | `shared/schema/` |
| Contract | ข้อตกลงรูปแบบข้อความที่ทุกฝ่ายต้องทำตาม | Integration Contract |
| envelope | ส่วนหัวที่ทุกข้อความมีเหมือนกัน (v, node, seq, type, t) | ทุกข้อความ |
| ACK (Acknowledgement) | ข้อความตอบกลับว่า "ได้รับแล้ว" | Gateway ตอบทุกข้อความ |
| retry | ส่งซ้ำเมื่อไม่ได้ ACK ภายในเวลา | รอ 300 ms, ส่งซ้ำ 5 ครั้ง |
| timeout | เวลารอสูงสุดก่อนถือว่าล้มเหลว | ACK 300 ms, มอเตอร์ 5 s |
| seq (sequence number) | เลขลำดับข้อความ เพิ่มทีละ 1 | จับคู่ ACK และกันซ้ำ |
| dedup (deduplication) | กันประมวลผลข้อความซ้ำ | Gateway จำ seq 50 ค่า |
| queue (คิว) | ที่พักข้อความรอส่ง เข้าก่อนออกก่อน | Node เก็บได้ 20 ข้อความ |
| stop-and-wait | ส่งทีละข้อความ รอ ACK ก่อนส่งข้อความถัดไป | Node |
| packet loss | ข้อมูลหายระหว่างทาง | ทดสอบ loss 30% |
| delivery rate | สัดส่วนข้อความที่ส่งถึง | ได้ 100% |
| heartbeat (hb) | ข้อความ "ยังอยู่นะ" ส่งเป็นระยะ | ทุก 10 s |
| RSSI | ความแรงสัญญาณ Wi-Fi หน่วย dBm (ใกล้ 0 = แรง, −80 = อ่อน) | อยู่ใน hb |
| offline | ไม่ได้ยินจาก node เกินเวลาที่กำหนด | เกิน 30 s → แจ้ง node_offline |
| mDNS / .local | การหาเครื่องในวงเดียวกันจากชื่อ แทน IP | `smartbed-gw.local` (ESP32 หาไม่ค่อยเจอ ใช้ IP แทน) |
| Hotspot | มือถือปล่อย Wi-Fi ให้อุปกรณ์อื่นใช้ | Wi-Fi "PETCH" |
| store-and-forward | เก็บข้อมูลไว้ก่อน แล้วส่งต่อเมื่อส่งได้ | Gateway ตอนเน็ตหลุด |
| outbox | คิวขาออกที่เก็บในไฟล์ SQLite | `outbox.db` |
| SQLite | ฐานข้อมูลขนาดเล็กเก็บเป็นไฟล์เดียว ไม่ต้องมี server | outbox, notifier.db |
| backoff | ส่งไม่ได้ให้รอนานขึ้นเรื่อยๆ ก่อนลองใหม่ (1, 2, 4 … 30 s) | outbox worker |
| uptime | สัดส่วนเวลาที่ระบบทำงานอยู่ | 100% ใน 24 ชม. |
| latency | เวลาหน่วงตั้งแต่เกิดเหตุจนถึงปลายทาง | event → Telegram |

### ง. ระบบฝังตัวและ RTOS

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| Firmware | โปรแกรมที่แฟลชลงไมโครคอนโทรลเลอร์ | Node1, Node2 |
| Interrupt | สัญญาณที่ทำให้ CPU หยุดงานปัจจุบันไปทำเรื่องด่วนทันที | ดึงสายฉุกเฉิน |
| ISR (Interrupt Service Routine) | ฟังก์ชันที่ทำงานตอนเกิด interrupt ต้องสั้นที่สุด | `onPullCord()` |
| edge (RISING / FALLING) | จังหวะที่สัญญาณเปลี่ยนจาก LOW→HIGH หรือ HIGH→LOW | trigger interrupt |
| polling | วนเช็กค่าซ้ำๆ เอง (ตรงข้ามกับ interrupt) | สิ่งที่เราไม่ทำ |
| deferred processing | ISR ทำน้อยที่สุด แล้วส่งงานจริงให้ task ทำต่อ | ISR → cordTask |
| RTOS | ระบบปฏิบัติการแบบ realtime ให้หลายงานทำงานพร้อมกันตามลำดับความสำคัญ | FreeRTOS |
| FreeRTOS | RTOS ที่มากับ ESP32 | ทั้งสอง Node |
| task | งานหนึ่งที่ RTOS สลับให้ทำงาน (คล้าย thread) | Node2 มี 5 task |
| priority | ลำดับความสำคัญ เลขมาก = ได้ CPU ก่อน | audio_task = 5 |
| core pinning | กำหนดให้ task รันบน core ที่เลือก | AI core 1, เสียง core 0 |
| task notification | วิธีปลุก task ที่เบาและเร็วที่สุดของ FreeRTOS | ISR → cordTask, audio → infer |
| FreeRTOS queue | ช่องส่งข้อมูลระหว่าง task อย่างปลอดภัย | infer → report |
| mutex / lock | กุญแจกันสองงานแก้ข้อมูลเดียวกันพร้อมกัน | คิวข้อความ |
| race condition | บั๊กที่เกิดจากสองงานใช้ข้อมูลพร้อมกันแล้วผลเพี้ยน | สิ่งที่ mutex ป้องกัน |
| ring buffer | บัฟเฟอร์วงกลม เขียนทับข้อมูลเก่าสุดเมื่อเต็ม | เสียง 2 s |
| `vTaskDelayUntil` | หน่วงให้ task ทำงานเป็นคาบตรงเวลา ไม่สะสมคลาด | อ่าน MLX ทุก 5 s |
| `millis()` | เวลาเป็นมิลลิวินาทีนับตั้งแต่บอร์ดเปิด | ช่อง `t` ในข้อความ |

### จ. AI / TinyML

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| TinyML / On-device AI | รันโมเดล AI บนไมโครคอนโทรลเลอร์เอง ไม่ส่งขึ้น Cloud | ตรวจไอบน Node2 (E7) |
| TFLite Micro | ไลบรารีของ Google สำหรับรันโมเดลบนไมโครคอนโทรลเลอร์ | Node2 |
| CNN | Convolutional Neural Network โมเดลที่หารูปแบบในภาพได้ดี | ใช้กับภาพเสียง (log-mel) |
| MLP | โมเดล neural network แบบชั้นเชื่อมเต็ม | baseline ที่ใช้เทียบ |
| class / คลาส | กลุ่มคำตอบที่โมเดลเลือก | cough, speech, background |
| sample rate | จำนวนตัวอย่างเสียงต่อวินาที | 16 kHz |
| window / หน้าต่าง | ช่วงเสียงที่ป้อนให้โมเดลแต่ละครั้ง | 1 s |
| hop | ระยะเลื่อนหน้าต่างแต่ละรอบ | 0.5 s |
| FFT | วิธีแยกเสียงเป็นความถี่ต่างๆ | ใน front end |
| spectrogram | ภาพแสดงพลังงานเสียงแต่ละความถี่ตามเวลา | - |
| mel / log-mel | spectrogram ที่ปรับสเกลความถี่ให้เหมือนหูคน แล้วใส่ log | input ของโมเดล [40 × 98] |
| front end / feature extraction | ขั้นแปลงเสียงดิบให้เป็น input ของโมเดล | `cough_frontend.h` |
| normalise | ปรับค่าให้อยู่ช่วงมาตรฐานด้วย mean/std | ก่อนป้อนโมเดล |
| softmax | แปลงคะแนนของโมเดลเป็นความน่าจะเป็นรวม = 1 | ได้ p(cough) |
| confidence (conf) | ความมั่นใจของผล 0–1 | choke ต้อง ≥ 0.40 (ลดจาก 0.70 เมื่อ 7 ธ.ค.) |
| threshold | เส้นแบ่งตัดสิน | p_cough ≥ 0.4 = ไอ (ลดจาก 0.5 เมื่อ 7 ธ.ค.) |
| quantization (int8) | แปลงตัวเลขในโมเดลจาก float 32 บิตเป็นจำนวนเต็ม 8 บิต เล็กและเร็วขึ้น | โมเดล 29.8 KB |
| tensor arena | หน่วยความจำก้อนเดียวที่ TFLite Micro ใช้คำนวณ | 96 KB |
| parameters | จำนวนน้ำหนักในโมเดล | 23,603 |
| train / val / test split | แบ่งข้อมูลไว้สอน / เลือกโมเดล / วัดผลสุดท้าย | 80/10/10 |
| augmentation | สร้างข้อมูลเพิ่มด้วยการดัดแปลง เช่น เพิ่ม noise | ตอนเทรน |
| accuracy | ทายถูกกี่ % ของทั้งหมด | 0.974 |
| recall | ของที่เป็นจริง จับได้กี่ % | cough 0.981, choke ทั้งระบบ ~2/14 |
| precision | ที่บอกว่าใช่ ใช่จริงกี่ % | - |
| F1 | ค่าเฉลี่ยของ precision กับ recall | 0.977 |
| confusion matrix | ตารางว่าแต่ละคลาสถูกทายเป็นอะไรบ้าง | รูปที่ 4 |
| field test / holdout | ข้อมูลที่ไม่ให้โมเดลเห็นตอนเทรน ใช้ทดสอบกับของจริง | เสียงที่อัดด้วย INMP441 |

### ฉ. Cloud, เว็บ และความปลอดภัย

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| Cloud | บริการบนอินเทอร์เน็ตที่เก็บและแจกจ่ายข้อมูล | Firebase |
| Firebase RTDB | Realtime Database ของ Google ข้อมูลเปลี่ยนแล้วหน้าเว็บเห็นทันที | `beds/bed01/` |
| path / node ใน Firebase | ตำแหน่งข้อมูลแบบโฟลเดอร์ซ้อนกัน | `live/fsr/hip_l` |
| push / pushId | เพิ่มรายการใหม่พร้อม id ที่ไม่ซ้ำและเรียงตามเวลา | history, events |
| update | เขียนทับค่าเดิม | live |
| listener / `onValue` | ฟังการเปลี่ยนแปลงของข้อมูลแบบ realtime | Dashboard, Gateway ฟังคำสั่ง |
| transaction | เขียนแบบอ่าน-ตรวจ-เขียนในครั้งเดียว กันคนสองคนเขียนชนกัน | ปุ่มรับทราบ |
| index (`.indexOn`) | ทำดัชนีให้ค้นตามช่องนั้นได้เร็ว | ค้น history ตาม ts |
| HTTPS / TLS | การเชื่อมต่อที่เข้ารหัส คนกลางอ่านหรือแก้ไม่ได้ | Gateway → Firebase |
| Authentication (Auth) | ยืนยันตัวตนว่าเป็นใคร | Login Email/Password |
| Security Rules | กฎของ Firebase ว่าใครอ่าน/เขียนตรงไหนได้ | `database.rules.json` |
| service account | บัญชีสำหรับโปรแกรม (ไม่ใช่คน) มีสิทธิ์ admin | Gateway บน Pi |
| secret | ข้อมูลลับ เช่น รหัส Wi-Fi, key | `.env`, `secrets.h` ไม่อยู่ใน git |
| `.gitignore` | รายชื่อไฟล์ที่ git ไม่เก็บ | กัน secret หลุด |
| XSS | การโจมตีโดยฝังโค้ดลงหน้าเว็บผ่านข้อมูล | ใช้ `textContent` ป้องกัน |
| Dashboard | หน้าเว็บแสดงข้อมูลและสั่งงาน | `dashboard/` |
| Telegram Bot | โปรแกรมที่ส่งข้อความในแอป Telegram อัตโนมัติ | notifier |
| inline button | ปุ่มที่ติดมากับข้อความ Telegram | ปุ่ม "รับทราบ" |

### ช. Gateway / Linux / ซอฟต์แวร์

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| asyncio | ระบบของ Python ให้ทำหลายงานสลับกันใน thread เดียวโดยไม่รอกัน | Gateway |
| event loop | ตัววนจัดคิวงานของ asyncio | `main.py` |
| thread | สายงานที่รันขนานกันในโปรแกรมเดียว | มอเตอร์, Firebase listener |
| blocking | คำสั่งที่ต้องรอจนเสร็จ ระหว่างนั้นทำอย่างอื่นไม่ได้ | มอเตอร์, DHT22 (ส่งไป thread) |
| callback | ฟังก์ชันที่ส่งไปให้ถูกเรียกทีหลังเมื่อเกิดเหตุ | on_message, on_state |
| systemd / service | ตัวจัดการโปรแกรมของ Linux สั่งให้รันตอนบูตและรีสตาร์ตเมื่อ crash | smartbed-gateway, smartbed-notifier |
| journalctl | คำสั่งดู log ของ service | หลักฐานการทดสอบ |
| watchdog | ตัวเฝ้าดูว่าอีกส่วนยังทำงาน ถ้าตายก็เปิดใหม่ | `watch_listener()` |
| dry-run | รันโดยไม่ทำจริง แค่พิมพ์ว่าจะทำอะไร | `--dry-run` |
| simulator | โปรแกรมจำลองอุปกรณ์จริง | `node_sim.py`, `gw_sim.py` |
| config | ไฟล์เก็บค่าตั้งค่า | `shared/config.yaml` |
| venv | สภาพแวดล้อม Python แยกของโปรเจค | `.venv` บน Pi |

### ซ. คำในโดเมนของโปรเจค

| คำ | แปลว่า / คืออะไร | ในโปรเจคเราใช้ตรงไหน |
| --- | --- | --- |
| แผลกดทับ (bedsore / pressure ulcer) | แผลจากผิวหนังถูกกดนานจนเลือดไปเลี้ยงไม่พอ | ปัญหาที่ระบบแก้ |
| dwell | เวลากดทับสะสมของแต่ละจุด | เกิน 120 นาที = แจ้งเตือน |
| `time_scale` | ตัวคูณเวลาตอนเดโม | 60 = 1 วินาทีจริงนับเป็น 1 นาที |
| choke (สำลัก) | ในระบบเรา = ไอ 3 ครั้งภายใน 8 วินาที | ยกพนักพิงอัตโนมัติ |
| backrest (พนักพิง) | ส่วนหลังของเตียงที่ยกได้ 0–45° | state: flat, moving, up, fault |
| Fowler position | ท่ากึ่งนั่ง ยกศีรษะสูง ลดการสำลัก | เหตุผลที่ยกพนักพิง |
| pull cord | สายดึงเรียกผู้ดูแล | Node1 GPIO 10 |
| closed loop | ระบบที่วัดแล้วสั่ง actuator เองโดยไม่ต้องมีคน | AI → ยกเตียง (M4) |
| event / severity | เหตุการณ์ที่ต้องแจ้ง / ระดับความรุนแรง (warn, critical) | `events/` |
| fault | สถานะขัดข้อง ระบบหยุดรอให้คนมาตรวจ | มอเตอร์, เซนเซอร์ |
| fail-safe | ออกแบบให้เมื่อพังแล้วอยู่ในสถานะปลอดภัย | NC switch, timeout |
| homing | พาเครื่องกลับตำแหน่งอ้างอิงตอนเริ่ม | ลดเตียงราบตอนเปิด Gateway |
| calibration / offset | ปรับค่าให้ตรงกับเครื่องมืออ้างอิง | MLX +2.0 °C |
| failure test | ทดสอบตอนมีสิ่งผิดพลาด เช่น เน็ตหลุด ไฟดับ | F1–F6 |
| loss30 | ทดสอบตอนข้อมูลหายระหว่างทาง 30% | delivery ได้ 100% |

---


## 0. สรุปใน 30 วินาที

```
 Node1 (ESP32-S3)            Node2 (ESP32-S3 N16R8)
 FSR402 x6 + สายดึงฉุกเฉิน     INMP441 ไมค์ + AI ตรวจไอ + MLX90614
        │                            │
        └──── Wi-Fi, UDP:5005, JSON ≤512 B, รอ ACK 300 ms ส่งซ้ำ 5 ครั้ง ────┐
                                                                         ▼
                         Gateway (Raspberry Pi 4) "สมองของระบบ"
                         - รับ/ตรวจ schema/ตอบ ACK/กันซ้ำ   (receiver.py)
                         - ตัดสินใจ: สำลัก, แรงกด, ไข้, สายดึง (rules.py)
                         - คุมมอเตอร์ยกพนักพิง + limit switch (motor.py)
                         - วัดห้อง DHT22 + MQ-135           (env_sensors.py)
                         - คิว SQLite กันเน็ตหลุด            (store_forward.py)
                                     │ HTTPS + service account
                                     ▼
                         Firebase Realtime Database  beds/bed01/
                          live/  history/  events/  commands/
                           │                      │
                 Web Dashboard (ดู + สั่งเตียง)    Telegram Notifier (แจ้งเตือน + ปุ่มรับทราบ)
```

แนวคิดหลัก 3 ข้อ (ใช้ตอบคำถามว่า "ทำไมออกแบบแบบนี้" ได้เกือบทุกข้อ)
1. **Gateway ตัดสินใจเอง ไม่รอ Cloud** เน็ตหลุดเตียงก็ยังยกได้ (failure test F2)
2. **ข้อมูลไม่หาย** มี ACK/retry ที่ Node และคิว SQLite ที่ Gateway (E4)
3. **ปลอดภัยไว้ก่อน** สวิตช์ต่อแบบ NC สายหลุดก็หยุดมอเตอร์ หมุนเกิน 5 วินาทีเข้า fault (M7)

---

## 1. ไฟล์ไหนทำอะไร

| โฟลเดอร์ | ไฟล์สำคัญ | ทำอะไร | เจ้าของ |
| --- | --- | --- | --- |
| `shared/` | `config.yaml`, `config.h`, `schema/*.json` | ค่าคงที่ทุกตัวของระบบ และรูปแบบข้อความ (contract) | Petch |
| `node1/` | `src/main.cpp` | FSR 6 จุด, นับเวลากดทับ, สายดึงฉุกเฉิน (ISR), คิว + ACK/retry, LED | (Petch เขียน, Natthasit ดูแล) |
| `node2/src/cough_detector/` | `cough_detector.ino`, `net.h`, `mlx90614.h`, `cough_frontend.h`, `cough_model_data.h` | ไมค์ I2S, AI ตรวจไอ (TFLite Micro), วัดอุณหภูมิ, FreeRTOS 5 task | Natthasit |
| `node2/experiment/` | `src/*.py`, `Makefile` | เตรียมข้อมูลเสียง, เทรน, quantize, export โมเดล | Natthasit |
| `gateway/` | `main.py`, `receiver.py`, `rules.py`, `motor.py`, `env_sensors.py`, `cloud.py`, `store_forward.py` | Gateway ทั้งหมด | Petch |
| `notifier/` | `notifier.py`, `messages.py` | Telegram bot | Nantapong |
| `dashboard/` | `app.js`, `render.js`, `control.js`, `alerts.js`, `history.js` | เว็บ Dashboard | Nantapong |
| root | `database.rules.json` | สิทธิ์อ่าน/เขียน Firebase | Nantapong |
| `tools/` | `node_sim.py`, `gw_sim.py`, `metrics.py`, `check_schema.py`, `gen_config.py`, `firebase_seed.py`, `fsr_check.py` | จำลอง, วัดผล, ตรวจ schema | ทุกคน |

**ค่าคงที่อยู่ที่เดียว:** แก้ `shared/config.yaml` แล้วรัน `python tools/gen_config.py` จะได้ `shared/config.h` ให้ ESP32 ใช้ Gateway/Notifier อ่าน yaml ตรงๆ ทุกฝั่งจึงใช้ตัวเลขชุดเดียวกัน (Node2 ใช้ Arduino IDE ซึ่ง include ไฟล์นอกโฟลเดอร์ sketch ไม่ได้ จึงก๊อปค่าไว้ใน `net.h` บรรทัด 23–29)

---

## 2. Contract: ข้อความระหว่าง Node กับ Gateway

ทุกข้อความเป็น JSON ไม่เกิน 512 ไบต์ มีหัวเหมือนกัน

```json
{"v":1,"node":"node1","seq":1042,"type":"fsr","t":123456,"data":{...}}
```

- `v` เวอร์ชัน contract, `seq` เลขลำดับเพิ่มทีละ 1 (ใช้จับคู่ ACK และกันซ้ำ), `t` = `millis()` ของ Node (ไม่ใช่เวลาจริง Gateway ใช้เวลาที่ตัวเองได้รับแทน)

| type | จาก | ความถี่ | data |
| --- | --- | --- | --- |
| `fsr` | node1 | 1 s | `raw[6]` (0–4095), `dwell_s[6]` เรียง `shoulder_l, shoulder_r, hip_l, hip_r, heel_l, heel_r` |
| `emergency` | node1 | ตอนดึงสาย | `{"source":"pull_cord"}` ส่งซ้ำไม่จำกัดจนได้ ACK |
| `audio` | node2 | เมื่อผลเปลี่ยน + ทุก 5 s | `label` (`choke/cough/speech/background`), `conf` 0..1 |
| `temp` | node2 | 5 s | `body_c` (เป็น `null` ถ้าเซนเซอร์เสีย) |
| `hb` | ทุก node | 10 s | `rssi`, `fw`, `faults[]`, `sent`, `acked`, `dropped` |
| `ack` | gateway | ทันที | `{"v":1,"type":"ack","node":..,"seq":..}` ส่งกลับ IP:port ต้นทาง |

Schema ตรวจด้วย JSON Schema ใน `shared/schema/` ฟังก์ชัน `validate()` ใน `tools/check_schema.py` ใช้ร่วมกันทั้ง Gateway จริง, `gw_sim.py` และ `firebase_seed.py`

---

## 3. Node1: แรงกด + สายดึงฉุกเฉิน (`node1/src/main.cpp`)

### 3.1 อ่าน FSR และนับเวลากดทับ
- วงจร: `3V3 – FSR – GPIO – 10k – GND` เป็น voltage divider ยิ่งกดแรง FSR ยิ่งต้านทานต่ำ แรงดันที่ GPIO ยิ่งสูง ADC 12 บิตได้ 0–4095 (ตั้ง attenuation 11 dB ให้อ่านได้ถึง ~3.1 V)
- GPIO 4,5,6,7,8,9 ตามลำดับ `fsr_order`
- `readFsr()` (บรรทัด 210) อ่าน 4 ครั้งแล้วเฉลี่ย ลด noise
- `sampleFsr()` (บรรทัด 216) ทุก 1 วินาที
  - ถ้า `raw > fsr_on_threshold` (300) = มีแรงกด บวก `dwell_s` เพิ่ม `dt × time_scale`
  - ถ้าปล่อยต่อเนื่องครบ `dwell_reset_s` (10 s) ค่อยรีเซ็ต dwell เป็น 0 (กันพลิกตัวนิดเดียวแล้วนับใหม่)
  - `time_scale` = 60 ตอนเดโม: 1 วินาทีจริงนับเป็น 1 นาที เกณฑ์ 120 นาทีจึงเห็นผลใน 2 นาที ใช้งานจริงตั้งเป็น 1
- `sendFsr()` (บรรทัด 229) ส่ง `raw` + `dwell_s` ทุก 1 s

**ทำไมนับ dwell ที่ Node ไม่ใช่ Gateway?** Node เห็นค่าทุกวินาทีจริงแม้ข้อความบางอันหาย ถ้านับที่ Gateway ข้อความหายจะทำให้นับเวลาเพี้ยน

### 3.2 สายดึงฉุกเฉิน: Interrupt + Deferred processing (E2)
```
ดึงสาย → ขอบสัญญาณ → onPullCord() [ISR, บรรทัด 78]
                      └─ vTaskNotifyGiveFromISR(cord_task) แล้วออกทันที
cordTask [บรรทัด 246, priority 3 > loop]
  ulTaskNotifyTake() บล็อกรอ (ไม่กิน CPU)
  → รอ 20 ms (debounce) → อ่านขาซ้ำว่ายังดึงอยู่จริง
  → ถ้าห่างจากครั้งก่อน < 3 s ไม่นับ (กันเด้ง)
  → enqueue("emergency", ..., urgent=true) แทรกหน้าคิว
```
- **ทำไมไม่ทำทุกอย่างใน ISR?** ISR ต้องสั้นที่สุด ห้ามใช้ Wi-Fi/malloc/mutex/delay ใน ISR ทำแค่ "ปลุก" task แล้วให้ task ทำงานหนักแทน = deferred interrupt processing
- **ทำไมไม่ใช้ loop วนเช็ก flag (polling)?** เกณฑ์ E2 ห้าม และ task notification ทำให้ task หลับจนกว่าจะมีเหตุจริง ตอบสนองทันทีโดยไม่เปลืองรอบ CPU
- `CORD_BREAKAWAY=1`: ใช้แบบดึงหลุด (jumper หลุด → ขาเป็น HIGH, ขอบขาขึ้น RISING) ถ้าเป็น 0 ใช้สวิตช์กดลง GND (LOW, FALLING)

### 3.3 คิว + ACK/Retry (E4 ฝั่งส่ง)
- คิว `std::deque<Msg>` ขนาด 20 ใช้ mutex เพราะทั้ง `loop()` และ `cordTask` เข้าคิวพร้อมกันได้ (RAII `Lock` ล็อกตอนสร้าง ปลดตอนออก scope)
- `enqueue()` (บรรทัด 92): คิวเต็มทิ้งข้อความเก่าสุดที่ไม่ใช่ emergency, emergency `push_front` แซงคิว
- `serviceQueue()` (บรรทัด 117): ส่งเฉพาะหัวคิว รอ ACK 300 ms ไม่ได้ก็ส่งซ้ำ เกิน 5 ครั้งทิ้ง (นับ `dropped`) ยกเว้น emergency ส่งไม่จำกัด
- `readAcks()` (บรรทัด 140): อ่าน `"seq":` จาก ACK ถ้าตรงกับหัวคิวก็ลบออก นับ `acked`
- **ทำไมส่งทีละข้อความ (stop-and-wait)?** ง่าย ลำดับไม่สลับ ข้อมูลแค่ ~3 ข้อความ/วินาที ช่องสัญญาณเหลือเฟือ

### 3.4 Wi-Fi และ LED
- `keepWifi()` (บรรทัด 181): หลุดแล้วต่อใหม่ทุก 5 s, ต่อได้ค่อย `udp.begin(5005)`, หา Gateway จาก `GATEWAY_IP` ใน `secrets.h` (ESP32 หา `.local` ผ่าน mDNS ไม่ค่อยเจอ)
- `WiFi.setSleep(false)` ปิด power save ไม่งั้น ACK มาช้าเกิน 300 ms
- LED RGB บนบอร์ด (GPIO 48): **ฟ้า** ปกติ, **เหลือง** ไม่ได้ ACK เกิน 10 s, **แดงกะพริบ** มี emergency รอส่ง, **แดงค้าง** สายยังไม่ได้เสียบคืน
- hb ทุก 10 s มีตัวนับ `sent/acked/dropped` ใช้คำนวณ delivery จริงใน `tools/metrics.py`

---

## 4. Node2: AI ตรวจไอ/สำลัก + อุณหภูมิ (`node2/src/cough_detector/`)

### 4.1 FreeRTOS 5 task (E1) ใน `setup()` บรรทัด 322–326

| task | core | priority | ทำอะไร |
| --- | --- | --- | --- |
| `audio_task` (บรรทัด 122) | 0 | **5** (สูงสุด) | อ่าน I2S จาก INMP441 16 kHz, 32 บิต >> 16 เป็น int16 ใส่ ring buffer 2 s ใน PSRAM ทุก 0.5 s ปลุก infer |
| `infer_task` (บรรทัด 146) | 1 | 3 | ก๊อปเสียง 1 s ล่าสุด → log-mel → โมเดล → softmax → ส่งผลเข้า `result_queue` |
| `report_task` (บรรทัด 184) | 1 | 2 | นับไอ ตัดสิน choke ส่ง `audio` |
| `temp_task` (บรรทัด 251) | 1 | 1 | อ่าน MLX90614 ทุก 5 s ด้วย `vTaskDelayUntil` (คาบตรง ไม่สะสมคลาด) |
| `comm_task` (`net.h` บรรทัด 164) | 0 | 1 | Wi-Fi, ส่งคิว, อ่าน ACK, hb (ตรรกะเดียวกับ Node1) |

- **ทำไม audio priority สูงสุด?** ถ้าอ่าน I2S ไม่ทัน DMA buffer ล้น เสียงขาดหาย ส่วนงานอื่นช้าได้นิดหน่อย
- **ทำไมแยก core?** core 0 ทำ I/O (เสียง, Wi-Fi) core 1 ทำ AI ที่กิน CPU ~310 ms ต่อหน้าต่าง จะได้ไม่ไปแย่งเวลาการอ่านเสียง
- task คุยกันด้วย **task notification** (audio → infer) และ **queue** (infer → report) ไม่ใช้ตัวแปร global ที่ไม่มีการป้องกัน

### 4.2 AI pipeline (E7)
```
เสียง 1 s (16,000 sample) ทุก 0.5 s
 → /32768 → Hamming taper → frame 25 ms, hop 10 ms, FFT 512 → power spectrum
 → mel filterbank 40 ช่อง (20–8000 Hz) → log → normalise (mean/std จากตอนเทรน)
 → quantize เป็น int8 [40 × 98]
 → CNN int8 (TFLite Micro): conv3x3-BN-ReLU-maxpool × 3 (16, 32, 64 ช่อง) → global avg pool → linear 3 คลาส
 → dequantize logits → softmax → p(cough), p(speech), p(background)
```
- front end อยู่ใน `cough_frontend.h` สูตรตรงกับตอนเทรนเป๊ะ (ตรวจแล้ว input int8 ตรงกับ PyTorch ทุกค่า 0/3880 ต่าง) ค่าคงที่ (mel filterbank, mean/std, scale) สร้างอัตโนมัติใน `cough_features.h`
- โมเดล 23,603 parameters, ไฟล์ TFLite 29.8 KB, tensor arena 96 KB (ใช้จริง 79,740 ไบต์), op ที่ใช้: Conv2D, MaxPool2D, Mean, FullyConnected
- ผลบน test split: accuracy 0.974, cough recall 0.981, cough F1 0.977, int8 ลดลงไม่ถึง 0.5 จุด%

**โมเดลมี 3 คลาส แต่ contract มี `choke`?** choke ไม่ได้มาจากโมเดลตรงๆ แต่มาจากกฎใน `report_task`:
1. หน้าต่างที่ `p_cough ≥ 0.4` (`COUGH_THRESHOLD`) ติดกัน = ไอ 1 ครั้ง (เก็บค่า p สูงสุดของครั้งนั้น)
2. ไอครบ **3 ครั้งภายใน 8 วินาที** (`CHOKE_WINDOW_MS`) = choke, `conf` = ค่าเฉลี่ย p สูงสุดของ 3 ครั้ง
3. ส่ง `audio choke` แบบแซงคิว ครั้งเดียวต่อหนึ่งชุดไอ
4. Gateway ยกเตียงเมื่อ `conf ≥ 0.40` (`audio.choke_conf`) ตั้งเท่ากับเกณฑ์ไอ เพราะ conf เป็นค่าเฉลี่ยของไอที่แต่ละครั้ง ≥ 0.4 อยู่แล้ว choke จึงไม่ถูกทิ้ง

ค่าเดิมคือ 0.5 / 5 s / 0.70 ทดสอบ 5 ธ.ค. ติด choke ราว 2 จาก 14 ครั้ง เพราะต้องไอห่างกัน 2–2.5 s พอดี Natthasit จึงปรับเมื่อ 7 ธ.ค. (PR #13) ให้ไอห่างกันได้ 2–4 s

### 4.3 การเทรน (`node2/experiment/`)
- ข้อมูล: COUGHVID (ไอ), ESC-50 (เสียงรอบตัว + ไอ), Speech Commands + Common Voice ไทย (คำพูด), background noise
- แบ่ง train/val/test 80/10/10 ตาม hash ของ "ผู้พูด/การอัด" คนเดียวกันจึงไม่อยู่สองฝั่ง (กันโมเดลจำเสียงคน)
- augmentation: สุ่มตำแหน่งหน้าต่าง, gain ±6 dB, ผสม noise SNR 5–20 dB
- เสียงที่อัดเองด้วย INMP441 **ไม่เอาเข้าเทรน** เก็บไว้เป็น field test (วัดว่าใช้กับไมค์จริงได้แค่ไหน)
- ขั้นตอน `make train → make quantize → make export` ได้ `.tflite` int8 และ header 2 ไฟล์
- baseline MLP: 1,027,587 params / 1,004 KB, acc 0.940 ใหญ่กว่า CNN 40 เท่าแต่แม่นน้อยกว่า → เลือก CNN

### 4.4 MLX90614 driver เขียนเอง (E8, `mlx90614.h`)
- โปรโตคอล SMBus "Read Word": `S addr+W cmd Sr addr+R LSB MSB PEC P` (`mlx_read_word()` บรรทัด 67) ใช้ `endTransmission(false)` เพื่อทำ repeated start (ไม่ปล่อยบัส)
- **PEC** = CRC-8 polynomial 0x07 คำนวณจาก 5 ไบต์ (addr W, cmd, addr R, LSB, MSB) (`mlx_crc8()` บรรทัด 51) ไม่ตรง = ข้อมูลเสียระหว่างทาง ทิ้ง
- บิต 15 ของค่า = error flag ของเซนเซอร์
- แปลงหน่วย: `°C = raw × 0.02 − 273.15` (`mlx_read_c()` บรรทัด 85) อ่าน Tobj1 (วัตถุ) และ Ta (ตัวเซนเซอร์)
- ผลลัพธ์แยกสถานะ: OK, NACK (สายหลุด), SHORT_READ, BAD_PEC, ERR_FLAG
- อ่านพลาดติดกัน 3 ครั้ง → ตั้ง fault `mlx90614` ใน hb และส่ง `body_c: null` (ไม่ส่งค่าขยะ, failure test F3)
- ค่าชดเชย +2.0 °C บวกที่ Gateway (`calibrate_body()` ใน `gateway/main.py`) ไม่ใช่ที่ Node เพราะแก้ yaml ที่เดียวไม่ต้องแฟลชใหม่ และเก็บค่าดิบไว้ใน `body_raw_c`

---

## 5. Gateway (`gateway/`) Python asyncio บน Pi 4

`main.py` รวมทุกอย่างเป็น event loop เดียว (`asyncio.gather` บรรทัดท้าย) งานที่ต้องบล็อก (มอเตอร์, อ่าน DHT22, เขียน Firebase) ส่งไปทำใน thread ด้วย `asyncio.to_thread` การรับ UDP จึงไม่สะดุด

### 5.1 `receiver.py`: รับ UDP (E4 ฝั่งรับ)
ต่อ 1 packet (`datagram_received` บรรทัด 62)
1. parse JSON ไม่ได้ → ทิ้ง
2. ตรวจ schema ไม่ผ่าน → ทิ้ง **ไม่ตอบ ACK** (Node จะส่งซ้ำแล้วโดนทิ้งอีก ครบ 5 ครั้งก็เลิก)
3. **ตอบ ACK ทันที** ก่อนทำอย่างอื่น (Node รอแค่ 300 ms)
4. seq นี้เคยเห็นใน 50 ค่าล่าสุด = ข้อความซ้ำ (ACK เดิมหาย Node เลยส่งใหม่) → ตอบ ACK อีกแต่ไม่ประมวลผลซ้ำ
5. ส่งต่อให้ `on_message` พร้อมเวลาที่รับจริง

- Node รีบูต seq เริ่ม 0 ใหม่: ถ้า seq ตกต่ำกว่าค่าต่ำสุดที่จำไว้เกิน 50 ให้ล้างประวัติ (บรรทัด 38)
- `watch_offline()` ทุก 5 s: node ไหนเงียบเกิน 30 s → `node_offline` event

### 5.2 `rules.py`: สมองของระบบ (closed loop)

| เงื่อนไข | event (severity) | เตียง |
| --- | --- | --- |
| `audio` label `choke` และ conf ≥ 0.40 | `choke` (critical) | ยกพนักพิงทันที |
| `emergency` สายดึง | `pull_cord` (critical) | ไม่ขยับ |
| dwell จุดใดก็ได้ ≥ 120 นาที | `pressure` (warn) | ยก (`pressure_action: raise`) |
| `body_c` ≥ 37.5 °C ต่อเนื่อง 60 s | `fever` (warn) | ไม่ขยับ |
| `faults` ใหม่ใน hb หรือของ Gateway เอง | `sensor_fault` (warn) | ไม่ขยับ |
| มอเตอร์ timeout / สวิตช์ผิดปกติ | `motor_fault` (critical) | หยุด เข้า fault |
| คำสั่งจาก Dashboard | - | ทำตาม ตอบ done/rejected |

- pressure แจ้ง **ครั้งเดียวต่อเหตุการณ์** (`pressure_active`) จนกว่าแรงกดจะคลาย
- fever ต้องเกินต่อเนื่อง 60 s กันค่ากระโดดครั้งเดียว
- sensor_fault แจ้งเฉพาะ fault **ใหม่** (เทียบกับรอบก่อน)
- **ทำไมยกพนักพิงตอนสำลัก?** ท่านั่งศีรษะสูง (Fowler) ลดการสำลักซ้ำ/สำลักลงปอด ส่วนกดทับนานการเปลี่ยนท่าช่วยย้ายจุดรับน้ำหนัก

### 5.3 `motor.py`: ยก/ลดพนักพิงอย่างปลอดภัย (M7)
- ฮาร์ดแวร์: มอเตอร์ JGY-370 worm gear 6 V 10 rpm (เฟืองหนอนล็อกตัวเองตอนไฟดับ เตียงไม่ร่วง) ผ่านบอร์ด PRIK-KEE-NOO (VNH7040, H-bridge) PWM 18, INA 23, INB 24, ไฟ 6 V แยก GND ร่วมกับ Pi
- ทิศ: INA=1 INB=0 หมุนทางหนึ่ง สลับกันหมุนอีกทาง ความเร็วจาก duty PWM 50% @ 1 kHz, `MOTOR_UP_DIR` ใน `.env` บอกว่าทิศไหนคือยก
- Limit switch 2 ตัวต่อแบบ **NC + pull-up**: ปกติวงจรปิดขาเป็น LOW, ถูกกด **หรือสายหลุด** ขาเป็น HIGH = หยุด (fail-safe) ขาตาม `config.yaml`: `limit_lower: 6` (ตัวที่ถูกกดตอนราบ), `limit_upper: 5` (ตอน 45°) (docstring บนสุดของ `motor.py` ยังเขียนสลับกัน ให้ถือ config เป็นหลัก)
- `_move()` (ลูปทุก 5 ms):
  - ก่อนหมุน: สวิตช์สองตัวทำงานพร้อมกัน = สายหลุด → fault (กันกรณีสายตัวบนหลุดตอนเตียงราบแล้วเข้าใจผิดว่ายกแล้ว)
  - ถึงตำแหน่งอยู่แล้ว → ไม่หมุน
  - หยุด 0.2 s ก่อนกลับทิศ (คำเตือนในคู่มือบอร์ด), ramp ความเร็ว 0.3 s (ลดกระชาก)
  - ชนสวิตช์ทิศที่ไป → หยุด, เกิน `timeout_s` 5 s → หยุด + **fault**
- `go()` ใช้ `lock.acquire(blocking=False)`: มีคำสั่งซ้อนตอนกำลังหมุน → ตอบ `busy` ทันที (edge test E2)
- สถานะ `fault` ค้างไว้ ปฏิเสธทุกคำสั่งจนกว่าจะกด `reset` จาก Dashboard (ต้องให้คนมาดูก่อน)
- ตอนเปิด Gateway จะลดเตียงลงราบก่อน (homing) เพื่อให้รู้ตำแหน่งจริง
- ผลวัด (`bedtest.py cycle`, n = 20): ยก 1.13 s, ลด 1.20 s ไม่มี fault

### 5.4 `env_sensors.py`: เซนเซอร์ห้อง
- **DHT22** อ่านผ่าน kernel driver (`dtoverlay=dht11,gpiopin=4`) จาก sysfs `/sys/bus/iio/...` เพราะ DHT22 ใช้สัญญาณ 1 สายที่จับเวลาระดับไมโครวินาที Linux ทำใน user space ไม่แม่น ให้ driver ใน kernel ทำแทน
  - อ่านพลาดเป็นปกติ (~2–3 ใน 5 ครั้ง) จึงลองซ้ำ 3 ครั้งต่อรอบ เว้น 2.1 s ใช้ค่าล่าสุดแทน พลาดติดกันครบ 3 รอบค่อยเป็น `null` + `sensor_fault dht22`
- **MQ-135** สัญญาณ analog Pi ไม่มี ADC จึงใช้ **ADS1115** (I2C 0x48, 16 บิต) เขียน register config เอง (single-shot, ±4.096 V) ใน `read_volts()`
  - AO ของ MQ-135 สูงสุด 5 V แต่ ADS1115 ไฟ 3.3 V จึงมี divider 10k/20k ค่าจริง = อ่านได้ × 1.5
  - แปลงเป็น ppm ไม่แม่น (ต้อง calibrate กับก๊าซจริง) จึงรายงานเป็น **ดัชนี = V / V_อากาศสะอาด** (1.0 = ปกติ)

### 5.5 `cloud.py` + `store_forward.py`: ส่งขึ้น Firebase แบบไม่หาย
- ทุกการเขียนผ่าน `Outbox` (SQLite `outbox.db`) **เขียนลงไฟล์ก่อนเสมอ** แล้ว worker ค่อยส่ง
  - ส่งไม่ได้ (เน็ตหลุด, timeout) → รอ backoff 1, 2, 4, ... สูงสุด 30 s แล้วลองใหม่
  - Pi ดับ/รีบูต ข้อมูลยังอยู่ในไฟล์ เปิดมาส่งต่อ (F4)
  - op `update` (ค่า `live/*`) เก็บเฉพาะค่าล่าสุดต่อ path (ค่าเก่าไม่มีประโยชน์) op `push` (`history`, `events`) เก็บครบห้ามทิ้ง
  - มี `threading.Lock` เพราะ thread มอเตอร์ก็เขียนสถานะพนักพิงเข้าคิว (บั๊กที่เจอใน F4 แล้วแก้)
- `on_fsr()` เขียน `live/fsr` ทุกวินาที แต่ลง `history` แค่ทุก 10 s (ลดปริมาณ)
- `listen_commands()` ฟัง `commands/backrest` คำสั่งเก่ากว่า 30 s ไม่ทำ (กันเน็ตกลับมาแล้วเตียงขยับเองตามคำสั่งค้าง)
- `main.py` มี `watch_listener()` เช็กทุก 5 s ว่า thread รับคำสั่งของ firebase-admin ยังมีชีวิต ถ้าตายตอนเน็ตหลุดก็เปิดใหม่ (บั๊กจริงที่เจอ 5 ธ.ค.)

### 5.6 รันอย่างไร
- systemd `smartbed-gateway.service` และ `smartbed-notifier.service` เปิดเองตอนบูต รีสตาร์ตเองถ้า crash
- ทดสอบบนโน้ตบุ๊ก: `python gateway/main.py --dry-run --no-hw -v` (ไม่ต่อ Firebase, มอเตอร์จำลอง `FakeIO`)

---

## 6. Firebase (`beds/bed01/`)

```
live/        ค่าล่าสุด (update ทับ)   fsr/<จุด>{raw,dwell_min}, vitals{body_c,room_c,humidity,aq},
                                     audio{label,conf}, backrest{state,updated}, nodes/<node>{online,last_seen}, updated
history/<yyyy-mm-dd>/<pushId>       ข้อมูลดิบทุกข้อความ {ts,node,type,data} (M5) fsr ทุก 10 s, ห้องเป็น type env
events/<pushId>                     {type,severity,ts,detail,ack}
commands/backrest                   {action:up|down|reset, by, ts, status:pending|done|rejected, reason, done_ts}
```

### Security (E5) `database.rules.json`
- อ่านได้เฉพาะคนที่ login (`auth != null`)
- `live`, `history`, `events` **เว็บเขียนไม่ได้** มีแต่ Gateway ที่ใช้ service account (สิทธิ์ admin ข้าม rules) เขียนได้
- `events/<id>/ack` เขียนได้ครั้งเดียว (`!data.exists()`) กดรับทราบซ้ำทับคนแรกไม่ได้
- `commands` คนที่ login เขียนได้ (กดปุ่มบน Dashboard)
- `history/$day` และ `events` มี `.indexOn: ts` ให้ query ตามเวลาเร็ว
- การเชื่อมต่อทั้งหมดเป็น HTTPS/TLS, service account อยู่บน Pi ที่ `/etc/smartbed/sa.json` (chmod 600) ไม่อยู่ใน git

---

## 7. Dashboard (`dashboard/`)

- `app.js`: login Email/Password (Firebase Auth) → เปิด `onValue()` ฟัง `live/*` และ events 50 อันล่าสุด (realtime, ไม่ต้อง refresh) logout ก็ปิด listener ทั้งหมด
- `render.js`: วาดภาพคนบนเตียง 6 จุด สีตาม dwell (เขียว → เหลืองที่ครึ่งเกณฑ์ → แดงที่ 120 นาที), ค่าห้อง, สถานะ node ถ้า `live/updated` เก่ากว่า 10 s ขึ้นว่า Gateway ขาดการเชื่อมต่อ
- `control.js`: ปุ่มยก/ลด/รีเซ็ต มี dialog ยืนยัน เขียน `commands/backrest` เป็น `pending` แล้วรอ Gateway ตอบ ไม่ตอบใน 10 s ขึ้น "Gateway ไม่ตอบ", แปล reason (`busy`, `fault`, `motor_fault`) เป็นภาษาไทย, ปิดปุ่มยกถ้ายกอยู่แล้ว
- `alerts.js`: รายการแจ้งเตือน ยังไม่รับทราบอยู่บน, ปุ่มรับทราบใช้ `runTransaction` (มีคนกดก่อนแล้วไม่ทับ), critical ใหม่มีเสียงบี๊บ (Web Audio 880 Hz) snapshot แรกตอนเปิดหน้าไม่ดัง
- `history.js`: กราฟย้อนหลัง ใช้ `get()` ครั้งเดียว (history วันละหลายหมื่นแถว ไม่ฟังแบบ realtime) แล้ว downsample ก่อนวาด
- ทุกค่าจากฐานข้อมูลใส่ด้วย `textContent` ไม่ใช้ `innerHTML` กัน XSS

---

## 8. Telegram Notifier (`notifier/notifier.py`) process แยกบน Pi

- ฟัง `events/` ใน Firebase event ใหม่ → ส่งเข้ากลุ่ม Telegram พร้อมปุ่ม "รับทราบ" (ตอนเริ่มไม่ส่ง event เก่า)
- กดปุ่ม → เขียน `events/<id>/ack` ด้วย transaction แล้วแก้ข้อความเป็น "✅ รับทราบโดย ..." ถ้ากดรับทราบจาก Dashboard ข้อความใน Telegram ก็เปลี่ยนเหมือนกัน (จำ event → message id ใน `notifier.db`)
- **critical ที่ยังไม่มีคนรับทราบ ส่งซ้ำทุก 120 s สูงสุด 5 ครั้ง** warn ส่งครั้งเดียว
- ส่งไม่สำเร็จ (เน็ตหลุด) ลองใหม่ทุก 10 s
- จด latency (เวลา event → ส่ง Telegram สำเร็จ) ลง `latency.csv` ใช้วัดผล
- callback ของ firebase-admin อยู่ใน thread ของมันเอง notifier แค่จดเวลาแล้วส่งเข้า event loop (`run_coroutine_threadsafe`) งานจริงทำใน thread เดียว ไม่ต้องใช้ lock
- **ทำไม Telegram ไม่ใช่ LINE (ตาม proposal)?** LINE Notify ปิดบริการแล้ว Telegram Bot API ฟรี มีปุ่ม inline ให้กดรับทราบได้

---

## 9. เล่าเส้นทางข้อมูล 4 สถานการณ์ (ตอบได้ถ้าถูกถาม "อธิบาย flow")

### A. ผู้ป่วยสำลัก (AI closed loop, M4)
1. INMP441 → `audio_task` เก็บเสียง → ทุก 0.5 s `infer_task` รันโมเดล (~310 ms)
2. `report_task` นับไอครบ 3 ครั้งใน 8 s → `net_send("audio", choke, front=true)` แซงคิว
3. UDP → Gateway `receiver` ตอบ ACK → `rules.on_message` เห็น `choke` conf ≥ 0.40
4. สร้าง event `choke` (critical) เข้า outbox **และ** สั่ง `motor.go("up")` ทันที (ไม่รอ Cloud)
5. Firebase `events/` → Notifier ส่ง Telegram (เฉลี่ย 3.12 s, ไม่นับครั้งแรก 2.70 s) + Dashboard ดังบี๊บ
6. ไม่มีคนกดรับทราบ → ส่งซ้ำทุก 2 นาที

### B. ดึงสายฉุกเฉิน (interrupt, E2)
ISR → cordTask → emergency แซงหน้าคิว ส่งซ้ำไม่จำกัด → Gateway event `pull_cord` critical → Telegram เฉลี่ย 1.90 s (เป้า ≤ 2 s ผ่าน)

### C. นอนทับนาน (pressure)
Node1 นับ dwell → จุดไหนถึง 120 นาที → Gateway event `pressure` + ยกพนักพิง → เดโม (time_scale 60) ยกใน 1.21 s, Telegram 3.20 s

### D. เน็ต/ไฟมีปัญหา (failure tests 4 ธ.ค.)
| กรณี | เกิดอะไรขึ้น |
| --- | --- |
| F1 ปิด Hotspot 1 นาที | node_offline หลัง 31–32 s, Node ต่อกลับเอง, outbox ส่งที่ค้าง 39–47 ข้อความ |
| F2 ตัดอินเทอร์เน็ต 70 s (Wi-Fi ยังอยู่) | Gateway ยังตัดสินและสั่งเตียงได้ history ครบ 77/77 |
| F3 ถอด MLX90614 | sensor_fault ใน ~20 s ส่ง `null` ไม่ใช่ค่าขยะ |
| F4 ดึงปลั๊ก Pi | กลับมาเองใน ~25 s outbox รอด (ต้องใช้อะแดปเตอร์ไฟพอ 5.1 V 3 A) |
| F5 ถอดสาย limit แล้วสั่งยก | ไม่หมุน → fault → Telegram 2.31 s |
| F6 มอเตอร์หมุนไม่ถึง limit | timeout 5 s → fault ปฏิเสธคำสั่งจนกด reset |

---

## 10. ตารางเกณฑ์วิชา

| ข้อ | ทำแล้วด้วยอะไร | ไฟล์ |
| --- | --- | --- |
| M1 ≥5 ชนิดเซนเซอร์ | FSR402, INMP441, MLX90614, DHT22, MQ-135 | node1, node2, gateway/env_sensors.py |
| M2 actuator | มอเตอร์ JGY-370 ยกพนักพิง | gateway/motor.py |
| M3 node → gateway | UDP + ACK บน Wi-Fi | node1/main.cpp, node2/net.h, gateway/receiver.py |
| M4 AI closed loop | ไอ 3 ครั้ง → choke → ยกเตียงเอง | node2 + gateway/rules.py |
| M5 raw data + กราฟ | `history/` + `dashboard/history.js` | cloud.py |
| M6 แจ้งเตือน | Telegram + ปุ่มรับทราบ + ส่งซ้ำ | notifier/ |
| M7 safety | limit switch NC, timeout 5 s, fault ค้าง, หยุดก่อนกลับทิศ | gateway/motor.py |
| M8 ทุกคน commit | Git history | - |
| E1 RTOS | 5 task, 2 core, priority, queue, notification | node2 cough_detector.ino |
| E2 Interrupt | ISR สายดึง → task notification | node1/main.cpp:78, :246 |
| E4 Reliable comm | ACK/retry, dedup 50 seq, SQLite outbox | node1, node2/net.h, receiver.py, store_forward.py |
| E5 Security | HTTPS/TLS, service account, Auth, Rules, ไม่มี secret ใน repo | cloud.py, database.rules.json |
| E7 On-device AI | CNN int8 29.8 KB บน ESP32-S3 | node2/ |
| E8 Low-level driver | MLX90614 SMBus + PEC CRC-8 เขียนเอง | node2/.../mlx90614.h |

### ผลวัด (รายงานตาราง 5)
| ตัวชี้วัด | ผล | เป้า | ผ่าน? |
| --- | --- | --- | --- |
| choke → Telegram | 3.12 s (2.29–6.81) n=10 | ≤ 3 s | เกินเล็กน้อย (ตัดครั้งแรกเหลือ 2.70) |
| pull cord → Telegram | 1.90 s (1.27–3.63) n=8 | ≤ 2 s | ผ่าน |
| ยก / ลดพนักพิง | 1.13 / 1.20 s n=20 | ≤ 5 s | ผ่าน |
| Delivery Wi-Fi จริง | 100% / 100% | ≥ 99% | ผ่าน |
| Delivery loss 30% | 100% ทุกรอบ (5 รอบ) | ≥ 99% | ผ่าน |
| Uptime 24 ชม. | 100% ทั้ง 3 ตัว, 137,064 ข้อความ ACK ครบ | ≥ 99% | ผ่าน |
| MLX90614 vs ปรอท | −2.04 °C (ชดเชย +2.0 แล้วต่าง ≤ 0.46) | ≤ 0.5 °C | ไม่ผ่านก่อนชดเชย |
| Recall choke ทั้งระบบ | ~2/14 | ≥ 90% | ไม่ผ่าน |

---

## 11. คำถามที่น่าจะโดนถาม + คำตอบ

**ทำไมใช้ UDP ไม่ใช้ TCP หรือ MQTT?**
UDP เบา ไม่ต้องรักษา connection ตอน Wi-Fi หลุดแล้วกลับมาไม่ต้องต่อใหม่ และเราอยากเขียน reliability เอง (ACK/retry/dedup) ซึ่งเป็นเกณฑ์ E4 ควบคุมได้ว่า emergency ส่งไม่จำกัดและแซงคิว ถ้าใช้ MQTT ต้องมี broker อีกตัว และ QoS 1 ก็ทำสิ่งเดียวกับที่เราทำแต่ซ่อนอยู่ในไลบรารี TCP ถ้าสายหลุดจะค้างรอ timeout นาน

**ACK หายแล้ว Node ส่งซ้ำ Gateway จะนับซ้ำไหม?**
ไม่ Gateway จำ seq 50 ค่าล่าสุดต่อ node ซ้ำก็ตอบ ACK ใหม่แต่ไม่ประมวลผล (`receiver.py` บรรทัด 36)

**ทำไมต้องมีทั้ง ESP32 และ Pi?**
Node ต้องอยู่ที่เตียง ใช้ไฟน้อย อ่าน ADC/I2S ได้ตรงและ realtime รัน TinyML ได้ ส่วน Pi เป็น Gateway ต่อ Cloud ผ่าน HTTPS, มี SQLite เก็บข้อมูลตอนเน็ตหลุด, คุมมอเตอร์ และรัน Python ได้ง่าย

**เน็ตหลุด เตียงยังทำงานไหม?**
ยัง Gateway ตัดสินใจเอง ข้อมูลรอใน outbox ค่อยส่งตอนเน็ตกลับ (F2 ตัดเน็ต 70 s history ครบ 77/77) แต่ Telegram/Dashboard จะเห็นช้าจนเน็ตกลับ

**Wi-Fi หลุด (Node คุยกับ Gateway ไม่ได้)?**
Node เก็บในคิว 20 ข้อความ ต่อใหม่ทุก 5 s เกินคิวทิ้ง fsr เก่า (ค่าล่าสุดสำคัญกว่า) แต่ emergency ไม่ทิ้ง Gateway เห็นเงียบเกิน 30 s แจ้ง node_offline

**ถ้าสาย limit switch หลุด?**
ต่อแบบ NC สายหลุดอ่านได้เหมือนถูกกด มอเตอร์จึงหยุด ถ้าสองตัวทำงานพร้อมกัน = ผิดปกติแน่ → fault (F5) ไม่ใช่ปล่อยให้หมุนต่อจนพัง

**ถ้ามอเตอร์หมุนแต่เตียงไม่ขึ้น (แกนลื่น)?**
เกิน 5 s ไม่ถึงสวิตช์ → หยุด + fault ปฏิเสธคำสั่งจนกว่าคนจะกด reset (F6) ยกปกติใช้ ~1.1 s จึงเผื่อไว้ 4 เท่า

**ไฟดับตอนเตียงยกอยู่ เตียงร่วงไหม?**
ไม่ มอเตอร์ worm gear ล็อกตัวเอง (หมุนกลับจากฝั่งเพลาไม่ได้) เปิดเครื่องใหม่ Gateway จะลดลงราบก่อน (homing)

**ทำไม recall choke ต่ำ (2/14) ทั้งที่โมเดลได้ 98%?**
โมเดลแม่นต่อหน้าต่าง (ไอแต่ละครั้งมั่นใจ 0.81–0.99) ปัญหาอยู่ที่กฎนับไอ หน้าต่าง 1 s เลื่อนทีละ 0.5 s ไอติดกันเร็วกว่า ~2 s ถูกรวมเป็นครั้งเดียว ไอห่างเกิน ~2.5 s ครั้งที่สามหลุดกรอบ 5 s ช่วงที่นับได้จึงแคบมาก บวกกับสายไมค์บนบอร์ดทดลองหลวม แผนแก้: ขยายกรอบเป็น ~8 s และแยกไอที่ติดกันด้วยการหาจุดดับของพลังงานเสียง

**3 คลาส แต่ส่ง choke ได้ยังไง?**
choke = ไอ 3 ครั้งใน 8 s (กฎใน `report_task`) ไม่ใช่คลาสของโมเดล

**ทำไม int8?**
ขนาดเล็กลง ~4 เท่า (29.8 KB) คำนวณด้วยจำนวนเต็มเร็วกว่า float ความแม่นลดไม่ถึง 0.5 จุด% ใส่ใน SRAM/PSRAM ของ ESP32-S3 ได้สบาย

**ทำไมต้อง PSRAM?**
ring buffer เสียง 2 s และบัฟเฟอร์ front end ใช้หลายสิบ KB ถ้าใส่ SRAM ภายในจะเบียด Wi-Fi stack และ tensor arena 96 KB บอร์ด N16R8 มี PSRAM 8 MB

**PEC คืออะไร ทำไมต้องมี?**
Packet Error Code = CRC-8 ที่ MLX90614 ส่งมาท้ายข้อมูล เราคำนวณเองแล้วเทียบ ถ้าไม่ตรงแปลว่าบิตเพี้ยนระหว่างทาง (สายยาว, noise) ทิ้งค่านั้นแทนที่จะรายงานอุณหภูมิผิด

**ทำไม MLX ต่างจากปรอท 2 องศา?**
วัดผิวหน้าผาก (ต่ำกว่าอุณหภูมิแกนกาย) และอยู่ห่าง 2–3 ซม. ค่าที่ได้ต่ำกว่าแบบคงที่ (SD 0.28 °C) จึงชดเชย +2.0 °C ที่ Gateway แต่ค่าชดเชยหามาจากข้อมูลชุดเดียวกัน ต้องวัดชุดใหม่ยืนยัน

**ปลอดภัยแค่ไหน ใครก็เข้า Dashboard สั่งเตียงได้ไหม?**
ต้อง login, Rules บังคับ `auth != null`, เว็บเขียน live/history/events ไม่ได้ เขียนได้แค่ `commands` และ `ack`, Gateway ใช้ service account บน Pi เท่านั้น, ทุกอย่างผ่าน HTTPS, ไม่มีรหัส Wi-Fi/key ใน git (`.gitignore` + hook) ข้อจำกัดคือ UDP ใน Wi-Fi วงในยังไม่เข้ารหัส/ยืนยันตัวตน

**คำสั่งค้างตอนเน็ตหลุด แล้วเน็ตกลับมาเตียงจะขยับเองไหม?**
ไม่ คำสั่งเก่ากว่า 30 s ถูกตอบ `rejected: stale`

**สั่งยกสองครั้งพร้อมกัน (กฎ + Dashboard)?**
อันที่สองได้ `busy` (lock แบบไม่รอ) edge test E2

**ทำไม DHT22 อ่านผ่าน kernel driver?**
DHT22 ใช้สัญญาณจับเวลาระดับ µs Python ใน Linux โดน scheduler ขัดจังหวะ อ่านพลาดบ่อย ให้ driver ใน kernel จับเวลาแทน แล้วเราลองซ้ำ + ใช้ค่าล่าสุด

**ทำไมต้องมี ADS1115?**
Raspberry Pi ไม่มี ADC ในตัว MQ-135 ให้สัญญาณ analog

**รองรับหลายเตียง/หลาย Node ไหม?**
path ใน Firebase มี `bed_id` (`beds/bed01/`) และ Gateway เก็บสถานะแยกต่อ node อยู่แล้ว ทดสอบเพิ่ม node3 ด้วย `node_sim.py --node node3` ได้

**ทดสอบ loss 30% ยังไง?**
`tools/node_sim.py --host 127.0.0.1 --loss 0.3` (Node จำลองทิ้งข้อความขาไป 30%) คู่กับ `tools/gw_sim.py --quiet` (Gateway จำลอง ไม่ทิ้งเพิ่ม) 5 รอบ รอบละ ~5 นาที (~325 ข้อความ) Gateway ได้ครบ 100% ทุกรอบ ไม่มี seq ขาด (1,625 จาก 1,626 ข้อความ อันสุดท้ายยังส่งไม่เสร็จตอนกด Ctrl+C) ส่วนตัวนับฝั่ง Node ได้ 98.34% (97.5–99.1) เพราะ Node นับว่าหายเมื่อไม่ได้ ACK ครบ 5 retry ทั้งที่ Gateway ได้ข้อมูลแล้ว นอกจากนี้มี stress test ที่ตั้ง `gw_sim.py --drop 0.3 --ack-drop 0.1` ซ้อนอีกชั้น (ขาไปหายราว 51%) ได้ 97.82% หลักฐาน: `docs/evidence/2026-12-06_loss30_sim.md`

**uptime 24 ชม. วัดยังไง?**
`tools/metrics.py` ดึง `history/` ช่วงนั้น ถ้าแหล่งไหนไม่มีข้อมูลเกิน 30 s นับว่าล่ม ได้ 100% ทั้ง Gateway, Node1, Node2 (`docs/evidence/2026-12-06_24h_run.md`)

**ข้อจำกัด / ถ้าทำต่อจะทำอะไร?**
recall choke, FSR แค่ 6 จุด (ยังไม่ตรวจสาย FSR หลุด `faults` ของ Node1 ยังว่าง), ไม่มี current sensing ตัดมอเตอร์ตอนติดขัด (มีวงจรต่อ A1 แต่ยังไม่ใช้ในกฎ), UDP ในวงยังไม่เข้ารหัส, Pi ต้องใช้อะแดปเตอร์ 5.1 V 3 A (ไฟตกทำให้บูตวน, F4), ยังไม่ได้ทดสอบกับผู้ป่วยจริง
