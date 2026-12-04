// D3 รายการแจ้งเตือน: ยังไม่รับทราบอยู่บน + ปุ่ม "รับทราบ" + เสียงเตือน critical ใหม่ (Web Audio)
// app.js ส่ง events (ผลของ onValue + limitToLast) เข้ามาที่ renderAlerts()
// ทุกค่าจากฐานข้อมูลใส่ด้วย textContent ผ่าน el() เท่านั้น
import { ref, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { EVENT_TH, el, eventDetailText, fmtDateTime, fmtTime } from "./render.js";

// ===================== ค่าที่ปรับได้ =====================
const SEV = { critical: { cls: "critical", th: "วิกฤต" }, warn: { cls: "warn", th: "เตือน" } };
// เสียงเตือน: บี๊บ 3 ครั้ง x 2 รอบ คลื่น square 880 Hz (ดังชัดบนลำโพงโน้ตบุ๊ก)
const ALARM = { freq: 880, beepS: 0.18, gapS: 0.12, beeps: 3, rounds: 2, roundGapS: 0.45, volume: 0.25 };
const NOTE_HIDE_MS = 6000;

// ===================== state =====================
const $ = (id) => document.getElementById(id);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
let db = null;
let base = "";
let userEmail = "";
let primed = false;          // ได้ snapshot แรกแล้วหรือยัง (snapshot แรก = event เก่า ห้ามมีเสียง)
let maxTs = 0;               // ts มากสุดที่เคยเห็น event ใหม่ต้องใหม่กว่านี้ (กัน event เก่าที่เลื่อนเข้ามาใน limitToLast)
const seen = new Set();      // id ที่เคยเห็นแล้ว
const busy = new Set();      // id ที่กำลังบันทึก ack
let lastItems = [];
let audioCtx = null;
let soundOn = false;
let noteTimer = null;

// ===================== เริ่ม/หยุด (เรียกจาก app.js) =====================
export function startAlerts(database, basePath, email) {
  db = database;
  base = basePath;
  userEmail = email || "";
  primed = false;
  maxTs = 0;
  seen.clear();
  busy.clear();
  renderSoundButton();
}

export function stopAlerts() {
  db = null;
  lastItems = [];
  seen.clear();
  busy.clear();
  soundOn = false;
  renderSoundButton();
  showNote("");
}

// ===================== รายการ =====================
// ยังไม่ ack มาก่อน ภายในกลุ่มใหม่สุดก่อน
function byAckThenNewest(a, b) {
  const ua = a.ack ? 1 : 0;
  const ub = b.ack ? 1 : 0;
  if (ua !== ub) return ua - ub;
  return (b.ts || 0) - (a.ts || 0);
}

export function renderAlerts(events) {
  const items = Object.entries(events || {})
    .map(([id, e]) => ({ id, ...e }))
    .sort(byAckThenNewest);
  detectNewCritical(items);
  lastItems = items;
  drawList();
}

function detectNewCritical(items) {
  const fresh = items.filter((e) => !seen.has(e.id));
  fresh.forEach((e) => seen.add(e.id));
  const prevMax = maxTs;
  items.forEach((e) => { if (isNum(e.ts) && e.ts > maxTs) maxTs = e.ts; });
  if (!primed) {                 // snapshot แรกตอนเปิดหน้า: จำไว้เฉย ๆ ไม่เล่นเสียง
    primed = true;
    return;
  }
  const alarm = fresh.some((e) => e.severity === "critical" && !e.ack && isNum(e.ts) && e.ts > prevMax);
  if (alarm) ring();
}

function drawList() {
  const list = $("event-list");
  list.replaceChildren();
  const open = lastItems.filter((e) => !e.ack).length;
  $("events-count").textContent = lastItems.length
    ? `${lastItems.length} รายการล่าสุด · ยังไม่รับทราบ ${open}`
    : "";
  if (!lastItems.length) {
    list.append(el("li", "empty", "ยังไม่มีเหตุการณ์"));
    return;
  }
  lastItems.forEach((e) => list.append(alertItem(e)));
}

function alertItem(e) {
  const sev = SEV[e.severity] || { cls: "other", th: e.severity || "?" };
  const li = el("li", `event ev-${sev.cls} ${e.ack ? "ev-acked" : "ev-open"}`);
  const head = el("div", "event-head");
  head.append(
    el("span", `sev sev-${sev.cls}`, sev.th),
    el("strong", "event-title", EVENT_TH[e.type] || e.type || "ไม่ทราบชนิด"),
    el("span", "event-time", isNum(e.ts) ? fmtDateTime(e.ts) : ""),
  );
  li.append(head);
  const txt = eventDetailText(e.type, e.detail);
  if (txt) li.append(el("p", "event-detail", txt));
  li.append(e.ack ? el("p", "ack-by", ackText(e.ack)) : ackButton(e.id));
  return li;
}

function ackText(ack) {
  const by = ack && typeof ack === "object" && ack.by ? String(ack.by) : "ไม่ระบุชื่อ";
  const when = ack && isNum(ack.ts) ? ` · ${fmtTime(ack.ts)}` : "";
  return `✓ รับทราบโดย ${by}${when}`;
}

function ackButton(id) {
  const wrap = el("div", "ack-row");
  const btn = el("button", "btn-ack", busy.has(id) ? "กำลังบันทึก…" : "รับทราบ");
  btn.type = "button";
  btn.disabled = busy.has(id) || !db;
  btn.addEventListener("click", () => { void acknowledge(id); });   // acknowledge จัดการ error เอง
  wrap.append(btn);
  return wrap;
}

// ===================== รับทราบ =====================
// runTransaction: ถ้ามี ack อยู่แล้ว (cur ไม่ว่าง) คืน undefined = ยกเลิก ไม่เขียนทับ
async function acknowledge(id) {
  if (!db || busy.has(id)) return;
  busy.add(id);
  drawList();
  const mine = { by: userEmail || "dashboard", ts: Date.now() };
  try {
    const res = await runTransaction(ref(db, `${base}/events/${id}/ack`), (cur) => (cur ? undefined : mine));
    if (res.committed) {
      showNote("บันทึกการรับทราบแล้ว", "ok");
    } else {
      const other = res.snapshot.val();
      const who = other && other.by ? String(other.by) : "คนอื่น";
      showNote(`${who} รับทราบไปก่อนแล้ว`, "warn");
    }
  } catch (err) {
    showNote(`บันทึกการรับทราบไม่สำเร็จ: ${err.code || err.message}`, "bad");
  } finally {
    busy.delete(id);
    drawList();
  }
}

function showNote(text, kind = "ok") {
  const note = $("alert-note");
  clearTimeout(noteTimer);
  note.textContent = text;
  note.className = `alert-note note-${kind}`;
  note.hidden = !text;
  if (text) noteTimer = setTimeout(() => { note.hidden = true; }, NOTE_HIDE_MS);
}

// ===================== เสียงเตือน (Web Audio สร้างเสียงเอง ไม่ใช้ไฟล์) =====================
// เบราว์เซอร์ไม่ให้เล่นเสียงจนกว่าผู้ใช้จะโต้ตอบ จึงสร้าง/resume AudioContext ตอนกดปุ่มเท่านั้น
function renderSoundButton() {
  const btn = $("sound-btn");
  btn.textContent = soundOn ? "🔔 เสียงเตือน: เปิด" : "🔕 เปิดเสียงเตือน";
  btn.setAttribute("aria-pressed", String(soundOn));
  btn.classList.toggle("sound-on", soundOn);
  if (soundOn) btn.classList.remove("sound-attention");
}

async function toggleSound() {
  if (soundOn) {
    soundOn = false;
    renderSoundButton();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = audioCtx || new Ctx();
    await audioCtx.resume();
    soundOn = audioCtx.state === "running";
    if (soundOn) tone(audioCtx.currentTime + 0.02, 0.12);   // เสียงสั้นยืนยันว่าเปิดแล้ว
  } catch (err) {
    soundOn = false;
    showNote(`เปิดเสียงไม่ได้: ${err.message}`, "bad");
  }
  renderSoundButton();
}

function ring() {
  if (!soundOn || !audioCtx) {
    $("sound-btn").classList.add("sound-attention");     // ปิดเสียงอยู่: ให้ปุ่มกระพริบแทน
    showNote("มีเหตุวิกฤตใหม่ (เสียงเตือนปิดอยู่)", "bad");
    return;
  }
  audioCtx.resume().catch((err) => console.warn("resume เสียงไม่ได้:", err));   // แท็บเคยถูกพักไว้
  const t0 = audioCtx.currentTime + 0.05;
  const roundS = ALARM.beeps * (ALARM.beepS + ALARM.gapS) + ALARM.roundGapS;
  for (let r = 0; r < ALARM.rounds; r++) {
    for (let i = 0; i < ALARM.beeps; i++) tone(t0 + r * roundS + i * (ALARM.beepS + ALARM.gapS), ALARM.beepS);
  }
}

function tone(at, dur) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "square";
  osc.frequency.value = ALARM.freq;
  gain.gain.setValueAtTime(0, at);                        // ไล่ขึ้น/ลงสั้น ๆ กันเสียงคลิก
  gain.gain.linearRampToValueAtTime(ALARM.volume, at + 0.01);
  gain.gain.setValueAtTime(ALARM.volume, at + dur - 0.02);
  gain.gain.linearRampToValueAtTime(0, at + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.01);
}

$("sound-btn").addEventListener("click", () => { void toggleSound(); });   // toggleSound จัดการ error เอง
