# Related Work: งานและระบบที่ใกล้เคียง (สำหรับรายงานหัวข้อ 2)

รวบรวม 5 ธ.ค. 2026 สำหรับเขียนหัวข้อ 2 "Related Work and Similar Solutions" (1 หน้า) และใช้ซ้ำในหัวข้อ 5 Discussion
โครงรายงานทั้งหมดอยู่ใน `docs/final-submission-plan.md` ตัวเลขผลทดสอบของเราอยู่ใน `docs/sirapop-final-tasks.md`

**ก่อนอ้างอิง:** เปิดลิงก์อ่านเองทุกอัน ตรวจชื่อผู้แต่ง ปี และชื่อวารสารให้ถูก แล้วค่อยใส่ในรายการอ้างอิง ข้อความสรุปด้านล่างเป็นสรุปย่อ ไม่ใช่คำพูดจากต้นฉบับ

## สรุปสั้น

ยังไม่เจองานที่รวมทุกอย่างไว้ในระบบเดียวเหมือนของเรา ส่วนใหญ่ทำได้ทีละส่วน
- วัดแรงกดเพื่อกันแผลกดทับ: มีหลายงาน แต่ส่วนใหญ่แค่แสดงผลหรือแจ้งเตือน ไม่ได้ลงมือทำอะไรกับเตียง
- ตรวจเสียงไอบนไมโครคอนโทรลเลอร์ (TinyML): มีหลายงาน แต่เป็นงานตรวจไออย่างเดียว ไม่ได้ต่อกับเตียง
- ยกหัวเตียงกันสำลัก: เป็นคำแนะนำทางการแพทย์ แต่ยังไม่เจอระบบที่ยกเองอัตโนมัติจากเสียง

**จุดต่างของเรา:** แรงกดสะสมรายจุด + ตรวจไอ/สำลักบนบอร์ด (ไม่ใช้เน็ต) + ยกพนักพิงเอง (closed loop) + สายดึงฉุกเฉิน + เน็ตหลุดข้อมูลไม่หาย (store-and-forward) ในระบบเดียว

---

## 1. วัดแรงกดเพื่อกันแผลกดทับ (ใกล้เราที่สุด)

