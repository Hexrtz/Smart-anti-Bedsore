// D4 ปุ่มควบคุมพนักพิง: เขียน commands/backrest = {action, by, ts, status:"pending"} แล้วรอ Gateway ตอบ
// Gateway (gateway/rules.py on_command) รับ action: up | down | reset
//   ตอบ status: done | rejected พร้อม reason: "" | busy | fault | motor_fault | "unknown action ..."
//   reset = ล้างสถานะ fault แล้วพาพนักพิงกลับราบ (motor.go("reset"))
import { ref, set } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { STALE_S, fmtTime } from "./render.js";

// ===================== ค่าที่ปรับได้ =====================
const CMD_TIMEOUT_S = 10;        // pending นานกว่านี้ = Gateway ไม่ตอบ
const ERROR_SHOW_S = 10;         // ข้อความส่งคำสั่งไม่สำเร็จแสดงนานเท่านี้
const ACTIONS = {
  up:    { th: "ยกพนักพิง", ask: "ยกพนักพิงขึ้น 45° ใช่ไหม? ตรวจว่าไม่มีสิ่งของหรือแขนผู้ป่วยขวางบานพับ" },
  down:  { th: "ลดพนักพิง", ask: "ลดพนักพิงลงราบใช่ไหม? ตรวจว่าผู้ป่วยไม่มีภาวะสำลักอยู่" },
  reset: { th: "รีเซ็ตมอเตอร์", ask: "รีเซ็ตมอเตอร์ใช่ไหม? Gateway จะล้างสถานะขัดข้องแล้วพาพนักพิงกลับราบ ตรวจเตียงก่อนกด" },
};
const REASON_TH = {
  busy: "มอเตอร์กำลังทำงานอยู่",
  fault: "มอเตอร์อยู่ในสถานะขัดข้อง ต้องรีเซ็ตก่อน",
  motor_fault: "มอเตอร์หมุนเกินเวลาแต่ไม่ถึง limit switch (เข้าสถานะขัดข้อง)",
};
const KNOWN_STATES = new Set(["flat", "moving", "up", "fault"]);

// ===================== state =====================
const $ = (id) => document.getElementById(id);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
let db = null;
let base = "";
let userEmail = "";
let backrest = null;             // live/backrest.state
let updatedMs = null;            // live/updated
let cmd = null;                  // commands/backrest ล่าสุด
let sendError = "";
let sendErrorUntil = 0;

// ===================== รับข้อมูลจาก app.js =====================
export function startControl(database, basePath, email) {
  db = database;
  base = basePath;
  userEmail = email || "";
  render();
}
export function stopControl() {
  db = null;
  backrest = null;
  updatedMs = null;
  cmd = null;
  sendError = "";
  closeDialog();
  render();
}
export function setControlBackrest(b) {
  backrest = b && typeof b.state === "string" ? b.state : null;
  render();
}
export function setControlUpdated(ms) {
  updatedMs = isNum(ms) ? ms : null;
  render();
}
export function setCommand(c) {
  cmd = c && typeof c === "object" ? c : null;
  render();
}
export function controlTick() {
  render();                      // stale และ timeout ขึ้นกับเวลา จึงต้องวาดใหม่ทุกวินาที
}

// ===================== เงื่อนไข =====================
const isStale = () => updatedMs === null || (Date.now() - updatedMs) / 1000 > STALE_S;
const cmdAgeS = () => (cmd && isNum(cmd.ts) ? (Date.now() - cmd.ts) / 1000 : Infinity);
const isWaiting = () => cmd?.status === "pending" && cmdAgeS() <= CMD_TIMEOUT_S;

// เหตุผลที่ห้ามสั่งทุกปุ่ม ("" = สั่งได้)
function commonBlock() {
  if (!db) return "ยังไม่ได้เข้าสู่ระบบ";
  if (isStale()) return "Gateway ขาดการเชื่อมต่อ สั่งพนักพิงไม่ได้";
  if (isWaiting()) return "รอ Gateway ตอบคำสั่งก่อนหน้า";
  if (backrest === "moving") return "พนักพิงกำลังเคลื่อน รอให้หยุดก่อน";
  if (!KNOWN_STATES.has(backrest)) return "ไม่ทราบสถานะพนักพิง";
  return "";
}

function actionBlock(action) {
  const common = commonBlock();
  if (common) return common;
  if (backrest === "fault") {
    return action === "reset" ? "" : "มอเตอร์ขัดข้อง (fault) ยก/ลดไม่ได้ ตรวจเตียงแล้วกดรีเซ็ตมอเตอร์";
  }
  if (action === "reset") return "รีเซ็ตได้เฉพาะตอนมอเตอร์ขัดข้อง";
  if (action === "up" && backrest === "up") return "พนักพิงยกอยู่แล้ว";
  if (action === "down" && backrest === "flat") return "พนักพิงราบอยู่แล้ว";
  return "";
}

