// ============================================================
//  計算規則：首頁互動與工作台共用。全部是固定公式，沒有 AI 參與計算，也沒有對外連線。
//  CSV、數字解析與個資遮蔽沿用已測試過的版本，不要重寫。
// ============================================================
(function (root) {
"use strict";

/* ---------- CSV ---------- */
function parseCSV(text) {
  const s = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = []; let row = [], cell = "", q = false, quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && cell === "" && !quoted) { q = true; quoted = true; }
    else if (c === ",") { row.push(cell); cell = ""; quoted = false; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; quoted = false; }
    else cell += c;
  }
  if (q) throw new Error("CSV 的引號沒有成對");
  if (cell !== "" || row.length || quoted) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0] !== "");
}
// 試算表會把 = + - @ 開頭的文字當公式執行（前面有空白或零寬字元也算）；匯出時補一個單引號，匯入時拿掉
const risky = v => { const t = v.replace(/^[\s\u200B-\u200D\u2060]+/, ""); return /^[\t\r\n]/.test(v) || /^[=+@＝＋－＠]/.test(t) || (/^-/.test(t) && !/^-\d+(\.\d+)?$/.test(t)) || (v[0] === "'" && risky(v.slice(1))); };
const guard = v => risky(v) ? "'" + v : v;
const unguard = v => v[0] === "'" && risky(v.slice(1)) ? v.slice(1) : v;
function toCSV(header, rows) {
  const enc = v => { v = guard(String(v ?? "")); return /[",;\t\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return "\uFEFF" + [header, ...rows].map(r => r.map(enc).join(",")).join("\r\n") + "\r\n";
}
function csvObjects(text, maxRow = Infinity, maxCol = Infinity) { // 先查列數與欄數再展開，避免很小的檔案用掉大量記憶體
  const [head, ...body] = parseCSV(text);
  if (!head) return [];
  if (body.length > maxRow) throw new Error(`超過 ${maxRow} 筆上限。`);
  if (head.length > maxCol) throw new Error(`超過 ${maxCol} 欄上限。`);
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), unguard(r[i] ?? "")])));
}
/* ---------- 數字 ---------- */
// 看不懂就回傳 null，不猜；「萬」不自動換算
const num = v => { const s = String(v ?? "").normalize("NFKC").replace(/[,\s]/g, "").replace(/^(NT\$?|\$)/i, "").replace(/[%元]$/, ""); return s === "" || !/^-?\d+(\.\d+)?$/.test(s) ? null : Number(s); };

/* ---------- 日期：一律用年月日計算，不受裝置時區影響 ---------- */
const pad = n => String(n).padStart(2, "0");
// 逐鍵輸入時會先出現 0002 年，不算數
const isDate = v => { const m = /^(2\d{3})-(\d{2})-(\d{2})$/.exec(v || ""); return !!m && +m[2] >= 1 && +m[2] <= 12 && new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).getUTCDate() === +m[3]; };
const utc = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
// 到職日算第 1 天，所以第 30 天＝到職日＋29
const dayDate = (start, n) => isDate(start) ? addDays(start, n - 1) : "";
const dueState = (date, today, soon = 14) => { if (!isDate(date)) return "none"; const d = diffDays(today, date); return d < 0 ? "late" : d <= soon ? "soon" : "later"; };