| งาน | ทำอะไร | ต่างจากเรายังไง | ลิงก์ |
| --- | --- | --- | --- |
| งานวิจัยไทย (ThaiJO) | ESP32-WROOM32 + force sensor 40 ตัว + machine learning ทำแผ่นรองราคาถูก แจ้งผู้ดูแลเพื่อกันแผลกดทับ | **ใกล้เราที่สุด** ใช้ ESP32 เหมือนกัน แต่ไม่มีการยกเตียง ไม่มีตรวจเสียง | [li01.tci-thaijo.org](https://li01.tci-thaijo.org/index.php/sehs/article/download/242351/170428) |
| โปรเจคนักศึกษา NTU สิงคโปร์ | เซนเซอร์แรงกดนับเวลาที่อยู่ท่าเดิม แจ้งผู้ดูแลแบบ real-time ปรับเกณฑ์ได้ | คล้ายตัวนับ dwell ของเรา แต่แจ้งเตือนอย่างเดียว | [blogs.ntu.edu.sg](https://blogs.ntu.edu.sg/ps5888-2025-g15/project-overview) |
| Smart mat จาก Velostat (University of Sydney, arXiv) | ใช้ Velostat ทำตาราง FSR ดูท่านอน แสดงให้พยาบาลเห็นว่ากดทับตรงไหน | ความละเอียดสูงกว่า (เป็นตาราง) แต่แสดงผลอย่างเดียว | [arxiv.org/pdf/2207.03643](https://arxiv.org/pdf/2207.03643) |
| ระบบเซนเซอร์ผ้า + แอปมือถือ (Sensors, 2020) | เซนเซอร์แรงกดแบบผ้า ดูว่าผู้ป่วยขยับตัวบ่อยแค่ไหน ส่งข้อมูลเข้าแอป | ผู้เขียนระบุว่าไม่ได้แยกท่านอน ดูแค่การขยับ | [pmc.ncbi.nlm.nih.gov/articles/PMC7795588](https://pmc.ncbi.nlm.nih.gov/articles/PMC7795588) |
| PUMP (ทดสอบทางคลินิก) | เซนเซอร์ที่เตียงตรวจว่าผู้ป่วยไม่ได้พลิกตัว แล้วแจ้งพยาบาล ทดสอบในโรงพยาบาลจริง | ทดสอบกับผู้ป่วยจริง (เรายังไม่ได้) แต่แจ้งเตือนอย่างเดียว | [pmc.ncbi.nlm.nih.gov/articles/PMC6922059](https://pmc.ncbi.nlm.nih.gov/articles/PMC6922059) |

## 2. ระบบที่มีขายจริง (ใช้ในตารางเทียบ)

| ระบบ | ทำอะไร | ผลที่มีรายงาน | ลิงก์ |
| --- | --- | --- | --- |
| **ForeSite PT (XSENSOR)** | แผ่นคลุมที่นอนมีเซนเซอร์ 6,136 จุด วัดแรงกด 0–200 mmHg ทุก 1 วินาที แสดงแผนที่แรงกดข้างเตียง | งานทดลองแบบสุ่ม (RCT) ผู้ป่วย 678 คน ปี 2023: **ไม่ช่วยลดแรงกด** | [pmc.ncbi.nlm.nih.gov/articles/PMC10238950](https://pmc.ncbi.nlm.nih.gov/articles/PMC10238950) |
| **Wellsense M.A.P.** | ระบบวัดแรงกดข้างเตียงแบบต่อเนื่องตัวแรก ใช้ใน ICU | งานใน ICU ผู้ป่วย 627 คน รายงานว่าแผลกดทับลดลง แต่เทียบกับข้อมูลย้อนหลัง หลักฐานจึงอ่อนกว่า RCT | [hmpgloballearningnetwork.com](https://www.hmpgloballearningnetwork.com/site/wounds/article/continuous-bedside-pressure-mapping-system-prevention-pressure-ulcer-development-medical-icu) |
| ที่นอนลมแบบสลับแรงดัน | สลับลมเป็นช่วง ๆ ลดแรงกด | ราคาถูก ไม่มีข้อมูล ไม่มีแจ้งเตือน | หาแหล่งอ้างอิงเพิ่ม (เว็บผู้ผลิตหรือรีวิว) |
| ระบบ nurse call / แผ่นแจ้งเตือนลุกจากเตียง | ผู้ป่วยกดเรียก หรือแจ้งเมื่อลุกจากเตียง | แจ้งเตือนอย่างเดียว ผู้ป่วยต้องกดเองได้ | หาแหล่งอ้างอิงเพิ่ม |

**ใช้ในหัวข้อ 5 Discussion ได้:** ForeSite แสดงว่าแค่โชว์ข้อมูลแรงกดให้ดูอย่างเดียวไม่พอ ต้องมีการแจ้งเตือนและลงมือทำด้วย ระบบเราแจ้งเตือน + ยกพนักพิงเองเมื่อกดทับครบเวลา

## 3. ตรวจเสียงไอบนไมโครคอนโทรลเลอร์ (เทียบกับ Node2, เกณฑ์ E7)

| งาน | ทำอะไร | ลิงก์ |
| --- | --- | --- |
| Edge Impulse บน Arduino Nano BLE Sense | ตรวจไอ real-time ใช้ RAM ไม่ถึง 20 kB ใช้ MFCC + CNN 2 มิติ วิธีคล้าย Node2 มาก | [hackster.io](https://www.hackster.io/edge-impulse/cough-detection-with-tinyml-on-arduino-417f37) |
| Edge Impulse paper | งานเขียนเรื่องตัวจำแนกเสียงไอสำหรับอุปกรณ์ขนาดเล็ก | [edgeimpulse.com (PDF)](https://www.edgeimpulse.com/blog/content/files/601331581ba868154325e525/6509bff988b8dffade126faa_towards-20a-20neural-20cough-20classifier-20for-20edge-20devices.pdf) |
| TI บน MSPM0G5187 | จำแนก ไอ / ไม่ใช่ไอ รันบน NPU ของชิป | [software-dl.ti.com](https://software-dl.ti.com/C2000/esd/mcu_ai/user_guide/examples/cough_detection.html) |
| Cough-E (งานวิจัย) | ใช้เสียง + accelerometer รันบน ARM Cortex-M33 ได้ F1 0.78 ประหยัดพลังงานกว่าใช้เสียงอย่างเดียว | [arxiv.org/html/2410.24066v1](https://arxiv.org/html/2410.24066v1) |

**เขียนเทียบยังไง:** งานเหล่านี้ตรวจ "ไอ" อย่างเดียว ของเราเอาผลตรวจไอไปตัดสินว่าสำลัก (ไอ 3 ครั้งใน 8 วินาที) แล้วสั่งยกพนักพิงต่อ เป็นจุดต่าง
**ระวังเรื่องตัวเลข:** แต่ละงานวัดคนละแบบ เทียบความแม่นตรง ๆ ไม่ได้ ให้แยก 2 ตัวเลขของเรา คือ (1) ความแม่นของโมเดลต่อหน้าต่างเสียงจากชุดทดสอบ และ (2) การตรวจ choke ทั้งระบบจากการทดสอบจริง 5 ธ.ค. (ติดประมาณ 2 จาก 14 ครั้ง ไวต่อจังหวะไอ)

## 4. ยกหัวเตียงกันสำลัก (เหตุผลที่เรายกพนักพิง 45°)

| แหล่ง | ใจความ | ลิงก์ |
| --- | --- | --- |
| AHRQ สรุปงานวิจัยเรื่องยกหัวเตียง | CDC แนะนำยกหัวเตียง 30–45° เพื่อกันสำลักในผู้ป่วยใส่เครื่องช่วยหายใจ ผู้ป่วยที่นอนราบ 0° เกิดปอดอักเสบและเสียชีวิตมากกว่ายก 45° | [ahrq.gov](https://www.ahrq.gov/hai/tools/mvp/modules/technical/head-bed-elevation-lit-review.html) |
| รีวิว Head-of-Bed Elevation (Critical Care Nurse, 2013) | ในทางปฏิบัติยกได้ต่ำกว่าที่แนะนำ งานต่าง ๆ พบว่าทำตามได้แค่ประมาณ 5–70% ของเวลา และระบบวัดอัตโนมัติพบค่าต่ำกว่าที่คนสังเกต | [ovid.com](https://www.ovid.com/journals/ccnu/pdf/10.4037/ccn2013456~head-of-bed-elevation-in-critically-ill-patients-a-review) |

**ใช้เป็นเหตุผล:** คนทำตามคำแนะนำไม่สม่ำเสมอ ระบบที่ยกพนักพิงเองเมื่อตรวจพบสำลักจึงช่วยได้ มุม 45° ของเราอยู่ในช่วงที่แนะนำ

### ข้อควรระวัง (กรรมการอาจถาม)

รีวิวในข้อ 4 ระบุว่าการยกหัวเตียง**ทำให้แรงกดที่ก้นกบและสะโพกเพิ่มขึ้น** และผู้ป่วยจะไถลลงปลายเตียง มุมที่ดีที่สุดระหว่างกันสำลักกับกันแผลกดทับยังไม่มีข้อสรุป
กฎ `pressure_action: raise` ของเรายกพนักพิงเมื่อกดทับครบ 120 นาที จึงอาจถูกถามว่ายกแล้วแรงกดย้ายไปลงสะโพกหรือเปล่า

แนวตอบ / เขียนในรายงาน:
- การยกเป็นการเปลี่ยนท่าเพื่อย้ายจุดรับน้ำหนัก ไม่ใช่การรักษาแผล ระบบแจ้ง Telegram ให้ผู้ดูแลมาพลิกตัวพร้อมกัน
- FSR ยังนับเวลากดทับที่สะโพกต่อหลังยก ถ้าสะโพกกดทับนานก็แจ้งเตือนอีก
- เขียนเป็นข้อจำกัดและงานต่อ: ควรทดสอบกับผู้ป่วยจริงว่าแรงกดย้ายไปที่ไหน, ทางเลือกคือแจ้งพลิกตัวรายจุดแทนการยก

---

## ตารางเทียบสำหรับรายงาน (ร่าง ปรับได้)

ตรงกับตารางในสไลด์หน้าสรุป

| | แรงกดรายจุด | แจ้งผู้ดูแล | ตรวจสำลัก | ยกเตียงเอง | ทำงานตอนเน็ตหลุด |
| --- | --- | --- | --- | --- | --- |
| ที่นอนลมสลับแรงดัน | – | – | – | – | ไม่เกี่ยว |
| แผ่นแจ้งเตือนลุกจากเตียง / nurse call | – | ✓ | – | – | – |
| ForeSite PT / Wellsense M.A.P. | ✓ (ละเอียดกว่าเรามาก) | ✓ | – | – | – |
| งาน ESP32 + force sensor (ThaiJO) | ✓ | ✓ | – | – | – |
| ตรวจไอบน MCU (Edge Impulse, TI) | – | – | ตรวจไอ | – | ✓ (บนบอร์ด) |
| **ระบบของเรา** | ✓ (6 จุด) | ✓ Telegram + Dashboard | ✓ บนบอร์ด | ✓ พนักพิง 45° | ✓ Gateway ตัดสินเอง + outbox |

ควรเพิ่มคอลัมน์ "ราคาโดยประมาณ" ถ้าหาราคาได้ (ของเราดูจาก BOM)

## รายการอ้างอิง (ใส่รูปแบบให้ตรงที่วิชากำหนด เช่น IEEE)

1. งานวิจัย ESP32 force-sensor mat, ThaiJO: https://li01.tci-thaijo.org/index.php/sehs/article/download/242351/170428
2. NTU PS5888 2025 Group 15, Project Overview: https://blogs.ntu.edu.sg/ps5888-2025-g15/project-overview
3. Velostat smart mat, arXiv 2207.03643: https://arxiv.org/pdf/2207.03643
4. Textile pressure IoT system, Sensors (PMC7795588): https://pmc.ncbi.nlm.nih.gov/articles/PMC7795588
5. PUMP clinical study (PMC6922059): https://pmc.ncbi.nlm.nih.gov/articles/PMC6922059
6. Continuous bedside pressure mapping RCT, 2023 (PMC10238950): https://pmc.ncbi.nlm.nih.gov/articles/PMC10238950
7. Wellsense M.A.P. in medical ICU, Wounds: https://www.hmpgloballearningnetwork.com/site/wounds/article/continuous-bedside-pressure-mapping-system-prevention-pressure-ulcer-development-medical-icu
8. Edge Impulse, Cough detection with TinyML on Arduino: https://www.hackster.io/edge-impulse/cough-detection-with-tinyml-on-arduino-417f37
9. Texas Instruments, Cough Detection example: https://software-dl.ti.com/C2000/esd/mcu_ai/user_guide/examples/cough_detection.html
10. Cough-E, arXiv 2410.24066: https://arxiv.org/html/2410.24066v1
11. AHRQ, Head-of-Bed Elevation literature review: https://www.ahrq.gov/hai/tools/mvp/modules/technical/head-bed-elevation-lit-review.html
12. Head-of-Bed Elevation in Critically Ill Patients: A Review, Critical Care Nurse 2013: https://www.ovid.com/journals/ccnu/pdf/10.4037/ccn2013456~head-of-bed-elevation-in-critically-ill-patients-a-review