// ===================== วาด =====================
function render() {
  const reasons = {};
  for (const action of Object.keys(ACTIONS)) {
    const why = actionBlock(action);
    const btn = $(`ctl-${action}`);
    btn.disabled = Boolean(why);
    btn.title = why;
    reasons[action] = why;
  }
  $("ctl-reset").hidden = backrest !== "fault";
  // เหตุผลที่แสดง: ถ้าทุกปุ่มถูกห้ามด้วยเหตุเดียวกันแสดงอันนั้น ไม่งั้นแสดงของปุ่มที่ถูกห้าม (เช่น "ยกอยู่แล้ว")
  const shown = backrest === "fault" ? reasons.up : commonBlock() || reasons.up || reasons.down;
  $("ctl-reason").textContent = shown;
  $("ctl-reason").hidden = !shown;
  renderStatus();
}

function renderStatus() {
  const box = $("ctl-status");
  const showError = sendError && Date.now() < sendErrorUntil;
  const { text, kind } = showError ? { text: sendError, kind: "bad" } : statusOf(cmd);
  box.textContent = text;
  box.className = `ctl-status cs-${kind}`;
  box.hidden = !text;
}

function statusOf(c) {
  if (!c) return { text: "", kind: "none" };
  const name = ACTIONS[c.action]?.th || String(c.action);
  const who = c.by ? ` โดย ${c.by}` : "";
  const when = isNum(c.ts) ? ` เมื่อ ${fmtTime(c.ts)}` : "";
  if (c.status === "pending") {
    if (cmdAgeS() > CMD_TIMEOUT_S) {
      return { text: `⚠ Gateway ไม่ตอบภายใน ${CMD_TIMEOUT_S} วินาที (${name}${when})`, kind: "bad" };
    }
    return { text: `⏳ ${name}: รอ Gateway ตอบ… (${Math.floor(cmdAgeS())} วินาที)`, kind: "wait" };
  }
  if (c.status === "done") {
    return { text: `✓ ${name} สำเร็จ${who}${when}`, kind: "ok" };
  }
  if (c.status === "rejected") {
    return { text: `✗ ${name} ถูกปฏิเสธ: ${reasonTh(c.reason)}${who}${when}`, kind: "bad" };
  }
  return { text: `คำสั่ง${name}: สถานะ ${String(c.status)}`, kind: "none" };
}

function reasonTh(reason) {
  if (!reason) return "ไม่ระบุเหตุผล";
  const r = String(reason);
  if (r.startsWith("unknown action")) return "Gateway ไม่รู้จักคำสั่งนี้";
  return REASON_TH[r] || r;
}

// ===================== ยืนยันและส่ง =====================
function ask(action) {
  const why = actionBlock(action);
  if (why) return;
  const dlg = $("confirm-dialog");
  $("confirm-title").textContent = ACTIONS[action].th;
  $("confirm-text").textContent = ACTIONS[action].ask;
  $("confirm-ok").textContent = `ยืนยัน${ACTIONS[action].th}`;
  dlg.returnValue = "";
  dlg.addEventListener("close", () => {
    if (dlg.returnValue === "ok") void send(action);     // send จัดการ error เอง
  }, { once: true });
  dlg.showModal();
}

function closeDialog() {
  const dlg = $("confirm-dialog");
  if (dlg.open) dlg.close("cancel");
}

function setSendError(text) {
  sendError = text;
  sendErrorUntil = Date.now() + ERROR_SHOW_S * 1000;
  render();
}

async function send(action) {
  const why = actionBlock(action);       // ตรวจซ้ำ: สถานะอาจเปลี่ยนระหว่างเปิดหน้าต่างยืนยัน
  if (why) {
    setSendError(`ไม่ได้ส่งคำสั่ง: ${why}`);
    return;
  }
  sendError = "";
  const command = { action, by: userEmail || "dashboard", ts: Date.now(), status: "pending" };
  try {
    // set() แทนทั้งก้อน: ล้าง reason/done_ts ของคำสั่งก่อนหน้า onValue จะเห็นค่าใหม่ทันที (ก่อน server ตอบ)
    await set(ref(db, `${base}/commands/backrest`), command);
  } catch (err) {
    setSendError(`ส่งคำสั่งไม่สำเร็จ: ${err.code || err.message}`);
    return;
  }
  render();
}

for (const action of Object.keys(ACTIONS)) {
  $(`ctl-${action}`).addEventListener("click", () => ask(action));
}