/* ---------- 時限：知悉時間固定視為臺灣時間（UTC+8，沒有日光節約） ---------- */
const TPE = 8 * 36e5;
function taipeiMs(v) { const m = /^(2\d{3}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(v || ""); return m && isDate(m[1]) && +m[2] < 24 && +m[3] < 60 ? utc(m[1]) + (+m[2] * 60 + +m[3]) * 6e4 - TPE : null; }
const taipeiText = (ms, sec) => { const d = new Date(ms + TPE); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${sec ? ":" + pad(d.getUTCSeconds()) : ""}`; };
function deadline(aware, hours, now) {
  const a = taipeiMs(aware); if (a === null) return null;
  const end = a + hours * 36e5, left = end - now, s = Math.floor(Math.abs(left) / 1000);
  return { end, endText: taipeiText(end), left, late: left < 0, future: a > now, text: `${Math.floor(s / 3600)} 小時 ${pad(Math.floor(s % 3600 / 60))} 分 ${pad(s % 60)} 秒` };
}

/* ---------- 代碼格式檢查：只看寫法，不代表代碼存在或適用 ---------- */
const nk = v => String(v ?? "").normalize("NFKC").trim();
// LOINC 檢查碼（mod 10）：從右邊起，奇數位組成的數字乘 2，和偶數位合起來逐位相加，補到 10 的倍數
function loincDigit(body) {
  let odd = "", even = ""; [...body].reverse().forEach((c, i) => { if (i % 2) even += c; else odd += c; });
  const sum = [...(String(Number(odd) * 2) + even)].reduce((a, c) => a + +c, 0);
  return (10 - sum % 10) % 10;
}
function loincCheck(v) {
  v = nk(v); if (!v) return { s: "empty", m: "" };
  const m = /^(\d{1,7})-(\d)$/.exec(v); if (!m) return { s: "bad", m: "LOINC 要寫成「數字-檢查碼」，例如 2823-3" };
  const d = loincDigit(m[1]); return d === +m[2] ? { s: "ok", m: "LOINC 檢查碼相符" } : { s: "bad", m: `LOINC 檢查碼不符：${m[1]} 的檢查碼應為 ${d}` };
}
// SNOMED CT 識別碼的最後一碼是 Verhoeff 檢查碼
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
function snomedCheck(v) {
  v = nk(v); if (!v) return { s: "empty", m: "" };
  if (!/^[1-9]\d{5,17}$/.test(v)) return { s: "bad", m: "SNOMED CT 識別碼是 6 到 18 位數字" };
  let c = 0; [...v].reverse().forEach((x, i) => { c = VD[c][VP[i % 8][+x]]; });
  return c === 0 ? { s: "ok", m: "SNOMED CT 檢查碼相符" } : { s: "bad", m: "SNOMED CT 檢查碼不符，請核對是否漏字" };
}
function icdCheck(v) {
  v = nk(v).toUpperCase(); if (!v) return { s: "empty", m: "" };
  if (/^[A-Z]\d[0-9A-Z]$|^[A-Z]\d[0-9A-Z]\.[0-9A-Z]{1,4}$/.test(v)) return { s: "ok", m: "ICD-10-CM 格式相符" };
  if (/^[A-Z]\d[0-9A-Z]{2,5}$/.test(v)) return { s: "warn", m: `少了小數點，是不是 ${v.slice(0, 3)}.${v.slice(3)}？` };
  return { s: "bad", m: "ICD-10-CM 要寫成英文字母＋數字，例如 N18.5" };
}
// 只認得下面這份常用清單；不在清單裡的寫法一律提醒去查，不說「沒問題」
const UCUM_OK = new Set("mmol/L meq/L umol/L nmol/L pmol/L mg/dL g/dL ug/dL ng/dL mg/L g/L ug/L ng/mL pg/mL ug/mL mg/g mmol/mol mg/mmol U/L [IU]/L m[IU]/L m[IU]/mL u[IU]/mL k[IU]/L % /min /h mm[Hg] kPa cm[H2O] Cel kg g mg ug L mL dL cm mm m kg/m2 m2 mL/min mL/h L/min mL/kg/h mL/min/{1.73_m2} 10*3/uL 10*6/uL 10*9/L 10*12/L /uL /[HPF] fL pg mm/h mosm/kg [pH] s min h d wk mo a 1 {score} {INR}".split(" "));
const UCUM_FIX = { "mmHg": "mm[Hg]", "℃": "Cel", "°C": "Cel", "mEq/L": "meq/L", "mL/min/1.73m2": "mL/min/{1.73_m2}", "mL/min/1.73m²": "mL/min/{1.73_m2}", "次/分": "/min", "bpm": "/min" };
function ucumCheck(v) {
  const raw = String(v ?? "").trim(); if (!raw) return { s: "empty", m: "" };
  const fix = UCUM_FIX[raw] || UCUM_FIX[nk(raw)]; if (fix) return { s: "bad", m: `「${raw}」不是 UCUM 寫法，UCUM 寫成 ${fix}` };
  return /[^\x21-\x7e]/.test(raw) ? { s: "bad", m: "UCUM 只用半形英數與符號，中間不留空格" } : UCUM_OK.has(raw) ? { s: "ok", m: "在本站的常用單位清單裡" }
    : { s: "warn", m: `「${raw}」不在本站的常用單位清單，請到 UCUM 官方頁或向檢驗科確認（大小寫也要相同）` };
}
// 一列對照的全部提醒：格式＋實體類型和代碼系統是否搭配
function termIssues(t) {
  const out = [], add = (s, m) => out.push({ s, m });
  for (const c of [loincCheck(t.loinc), snomedCheck(t.snomed), icdCheck(t.icd), ucumCheck(t.ucum)]) if (c.s === "bad" || c.s === "warn") add(c.s, c.m);
  const has = k => !!nk(t[k]);
  if (!has("type")) add("warn", "還沒選實體類型");
  if (t.type === "檢驗值" && !has("ucum")) add("warn", "檢驗或量測值沒有填單位，數字不能拿來比較或計算");
  if (t.type === "檢驗值" && !has("loinc")) add("warn", "檢驗或量測值還沒有對到 LOINC");
  if (["病變", "疾病傾向", "診斷紀錄"].includes(t.type) && has("loinc")) add("warn", `LOINC 標的是檢驗與觀察項目，不標「${t.type}」`);
  if (["病變", "疾病傾向", "症狀", "徵象", "檢驗值"].includes(t.type) && has("icd")) add("warn", `ICD-10-CM 標的是診斷分類，填在「${t.type === "檢驗值" ? "檢驗或量測值" : t.type}」這一列前，先確認是不是診斷紀錄`);
  if (t.st === "已對齊" && !has("owner")) add("warn", "標成已對齊，但沒有寫由誰確認");
  if (t.st === "已對齊" && !["loinc", "snomed", "icd"].some(has)) add("warn", "標成已對齊，但沒有任何代碼");
  return out;
}

/* ---------- 方案比較：先過硬門檻，再算權重加權分 ----------
   crit：{ id, dir:"up"|"down", lo, hi, w, gate }；alts：{ id, v:{ [critId]: 值 } }
   單項價值線性換算成 0–1；沒填的值不當 0，改列「資料不足」並給出可能的總分範圍 */
function mcda(crit, alts) {
  const cs = crit.map(c => ({ ...c, lo: num(c.lo), hi: num(c.hi), w: num(c.w), g: num(c.gate), gateBad: !!nk(c.gate) && num(c.gate) === null }));
  const bad = cs.filter(c => c.lo === null || c.hi === null || c.lo >= c.hi || c.w === null || c.w < 0 || c.gateBad), sum = cs.reduce((a, c) => a + (c.w || 0), 0);
  if (!cs.length || bad.length || !(sum > 0)) return { ok: false, bad: bad.map(c => c.id), sum, rows: [] };
  const rows = alts.map(a => {
    const x = cs.map(c => num(a.v?.[c.id])), miss = cs.filter((_, i) => x[i] === null).map(c => c.id);
    const val = cs.map((c, i) => x[i] === null ? null : Math.min(1, Math.max(0, c.dir === "down" ? (c.hi - x[i]) / (c.hi - c.lo) : (x[i] - c.lo) / (c.hi - c.lo))));
    const out = cs.filter((c, i) => x[i] !== null && (x[i] < c.lo || x[i] > c.hi)).map(c => c.id);
    const g = cs.map((c, i) => c.g === null ? "none" : x[i] === null ? "unknown" : (c.dir === "down" ? x[i] <= c.g : x[i] >= c.g) ? "pass" : "fail");
    const parts = cs.map((c, i) => val[i] === null ? null : c.w / sum * val[i]), low = parts.reduce((p, q) => p + (q || 0), 0);
    const high = low + cs.reduce((p, c, i) => p + (val[i] === null ? c.w / sum : 0), 0);
    return { id: a.id, x, val, parts, miss, out, fail: cs.filter((_, i) => g[i] === "fail").map(c => c.id), gate: g.includes("fail") ? "fail" : g.includes("unknown") ? "unknown" : "pass", total: miss.length ? null : low, low, high, rank: null, by: [] };
  });
  const live = rows.filter(r => r.gate === "pass" && r.total !== null).sort((p, q) => q.total - p.total);
  live.forEach((r, i) => { r.rank = i && Math.abs(live[i - 1].total - r.total) < 1e-12 ? live[i - 1].rank : i + 1; });
  // 被支配：另一案每一項都不輸，而且至少一項更好（只比過門檻、資料齊全的方案）
  for (const r of live) r.by = live.filter(o => o !== r && cs.every((c, i) => c.dir === "down" ? o.x[i] <= r.x[i] : o.x[i] >= r.x[i]) && cs.some((_, i) => o.x[i] !== r.x[i])).map(o => o.id);
  return { ok: true, bad: [], sum, rows };
}

/* 翻盤點：一次只提高一項權重，其他等比例縮小，每格 0.001，找出目前第一名被誰追過。
   對手包含沒過硬門檻的方案（gate 會標出來）；目前總分已經比第一名高、但沒過門檻的不算。 */
function flips(crit, alts) {
  const m = mcda(crit, alts), top = m.rows.find(r => r.rank === 1); if (!m.ok || !top || crit.length < 2) return null;
  const w = crit.map(c => num(c.w) / m.sum), rival = m.rows.filter(r => r !== top && r.total !== null && r.total < top.total);
  return { top: top.id, rows: crit.map((c, i) => {
    const o = { id: c.id, now: w[i], at: null, to: null, gate: "" }, rest = 1 - w[i]; if (rest <= 1e-9) return o;
    const f = r => [r.val[i], r.val.reduce((a, v, j) => j === i ? a : a + w[j] * v, 0) / rest], T = f(top), Q = rival.map(r => [r, f(r)]);
    for (let k = Math.floor(w[i] * 1000 + 1e-6) + 1; k <= 1000 && o.at === null; k++) { const x = k / 1000, s = p => x * p[0] + (1 - x) * p[1];
      const win = Q.filter(([, p]) => s(p) > s(T) + 1e-12).sort((a, b) => s(b[1]) - s(a[1]))[0]; if (win) { o.at = x; o.to = win[0].id; o.gate = win[0].gate; } }
    return o; }) };
}

/* ---------- 首頁互動：同樣叫 BP、同樣是 142，依勾選的標籤分組 ---------- */
const BP = [
  { id: "ed", src: "急診檢傷", field: "BP", value: 142, unit: "mm[Hg]", method: "袖帶充氣", site: "左上臂", time: "08:10", ctx: "剛到院", name: "到院時的袖帶血壓" },
  { id: "mon", src: "床邊監視器", field: "BP", value: 142, unit: "mm[Hg]", method: "動脈導管", site: "右手橈動脈", time: "08:10", ctx: "連續監測", name: "動脈導管量到的血壓" },
  { id: "hd", src: "透析機", field: "BP", value: 142, unit: "mm[Hg]", method: "袖帶充氣", site: "左上臂", time: "10:40", ctx: "透析進行中", name: "透析中的袖帶血壓" }
];
// 標籤相同的紀錄會被系統當成同一件事
function groupBy(rows, tags) {
  const m = new Map();
  rows.forEach((r, i) => { const k = [r.field, ...tags.map(t => r[t])].join("|"); if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
  return [...m.values()];
}

/* ---------- 個資樣式檢查：只擋得到明顯樣式，不能代替人工判斷 ----------
   每組樣式第 1 個括號是前一個字元或「病歷號」這類標籤，不屬於號碼。兩碼英文加 8 碼數字是統一發票格式，不擋。 */
const PII = [
  ["身分證或居留證號", /(^|[^A-Za-z0-9])[A-Za-z][ -]?[1289](?:\d{8}|\d{2}[ -]\d{3}[ -]\d{3})(?!\d)/g],
  ["手機號碼", /(^|[^\d.])(?:\+?886[ -]?|0)9\d{2}[ .-]?(?:\d{3}[ .-]?\d{3}|\d{2}[ .-]?\d{4})(?!\d)/g],
  ["病歷號", /((?:病歷(?:號碼?|編號)|(?<![A-Za-z])[Mm][Rr][Nn])\s*(?:為|是|[:：#])?\s*(?=[A-Za-z]?\d[\d-]{3})|病歷\s*(?=[A-Za-z]?\d{6}))[A-Za-z]?\d[\d-]*/g],
  ["電子郵件", /()[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/g]
];
const half = t => String(t ?? "").replace(/[\uFF0B\uFF0D\uFF0E\uFF10-\uFF19\uFF20-\uFF3A\uFF41-\uFF5A]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); // 全形轉半形，長度不變
const piiHit = text => { const s = half(text); return (PII.find(p => s.search(p[1]) >= 0) || [""])[0]; };
// 命中的範圍：a 起點、b 終點、n 命中時的長度
const piiRanges = text => { const s = half(text); return PII.flatMap(p => [...s.matchAll(p[1])].map(m => { const a = m.index + m[1].length, b = m.index + m[0].length; return { a, b, n: b - a }; })); };
const piiApply = (text, rs) => { let out = "", at = 0; for (const r of [...rs].sort((x, y) => x.a - y.a)) { if (r.b <= at) continue; out += text.slice(at, Math.max(at, r.a)) + (r.a >= at ? "［已遮蔽］" : ""); at = r.b; } return out + text.slice(at); };
const piiMask = text => piiApply(String(text ?? ""), piiRanges(text));
// 逐鍵編輯：記住命中的那一段，刪到一半也繼續遮；剩 4 碼以下、整段換掉或變長而不再像號碼就解除。範圍外的文字一律照存
function piiTrack(prev, v) {
  const o = prev.v, hits = piiRanges(v); let p = 0, s = 0;
  while (p < o.length && p < v.length && o[p] === v[p]) p++;
  while (s < o.length - p && s < v.length - p && o[o.length - 1 - s] === v[v.length - 1 - s]) s++;
  const oe = o.length - s, ne = v.length - s, d = v.length - o.length;
  const old = prev.r.filter(({ a, b }) => !(p <= a && oe >= b)).map(({ a, b, n }) => ({
    a: a <= p ? a : a >= oe ? a + d : p,
    b: b === p && oe === p && /^\d/.test(half(v.slice(p, ne))) ? ne : b <= p ? b : b >= oe ? b + d : p, n
  })).filter(x => x.a < x.b && x.b - x.a <= x.n && half(v.slice(x.a, x.b)).replace(/[^A-Za-z0-9]/g, "").length > 4 && !hits.some(h => h.a < x.b && x.a < h.b));
  return { v, r: [...hits, ...old] };
}

const api = { parseCSV, toCSV, csvObjects, guard, unguard, num, piiHit, piiMask, piiRanges, piiApply, piiTrack, isDate, addDays, diffDays, dayDate, dueState, taipeiMs, taipeiText, deadline, loincDigit, loincCheck, snomedCheck, icdCheck, ucumCheck, termIssues, mcda, flips, BP, groupBy };
root.RULES = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
