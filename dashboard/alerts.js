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
const NEW_EVENT_MAX_AGE_MS = 60000;   // event ที่ ts ห่างจากนาฬิกาเครื่องนี้ไม่เกินนี้ถือว่าใหม่ (ดู shouldAlarm)
const RESUME_WAIT_MS = 1000;          // รอ AudioContext.resume() นานสุดเท่านี้ (Safari อาจไม่ resolve เลยถ้าไม่มีการกด)

// (Chrome ต้องเปิดระดับ Verbose ใน Console ถึงจะเห็น console.debug)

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
// ลำดับกลุ่ม: 0 = critical ที่ยังไม่ ack, 1 = อื่น ๆ (warn) ที่ยังไม่ ack, 2 = ack แล้ว
// (เทสจริง: warn ใหม่หลายอันดัน critical ที่ยังไม่มีคนรับทราบลงไปจนมองไม่เห็น)
function rank(e) {
  if (e.ack) return 2;
  return e.severity === "critical" ? 0 : 1;
}

// กลุ่มก่อน ภายในกลุ่มใหม่สุดก่อน
function byRankThenNewest(a, b) {
  const d = rank(a) - rank(b);
  if (d !== 0) return d;
  return (b.ts || 0) - (a.ts || 0);
}

export function renderAlerts(events) {
  const items = Object.entries(events || {})
    .map(([id, e]) => ({ id, ...e }))
    .sort(byRankThenNewest);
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
  const now = Date.now();
  const alarmFor = fresh.filter((e) => shouldAlarm(e, prevMax, now));
  if (alarmFor.length) void ring(alarmFor[0].id);                                 // ring จัดการ error เอง
}

// event ใหม่ (id ไม่เคยเห็น) จะมีเสียงเมื่อเป็น critical, ยังไม่ ack และ "ใหม่จริง":
//   ts > ts มากสุดที่เคยเห็น  หรือ  ts ห่างจากนาฬิกาเครื่องนี้ไม่เกิน NEW_EVENT_MAX_AGE_MS
// เงื่อนไขหลังกันกรณีมี event ที่ ts อยู่ในอนาคต (นาฬิกาเครื่องที่เขียนเดินเร็ว) ทำให้ maxTs สูงค้าง
// event เก่าที่เลื่อนเข้ามาใน limitToLast (เพราะมีอันอื่นถูกลบ) ts เก่ากว่าทั้งสองเงื่อนไข จึงไม่มีเสียง
function shouldAlarm(e, prevMax, now) {
  const why = skipReason(e, prevMax, now);
  return !why;
}

function skipReason(e, prevMax, now) {
  if (e.severity !== "critical") return "ไม่เล่น: ไม่ใช่ critical";
  if (e.ack) return "ไม่เล่น: มีคนรับทราบแล้ว";
  if (!isNum(e.ts)) return "ไม่เล่น: ไม่มี ts";
  if (e.ts <= prevMax && now - e.ts > NEW_EVENT_MAX_AGE_MS) return "ไม่เล่น: event เก่า (ts ไม่ใหม่กว่าที่เคยเห็น และเก่ากว่า 60 วินาที)";
  return "";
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
// Safari อาจพัก AudioContext เองภายหลัง (state = "suspended" หรือ "interrupted" ซึ่งมีแค่ Safari)
// ตอนนั้น currentTime หยุดเดิน เสียงที่ตั้งเวลาไว้จะไม่ดัง และ resume() ที่ไม่ได้มาจากการกดอาจค้างไม่ resolve
// จึงเช็ก state ทุกครั้งก่อนเล่น ถ้าปลุกไม่ขึ้นให้ปุ่มกระพริบบอกผู้ใช้กดเปิดใหม่
const audioReady = () => soundOn && audioCtx !== null && audioCtx.state === "running";

function renderSoundButton() {
  const btn = $("sound-btn");
  const ready = audioReady();
  const paused = soundOn && !ready;                       // เปิดไว้แต่เบราว์เซอร์พักเสียง
  let label = "🔕 เปิดเสียงเตือน";
  if (ready) label = "🔔 เสียงเตือน: เปิด";
  if (paused) label = "⚠ เสียงถูกพัก กดเพื่อเปิด";
  btn.textContent = label;
  btn.setAttribute("aria-pressed", String(ready));
  btn.classList.toggle("sound-on", ready);
  if (ready) btn.classList.remove("sound-attention");     // ปิดเสียงอยู่: คงการกระพริบที่ ring() ตั้งไว้
  if (paused) btn.classList.add("sound-attention");
}

async function toggleSound() {
  if (audioReady()) {                                     // เปิดอยู่และเล่นได้ = กดเพื่อปิด
    soundOn = false;
    renderSoundButton();
    return;
  }
  try {                                                   // ปิดอยู่ หรือถูกพัก = กดเพื่อเปิด (อยู่ในการกด จึง resume ได้)
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      audioCtx.addEventListener("statechange", onAudioState);
    }
    await audioCtx.resume();
    soundOn = audioCtx.state === "running";
    if (soundOn) tone(audioCtx.currentTime + 0.02, 0.12);   // เสียงสั้นยืนยันว่าเปิดแล้ว
  } catch (err) {
    soundOn = false;
    showNote(`เปิดเสียงไม่ได้: ${err.message}`, "bad");
  }
  renderSoundButton();
}

// AudioContext เปลี่ยน state เอง (Safari พัก/ปลุก) ให้ปุ่มแสดงตามจริงทันที ไม่ต้องรอมี event
function onAudioState() {
  renderSoundButton();
}

// resume() แต่ไม่รอเกิน RESUME_WAIT_MS คืน true ถ้าเล่นเสียงได้แล้ว
async function resumeWithin(ms) {
  let timer = null;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, ms); });
  try {
    await Promise.race([audioCtx.resume(), timeout]);
  } catch (err) {
    console.warn("resume เสียงไม่ได้:", err);
  } finally {
    clearTimeout(timer);
  }
  return audioCtx.state === "running";
}

async function ring(id) {
  if (!soundOn || !audioCtx) {
    $("sound-btn").classList.add("sound-attention");     // ปิดเสียงอยู่: ให้ปุ่มกระพริบแทน
    showNote("มีเหตุวิกฤตใหม่ (เสียงเตือนปิดอยู่)", "bad");
    return;
  }
  if (audioCtx.state !== "running") {
    if (!(await resumeWithin(RESUME_WAIT_MS))) {
      renderSoundButton();
      showNote("มีเหตุวิกฤตใหม่ แต่เบราว์เซอร์พักเสียงไว้ กดปุ่มเสียงเพื่อเปิดใหม่", "bad");
      return;
    }
  }
  const t0 = audioCtx.currentTime + 0.05;                 // อ่านหลัง resume แล้ว จึงเป็นเวลาที่เดินอยู่จริง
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

// กลับมาที่แท็บ: ถ้าเปิดเสียงไว้แต่ถูกพัก ลองปลุกเลย (ไม่ได้ก็แค่ปุ่มกระพริบ รอผู้ใช้กด)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !soundOn || !audioCtx || audioCtx.state === "running") return;
  void resumeWithin(RESUME_WAIT_MS).then(() => renderSoundButton());   // resumeWithin จัดการ error เอง
});
