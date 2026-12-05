// Smart Anti-Bedsore Bed: final presentation deck (import into Figma Slides)
const pptxgen = require("pptxgenjs");
const React = require("react");
const RDS = require("react-dom/server");
const sharp = require("sharp");
const QRCode = require("qrcode");
const fa = require("react-icons/fa");
const { applyTheme } = require(process.env.SKILL + "/scripts/apply_theme.js");

const THEME = {
  name: "SmartBed",
  headFontFace: "Leelawadee UI",
  bodyFontFace: "Leelawadee UI",
  colors: {
    dk1: "0B4144", lt1: "FFFFFF", dk2: "456A6D", lt2: "E8F5F2",
    accent1: "1FA595", accent2: "E5484D", accent3: "F0A43A", accent4: "3D8BD9",
    accent5: "8FB3B0", accent6: "0E6E66", hlink: "1FA595", folHlink: "0E6E66",
  },
};
const HEX = THEME.colors;
const GIT = "https://github.com/Hexrtz/Smart-anti-Bedsore";

async function icon(name, color, size = 256) {
  const svg = RDS.renderToStaticMarkup(React.createElement(fa[name], { color: "#" + color, size }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

async function ecg(color, w = 2400, h = 160, opacity = 1) {
  const pts = []; const seg = 300; let x = 0;
  while (x < w) {
    pts.push([x, 100], [x + 110, 100], [x + 125, 88], [x + 140, 100], [x + 160, 100], [x + 172, 112], [x + 186, 20], [x + 200, 140], [x + 214, 100], [x + 240, 100], [x + 258, 82], [x + 278, 100]);
    x += seg;
  }
  const d = "M" + pts.map((p) => p.join(",")).join(" L");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${d}" fill="none" stroke="#${color}" stroke-opacity="${opacity}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
  pres.title = "Smart Anti-Bedsore & Patient Monitoring Bed";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  const W = 13.333;

  // ---------- layouts
  pres.defineSlideMaster({
    title: "TITLE_DARK",
    background: { color: HEX.dk1 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.5, w: 7.6, h: 2.0, fontSize: 42, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 3.6, w: 7.4, h: 0.9, fontSize: 19, color: C.accent1, align: "left", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: HEX.lt2 },
    objects: [
      { image: { x: 0, y: 6.95, w: W, h: 0.42, data: await ecg(HEX.accent1, 2400, 160, 0.35) } },
      { image: { x: 12.15, y: 0.55, w: 0.55, h: 0.55, data: await icon("FaHeartbeat", HEX.accent1) } },
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.4, w: 11.3, h: 0.85, fontSize: 34, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    ],
    slideNumber: { x: 12.3, y: 6.95, w: 0.5, h: 0.35, fontSize: 11, color: C.accent5, align: "right" },
  });
  pres.defineSlideMaster({
    title: "CONTENT_DARK",
    background: { color: HEX.dk1 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.4, w: 12.1, h: 0.85, fontSize: 34, bold: true, color: C.background1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    ],
    slideNumber: { x: 12.3, y: 6.95, w: 0.5, h: 0.35, fontSize: 11, color: C.accent5, align: "right" },
  });

  // ---------- helpers
  const card = (s, x, y, w, h, fill = C.background1, name = "card", shadow = true) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { type: "none" }, objectName: name,
      ...(shadow ? { shadow: { type: "outer", color: HEX.dk1, opacity: 0.14, blur: 10, offset: 3, angle: 90 } } : {}) });
  const circleIcon = async (s, name, x, y, d, bg = C.accent1, fg = "FFFFFF") => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { type: "none" }, objectName: "icon-bg" });
    const p = d * 0.25;
    s.addImage({ data: await icon(name, fg), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: "icon " + name });
  };
  const txt = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, fontSize: 16, color: C.text1, valign: "top", ...o });
  const arrow = (s, x, y, w, h, o = {}) =>
    s.addShape(pres.shapes.LINE, { x, y, w, h, line: { color: HEX.dk2, width: 2, endArrowType: "triangle", ...o }, objectName: "arrow" });

  // =============== 1. Title
  pres.addSection({ title: "Presentation" });
  let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Presentation" });
  s.addText("Smart Anti-Bedsore &\nPatient Monitoring Bed", { placeholder: "title" });
  s.addText("ตรวจแรงกดทับ เสียงสำลัก และไข้\nแล้วตอบสนองเองพร้อมแจ้งผู้ดูแลทันที", { placeholder: "body" });
  await circleIcon(s, "FaUserNurse", 0.8, 0.7, 0.8, C.background1, HEX.dk1);
  s.addImage({ data: await ecg(HEX.accent1, 2400, 160, 0.9), x: 0, y: 4.55, w: W, h: 0.89, objectName: "ecg-line" });
  s.addShape(pres.shapes.OVAL, { x: 9.05, y: 0.6, w: 3.6, h: 3.6, fill: { color: C.accent6 }, line: { type: "none" }, objectName: "hero-ring" });
  s.addShape(pres.shapes.OVAL, { x: 9.35, y: 0.9, w: 3.0, h: 3.0, fill: { color: C.background1 }, line: { type: "none" }, objectName: "hero-circle" });
  s.addImage({ data: await icon("FaProcedures", HEX.dk1), x: 9.95, y: 1.5, w: 1.8, h: 1.8, objectName: "hero-bed" });
  const chips = [["FSR × 6", 8.35, 1.05], ["TinyML", 11.6, 0.45], ["Telegram", 11.6, 3.75]];
  chips.forEach(([t, x, y]) => {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 1.25, h: 0.42, rectRadius: 0.21, fill: { color: C.accent1 }, line: { type: "none" }, objectName: "chip" });
    txt(s, t, { x, y, w: 1.25, h: 0.42, fontSize: 12, bold: true, color: C.background1, align: "center", valign: "middle" });
  });
  const team = [
    ["Phatcharapon Inpor", "Architect, Integration, Gateway"],
    ["Natthasit Wongprang", "Sensor Nodes, TinyML"],
    ["Sirapop Sukkhong", "Project Manager, Test Lead"],
    ["Nantapong Srihattaphadungkit", "Dashboard, Telegram"],
  ];
  team.forEach(([n, r], i) => {
    const x = 0.8 + i * 2.95;
    txt(s, n, { x, y: 4.95, w: 2.8, h: 0.75, fontSize: 15, bold: true, color: C.background1, valign: "bottom" });
    txt(s, r, { x, y: 5.75, w: 2.8, h: 0.4, fontSize: 13, color: C.accent5 });
  });
  txt(s, "CEDT Embedded System Final Project 2026 · Chulalongkorn University", { x: 0.8, y: 6.65, w: 11.7, h: 0.4, fontSize: 13, color: C.accent5 });
  s.addNotes("0:10 แนะนำชื่อโปรเจคและสมาชิก 4 คนพร้อมบทบาท");

  // =============== 2. Problem
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("ผู้ป่วยติดเตียงเสี่ยง 3 อย่างที่ผู้ดูแลเฝ้าไม่ทัน", { placeholder: "title" });
  const probs = [
    ["FaClock", C.accent3, "แผลกดทับ", "ต้องพลิกตัวทุก 2 ชั่วโมง แต่ผู้ดูแลคนเดียวต้องดูหลายเตียง"],
    ["FaHeadSideCough", C.accent2, "สำลักตอนกลางคืน", "ผู้ป่วยนอนราบแล้วสำลักน้ำลายหรืออาหาร ผู้ดูแลอาจไม่ได้ยิน"],
    ["FaHandPaper", C.accent4, "เรียกคนช่วยไม่ได้", "ผู้ป่วยขยับตัวได้น้อย กดปุ่มเรียกไม่ถนัด หรือเสียงเบาเกินไป"],
  ];
  for (let i = 0; i < 3; i++) {
    const [ic, col, h, d] = probs[i];
    const x = 0.6 + i * 4.1;
    card(s, x, 1.6, 3.8, 3.35);
    await circleIcon(s, ic, x + 0.35, 1.95, 0.9, col);
    txt(s, h, { x: x + 0.35, y: 3.1, w: 3.1, h: 0.5, fontSize: 24, bold: true });
    txt(s, d, { x: x + 0.35, y: 3.7, w: 3.1, h: 1.1, fontSize: 16, color: C.text2 });
  }
  card(s, 0.6, 5.3, 12.1, 1.35, C.accent6, "users-bar", false);
  txt(s, "ผู้ใช้\nเป้าหมาย", { x: 0.9, y: 5.3, w: 1.4, h: 1.35, fontSize: 17, bold: true, color: C.background1, valign: "middle" });
  const users = [["FaUserNurse", "สถานดูแลผู้สูงอายุ"], ["FaHospital", "วอร์ดผู้ป่วยพักฟื้น"], ["FaHome", "ครอบครัวที่ดูแลผู้ป่วยที่บ้าน"]];
  for (let i = 0; i < 3; i++) {
    const x = 2.45 + i * 3.45;
    await circleIcon(s, users[i][0], x, 5.67, 0.62, C.background1, HEX.accent6);
    txt(s, users[i][1], { x: x + 0.78, y: 5.67, w: 2.6, h: 0.62, fontSize: 15, color: C.background1, valign: "middle" });
  }
  s.addNotes("0:30 ปัญหา: แผลกดทับ, สำลัก, เรียกคนไม่ได้ และผู้ใช้เป้าหมาย (ถ้ามีผลสัมภาษณ์ผู้ดูแลจริง ใส่ประโยคเดียวที่นี่)");

  // =============== 3. Architecture
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("สถาปัตยกรรม: Gateway ตัดสินใจเอง Cloud แสดงผล", { placeholder: "title" });
  const box = async (x, y, w, h, ic, head, lines, fill = C.background1, col = C.accent1) => {
    card(s, x, y, w, h, fill, head);
    await circleIcon(s, ic, x + 0.25, y + 0.25, 0.6, col);
    txt(s, head, { x: x + 1.0, y: y + 0.25, w: w - 1.15, h: 0.6, fontSize: 16, bold: true, valign: "middle" });
    txt(s, lines.map((t, i) => ({ text: t, options: { breakLine: i < lines.length - 1 } })), { x: x + 0.25, y: y + 1.0, w: w - 0.4, h: h - 1.1, fontSize: 14, color: C.text2, paraSpaceAfter: 3 });
  };
  await box(0.6, 1.55, 3.3, 2.15, "FaMicrochip", "Node1 · ESP32-S3", ["FSR402 × 6 จุด (ทุก 1 s)", "สายดึงแบบดึงหลุด (interrupt)", "LED สถานะ ฟ้า / เหลือง / แดง"]);
  await box(0.6, 4.1, 3.3, 2.15, "FaMicrophone", "Node2 · ESP32-S3", ["ไมค์ INMP441 + TinyML", "MLX90614 วัดไข้"]);
  await box(4.85, 1.55, 3.45, 4.7, "FaRaspberryPi", "Gateway · Pi 4", [
    "รับ UDP, ส่ง ACK, กันซ้ำ", "Rules: choke / pressure / fever", "SQLite outbox (เน็ตหลุดไม่หาย)",
    "DHT22 + MQ-135 (ADS1115)", "มอเตอร์ JGY-370 + VNH7040", "Limit switch × 2 + timeout",
  ], C.background1, C.accent6);
  await box(9.25, 1.55, 3.45, 1.35, "FaDesktop", "Web Dashboard", []);
  await box(9.25, 3.25, 3.45, 1.35, "FaDatabase", "Firebase RTDB", [], C.background1, C.accent3);
  await box(9.25, 4.9, 3.45, 1.35, "FaTelegramPlane", "Telegram Bot", [], C.background1, C.accent4);
  arrow(s, 3.9, 2.62, 0.95, 0);
  arrow(s, 3.9, 5.17, 0.95, 0);
  txt(s, "Wi-Fi UDP\nACK/Retry", { x: 3.92, y: 3.45, w: 0.95, h: 0.7, fontSize: 11, color: C.text2, align: "center" });
  arrow(s, 8.3, 3.92, 0.95, 0);
  txt(s, "HTTPS", { x: 8.3, y: 3.5, w: 0.95, h: 0.35, fontSize: 11, color: C.text2, align: "center" });
  arrow(s, 10.97, 2.9, 0, 0.35, { endArrowType: undefined, beginArrowType: "triangle" });
  arrow(s, 10.97, 4.6, 0, 0.3);
  txt(s, "เหตุฉุกเฉินสั่งเตียงที่ Gateway ทันที แม้อินเทอร์เน็ตหลุด", { x: 0.6, y: 6.5, w: 11.5, h: 0.4, fontSize: 14, italic: true, color: C.accent6 });
  s.addNotes("0:40 ไล่ข้อมูลจากซ้ายไปขวา Node ส่ง UDP พร้อม ACK ให้ Gateway, Gateway ตัดสินใจเองและคุมมอเตอร์, ส่งขึ้น Firebase ผ่าน HTTPS, Dashboard และ Telegram อ่านจาก Firebase\nทำไมแยก ESP32 กับ Pi: Node ต้องอยู่ที่เตียง ใช้ไฟน้อย อ่าน ADC/I2S ตรงและรัน TinyML ได้, Pi ต่อ Cloud ทำ store-and-forward และคุมมอเตอร์");

  // =============== 4. Closed loops
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("สองวงปิด: ตรวจพบแล้วเตียงยกพนักพิงเอง", { placeholder: "title" });
  const flow = async (y, label, col, steps) => {
    txt(s, label, { x: 0.6, y, w: 12, h: 0.45, fontSize: 18, bold: true, color: col === C.accent2 ? C.accent2 : C.accent6 });
    const n = steps.length, gap = 0.35, w = (12.1 - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const x = 0.6 + i * (w + gap);
      const last = i === n - 1;
      card(s, x, y + 0.6, w, 1.85, last ? col : C.background1, "step");
      await circleIcon(s, steps[i][0], x + 0.2, y + 0.8, 0.55, last ? C.background1 : col, last ? (col === C.accent2 ? HEX.accent2 : HEX.accent6) : "FFFFFF");
      txt(s, steps[i][1], { x: x + 0.2, y: y + 1.45, w: w - 0.35, h: 0.45, fontSize: 15, bold: true, color: last ? C.background1 : C.text1 });
      txt(s, steps[i][2], { x: x + 0.2, y: y + 1.85, w: w - 0.35, h: 0.55, fontSize: 12, color: last ? C.background1 : C.text2 });
      if (!last) arrow(s, x + w + 0.03, y + 1.52, gap - 0.06, 0);
    }
  };
  await flow(1.45, "สำลัก (AI บน Node2)", C.accent2, [
    ["FaMicrophone", "ไมค์ INMP441", "16 kHz, หน้าต่าง 1 s"],
    ["FaWaveSquare", "แปลงเป็นภาพเสียง", "log-mel ทุก 0.5 s"],
    ["FaBrain", "โมเดล CNN 30 KB", "ทายครั้งละ 163 ms"],
    ["FaHeadSideCough", "ไอ ≥ 3 ครั้งใน 5 s", "= สำลัก มั่นใจ ≥ 70%"],
    ["FaArrowUp", "ยกพนักพิง 45°", "+ แจ้ง Telegram ด่วน"],
  ]);
  await flow(4.3, "แรงกดสะสม (Node1)", C.accent6, [
    ["FaBed", "FSR × 6 จุด", "ไหล่ สะโพก ส้นเท้า"],
    ["FaClock", "นับเวลากดแต่ละจุด", "เริ่มนับใหม่เมื่อพลิกตัว"],
    ["FaBell", "กดจุดเดิมเกิน 120 นาที", "แจ้งเตือนแรงกดทับ"],
    ["FaArrowUp", "ยกพนักพิง", "+ แจ้งให้พลิกตัว"],
  ]);
  s.addNotes("0:40 วงแรก: เสียงเข้าโมเดลบน ESP32-S3 เอง ไม่ใช้เน็ต ไอติดกัน 3 ครั้งใน 5 วินาทีถือว่าสำลัก Gateway ยกพนักพิงทันที (M4)\nวงสอง: FSR นับเวลากดสะสมรายจุด เกิน 120 นาทีแจ้งเตือนและยกพนักพิง (ตอน demo ใช้ time_scale 60)");

  // =============== 4b. What the caregiver sees
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("สิ่งที่ผู้ดูแลเห็น: Web Dashboard แบบ real-time", { placeholder: "title" });
  card(s, 0.6, 1.45, 6.44, 3.15, C.background1, "dash-frame");
  s.addImage({ path: __dirname + "/dashboard.png", x: 0.72, y: 1.55, w: 6.2, h: 2.95, objectName: "dashboard-screenshot", altText: "Dashboard: pressure map, backrest, vitals, nodes, events" });
  card(s, 0.6, 4.75, 6.44, 2.1, C.background1, "history-frame");
  s.addImage({ path: __dirname + "/history.png", x: 0.72, y: 4.83, w: 6.2, h: 1.94, objectName: "history-screenshot", altText: "History charts of temperature and hip pressure" });
  const feats = [
    ["FaBed", "แผนที่แรงกด 6 จุด", "สีบอกนาทีที่กดสะสม เขียว → แดงที่ 120 นาที"],
    ["FaArrowUp", "สั่งพนักพิง ยก / ลด / รีเซ็ต", "ต้อง login มีหน้าต่างยืนยัน เห็นผลว่าทำสำเร็จหรือถูกปฏิเสธ"],
    ["FaBell", "เหตุการณ์ + ปุ่มรับทราบ", "อันที่ยังไม่รับทราบอยู่บนสุด มีเสียงเตือน บอกว่าใครรับทราบ"],
    ["FaWaveSquare", "กราฟย้อนหลัง 1 ชม. / 24 ชม.", "อ่านข้อมูลดิบจาก history/ (M5)"],
  ];
  for (let i = 0; i < feats.length; i++) {
    const y = 1.45 + i * 1.4;
    card(s, 7.3, y, 5.4, 1.2);
    await circleIcon(s, feats[i][0], 7.5, y + 0.27, 0.65, i === 2 ? C.accent2 : C.accent1);
    txt(s, feats[i][1], { x: 8.35, y: y + 0.15, w: 4.2, h: 0.42, fontSize: 16, bold: true });
    txt(s, feats[i][2], { x: 8.35, y: y + 0.56, w: 4.2, h: 0.55, fontSize: 12, color: C.text2 });
  }
  s.addNotes("0:30 หน้าจอจริงของ Dashboard: แผนที่แรงกด, สถานะพนักพิงพร้อมปุ่มสั่ง, สัญญาณชีพ, สถานะ Node, เหตุการณ์ที่รับทราบแล้ว และกราฟย้อนหลังจาก history (M5) (Nantapong อธิบายส่วนนี้)");

  // =============== 5. Embedded depth
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("Embedded Depth ที่เลือก", { placeholder: "title" });
  const depth = [
    ["FaBolt", "E2 Interrupt", "สายดึง → ISR → แจ้ง task (deferred), debounce 20 ms", "node1/src/main.cpp"],
    ["FaSync", "E4 Reliable comm", "ACK 300 ms × retry 5, กันซ้ำ seq, SQLite outbox รอดไฟดับ", "gateway/store_forward.py"],
    ["FaShieldAlt", "E5 Security", "HTTPS/TLS, service account อยู่บน Pi เท่านั้น, Rules บังคับ login", "database.rules.json"],
    ["FaBrain", "E7 On-device AI", "CNN int8 บน ESP32-S3 ไม่ใช้เน็ต, recall เสียงไอ 0.98", "node2/src/cough_detector/"],
    ["FaMicrochip", "E8 Low-level driver", "MLX90614 เขียนเอง: SMBus Read Word + PEC CRC-8", "node2/.../mlx90614.h"],
    ["FaTasks", "E1 RTOS (สำรอง)", "Node2 แยกงานเป็น 5 FreeRTOS task เช่น เสียง, AI, อุณหภูมิ, ส่งข้อมูล", "cough_detector.ino"],
  ];
  for (let i = 0; i < 6; i++) {
    const [ic, h, d, f] = depth[i];
    const x = 0.6 + (i % 3) * 4.1, y = 1.55 + Math.floor(i / 3) * 2.65;
    card(s, x, y, 3.8, 2.4, i === 5 ? C.background2 : C.background1, "card", i !== 5);
    if (i === 5) s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 3.8, h: 2.4, rectRadius: 0.12, fill: { type: "none" }, line: { color: HEX.accent5, width: 1, dashType: "dash" }, objectName: "backup-outline" });
    await circleIcon(s, ic, x + 0.3, y + 0.3, 0.65, i === 5 ? C.accent5 : C.accent1);
    txt(s, h, { x: x + 1.1, y: y + 0.3, w: 2.55, h: 0.65, fontSize: 18, bold: true, valign: "middle" });
    txt(s, d, { x: x + 0.3, y: y + 1.1, w: 3.25, h: 0.85, fontSize: 14, color: C.text2 });
    txt(s, f, { x: x + 0.3, y: y + 1.95, w: 3.25, h: 0.3, fontSize: 11, color: C.accent6 });
  }
  s.addNotes("0:30 ไล่ 5 ข้อ ข้อละประโยคเดียว เจ้าของแต่ละส่วนต้องอธิบายได้ถ้าถูกถาม\nE2/E7/E8/E1: Natthasit, E4/E5: Phatcharapon, E5 Rules: Nantapong");

  // =============== 6. Live demo
  s = pres.addSlide({ masterName: "CONTENT_DARK", sectionTitle: "Presentation" });
  s.addImage({ data: await ecg(HEX.accent1, 2400, 160, 0.35), x: 0, y: 6.9, w: W, h: 0.45, objectName: "ecg-line" });
  s.addText("Live Demo", { placeholder: "title" });
  const demo = [
    ["เปิด Dashboard บนจอ + Telegram บนมือถือ", "0:20"],
    ["กด FSR จุดสะโพก → แผนที่แรงกดขยับ", "0:30"],
    ["ไอใส่ Node2 → เตียงยก + Telegram choke → กดรับทราบ", "0:60"],
    ["ดึงสายฉุกเฉิน → LED แดง + Telegram ทันที", "0:30"],
    ["กดลดเตียงจาก Dashboard → กลับท่าราบ", "0:40"],
  ];
  demo.forEach(([t, tm], i) => {
    const y = 1.6 + i * 0.98;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y, w: 0.7, h: 0.7, fill: { color: C.accent1 }, line: { type: "none" }, objectName: "step-num" });
    txt(s, String(i + 1), { x: 0.6, y, w: 0.7, h: 0.7, fontSize: 22, bold: true, color: C.background1, align: "center", valign: "middle" });
    txt(s, t, { x: 1.55, y, w: 6.6, h: 0.7, fontSize: 18, color: C.background1, valign: "middle" });
    txt(s, tm, { x: 8.2, y, w: 0.8, h: 0.7, fontSize: 15, color: C.accent5, valign: "middle", align: "right" });
  });
  // real Telegram screenshot
  s.addImage({ path: __dirname + "/telegram-crop.png", x: 9.95, y: 1.3, w: 2.51, h: 5.45, objectName: "telegram-screenshot", altText: "Telegram alerts with acknowledge" });
  txt(s, "เตรียม: Hotspot ของทีม · เปิด Pi ก่อน 5 นาที · เตียงราบ · time_scale = 60 · วิดีโอสำรอง", { x: 0.6, y: 6.4, w: 8.6, h: 0.35, fontSize: 13, color: C.accent5 });
  s.addNotes("3:00 คนหนึ่งพูด อีกคนทำ ชี้จอทุกครั้งที่มีอะไรเปลี่ยน ถ้าอะไรไม่ทำงานให้เปิดวิดีโอสำรองทันที อย่าแก้หน้างาน\nไอ: ไอ 3 ครั้ง ห่างกันครั้งละประมาณ 2 วินาที (เร็วกว่านี้ Node2 รวมเป็นไอครั้งเดียว) ห่างไมค์ ~30 ซม.\nบอกกรรมการว่า time_scale = 60 คือเร่งเวลา 60 เท่า 1 วินาทีจริง = 1 นาทีของแรงกดสะสม");

  // =============== 7. Results
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Presentation" });
  s.addText("ผลวัดจริงและ failure test", { placeholder: "title" });
  const stats = [
    ["3.12 s", "ตรวจพบสำลัก → Telegram", "เฉลี่ย 10 ครั้ง เร็วสุด 2.29 s ช้าสุด 6.81 s (ครั้งแรกหลังว่างนาน) เป้าหมาย ≤ 3 s", C.accent3],
    ["1.90 s", "ดึงสายฉุกเฉิน → Telegram", "เฉลี่ย 8 ครั้ง เร็วสุด 1.27 s ช้าสุด 3.63 s เป้าหมาย ≤ 2 s", C.accent1],
    ["100%", "ข้อมูลจาก Node ไม่หาย", "Wi-Fi จริง 18 นาที 1,697 ข้อความ ได้ ACK ครบทุกข้อความ (node1 + node2)", C.accent1],
    ["100%", "เน็ตหลุด ข้อมูลไม่หาย", "ตัดอินเทอร์เน็ต 70 วินาที ข้อมูลพักไว้ใน Pi แล้วส่งครบ 77/77 แถวเมื่อเน็ตกลับ", C.accent1],
  ];
  stats.forEach(([v, l, d, col], i) => {
    const x = 0.6 + (i % 2) * 3.35, y = 1.55 + Math.floor(i / 2) * 2.55;
    card(s, x, y, 3.15, 2.3);
    txt(s, v, { x: x + 0.3, y: y + 0.25, w: 2.7, h: 0.85, fontSize: 40, bold: true, color: col });
    txt(s, l, { x: x + 0.3, y: y + 1.05, w: 2.7, h: 0.42, fontSize: 14, bold: true });
    txt(s, d, { x: x + 0.3, y: y + 1.45, w: 2.65, h: 0.78, fontSize: 11, color: C.text2 });
  });
  const hdr = { bold: true, color: C.background1, fill: { color: C.text1 }, fontSize: 14 };
  const rows = [
    [{ text: "#", options: hdr }, { text: "กรณี", options: hdr }, { text: "ผล", options: hdr }],
    ["F1", "Wi-Fi หลุด ~1 นาที", "ผ่าน: ต่อกลับเอง ส่งข้อมูลค้างครบ"],
    ["F2", "ตัดอินเทอร์เน็ต 70 s", "ผ่าน: ยังยกเตียงได้ ข้อมูลไม่หาย"],
    ["F3", "ถอดเซนเซอร์วัดไข้", "ผ่าน: แจ้งเซนเซอร์เสีย ไม่ส่งค่ามั่ว"],
    ["F4", "ไฟดับ (ดึงปลั๊ก Pi)", "ผ่าน: กลับมาทำงานเองใน ~25 s"],
    ["F5", "สาย limit switch หลุด", "ผ่าน: ไม่หมุน Telegram ใน 2.3 s"],
    ["F6", "มอเตอร์ติดขัด", "ผ่าน: หยุดใน 5 s และแจ้งเตือน"],
  ];
  s.addTable(rows, { x: 7.5, y: 1.55, w: 5.2, colW: [0.5, 1.85, 2.85], fontSize: 13, color: C.text1, fill: { color: C.background1 }, border: { type: "solid", pt: 0.75, color: "D5E3E4" }, rowH: 0.6, valign: "middle", margin: [0.04, 0.08, 0.04, 0.08], objectName: "failure-table" });
  txt(s, "ที่มา: notifier/latency.csv, tools/metrics.py, journalctl, Firebase history (4–5 ธ.ค. 2026) · docs/evidence/ · docs/sirapop-final-tasks.md", { x: 0.6, y: 6.75, w: 11.4, h: 0.35, fontSize: 11, color: C.accent5 });
  s.addNotes("1:00 ตัวเลขจริงทั้งหมดจาก 5 ธ.ค. choke เฉลี่ย 3.12 s เกินเป้า 3 s เล็กน้อย เพราะครั้งแรกหลังระบบว่างนานใช้ 6.81 s (ต้องเชื่อม Telegram ใหม่) ไม่นับครั้งนั้นเฉลี่ย 2.70 s ส่วนใหญ่เป็นเวลาของ Telegram เอง\nดึงสาย 1.90 s ผ่านเป้า 2 s, delivery บน Wi-Fi จริง 100% ใน 18 นาที\nFailure test ครบ Wi-Fi หลุด, เน็ตหลุด, เซนเซอร์หลุด, ไฟดับ, สาย limit switch หลุด (5 ธ.ค. ถอดสายสวิตช์บนตอนเตียงราบ Gateway ไม่ยอมหมุนและแจ้งเตือน), มอเตอร์ติด\nถ้าได้ผล 24 ชม. แล้วให้เพิ่ม uptime");

  // =============== 8. Comparison + conclusion
  s = pres.addSlide({ masterName: "CONTENT_DARK", sectionTitle: "Presentation" });
  s.addImage({ data: await ecg(HEX.accent1, 2400, 160, 0.35), x: 0, y: 6.9, w: W, h: 0.45, objectName: "ecg-line" });
  s.addText("สรุป: เตียงที่ตรวจ ตัดสินใจ และขยับเองได้", { placeholder: "title" });
  const H = { bold: true, color: C.background1, fill: { color: C.accent6 }, fontSize: 13, align: "center" };
  const Y = "✓", N = "–";
  const cell = (t, ours) => ({ text: t, options: { align: "center", color: t === Y ? (ours ? C.background1 : C.accent1) : C.accent5, bold: t === Y, fill: { color: ours ? C.accent1 : C.text2 } } });
  const crow = (name, vals, ours = false) => [{ text: name, options: { bold: ours, color: C.background1, fill: { color: ours ? C.accent1 : C.text2 } } }, ...vals.map((v) => cell(v, ours))];
  s.addTable([
    [{ text: "", options: { fill: { color: C.accent6 } } }, { text: "แรงกดรายจุด", options: H }, { text: "แจ้งผู้ดูแล", options: H }, { text: "ตรวจสำลัก", options: H }, { text: "ยกเตียงเอง", options: H }],
    crow("ที่นอนลมสลับแรงดัน", [N, N, N, N]),
    crow("แผ่นแจ้งเตือนลุกจากเตียง", [N, Y, N, N]),
    crow("ระบบ nurse call", [N, Y, N, N]),
    crow("เตียงไฟฟ้าโรงพยาบาล", [N, N, N, N]),
    crow("ระบบของเรา", [Y, Y, Y, Y], true),
  ], { x: 0.6, y: 1.55, w: 7.6, colW: [2.8, 1.2, 1.2, 1.2, 1.2], fontSize: 14, rowH: 0.6, valign: "middle", border: { type: "solid", pt: 1.5, color: HEX.dk1 }, margin: [0.04, 0.1, 0.04, 0.1], objectName: "comparison-table" });
  txt(s, "เทียบตามประเภทผลิตภัณฑ์ทั่วไป รายละเอียดรุ่นและราคาอยู่ในรายงาน", { x: 0.6, y: 5.3, w: 7.6, h: 0.35, fontSize: 12, color: C.accent5 });
  txt(s, "ข้อจำกัดและงานต่อ", { x: 0.6, y: 5.8, w: 7.6, h: 0.4, fontSize: 16, bold: true, color: C.accent1 });
  txt(s, "ต้นแบบสเกล 1:6 · ยังไม่ได้ทดสอบกับผู้ป่วยจริง · ตรวจสำลักไวต่อจังหวะไอ", { x: 0.6, y: 6.2, w: 7.6, h: 0.6, fontSize: 14, color: C.background1 });
  const qr = await QRCode.toDataURL(GIT, { margin: 1, width: 600, color: { dark: "#0F2A3A", light: "#FFFFFF" } });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 9.2, y: 1.55, w: 3.5, h: 4.3, rectRadius: 0.12, fill: { color: C.background1 }, line: { type: "none" }, objectName: "qr-card" });
  s.addImage({ data: qr.replace("data:", ""), x: 9.65, y: 1.85, w: 2.6, h: 2.6, objectName: "git-qr", altText: "QR code to " + GIT });
  await circleIcon(s, "FaGithub", 9.5, 4.7, 0.55, C.text1);
  txt(s, [{ text: "Source code", options: { bold: true, breakLine: true } }, { text: "github.com/Hexrtz/\nSmart-anti-Bedsore", options: { hyperlink: { url: GIT } } }], { x: 10.15, y: 4.6, w: 2.45, h: 1.1, fontSize: 13, color: C.text1 });
  s.addNotes("0:30 ระบบที่มีขายทำได้ทีละอย่าง ของเรารวมการวัดแรงกดรายจุด, ตรวจสำลักบนอุปกรณ์, แจ้งเตือน และยกเตียงเองไว้ในระบบเดียว\nบอกข้อจำกัดตรงๆ แล้วเชิญถามคำถาม");

  // =============== Backup (hidden)
  pres.addSection({ title: "Backup for Q&A" });
  const backup = (t) => { const b = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup for Q&A" }); b.hidden = true; b.addText(t, { placeholder: "title" }); return b; };
  const tbl = (b, data, o) => b.addTable(data.map((r, i) => r.map((c) => (i === 0 ? { text: c, options: { bold: true, color: C.background1, fill: { color: C.text1 } } } : c))), { fontSize: 14, color: C.text1, fill: { color: C.background1 }, border: { type: "solid", pt: 0.75, color: "D5E3E4" }, valign: "middle", margin: [0.04, 0.1, 0.04, 0.1], ...o });

  // 9 wiring
  s = backup("สำรอง: การต่อขา");
  tbl(s, [
    ["อุปกรณ์", "ต่อที่", "ขา / bus", "หมายเหตุ"],
    ["FSR402 × 6", "Node1", "GPIO 4–9", "3V3–FSR–GPIO–10k–GND ลำดับไหล่ → สะโพก → ส้นเท้า"],
    ["สายดึงฉุกเฉิน", "Node1", "GPIO 10", "จัมเปอร์ลง GND + INPUT_PULLUP ดึงหลุด = HIGH, ISR ขอบขึ้น"],
    ["RGB LED บนบอร์ด", "Node1", "GPIO 48", "ฟ้า ปกติ · เหลือง ขาดการติดต่อ · แดง ฉุกเฉิน"],
    ["INMP441", "Node2", "SCK 12 / WS 13 / SD 14", "I2S, L/R → GND"],
    ["MLX90614", "Node2", "SDA 8 / SCL 9", "I2C addr 0x5A, ตรวจ PEC"],
    ["DHT22", "Gateway", "GPIO 4", "kernel driver dht11 overlay"],
    ["MQ-135", "Gateway", "ADS1115 A0", "divider 10k/20k ค่าจริง × 1.5"],
    ["VNH7040 (มอเตอร์)", "Gateway", "PWM 18 / INA 23 / INB 24", "ไฟ 6V แยก GND ร่วม · ยก 1.13 s / ลด 1.20 s (PWM 50%)"],
    ["Limit switch × 2", "Gateway", "GPIO 6 (ราบ) / 5 (45°)", "NC + pull-up, HIGH = กดหรือสายหลุด"],
  ], { x: 0.6, y: 1.55, w: 12.1, colW: [2.4, 1.4, 3.0, 5.3], rowH: 0.5 });

  // 10 message contract
  s = backup("สำรอง: รูปแบบข้อความ Node → Gateway");
  card(s, 0.6, 1.55, 5.4, 1.6);
  txt(s, '{"v":1,"node":"node1","seq":1042,\n "type":"fsr","t":<millis>,\n "data":{"raw":[...6],"dwell_s":[...6]}}', { x: 0.85, y: 1.75, w: 5.0, h: 1.25, fontSize: 14, fontFace: "Courier New" });
  txt(s, ["JSON ≤ 512 bytes ผ่าน UDP:5005", "ACK กลับทันที รอ 300 ms, retry 5 ครั้ง", "emergency ส่งซ้ำไม่จำกัด แซงคิว", "Gateway กันซ้ำ seq 50 ค่าต่อ node", "เงียบเกิน 30 s = node_offline"].map((t, i, a) => ({ text: t, options: { bullet: true, breakLine: i < a.length - 1 } })), { x: 0.6, y: 3.45, w: 5.4, h: 2.8, fontSize: 15, color: C.text2, paraSpaceAfter: 6 });
  tbl(s, [
    ["type", "จาก", "ความถี่", "data"],
    ["fsr", "node1", "1 s", "raw[6], dwell_s[6]"],
    ["emergency", "node1", "ISR", "source: pull_cord"],
    ["audio", "node2", "เปลี่ยนค่า + 5 s", "label, conf"],
    ["temp", "node2", "5 s", "body_c"],
    ["hb", "ทุก node", "10 s", "rssi, fw, faults, sent/acked/dropped"],
  ], { x: 6.5, y: 1.55, w: 6.2, colW: [1.3, 1.1, 1.6, 2.2], rowH: 0.6 });

  // 11 Firebase
  s = backup("สำรอง: โครงสร้างข้อมูล Firebase");
  const fb = [
    ["live/", "ค่าล่าสุด: fsr, vitals, audio, backrest, nodes"],
    ["history/<วันที่>/", "ข้อมูลดิบทุกข้อความ (fsr ทุก 10 s) ใช้วาดกราฟ"],
    ["events/", "choke, pressure, pull_cord, fever, node_offline, motor_fault, sensor_fault + ack"],
    ["commands/backrest", "Dashboard เขียน pending → Gateway ตอบ done/rejected"],
  ];
  fb.forEach(([k, v], i) => {
    const y = 1.6 + i * 1.15;
    card(s, 0.6, y, 12.1, 0.95);
    txt(s, "beds/bed01/" + k, { x: 0.9, y, w: 3.8, h: 0.95, fontSize: 15, bold: true, fontFace: "Courier New", valign: "middle", color: C.accent6 });
    txt(s, v, { x: 4.8, y, w: 7.7, h: 0.95, fontSize: 15, valign: "middle", color: C.text2 });
  });
  txt(s, "Rules: อ่านได้เมื่อ login, live/history/events เขียนได้เฉพาะ Gateway (service account), ack เขียนได้ครั้งเดียว", { x: 0.6, y: 6.3, w: 12.1, h: 0.5, fontSize: 14, color: C.text2 });

  // 12 AI model
  s = backup("สำรอง: โมเดลเสียงไอ");
  const ai = [
    ["0.974", "test accuracy"], ["0.981", "test recall เสียงไอ"], ["23,603", "parameters (CNN 16-32-64)"], ["30 KB", "int8 บน ESP32-S3"],
  ];
  ai.forEach(([v, l], i) => {
    const x = 0.6 + i * 3.1;
    card(s, x, 1.55, 2.85, 1.7);
    txt(s, v, { x: x + 0.25, y: 1.75, w: 2.4, h: 0.8, fontSize: 34, bold: true, color: C.accent1 });
    txt(s, l, { x: x + 0.25, y: 2.55, w: 2.4, h: 0.55, fontSize: 14, color: C.text2 });
  });
  txt(s, [
    "ข้อมูล: COUGHVID, Coswara, ESC-50, Speech Commands, Common Voice ไทย, MUSAN",
    "Input: log-mel 40 ช่อง หน้าต่าง 1 s (Hamming) เลื่อนทุก 0.5 s",
    "int8 quantization ลด accuracy เพียง 0.02 pp, ทายตรงกับ float 99.8%",
    "ตัวเลข test มาจากข้อมูลอินเทอร์เน็ต เสียงจากไมค์จริงแยกไว้ทดสอบต่างหาก",
  ].map((t, i, a) => ({ text: t, options: { bullet: true, breakLine: i < a.length - 1 } })), { x: 0.6, y: 3.65, w: 12.1, h: 2.6, fontSize: 16, color: C.text1, paraSpaceAfter: 10 });
  txt(s, "ที่มา: node2/experiment/README.md (run cnn/20261112-175155)", { x: 0.6, y: 6.75, w: 11.4, h: 0.35, fontSize: 11, color: C.accent5 });

  const out = process.argv[2] || "smartbed-final.pptx";
  await pres.writeFile({ fileName: out });
  await applyTheme(out, THEME);
  console.log("wrote", out);
})();
