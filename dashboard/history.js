// กราฟข้อมูลย้อนหลัง (เกณฑ์ M5): อ่าน beds/<bed>/history/<yyyy-mm-dd>/<pushId> {ts, node, type, data}
// ใช้ get() ครั้งเดียวตอนเปลี่ยนช่วงหรือกดรีเฟรช ไม่ใช้ onValue เพราะ history วันละหลายหมื่นแถว
// Chart.js โหลดจาก cdnjs ใน index.html (window.Chart) ไม่มี build step
import { ref, query, orderByChild, startAt, get }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { FSR_ORDER } from "./render.js";

// ===================== ค่าที่ปรับได้ =====================
// Gateway ตั้งชื่อวันด้วย time.localtime() ของ Pi (gateway/cloud.py history()) = เวลาไทย
// จึงคำนวณ key วันด้วยโซนเวลาไทยเสมอ ไม่ว่าเครื่องที่เปิด Dashboard จะตั้งโซนอะไร
const HISTORY_TZ = "Asia/Bangkok";
const RANGES = { "1h": { ms: 3600e3, label: "1 ชม." }, "24h": { ms: 24 * 3600e3, label: "24 ชม." } };
const DEFAULT_RANGE = "1h";
const MAX_POINTS = 500;          // จุดสูงสุดต่อเส้นหลัง downsample
const MIN_GAP_MS = 60e3;         // ข้อมูลห่างกันเกินนี้ (หรือ 3 ช่องของ downsample) = ตัดเส้น ให้เห็นช่วงที่ขาด
const HIP_L = FSR_ORDER.indexOf("hip_l");   // 2 ตาม Contract 3.4
const HIP_R = FSR_ORDER.indexOf("hip_r");   // 3

const SERIES = {
  body:  { label: "อุณหภูมิร่างกาย (temp.body_c)", color: "#d62f2f" },
  room:  { label: "อุณหภูมิห้อง (env.room_c)",   color: "#2563eb" },
  hip_l: { label: "สะโพกซ้าย (fsr.raw[2])",       color: "#e07b00" },
  hip_r: { label: "สะโพกขวา (fsr.raw[3])",        color: "#7c3aed" },
};

// ===================== state =====================
const $ = (id) => document.getElementById(id);
let db = null, base = "";
let range = DEFAULT_RANGE;
let reqId = 0;                   // กันผลของคำขอเก่าทับคำขอใหม่ (กดเปลี่ยนช่วงเร็ว ๆ)
const charts = {};               // temp, hip -> Chart

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: HISTORY_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const dayKey = (ms) => dayFmt.format(new Date(ms));   // "2026-12-04"
const pad = (n) => String(n).padStart(2, "0");
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// key ของทุกวันที่ช่วง [from, to] คร่อม (24 ชม. มักคร่อมเมื่อวาน + วันนี้)
function dayKeys(from, to) {
  const keys = new Set();
  for (let t = from; t < to; t += 3600e3) keys.add(dayKey(t));
  keys.add(dayKey(to));
  return [...keys];
}

// ===================== เริ่ม/หยุด (เรียกจาก app.js) =====================
export function startHistory(database, basePath) {
  db = database;
  base = basePath;
  $("history-view").hidden = false;
  if (!window.Chart) {
    setStatus("โหลด Chart.js จาก cdnjs ไม่ได้ (ตรวจอินเทอร์เน็ต)", true);
    return;
  }
  void load();   // load() จัดการ error เองใน try/catch แล้วแสดงในส่วนกราฟ
}

export function stopHistory() {
  reqId++;                        // ทิ้งผลที่กำลังโหลดอยู่
  db = null;
  $("history-view").hidden = true;
  Object.keys(charts).forEach((k) => { charts[k].destroy(); delete charts[k]; });
  setStatus("");
  $("history-summary").textContent = "";
}

// ===================== ดึงข้อมูล =====================
async function load() {
  if (!db || !window.Chart) return;
  const my = ++reqId;
  const to = Date.now();
  const from = to - RANGES[range].ms;
  const days = dayKeys(from, to);
  setBusy(true);
  setStatus(`กำลังดึง ${RANGES[range].label} ล่าสุด จาก ${days.map((d) => `history/${d}`).join(", ")} ...`);
  const t0 = performance.now();
  try {
    // ต้องมี ".indexOn": ["ts"] ที่ history/$day ใน Rules ไม่อย่างนั้น SDK จะโหลดทั้งวันมากรองในเครื่อง
    const snaps = await Promise.all(days.map((d) =>
      get(query(ref(db, `${base}/history/${d}`), orderByChild("ts"), startAt(from)))));
    if (my !== reqId) return;
    const rows = [];
    snaps.forEach((s) => { const v = s.val(); if (v) rows.push(...Object.values(v)); });
    draw(rows, from, to, days, performance.now() - t0);
  } catch (err) {
    if (my !== reqId) return;
    console.error("อ่าน history ไม่ได้:", err);
    setStatus(`อ่าน history ไม่ได้: ${err.code || err.message}`, true);
  } finally {
    if (my === reqId) setBusy(false);
  }
}

// แยกแถวดิบเป็น 4 เส้น
function split(rows, from, to) {
  const s = { body: [], room: [], hip_l: [], hip_r: [] };
  const byType = {};
  for (const r of rows) {
    if (!r || !isNum(r.ts) || r.ts < from || r.ts > to) continue;
    byType[r.type] = (byType[r.type] || 0) + 1;
    const d = r.data || {};
    if (r.type === "temp" && isNum(d.body_c)) s.body.push({ x: r.ts, y: d.body_c });
    else if (r.type === "env" && isNum(d.room_c)) s.room.push({ x: r.ts, y: d.room_c });
    else if (r.type === "fsr" && Array.isArray(d.raw)) {
      if (isNum(d.raw[HIP_L])) s.hip_l.push({ x: r.ts, y: d.raw[HIP_L] });
      if (isNum(d.raw[HIP_R])) s.hip_r.push({ x: r.ts, y: d.raw[HIP_R] });
    }
  }
  Object.values(s).forEach((a) => a.sort((p, q) => p.x - q.x));
  return { s, byType };
}

// เฉลี่ยตามช่วงเวลาเท่า ๆ กันให้เหลือ <= MAX_POINTS จุด แล้วแทรก null ตรงที่ข้อมูลขาดเพื่อตัดเส้น
function downsample(pts, from, to) {
  const w = (to - from) / MAX_POINTS;
  let out = pts;
  if (pts.length > MAX_POINTS) {
    const b = new Map();
    for (const p of pts) {
      const i = Math.min(MAX_POINTS - 1, Math.floor((p.x - from) / w));
      const a = b.get(i) || { x: 0, y: 0, n: 0 };
      a.x += p.x; a.y += p.y; a.n++;
      b.set(i, a);
    }
    out = [...b.keys()].sort((p, q) => p - q).map((i) => {
      const a = b.get(i);
      return { x: a.x / a.n, y: Math.round((a.y / a.n) * 100) / 100 };
    });
  }
  const gap = Math.max(MIN_GAP_MS, 3 * w);
  const withGaps = [];
  out.forEach((p, i) => {
    if (i && p.x - out[i - 1].x > gap) withGaps.push({ x: (p.x + out[i - 1].x) / 2, y: null });
    withGaps.push(p);
  });
  return withGaps;
}

// ===================== วาด =====================
function draw(rows, from, to, days, tookMs) {
  const { s, byType } = split(rows, from, to);
  const used = (k) => s[k].length;
  // เรียงตามชื่อ type (string) แบบ code unit เหมือนเดิม ไม่ปล่อยให้ sort แปลง [type, count] เป็น string เอง
  const byName = ([a], [b]) => {
    if (a < b) return -1;
    return a > b ? 1 : 0;
  };
  const typeText = Object.entries(byType).sort(byName).map(([t, n]) => `${t} ${n.toLocaleString()}`).join(" · ");
  $("history-summary").textContent =
    `ดึงมา ${rows.length.toLocaleString()} แถว จาก ${days.map((d) => `history/${d}`).join(", ")}` +
    ` ใน ${(tookMs / 1000).toFixed(1)} วินาที` + (typeText ? ` (${typeText})` : "") +
    ` · โหลดเมื่อ ${fmtClock(Date.now())}`;

  const none = !used("body") && !used("room") && !used("hip_l") && !used("hip_r");
  $("history-charts").hidden = none;
  if (none) {
    setStatus(`ไม่มีข้อมูล temp, env หรือ fsr ในช่วง ${RANGES[range].label} ล่าสุด ` +
      `(${fmtFull(from)} ถึง ${fmtFull(to)}) อาจเป็นเพราะ Gateway ไม่ได้รันในช่วงนี้`, true);
    return;
  }
  setStatus("");
  chart("temp", ["body", "room"], s, from, to, "°C", null);
  chart("hip", ["hip_l", "hip_r"], s, from, to, "ค่า raw (0-4095)", { min: 0, max: 4095 });
}

function chart(name, keys, s, from, to, yTitle, yRange) {
  const empty = keys.every((k) => !s[k].length);
  $(`hist-${name}-empty`).hidden = !empty;
  $(`hist-${name}-empty`).textContent = empty
    ? `ไม่มีข้อมูล ${keys.map((k) => SERIES[k].label).join(" และ ")} ในช่วงนี้` : "";
  const datasets = keys.map((k) => ({
    label: `${SERIES[k].label} · ${s[k].length.toLocaleString()} แถว`,
    data: downsample(s[k], from, to),
    borderColor: SERIES[k].color, backgroundColor: SERIES[k].color,
    borderWidth: 1.6, pointRadius: 0, pointHitRadius: 6, spanGaps: false, tension: 0.15,
  }));
  if (charts[name]) charts[name].destroy();
  charts[name] = new window.Chart($(`hist-${name}`), {
    type: "line",
    data: { datasets },
    options: {
      animation: false, parsing: false, normalized: true,
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "nearest", axis: "x", intersect: false },
      scales: {
        x: { type: "linear", min: from, max: to, ticks: { maxTicksLimit: 8, callback: (v) => fmtClock(v, false) } },
        y: { title: { display: true, text: yTitle }, ...(yRange || {}) },
      },
      plugins: {
        legend: { labels: { boxWidth: 12, font: { family: "IBM Plex Sans Thai" } } },
        tooltip: { callbacks: { title: (items) => items.length ? fmtFull(items[0].parsed.x) : "" } },
      },
    },
  });
}

// ===================== UI =====================
function fmtClock(ms, sec = true) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}${sec ? `:${pad(d.getSeconds())}` : ""}`;
}
function fmtFull(ms) {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${fmtClock(ms)}`;
}
function setStatus(text, isWarn = false) {
  const el = $("history-status");
  el.textContent = text;
  el.hidden = !text;
  el.classList.toggle("history-status-warn", isWarn);
}
function setBusy(busy) {
  document.querySelectorAll("#history-view button").forEach((b) => { b.disabled = busy; });
}

document.querySelectorAll("#history-view [data-range]").forEach((btn) => {
  btn.addEventListener("click", () => {
    range = btn.dataset.range;
    document.querySelectorAll("#history-view [data-range]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b === btn)));
    void load();   // เหมือนข้างบน: error ถูกจัดการใน load()
  });
});
$("history-refresh").addEventListener("click", load);
