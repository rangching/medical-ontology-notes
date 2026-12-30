// ============================================================
//  工作台引擎：畫面、儲存、匯入匯出、列印。內容全部在 work_data.js，計算在 rules.js。
//  資料只寫入這台裝置瀏覽器的 localStorage；本檔沒有任何對外連線。
// ============================================================
(function () {
"use strict";
const R = window.RULES, DATA = window.WORK_DATA, KEY = "medical-ontology-notes-work-v1", APP = "medical-ontology-notes";
const { LISTS, FORMS, ROUTE } = { LISTS: DATA.lists, FORMS: DATA.forms, ROUTE: DATA.route };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAXLEN = 2000, MAXROW = 500, MAXDOC = 100;
const url = x => /^https:\/\//i.test(String(x || "")) ? String(x) : "#";
const ext = (href, text) => `<a href="${esc(url(href))}" target="_blank" rel="noopener noreferrer">${esc(text)}<span class="sr">（開新分頁）</span> ↗</a>`;

/* ============================== 欄位與狀態 ============================== */
const F = (k, t, o = {}) => ({ k, t, ...o });
const opt = (...a) => a.map(x => Array.isArray(x) ? x : [x, x]);
const TASKS = ROUTE.stages.flatMap(s => s.tasks), GATES = ROUTE.gates.flatMap(g => g.items);
const GST = opt(["", "未確認"], ["yes", "達成"], ["no", "未達成"], ["na", "不適用"]);
const CST = opt(["", "未判定"], ["yes", "適用"], ["no", "不適用"]);
const itemOpts = f => f.mode === "facts" ? opt(["", "未確認"], ["yes", "是"], ["no", "否"]) : opt(["", "未確認"], ["yes", "符合"], ["no", "不符合"], ["na", "不適用"]);
const items = f => f.groups.flatMap(g => g.items);
const formFields = f => [...f.fields, ...f.tail, ...items(f).flatMap(i => [F(i.id, i.t, { o: itemOpts(f) }), F(i.id + "e", i.t + "：證據"), F(i.id + "w", i.t + "：確認人")])];
const CRIT = [F("name", "準則", { max: 60 }), F("unit", "單位", { max: 20 }), F("dir", "方向", { o: opt(["up", "越高越好"], ["down", "越低越好"]) }), F("lo", "範圍下限", { n: 1, max: 20 }), F("hi", "範圍上限", { n: 1, max: 20 }), F("gate", "硬門檻（可空白）", { n: 1, max: 20 })];

const BLANK = () => ({ v: 1, start: "", route: {}, gates: {}, lists: Object.fromEntries(Object.keys(LISTS).map(k => [k, []])), forms: Object.fromEntries(Object.keys(FORMS).map(k => [k, []])),
  choose: { crit: [], alts: [], base: {} }, clock: { aware: "", note: "", steps: {}, ...Object.fromEntries(DATA.clock.rules.map(r => [r.id, { v: "", who: "", at: "", no: "" }])) } });
const str = (v, n = MAXLEN) => (typeof v === "string" || typeof v === "number" ? String(v) : "").slice(0, n);
const obj = x => !!x && typeof x === "object" && !Array.isArray(x);
const isDT = v => R.taipeiMs(v) !== null;
function cleanVal(f, v) {
  v = str(v, f.max || MAXLEN);
  if (f.o) { const hit = f.o.find(([a, b]) => a === v || b === v); return hit ? hit[0] : f.o[0][0]; }
  if (f.type === "date") return R.isDate(v) ? v : "";
  if (f.type === "datetime-local") return isDT(v) ? v.slice(0, 16) : "";
  return v;
}
const cleanRow = (fs, r) => Object.fromEntries(fs.map(f => [f.k, cleanVal(f, obj(r) ? r[f.k] : "")]));
const cleanRows = (fs, a) => (Array.isArray(a) ? a : []).slice(0, MAXROW).filter(obj).map(r => cleanRow(fs, r));
const cleanDoc = (id, d) => ({ title: str(obj(d) ? d.title : "", 80), data: cleanRow(formFields(FORMS[id]), obj(d) ? d.data : {}) });
function cleanChoose(c) {
  const out = { crit: [], alts: [], base: {} }; if (!obj(c)) return out;
  const pick = (a, re, max) => { const seen = new Set(); return (Array.isArray(a) ? a : []).filter(x => obj(x) && typeof x.id === "string" && re.test(x.id) && !seen.has(x.id) && seen.add(x.id)).slice(0, max); };
  out.crit = pick(c.crit, /^c\d{1,5}$/, 20).map(x => ({ id: x.id, ...cleanRow(CRIT, x), w: String(Math.min(100, Math.max(0, R.num(x.w) ?? 0))) }));
  out.alts = pick(c.alts, /^h\d{1,5}$/, 20).map(x => ({ id: x.id, name: str(x.name, 60), v: Object.fromEntries(out.crit.map(k => [k.id, str(obj(x.v) ? x.v[k.id] : "", 20)])) }));
  out.crit.forEach(k => { const b = obj(c.base) ? R.num(c.base[k.id]) : null; out.base[k.id] = String(b === null ? +k.w : Math.min(100, Math.max(0, b))); });
  return out;
}
function clean(x) {
  const s = BLANK(); if (!obj(x)) return s;
  s.start = R.isDate(str(x.start)) ? x.start : "";
  if (obj(x.route)) for (const { id } of TASKS) if (obj(x.route[id])) s.route[id] = { done: x.route[id].done === true, note: str(x.route[id].note, 300) };
  if (obj(x.gates)) for (const { id } of GATES) if (obj(x.gates[id])) s.gates[id] = { v: cleanVal({ o: GST }, x.gates[id].v), who: str(x.gates[id].who, 60), note: str(x.gates[id].note, 300) };
  if (obj(x.lists)) for (const k in LISTS) s.lists[k] = cleanRows(LISTS[k].fields, x.lists[k]);
  if (obj(x.forms)) for (const id in FORMS) s.forms[id] = (Array.isArray(x.forms[id]) ? x.forms[id] : []).slice(0, MAXDOC).map(d => cleanDoc(id, d));
  s.choose = cleanChoose(x.choose);
  if (obj(x.clock)) {
    s.clock.aware = isDT(str(x.clock.aware)) ? x.clock.aware.slice(0, 16) : ""; s.clock.note = str(x.clock.note);
    DATA.clock.steps.forEach((_, i) => { if (obj(x.clock.steps) && x.clock.steps[i] === true) s.clock.steps[i] = true; });
    for (const { id } of DATA.clock.rules) if (obj(x.clock[id])) s.clock[id] = { v: cleanVal({ o: CST }, x.clock[id].v), who: str(x.clock[id].who, 60), at: isDT(str(x.clock[id].at)) ? x.clock[id].at.slice(0, 16) : "", no: str(x.clock[id].no, 60) };
  }
  return s;
}
let S, saveOk = true;
const load = () => {
  let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { /* 不允許儲存 */ }
  try { S = clean(JSON.parse(raw || "{}")); } catch (e) { S = BLANK(); try { localStorage.setItem(KEY + "-damaged", raw); } catch (_) { /* 沒有空間另存 */ } } // 讀不懂的舊資料先另存，不直接蓋掉
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true; } catch (e) { saveOk = false; say("這台裝置的瀏覽器不允許儲存，離開頁面後內容會消失。請先匯出備份。", true); } };
load();
const done = msg => saveOk ? say(msg) : say("內容已載入畫面，但瀏覽器空間不足或不允許儲存，關閉頁面就會消失。請先匯出備份。", true);
const full = (a, max, add = 1) => a.length + add > max && (say(`最多 ${max} 筆，沒有新增。請先匯出並整理舊資料。`, true), true);

/* ============================== 小工具 ============================== */
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const at = p => p.split(".").reduce((o, k) => o?.[k], S);
const put = (p, v) => { const a = p.split("."), k = a.pop(); a.reduce((o, x) => o[x] ??= {}, S)[k] = v; };
let toastT = 0;
function say(msg, bad) { const t = $("#wkSay"); if (!t) return; t.textContent = msg; t.className = "wk-say on" + (bad ? " bad" : ""); clearTimeout(toastT); toastT = setTimeout(() => t.className = "wk-say", bad ? 9000 : 3500); }
function download(name, text, type) { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
const PII = `<p class="notice" role="note"><b>不可輸入病人資料。</b>姓名、身分證號、病歷號、電話、檢驗值都不要填；人員請填單位或職稱。填寫的內容會自動存在這台裝置的瀏覽器，不用按儲存，也不會上傳；換裝置前請先匯出。</p>`;
const optT = (f, v) => f.o ? (f.o.find(o => o[0] === v)?.[1] ?? "") : v;
const tag = (cls, t) => `<span class="tag ${cls}">${esc(t)}</span>`;

function field(f, path, v) {
  const id = "i-" + path.replace(/\./g, "-"), a = `id="${id}" data-b="${path}"`;
  const max = f.type === "date" ? 'max="9999-12-31"' : f.type === "datetime-local" ? 'max="9999-12-31T23:59"' : "";
  const ctl = f.o ? `<select ${a}>${f.o.map(([x, y]) => `<option value="${esc(x)}" ${x === v ? "selected" : ""}>${esc(y || "請選擇")}</option>`).join("")}</select>`
    : f.area ? `<textarea ${a} rows="2" maxlength="${f.max || MAXLEN}" placeholder="${esc(f.ph || "")}">${esc(v)}</textarea>`
    : `<input type="${f.type || "text"}" ${a} ${max} ${f.n ? 'inputmode="decimal" class="num"' : ""} maxlength="${f.max || MAXLEN}" placeholder="${esc(f.ph || "")}" value="${esc(v)}">`;
  return `<div class="wk-f${f.w ? " w2" : ""}"><label for="${id}" ${f.lab ? `data-lab="${f.lab}"` : ""}>${esc(f.t)}</label>${ctl}</div>`;
}
const btn = (w, t, p = "", cls = "", more = "") => `<button type="button" class="btn ${cls}" data-w="${w}" data-p="${p}" ${more}>${esc(t)}</button>`;

/* ============================== 清單 ============================== */
let openCards = new Set();
const headOf = (k, r) => { const h = LISTS[k].head; return Array.isArray(h) ? (h.some(x => r[x]) ? h.map(x => r[x] || "未填").join(" → ") : "未命名") : r[h] || "未命名"; };
const DUE = { late: ["bad", "已超過"], soon: ["warn", "快到期"] };
const isOpen = (L, r) => Object.entries(L.open || {}).some(([f, a]) => a.includes(r[f]));
const dueTag = (L, r) => { const d = L.due && isOpen(L, r) ? R.dueState(r[L.due], today()) : ""; return DUE[d] ? tag(DUE[d][0], `${DUE[d][1]} ${r[L.due]}`) : ""; };
const cardSum = (k, i) => { const L = LISTS[k], r = S.lists[k][i], n = L.check ? R.termIssues(r).length : 0; return `${L.sum.map(x => { const f = L.fields.find(y => y.k === x); return `<span class="dim">${esc(optT(f, r[x]))}</span>`; }).join("")}${dueTag(L, r)}${n ? tag("warn", `${n} 個提醒`) : ""}`; };
const checkOut = r => { const a = R.termIssues(r); return a.length ? `<ul class="wk-iss">${a.map(x => `<li class="${x.s}">${esc(x.m)}</li>`).join("")}</ul>` : `<p class="okline">寫法沒有發現問題。仍要由確認者核對代碼是否存在、是否適用。</p>`; };
function listView(k) {
  const L = LISTS[k], rows = S.lists[k], P = `lists.${k}`;
  return `<div class="wk-bar">${btn("add", L.add, k, "primary")}${L.seed ? btn("seed", L.seedText, k) : ""}${L.sample ? btn("sample", L.sampleText, k, "ghost") : ""}${btn("csvIn", "匯入 CSV", k)}${btn("csvOut", "匯出 CSV", k, "", rows.length ? "" : "disabled")}${btn("print", "列印", k, "", rows.length ? "" : "disabled")}</div>
  ${rows.length > 5 ? `<div class="wk-find"><label for="find-${k}">在清單裡找</label><input id="find-${k}" type="search" data-find="[data-list='${k}'] .wk-card" autocomplete="off"></div>` : ""}
  <div data-list="${k}">${rows.map((r, i) => `<details class="wk-card" data-card="${k}:${i}" ${openCards.has(k + ":" + i) ? "open" : ""}><summary><b data-o="${P}.${i}.h">${esc(headOf(k, r))}</b><span class="wk-sum" data-o="${P}.${i}.s">${cardSum(k, i)}</span></summary>
    <div class="wk-grid">${L.fields.map(f => field(f, `${P}.${i}.${f.k}`, r[f.k])).join("")}</div>${L.check ? `<div class="wk-chk" data-o="${P}.${i}.c" aria-live="polite">${checkOut(r)}</div>` : ""}
    <div class="wk-bar">${btn("del", "刪除這一筆", P, "small ghost", `data-i="${i}"`)}</div></details>`).join("") || `<p class="wk-empty">還沒有資料。按「${esc(L.add)}」${L.seed ? `，或「${esc(L.seedText)}」` : ""}開始。</p>`}</div>
  <p class="wk-none" hidden role="status">找不到符合的項目。</p>`;
}

/* ============================== 路線與關卡 ============================== */
const taskDone = id => !!S.route[id]?.done;
function autoState(a) { // 用工作台裡的資料核對關卡條件
  const rows = S.lists[a.list], hit = rows.filter(r => Object.entries(a.ok).every(([k, v]) => v.includes(r[k])) && (a.need || []).every(k => r[k].trim()));
  const n = a.distinct ? new Set(hit.map(r => r[a.distinct].trim()).filter(Boolean)).size : hit.length;
  return a.all ? { ok: rows.length >= a.min && hit.length === rows.length, text: `工作台裡 ${rows.length} 筆，符合 ${hit.length} 筆` } : { ok: n >= a.min, text: `工作台裡符合 ${n}／${a.min}` };
}
function gateItem(it) { // 回傳缺口原因；空字串＝沒有缺口
  const g = S.gates[it.id] || {}, a = it.auto && autoState(it.auto);
  if (!g.v) return "未確認"; if (g.v === "no") return "未達成";
  if (!g.who?.trim()) return "沒有寫由誰確認"; if (g.v === "na") return g.note?.trim() ? "" : "不適用要寫理由";
  return a && !a.ok ? `標成達成，但${a.text}` : "";
}
const gaps = g => g.items.map(it => [it, gateItem(it)]).filter(x => x[1]);
const gateOut = g => { const l = gaps(g); return l.length ? `<b class="bad-t">還有 ${l.length} 個缺口</b><ul class="wk-gap">${l.map(([it, why]) => `<li>${esc(it.t)}<span>${esc(why)}</span></li>`).join("")}</ul>` : `<b class="ok-t">條件都有人確認，可以提請主管決定。</b>`; };
const dText = n => R.dayDate(S.start, n) || "填到職日後算出";
const railHtml = () => { const d = R.isDate(S.start) ? R.diffDays(S.start, today()) + 1 : null; return `<ol class="wk-rail">${[30, 60, 90, 180, 365].map(n => `<li class="${d !== null && d > n ? "past" : ""} ${[90, 180, 365].includes(n) ? "gate" : ""}"><b>第 ${n} 天</b><span>${dText(n)}</span></li>`).join("")}</ol>${d !== null ? `<p class="dim">${d < 1 ? `距離到職還有 ${1 - d} 天。` : `今天是到職第 ${d} 天。`}</p>` : ""}`; };
const V = {};
V.route = () => `<h1>路線與三道關卡</h1><p>${esc(ROUTE.note)}</p>
  <div class="wk-inline">${field(F("start", "到職日", { type: "date" }), "start", S.start)}<p class="dim">${esc(DATA.oldSite.d)}${ext(DATA.oldSite.url, DATA.oldSite.t)}。</p></div>
  <div data-o="rail">${railHtml()}</div>
  ${ROUTE.stages.map(s => `<section class="wk-sec"><h2>第 ${s.from}–${s.to} 天｜${esc(s.t)}</h2><p>${esc(s.goal)}</p><p class="dim"><span data-o="st.${s.id}">${stRange(s)}</span></p>
    <ul class="wk-list">${s.tasks.map(t => `<li><label class="wk-ck"><input type="checkbox" data-task="${t.id}" ${taskDone(t.id) ? "checked" : ""}><span>${tag("lv-" + t.lv, DATA.LV[t.lv])} ${esc(t.t)}</span></label><div class="wk-side">${t.go ? `<a href="#work/${t.go}">開啟${esc(DATA.tabs.find(x => x.k === t.go).t)}</a>` : ""}${t.u ? `<a href="#${t.u}">單元 ${+t.u.slice(1)}</a>` : ""}</div><input type="text" data-tnote="${t.id}" maxlength="300" aria-label="備註：${esc(t.t)}" placeholder="備註" value="${esc(S.route[t.id]?.note || "")}"></li>`).join("")}</ul></section>
    ${ROUTE.gates.filter(g => g.day === s.to).map(g => `<section class="wk-gate"><h2>${esc(g.t)}</h2><p>第 ${g.day} 天，<span data-o="gd.${g.id}">${dText(g.day)}</span>。${esc(g.ask)}</p>
      ${g.items.map(it => { const x = S.gates[it.id] || {}; return `<div class="wk-gi"><p>${esc(it.t)}${it.auto ? `<span class="dim" data-o="au.${it.id}">${esc(autoState(it.auto).text)}</span>` : ""}</p>${field(F("v", "狀態", { o: GST }), `gates.${it.id}.v`, x.v || "")}${field(F("who", "由誰確認（職稱）", { max: 60 }), `gates.${it.id}.who`, x.who || "")}${field(F("note", "證據或理由", { max: 300 }), `gates.${it.id}.note`, x.note || "")}</div>`; }).join("")}
      <div class="wk-verdict" data-o="gate.${g.id}" aria-live="polite">${gateOut(g)}</div></section>`).join("")}`).join("")}
  <div class="wk-bar">${btn("print", "列印路線與缺口", "route")}</div>`;
const stRange = s => `${R.isDate(S.start) ? `${dText(s.from)} 至 ${dText(s.to)} · ` : ""}完成 ${s.tasks.filter(t => taskDone(t.id)).length}／${s.tasks.length}`;

/* ============================== 今天 ============================== */
function todos() {
  const out = [], now = today(), add = (k, t, d, st = "", date = "9999") => out.push({ k, t, d, st, date });
  for (const r of DATA.clock.rules) { const c = S.clock[r.id], x = R.deadline(S.clock.aware, r.h, Date.now()); if (x && !c.at && c.v !== "no") add("clock", `事故：${r.t}`, `${x.late ? "已超過 " : "還有 "}${x.text}${c.v ? "" : "，適用與否未判定"}`, x.late ? "late" : "soon", "0"); }
  if (!R.isDate(S.start)) add("route", "填到職日", "填好後會算出每一段的日期與三道關卡");
  else {
    const day = R.diffDays(S.start, now) + 1;
    for (const s of ROUTE.stages) { const left = s.tasks.filter(t => t.lv === "must" && !taskDone(t.id)).length, end = dText(s.to), st = R.dueState(end, now); if (left && day >= s.from) add("route", `第 ${s.from}–${s.to} 天｜${s.t}`, `還有 ${left} 項必做，期限 ${end}`, st === "later" ? "" : st, end); }
    for (const g of ROUTE.gates) { const n = gaps(g).length, end = dText(g.day), st = R.dueState(end, now, 30); if (n && (st === "late" || st === "soon")) add("route", g.t, `還有 ${n} 個缺口，日期 ${end}`, st, end); }
  }
  for (const k in LISTS) { const L = LISTS[k]; if (L.due) S.lists[k].forEach(r => { const st = isOpen(L, r) ? R.dueState(r[L.due], now) : ""; if (DUE[st]) add(k === "terms" ? "terms" : "visit", `${L.name}：${headOf(k, r)}`, `日期 ${r[L.due]}`, st, r[L.due]); }); }
  const hi = S.lists.ifaces.filter(r => r.risk === "高").length, un = S.lists.ifaces.filter(r => r.risk === "未評估").length;
  if (hi) add("visit", `${hi} 個介面脆弱度高`, "先補規格文件與負責單位"); if (un) add("visit", `${un} 個介面還沒評估脆弱度`, "確認壞掉時多久會發現、有沒有文件");
  const iss = S.lists.terms.filter(r => R.termIssues(r).length).length; if (iss) add("terms", `${iss} 個詞有提醒`, "代碼寫法、單位或確認者還缺資料");
  for (const id in FORMS) S.forms[id].forEach((d, i) => { const c = formState(id, d); if (c.open) add(id, `${FORMS[id].t}：${d.title || `第 ${i + 1} 份`}`, `還有 ${c.open} 項未確認或缺資料`); });
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
const EXP = KEY + "-exported"; // 上次匯出全部資料的日期，只用來提醒
const backupNote = link => {
  if (JSON.stringify(S) === JSON.stringify(BLANK()) && !window.NOTES?.used()) return "";
  let d = ""; try { d = localStorage.getItem(EXP) || ""; } catch (e) { /* 不允許儲存 */ }
  const n = R.isDate(d) ? Math.max(0, R.diffDays(d, today())) : null;
  return `<p>${n === null ? `${tag("warn", "提醒")} 還沒有匯出過備份。` : n > 7 ? `${tag("warn", "提醒")} 上次匯出備份是 ${n} 天前。` : `上次匯出備份：${n ? `${n} 天前` : "今天"}。`}${link ? `<a href="#work/data">到備份與還原</a>` : ""}</p>`; };
V.today = () => { const l = todos(), n = TASKS.filter(t => t.lv === "must"); return `<h1>今天要做什麼</h1><p>這一頁把各分頁還沒完成和 14 天內到期的事集中起來。必做任務已完成 ${n.filter(t => taskDone(t.id)).length}／${n.length} 項。</p>
  ${l.length ? `<ul class="wk-todo">${l.map(x => `<li><a href="#work/${x.k}"><b>${esc(x.t)}</b><span>${DUE[x.st] ? tag(DUE[x.st][0], DUE[x.st][1]) + " " : ""}${esc(x.d)}</span></a></li>`).join("")}</ul>` : `<p class="wk-empty">目前沒有待辦。</p>`}${backupNote(true)}
  <p class="dim">${esc(DATA.oldSite.d)}${ext(DATA.oldSite.url, DATA.oldSite.t)}。</p>`; };

/* ============================== 訪談、詞彙、查詢表 ============================== */
const ifSum = () => { const a = S.lists.ifaces, c = v => a.filter(r => r.risk === v).length; return a.length ? `共 ${a.length} 個介面：高 ${c("高")}、中 ${c("中")}、低 ${c("低")}、未評估 ${c("未評估")}。` : ""; };
V.visit = () => `<h1>訪談與盤點</h1>${PII}${["visits", "ifaces", "evidence"].map(k => `<section class="wk-sec" id="sec-${k}"><h2>${{ visits: "單位訪談", ifaces: "系統介面盤點", evidence: "管考佐證" }[k]}</h2><p>${esc(LISTS[k].d)}</p>${k === "ifaces" ? `<p class="dim" data-o="ifsum">${ifSum()}</p>` : ""}${listView(k)}</section>`).join("")}`;
V.terms = () => `<h1>詞彙與代碼對照</h1>${PII}<p>把院內用詞對到國際代碼：LOINC 標檢驗與觀察項目，SNOMED CT 標臨床概念，ICD-10-CM 標診斷分類，UCUM 是單位的統一寫法。</p>
  <p class="wk-tip"><b>格式正確不代表代碼存在或適用。</b>本頁只檢查寫法與檢查碼，不連線查詢；代碼對不對，要由檢驗科、病歷室或疾病分類人員確認。</p>
  <details class="wk-help"><summary>實體類型怎麼選</summary><table class="wk-t"><thead><tr><th>類型</th><th>意思</th><th>常用代碼</th></tr></thead><tbody>${DATA.ENTITY.map(([a, b, c]) => `<tr><td data-l="類型"><b>${esc(a)}</b></td><td data-l="意思">${esc(b)}</td><td data-l="常用代碼">${esc(c)}</td></tr>`).join("")}</tbody></table></details>${listView("terms")}`;
function refTable(k) {
  const T = DATA.refs[k], cell = (c, r) => c === "src" ? ext(r.src, "官方頁面") : c === "u" ? `<a href="#${esc(r.u)}">單元 ${+r.u.slice(1)}</a>`
    : c === "n" ? `<b>${esc(r.n)}</b>${r.zh ? `<br>${esc(r.zh)}` : ""}${k === "fhir" ? `<br>${ext(r.src, "R4")}${r.src2 ? ` ${ext(r.src2, "TW Core")}` : ""}` : ""}` : c === "st" ? tag({ 正式: "ok", 現行: "ok", 草案: "warn", 試行版: "info", 需再確認: "bad", 修正尚未施行: "warn", 分階段適用: "info" }[r.st] || "", r.st) : esc(r[c]) || `<span class="dim">沒有對應</span>`;
  const sel = (T.filters || []).map(f => `<div class="wk-f"><label for="flt-${k}-${f}">${f === "kind" ? "類別" : "狀態"}</label><select id="flt-${k}-${f}" data-flt="${k}" data-col="${f}"><option value="">全部</option>${[...new Set(T.rows.map(r => r[f]))].map(v => `<option>${esc(v)}</option>`).join("")}</select></div>`).join("");
  return `<div class="wk-find"><div class="wk-f"><label for="find-${k}">搜尋</label><input id="find-${k}" type="search" data-flt="${k}" autocomplete="off"></div>${sel}<p class="dim" data-n="${k}" role="status">${T.rows.length} 筆</p></div>
  <table class="wk-t ref" data-ref="${k}"><thead><tr>${T.cols.map(c => `<th>${esc(c[1])}</th>`).join("")}</tr></thead><tbody>${T.rows.map(r => `<tr data-s="${esc(Object.values(r).join(" ").normalize("NFKC").toLowerCase())}" ${(T.filters || []).map(f => `data-${f}="${esc(r[f])}"`).join(" ")}>${T.cols.map(c => `<td data-l="${esc(c[1])}">${cell(c[0], r) || ""}</td>`).join("")}</tr>`).join("")}</tbody></table><p class="wk-none" hidden role="status">找不到符合的項目，換個詞試試。</p>`;
}
V.fhir = () => `<h1>FHIR 速查</h1><p>FHIR 是醫療資料交換的國際標準，每一種資料叫一個「資源」。Profile 是在資源上再加的規定，TW Core 就是臺灣共用的一組 Profile。必填欄位取自官方定義檔，查證日 ${esc(DATA.refs.fhir.rows[0].checked)}。</p>${refTable("fhir")}
  <section class="wk-sec"><h2>臺灣的實作指引</h2><p>實作指引（IG）寫明某個用途要用哪些資源、哪些欄位必填。先符合 TW Core，再看用途選其他指引。</p>${refTable("ig")}</section>`;
V.std = () => `<h1>標準與法規狀態</h1><p>引用前先看狀態與查證日。草案可能再改；標「需再確認」的，請法遵或原發布單位確認後再寫進文件。</p>${refTable("std")}
  <section class="wk-sec"><h2>授權與來源</h2>${DATA.notices.map(x => `<p><b>${esc(x.n)}</b>　${esc(x.t)} ${ext(x.src, "來源")}</p>`).join("")}</section>`;

/* ============================== 審查表單 ============================== */
function formState(id, d) {
  const f = FORMS[id], c = { yes: 0, no: 0, na: 0, un: 0, lack: 0, hits: [] };
  for (const it of items(f)) { const v = d.data[it.id], e = d.data[it.id + "e"].trim(), w = d.data[it.id + "w"].trim();
    if (!v) c.un++; else if (v === "yes" && f.mode !== "facts" && (!e || !w)) c.lack++; else if (v === "na" && (!e || !w)) c.lack++; else c[v]++;
    if (f.mode === "facts" && v === "yes") c.hits.push(it.t); }
  c.open = c.un + c.lack; return c;
}
function formOut(id, d) {
  const f = FORMS[id], c = formState(id, d), r = d.data.result, decided = r !== f.tail.find(x => x.k === "result").o[0][0], warn = [];
  const by = !decided || d.data.by.trim() ? "" : "已填結論，但沒有寫由誰決定。";
  if (f.mode === "facts") {
    if (decided && c.un) warn.push(`已填「${r}」，但還有 ${c.un} 項未確認。`); if (by) warn.push(by); if (decided && !d.data.basis.trim()) warn.push("沒有寫判定依據。");
    return `<p><b>未確認 ${c.un}</b>　是 ${c.yes}　否 ${c.no}</p>${c.hits.length ? `<p>下面這些用途請醫工與法遵判定：</p><ul>${c.hits.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${c.un ? "先把未確認的項目補齊。" : "目前沒有勾選「是」的項目，仍要由醫工與法遵判定。"}</p>`}<p class="dim">本頁不判定是不是醫療器材。</p>${warn.map(x => `<p class="bad-t">${esc(x)}</p>`).join("")}`;
  }
  const pass = ["通過", "可以在背景試跑", "可以小範圍使用"].includes(r);
  if (pass && (c.open || c.no)) warn.push(`結論填「${r}」，但還有 ${c.open} 項未確認或缺資料、${c.no} 項不符合。`); if (by) warn.push(by);
  return `<p><b>未確認 ${c.un}</b>　缺證據或確認人 ${c.lack}　不符合 ${c.no}　符合 ${c.yes}　不適用 ${c.na}</p><p>${c.open ? `還有 ${c.open} 項沒有完成，不能當成通過。` : c.no ? "有不符合的項目，請權責主管決定補件或退回。" : "每一項都有證據與確認人，可以交給權責主管決定。"}</p>${warn.map(x => `<p class="bad-t">${esc(x)}</p>`).join("")}`;
}
V.review = () => `<h1>審查表單</h1><p>沒有填的項目一律算「未確認」。法遵與臨床的判定只能由權責人員填，本站只整理資料、不下結論。</p>
  <div class="desk">${Object.entries(FORMS).map(([k, f]) => `<a href="#work/${k}"><b>${esc(f.t)}</b><span>${esc(f.d)}</span><span class="dim">已存 ${S.forms[k].length} 份</span></a>`).join("")}</div>`;
const DOCKEY = KEY + "-doc"; // 目前看的是第幾份；重新整理後要回到同一份，所以放 sessionStorage
const curDoc = (() => { let x = {}; try { x = JSON.parse(sessionStorage.getItem(DOCKEY) || "{}"); } catch (e) { /* 讀不到就從第 1 份開始 */ } return Object.fromEntries(Object.keys(FORMS).map(k => [k, obj(x) && Number.isInteger(x[k]) && x[k] >= 0 ? x[k] : 0])); })();
const setDoc = (id, n) => { curDoc[id] = n; try { sessionStorage.setItem(DOCKEY, JSON.stringify(curDoc)); } catch (e) { /* 不允許儲存 */ } };
const docName = d => d.title.trim() || "未命名";
const newTitle = id => { let n = S.forms[id].length + 1; const t = () => `${today()} 第 ${n} 份`; while (S.forms[id].some(d => d.title === t())) n++; return t(); };
function formView(id) {
  const f = FORMS[id], docs = S.forms[id]; curDoc[id] = Math.min(curDoc[id], Math.max(0, docs.length - 1));
  const n = curDoc[id], d = docs[n], P = `forms.${id}.${n}`, g = fs => `<div class="wk-grid">${fs.map(x => field(x, `${P}.data.${x.k}`, d.data[x.k])).join("")}</div>`;
  return `<p class="wk-crumb"><a href="#work/review">審查表單</a></p><h1>${esc(f.t)}</h1><p>${esc(f.d)}</p>${PII}
  <div class="wk-bar">${docs.length ? `<label class="wk-pick">目前這一份 <select data-w="pick" data-p="${id}">${docs.map((x, i) => `<option value="${i}" ${i === n ? "selected" : ""}>${i + 1}. ${esc(docName(x))}</option>`).join("")}</select></label>` : ""}
    ${btn("docNew", "新增一份", id, "primary")}${btn("docIn", "匯入", id)}${docs.length ? btn("docOut", "匯出", id) + btn("print", "列印", id) + btn("docDel", "刪除這一份", id, "ghost") : ""}</div>
  ${!d ? `<p class="wk-empty">還沒有任何一份。按「新增一份」開始填寫。</p>` : `<div class="wk-paper">${field(F("title", "這一份的名稱", { max: 80 }), `${P}.title`, d.title)}${g(f.fields)}
    ${f.groups.map(gr => `<h2>${esc(gr.t)}</h2><table class="wk-t rv"><thead><tr><th>項目</th><th>狀態</th><th>證據</th><th>確認人（職稱）</th></tr></thead><tbody>${gr.items.map(it => `<tr><td data-l=""><b>${esc(it.t)}</b>${it.legal ? ` ${tag("info", "權責人員確認")}` : ""}<br><span class="dim">${esc(it.hint)}</span></td><td data-l="狀態">${field(F("", "狀態", { o: itemOpts(f) }), `${P}.data.${it.id}`, d.data[it.id])}</td><td data-l="證據">${field(F("", "證據", { ph: "文件名稱或編號" }), `${P}.data.${it.id}e`, d.data[it.id + "e"])}</td><td data-l="確認人（職稱）">${field(F("", "確認人（職稱）"), `${P}.data.${it.id}w`, d.data[it.id + "w"])}</td></tr>`).join("")}</tbody></table>`).join("")}
    <div class="wk-verdict" data-o="form" aria-live="polite">${formOut(id, d)}</div>${g(f.tail)}${f.foot ? `<p class="dim">${esc(f.foot)}</p>` : ""}</div>`}`;
}

/* ============================== 方案比較 ============================== */
const chName = (a, id) => a.find(x => x.id === id)?.name || "未命名";
function chooseHtml() {
  const C = S.choose, m = R.mcda(C.crit, C.alts); if (!C.crit.length || !C.alts.length) return `<p class="wk-empty">先新增準則與方案，或載入教材範例。</p>`;
  if (!m.ok) return `<p class="wk-empty bad-t" role="alert">${m.bad.length ? `「${m.bad.map(i => esc(chName(C.crit, i))).join("」「")}」的範圍或門檻看不懂。上下限都要填數字，而且下限要小於上限。` : "權重加起來是 0，至少要有一項準則大於 0。"}</p>`;
  const b = R.mcda(C.crit.map(c => ({ ...c, w: C.base[c.id] ?? c.w })), C.alts), br = id => b.ok ? b.rows.find(r => r.id === id).rank : null;
  const nm = i => esc(chName(C.crit, i)), order = [...m.rows].sort((p, q) => (p.rank ?? 99) - (q.rank ?? 99) || q.low - p.low);
  return `<ol class="wk-rank">${order.map(r => { const o = br(r.id), mv = r.rank && o ? o - r.rank : 0;
    const why = r.gate === "fail" ? `沒過硬門檻：${r.fail.map(nm).join("、")}` : r.miss.length ? `資料不足：缺${r.miss.map(nm).join("、")}${r.gate === "unknown" ? "，硬門檻未確認" : ""}` : "";
    return `<li class="${r.rank ? "" : "off"}"><span class="wk-no">${r.rank ?? "—"}</span><div><p><b>${esc(chName(C.alts, r.id))}</b> ${r.rank ? `<span class="mv ${mv > 0 ? "up" : mv < 0 ? "dn" : ""}">${mv > 0 ? `上升 ${mv} 名` : mv < 0 ? `下降 ${-mv} 名` : "名次沒變"}</span>` : tag(r.gate === "fail" ? "bad" : "warn", r.gate === "fail" ? "不列入排名" : "暫不排名")} ${r.by.length ? tag("bad", `被「${r.by.map(i => chName(C.alts, i)).join("」「")}」支配`) : ""}</p>
      <div class="wk-bar2" role="img" aria-label="${r.total === null ? `可能的總分 ${r.low.toFixed(3)} 到 ${r.high.toFixed(3)}` : `總分 ${r.total.toFixed(3)}`}">${r.parts.map((p, i) => p ? `<i style="width:${(p * 100).toFixed(2)}%" title="${nm(C.crit[i].id)} ${p.toFixed(3)}"></i>` : "").join("")}${r.miss.length ? `<i class="maybe" style="width:${((r.high - r.low) * 100).toFixed(2)}%"></i>` : ""}</div>
      ${why ? `<p class="dim">${why}</p>` : ""}${r.out.length ? `<p class="dim">${r.out.map(nm).join("、")}超出設定範圍，以上下限計算</p>` : ""}</div><b class="wk-tot">${r.total === null ? `${r.low.toFixed(2)}–${r.high.toFixed(2)}` : r.total.toFixed(3)}</b></li>`; }).join("")}</ol>
  <p class="dim">總分 0 到 1：每項先依範圍換算成 0–1，再乘上權重占比。沒填的值不當成 0，改列出可能的最低與最高總分。名次變化和「基準權重」比較。</p>`;
}
const flipHtml = () => { const C = S.choose, x = R.flips(C.crit, C.alts); if (!x) return `<p class="wk-empty">有方案進入排名、而且至少兩項準則時，才算得出翻盤點。</p>`;
  return `<p>目前第一名是「${esc(chName(C.alts, x.top))}」。每次只提高一項權重，其他等比例縮小，看提高到多少會換人。</p><table class="wk-t"><thead><tr><th>提高哪一項</th><th>現在</th><th>翻盤點</th><th>換誰第一</th></tr></thead><tbody>${x.rows.map(r => `<tr><td data-l="提高哪一項"><b>${esc(chName(C.crit, r.id))}</b></td><td data-l="現在">${r.now.toFixed(3)}</td><td data-l="翻盤點">${r.at === null ? "沒有" : `<b>${r.at.toFixed(3)}</b>`}</td><td data-l="換誰第一">${r.at === null ? "第一名不變" : `${esc(chName(C.alts, r.to))} ${r.gate === "pass" ? "" : tag("bad", r.gate === "fail" ? "但它沒過硬門檻" : "但它的門檻未確認")}`}</td></tr>`).join("")}</tbody></table><p class="dim">權重寫成 0 到 1 的占比，每格 0.001。離「現在」愈遠，結論愈不怕權重爭議。這張表只動權重，分數打錯要另外檢查。</p>`; };
const topHtml = () => { const m = R.mcda(S.choose.crit, S.choose.alts), t = m.rows.find(r => r.rank === 1); return t ? `<span>目前第一：<b>${esc(chName(S.choose.alts, t.id))}</b></span><b>${t.total.toFixed(3)}</b>` : `<span>目前沒有方案進入排名</span>`; };
const wPct = c => { const t = S.choose.crit.reduce((a, x) => a + (R.num(x.w) || 0), 0); return t ? `${(R.num(c.w) / t * 100).toFixed(0)}%` : "0%"; };
V.choose = () => { const C = S.choose; return `<h1>方案比較</h1><p>先用硬門檻刷掉不能接受的方案，再比加權分數。「被支配」指另一個方案每一項都不輸，而且至少一項更好，這種方案可以先放下。</p><p class="dim">分數只幫忙討論，不代替採購與主管的決定。${esc(DATA.choose.note)}</p>
  <div class="wk-bar">${btn("critAdd", "新增準則", "", C.crit.length ? "" : "primary")}${btn("altAdd", "新增方案", "", C.crit.length ? "" : "", C.crit.length ? "" : "disabled")}${btn("chSample", "載入教材範例", "", "ghost")}${C.crit.length ? btn("print", "列印", "choose") + btn("chClear", "清空這一頁", "", "ghost") : ""}</div>
  <div class="wk-two"><section class="wk-sec wk-stick"><h2>排名</h2><div data-o="choose" aria-live="polite">${chooseHtml()}</div></section>
  <section class="wk-sec"><h2>權重</h2>${C.crit.map((c, i) => `<div class="wk-w"><label for="w-${c.id}"><span data-lab="${c.id}">${esc(c.name || "未命名準則")}</span> <output data-o="w.${c.id}">${wPct(c)}</output></label><input id="w-${c.id}" type="range" min="0" max="100" step="1" data-b="choose.crit.${i}.w" value="${esc(c.w)}"></div>`).join("") || `<p class="wk-empty">還沒有準則。</p>`}
    ${C.crit.length ? `<div class="wk-bar">${btn("chBase", "把目前權重設成基準")}${btn("chReset", "回到基準權重", "", "ghost")}</div>` : ""}</section>${C.crit.length && C.alts.length ? `<div class="wk-top" data-o="chtop" aria-hidden="true">${topHtml()}</div>` : ""}</div>
  ${C.crit.length && C.alts.length ? `<section class="wk-sec" id="sec-flip"><h2>翻盤點</h2><div data-o="flip">${flipHtml()}</div></section>` : ""}
  ${C.crit.length ? `<section class="wk-sec"><h2>方案的值</h2>${C.alts.map((a, i) => `<div class="wk-alt">${field(F("name", "方案名稱", { max: 60 }), `choose.alts.${i}.name`, a.name)}<div class="wk-grid">${C.crit.map(c => field(F(c.id, critLab(c), { n: 1, max: 20, lab: c.id + "+" }), `choose.alts.${i}.v.${c.id}`, a.v[c.id])).join("")}</div>${btn("altDel", "刪除方案", "", "small ghost", `data-i="${i}"`)}</div>`).join("") || `<p class="wk-empty">還沒有方案。</p>`}</section>
  <section class="wk-sec"><h2>準則設定</h2><p class="dim">範圍請填合理的最差與最好值，不要用剛好這幾個方案的最大最小值，否則多加一個方案就會讓排名變動。</p>${C.crit.map((c, i) => `<div class="wk-alt"><div class="wk-grid">${CRIT.map(f => field(f, `choose.crit.${i}.${f.k}`, c[f.k])).join("")}</div>${btn("critDel", "刪除準則", "", "small ghost", `data-i="${i}"`)}</div>`).join("")}</section>` : ""}`; };
const critLab = c => `${c.name || "未命名準則"}${c.unit ? `（${c.unit}）` : ""}`;

/* ============================== 事故倒數 ============================== */
const clockOut = r => { const x = R.deadline(S.clock.aware, r.h, Date.now()), c = S.clock[r.id];
  if (!x) return `<b class="wk-big">—</b><p class="dim">輸入知悉時間後開始倒數。</p>`;
  if (c.at) { const late = R.taipeiMs(c.at) > x.end; return `<b class="wk-big">${late ? "晚於期限" : "已在期限內通報"}</b><p>期限 ${x.endText}，通報 ${c.at.replace("T", " ")}（臺灣時間）</p>`; }
  return `<b class="wk-big ${x.late ? "bad-t" : ""}">${x.late ? "超過 " : ""}${x.text}</b><p>期限 ${x.endText}（臺灣時間）${x.future ? "。知悉時間在未來，請檢查。" : ""}</p>`; };
V.clock = () => { const C = S.clock; return `<h1>事故通報倒數</h1>${PII}<p>三條通報線各有適用條件，可能只適用一條，也可能同時適用。${esc(DATA.clock.who)}，本頁只幫忙算時間。判定還沒出來前，先照比較短的時限準備。</p>
  <div class="wk-inline">${field(F("aware", "知悉時間（臺灣時間）", { type: "datetime-local" }), "clock.aware", C.aware)}${btn("now", "填入現在時間")}<p class="dim">時區固定為 Asia/Taipei（UTC+8），不跟著裝置改變。${new Date().getTimezoneOffset() !== -480 ? "<b>這台裝置的時區不是臺灣時間，輸入時請填臺灣時間。</b>" : ""}</p></div>
  <div class="wk-clocks">${DATA.clock.rules.map(r => `<section class="wk-clock ${C[r.id].v}"><h2>${esc(r.t)}</h2><div data-o="clk.${r.id}">${clockOut(r)}</div><p>${esc(r.to)}</p><p><b>適用條件</b></p><ul>${r.cond.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p>${esc(r.after)}</p>
    <div class="wk-grid g2">${field(F("v", "是否適用", { o: CST }), `clock.${r.id}.v`, C[r.id].v)}${field(F("who", "判定窗口（職稱）", { max: 60 }), `clock.${r.id}.who`, C[r.id].who)}${field(F("at", "實際通報時間", { type: "datetime-local" }), `clock.${r.id}.at`, C[r.id].at)}${field(F("no", "案號", { max: 60 }), `clock.${r.id}.no`, C[r.id].no)}</div>
    <p class="dim">${esc(DATA.clock.who)}。依據：${ext(r.src, r.law)}${r.src2 ? `、${ext(r.src2, r.law2)}` : ""}。查證日 ${esc(r.checked)}。</p></section>`).join("")}</div>
  <section class="wk-sec"><h2>當下先做</h2><ul class="wk-list">${DATA.clock.steps.map((t, i) => `<li><label class="wk-ck"><input type="checkbox" data-step="${i}" ${C.steps[i] ? "checked" : ""}><span>${esc(t)}</span></label></li>`).join("")}</ul>${field(F("note", "經過摘要", { area: 1, ph: "寫系統與時間，不寫病人資料" }), "clock.note", C.note)}</section>
  <div class="wk-bar">${btn("print", "列印", "clock")}${btn("clockClear", "清空，換下一件", "", "ghost")}</div>`; };
setInterval(() => { if (root && tab === "clock" && $("#wk", root)) DATA.clock.rules.forEach(r => setOut("clk." + r.id, clockOut(r))); }, 1000);

/* ============================== 下載、備份 ============================== */
V.kit = () => { const K = DATA.kit; return `<h1>工具下載與安裝</h1><p><b>${esc(K.t)}</b>：${esc(K.d)}</p>
  ${K.ready && /^[\w./-]+$/.test(K.file) ? `<div class="wk-bar"><a class="btn primary" href="${esc(K.file)}" download>下載專案檔${K.size ? `（${esc(K.size)}）` : ""}</a></div>` : `<p class="wk-empty">${esc(K.pending)}</p>`}
  ${DATA.notices.filter(x => x.n === "LOINC").map(x => `<p class="dim" lang="en">${esc(x.t)} ${ext(x.src, "LOINC license")}</p>`).join("")}
  <section class="wk-sec"><h2>安裝與執行步驟</h2><ol class="wk-steps">${K.steps.map(s => `<li><b>${esc(s.t)}</b>${s.b ? `<p>${esc(s.b)}</p>` : ""}${s.link ? `<p>${ext(s.link[1], s.link[0])}</p>` : ""}${s.code ? `<div class="wk-code"><pre>${esc(s.code)}</pre>${btn("copy", "複製", "", "small")}</div>` : ""}</li>`).join("")}</ol></section>`; };
const damaged = k => { try { return localStorage.getItem(k + "-damaged") || ""; } catch (e) { return ""; } }; // k：工作台或學習進度的鍵
const dmgHtml = (k, t) => k && damaged(k) ? `<p class="notice" role="note"><b>有一份讀不懂的舊${t}。</b>已另外保留，沒有刪除。${btn("badOut", "下載原始內容", k, "small")} ${btn("badDel", "刪除這份舊資料", k, "small ghost")}</p>` : "";
V.data = () => `<h1>備份與還原</h1><p>工作台內容與單元學習進度都只存在這台裝置的這個瀏覽器。清除瀏覽資料、換裝置或用無痕視窗，都會看不到。<b>用 iPhone、iPad 或 Mac 的 Safari 時，超過 7 天沒有使用本站，瀏覽器可能自動清掉全部內容</b>（${ext("https://webkit.org/tracking-prevention/", "WebKit 說明")}）。請每週匯出一次。</p>${backupNote()}
  <div class="wk-bar">${btn("allOut", "匯出全部資料", "", "primary")}${btn("allIn", "匯入備份檔")}${btn("allDel", "清除工作台資料", "", "ghost")}${btn("allDel2", "連學習進度一起清除", "", "ghost")}</div>${dmgHtml(KEY, "資料")}${dmgHtml(window.NOTES?.key, "學習進度")}
  <ul><li>備份檔包含工作台全部分頁，以及單元的前後測、練習、寫一次、測驗與背誦卡紀錄。</li><li>檔案是 JSON 文字檔，內容沒有加密，請放在院內允許的位置。</li><li>匯入會取代目前的內容，開始前會先問一次。</li><li>同一個網域（${esc(location.host)}）下的其他網站也讀得到這些資料，並共用儲存空間。</li><li>系統會遮掉看起來像身分證號、手機、電子郵件，以及前面寫著「病歷號」或「MRN」的號碼。認不出姓名、市話、生日、地址、檢驗值、健保卡號，也認不出沒有標示的病歷號，仍要自己把關。</li></ul>`;

/* ============================== 列印 ============================== */
function printView(p) {
  const kv = (fs, d) => `<table class="kv"><tbody>${fs.map(f => `<tr><th>${esc(f.t)}</th><td>${esc(optT(f, d[f.k]))}</td></tr>`).join("")}</tbody></table>`, box = v => v ? "☑" : "☐";
  if (LISTS[p]) { const L = LISTS[p]; return `<h1>${esc(L.name)}</h1>${S.lists[p].map(r => `<section><h2>${esc(headOf(p, r))}</h2>${kv(L.fields, r)}</section>`).join("")}`; }
  if (p === "route") return `<h1>路線與關卡</h1><p>到職日：${esc(S.start || "＿＿＿＿")}（算第 1 天）</p>${ROUTE.stages.map(s => `<h2>第 ${s.from}–${s.to} 天｜${esc(s.t)}</h2><p>${stRange(s)}</p>${s.tasks.map(t => `<p>${box(taskDone(t.id))}［${DATA.LV[t.lv]}］${esc(t.t)}${S.route[t.id]?.note ? `（${esc(S.route[t.id].note)}）` : ""}</p>`).join("")}`).join("")}${ROUTE.gates.map(g => `<h2>${esc(g.t)}｜第 ${g.day} 天 ${dText(g.day)}</h2>${gateOut(g)}`).join("")}`;
  if (p === "choose") { const C = S.choose; return `<h1>方案比較</h1>${chooseHtml()}<h2>翻盤點</h2>${flipHtml()}<table><thead><tr><th>方案</th>${C.crit.map(c => `<th>${esc(critLab(c))}<br>權重 ${wPct(c)}${c.gate ? `<br>門檻 ${esc(c.gate)}` : ""}</th>`).join("")}</tr></thead><tbody>${C.alts.map(a => `<tr><td>${esc(a.name)}</td>${C.crit.map(c => `<td>${esc(a.v[c.id]) || "未填"}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
  if (p === "clock") { const C = S.clock; return `<h1>事故通報紀錄</h1><p>知悉時間：${esc(C.aware.replace("T", " ") || "未填")}（臺灣時間）</p>${DATA.clock.rules.map(r => { const x = R.deadline(C.aware, r.h, Date.now()); return `<h2>${esc(r.t)}</h2>${kv([F("a", "期限"), F("b", "是否適用"), F("c", "判定窗口"), F("d", "實際通報時間"), F("e", "案號"), F("f", "依據")], { a: x ? x.endText : "", b: optT({ o: CST }, C[r.id].v), c: C[r.id].who, d: C[r.id].at.replace("T", " "), e: C[r.id].no, f: [r.law, r.law2].filter(Boolean).join("；") })}`; }).join("")}${DATA.clock.steps.map((t, i) => `<p>${box(C.steps[i])} ${esc(t)}</p>`).join("")}<p>${esc(C.note)}</p>`; }
  const f = FORMS[p], d = S.forms[p][curDoc[p]];
  return `<h1>${esc(f.t)}</h1><p>${esc(d.title)}</p>${kv(f.fields, d.data)}${f.groups.map(g => `<h2>${esc(g.t)}</h2><table class="prv"><thead><tr><th>項目</th><th>狀態</th><th>證據</th><th>確認人</th></tr></thead><tbody>${g.items.map(it => `<tr><td>${esc(it.t)}</td><td>${esc(optT({ o: itemOpts(f) }, d.data[it.id]))}</td><td>${esc(d.data[it.id + "e"])}</td><td>${esc(d.data[it.id + "w"])}</td></tr>`).join("")}</tbody></table>`).join("")}${formOut(p, d)}${kv(f.tail, d.data)}<p class="sig">權責主管簽名：＿＿＿＿＿＿＿＿　日期：＿＿＿＿＿＿</p>`;
}
function fillPrint(p) {
  let a = $("#printArea"); if (!a) { a = document.createElement("div"); a.id = "printArea"; document.body.appendChild(a); }
  a.innerHTML = printView(p) + `<p class="pfoot">個人學習整理網站產生，非任何醫院或機關的官方表單。列印前確認沒有病人資料。</p>`;
}
const doPrint = p => { fillPrint(p); window.print(); };
// 直接按 Ctrl+P 時也印整理過的列印稿，不印網頁上的輸入框
window.addEventListener("beforeprint", () => {
  if (!root || !$("#wk", root) || $("#printArea")?.childNodes.length) return;
  if (FORMS[tab] ? S.forms[tab].length : tab === "route" || tab === "clock" || (tab === "choose" && S.choose.crit.length)) fillPrint(tab);
});

/* ============================== 匯入 ============================== */
function pickFile(accept, cb) {
  const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.id = "wkFile"; i.hidden = true; $("#wkFile")?.remove(); document.body.appendChild(i);
  i.addEventListener("change", () => { const f = i.files[0]; i.remove(); if (!f) return; if (f.size > 5e6) return say("檔案超過 5 MB，沒有匯入。", true);
    f.text().then(t => { if (!root || !$("#wk", root)) return; if (stale) { stale = false; load(); openCards.clear(); redraw(); } try { cb(t); } catch (e) { say("匯入失敗：" + (e instanceof SyntaxError ? "檔案格式不正確。" : e.message), true); } }); });
  i.click();
}
function scan(x, where = "") { // 匯入內容逐格檢查個資樣式
  if (typeof x === "string") { const h = R.piiHit(x); if (h) throw new Error(`${where}看起來有${h}，整份沒有匯入。請先移除病人或個人資料。`); }
  else if (Array.isArray(x)) x.forEach((v, i) => scan(v, `${where}第 ${i + 1} 筆，`)); else if (obj(x)) Object.values(x).forEach(v => scan(v, where));
}
const normDate = v => { const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : v; }; // 試算表常把日期改成 2027/3/31
const csvBad = (x, v) => !v ? "" : x.o ? (x.o.some(o => o.includes(v)) ? "" : `看不懂：「${v.slice(0, 20)}」。可以填：${x.o.map(o => o[1]).filter(Boolean).join("、")}`)
  : x.type === "date" ? (R.isDate(v) ? "" : `看不懂：「${v.slice(0, 20)}」。請寫成 2027-03-31`) : "";
const CHKCOL = "格式提醒（自動檢查）"; // 匯出時附上的檢查結果，匯入時略過
function csvImport(key, text) {
  const { fields: f, name } = LISTS[key], raw = R.csvObjects(text, MAXROW, 60), has = f.filter(x => raw[0] && (x.t in raw[0] || x.k in raw[0]));
  if (!raw.length) throw new Error("檔案裡沒有資料列。");
  if (has.length < 2) throw new Error(`欄位名稱對不上。第一列要是「${f.slice(0, 4).map(x => x.t).join("、")}…」，可以先匯出一份當範本。如果檔案是 Excel 存的，請另存成「CSV UTF-8」。`);
  const rows = raw.map(r => Object.fromEntries(f.map(x => { const v = r[x.t] ?? r[x.k] ?? ""; return [x.k, x.type === "date" ? normDate(v.trim()) : x.o ? v.trim() : v]; })));
  rows.forEach((r, n) => f.forEach(x => { if (r[x.k].length > MAXLEN) throw new Error(`第 ${n + 1} 筆的「${x.t}」超過 ${MAXLEN} 字。整份沒有匯入，原本的資料不變。`); }));
  scan(rows);
  rows.forEach((r, n) => f.forEach(x => { const b = csvBad(x, r[x.k]); if (b) throw new Error(`第 ${n + 1} 筆的「${x.t}」${b}。整份沒有匯入，原本的資料不變。`); })); // 在取代之前擋下
  const old = S.lists[key].length, lack = f.filter(x => !has.includes(x)).map(x => x.t), odd = Object.keys(raw[0]).filter(h => h && h !== CHKCOL && !f.some(x => x.t === h || x.k === h));
  const note = (old && lack.length ? `\n\n檔案沒有這些欄位，匯入後會變成空白或預設值：${lack.join("、")}。` : "") + (odd.length ? `\n\n看不懂、不會匯入的欄位：${odd.slice(0, 10).map(h => h.slice(0, 20)).join("、")}${odd.length > 10 ? ` 等 ${odd.length} 欄` : ""}。` : "");
  if ((old || odd.length) && !confirm(`${old ? `匯入會取代目前的 ${old} 筆${name}` : `即將匯入 ${rows.length} 筆${name}`}，確定嗎？${note}`)) return;
  S.lists[key] = cleanRows(f, rows); openCards.clear(); save(); redraw(); done(`已匯入 ${rows.length} 筆${name}。`);
}
const envelope = (kind, x) => JSON.stringify({ app: APP, kind, v: 1, exported: new Date().toISOString(), ...x }, null, 2);
function readJson(text, kind) { const j = JSON.parse(text.replace(/^\uFEFF/, "")); if (!obj(j) || j.app !== APP || j.kind !== kind) throw new Error(kind === "all" ? "這不是這個網站的備份檔。" : "這不是這個網站匯出的表單檔。"); return j; }

/* ============================== 事件 ============================== */
let root = null, tab = "today", stale = false, drawing = false; // stale：另一個分頁改過資料，還沒重新讀取；drawing：正在重畫
const redraw = sel => { const y = scrollY; W.view(root, tab); scrollTo({ top: y, behavior: "instant" }); if (sel) $(sel, root)?.focus({ preventScroll: true }); };
const setOut = (k, h) => { const e = root && $(`[data-o="${k}"]`, root); if (e && e.innerHTML !== h) e.innerHTML = h; };
function refresh(path) { // 只更新計算結果，不重畫輸入框
  const [a, b, i] = path.split(".");
  if (a === "lists") { const P = `lists.${b}.${i}`, r = S.lists[b][i]; setOut(P + ".h", esc(headOf(b, r))); setOut(P + ".s", cardSum(b, i)); if (LISTS[b].check) setOut(P + ".c", checkOut(r)); if (b === "ifaces") setOut("ifsum", ifSum()); }
  if (a === "start") { setOut("rail", railHtml()); ROUTE.stages.forEach(s => setOut("st." + s.id, stRange(s))); ROUTE.gates.forEach(g => setOut("gd." + g.id, dText(g.day))); }
  if (a === "gates") ROUTE.gates.forEach(g => setOut("gate." + g.id, gateOut(g)));
  if (a === "forms") { setOut("form", formOut(b, S.forms[b][i])); const o = $('[data-w="pick"]', root)?.options[i]; if (o) o.textContent = `${+i + 1}. ${docName(S.forms[b][i])}`; }
  if (a === "choose") { setOut("choose", chooseHtml()); setOut("flip", flipHtml()); setOut("chtop", topHtml()); S.choose.crit.forEach(c => { setOut("w." + c.id, wPct(c)); $$(`[data-lab="${c.id}"]`, root).forEach(e => e.textContent = c.name || "未命名準則"); $$(`[data-lab="${c.id}+"]`, root).forEach(e => e.textContent = critLab(c)); }); }
  if (a === "clock") DATA.clock.rules.forEach(r => setOut("clk." + r.id, clockOut(r)));
}
const piiState = new WeakMap();
function filterRef(k) {
  const q = ($(`#find-${k}`, root)?.value || "").normalize("NFKC").trim().toLowerCase(), sel = $$(`select[data-flt="${k}"]`, root), tb = $(`[data-ref="${k}"]`, root); let n = 0;
  $$("tbody tr", tb).forEach(tr => { const on = q.split(/\s+/).every(w => tr.dataset.s.includes(w)) && sel.every(s => !s.value || tr.dataset[s.dataset.col] === s.value); tr.hidden = !on; n += on; });
  $(`[data-n="${k}"]`, root).textContent = `${n} 筆`; tb.hidden = !n; tb.nextElementSibling.hidden = !!n;
}
function onInput(e) {
  const el = e.target; if (drawing || !root || !root.contains(el) || !$("#wk", root)) return; // 重畫會移除輸入框，瀏覽器這時補發的 change 不可寫進新資料
  if (el.id === "wkGo") { if (e.type === "change") location.hash = "#work/" + el.value; return; }
  if (el.dataset.flt) return filterRef(el.dataset.flt);
  if (el.dataset.find) { const q = el.value.normalize("NFKC").trim().toLowerCase(); let n = 0; const all = $$(el.dataset.find, root); all.forEach(c => { const on = !q || (c.textContent + $$("input,textarea", c).map(x => x.value).join(" ")).normalize("NFKC").toLowerCase().includes(q); c.hidden = !on; n += on; }); const no = el.closest(".wk-find").nextElementSibling.nextElementSibling; if (no) no.hidden = n > 0; return; }
  if (freshen(el)) return; $("#printArea")?.replaceChildren(); // 內容改了，舊的列印稿就作廢
  const v = el.type === "checkbox" ? el.checked : el.value, hit = typeof v === "string" ? R.piiHit(v) : "";
  let keep = v; // 命中時只遮那一段再存，其他文字照存；逐碼刪除號碼的途中也繼續遮
  if (el.matches("[data-b],[data-tnote]") && typeof v === "string") {
    const tr = R.piiTrack(piiState.get(el) || { v: "", r: [] }, v); piiState.set(el, tr);
    if (tr.r.length) { keep = R.piiApply(v, tr.r); el.setAttribute("aria-invalid", "true"); if (hit) say(`看起來像${hit}，存檔時已遮掉這一段。請把畫面上的號碼也刪掉。`, true); } else el.removeAttribute("aria-invalid");
    if (!hit && el.maxLength > 0 && v.length >= el.maxLength && !el.matches("[type^=date]")) say(`這一格最多 ${el.maxLength} 字，已經到上限，後面的字不會收進來。`, true);
    if (badDate(el)) keep = ""; // 民國年之類讀不懂的日期不存，離開欄位時會提醒
  }
  const D = el.dataset;
  if (D.b) { if (at(D.b) === keep) return; put(D.b, keep); save(); refresh(D.b); return; }
  if (D.task) { S.route[D.task] = { note: S.route[D.task]?.note || "", done: v }; save(); ROUTE.stages.forEach(s => setOut("st." + s.id, stRange(s))); return; }
  if (D.tnote) { S.route[D.tnote] = { done: taskDone(D.tnote), note: keep }; save(); return; }
  if (D.step) { if (v) S.clock.steps[D.step] = true; else delete S.clock.steps[D.step]; save(); return; }
  if (D.w === "pick" && e.type === "change") { setDoc(D.p, +v); redraw(); }
}
const DATES = "input[type=date][data-b],input[type=datetime-local][data-b]";
const badDate = el => el.matches(DATES) && !!el.value && !(el.type === "date" ? R.isDate(el.value) : isDT(el.value));
document.addEventListener("focusout", e => { // 離開日期欄才檢查：逐鍵輸入途中本來就會出現 0002 年
  const el = e.target; if (drawing || !root || !root.contains(el) || !el.matches(DATES)) return;
  const half = el.validity.badInput; if (!half && !badDate(el)) return el.removeAttribute("aria-invalid");
  el.setAttribute("aria-invalid", "true"); const y = +el.value.slice(0, 4);
  say(half ? "日期沒有填完整，這個日期還沒有存下來。" : `年份請填西元年${y > 0 && y < 200 ? `，民國 ${y} 年是 ${y + 1911} 年` : ""}。這個日期還沒有存下來。`, true);
});
document.addEventListener("input", onInput); document.addEventListener("change", onInput);
document.addEventListener("toggle", e => { const k = e.target.dataset?.card; if (k) e.target.open ? openCards.add(k) : openCards.delete(k); }, true);
const nextId = (a, p) => p + (1 + Math.max(0, ...a.map(x => +x.id.slice(1))));
document.addEventListener("click", e => {
  const b = e.target.closest("button[data-w]"); if (!b || !root || !root.contains(b)) return;
  if (freshen()) return;
  const p = b.dataset.p, i = +b.dataset.i, day = today(), list = S.lists[p], C = S.choose, L = LISTS[p];
  const addAll = a => { if (full(list, MAXROW, a.length)) return; list.push(...cleanRows(L.fields, a)); save(); redraw(); return true; };
  const chooseDone = sel => { save(); redraw(sel); };
  const act = {
    add() { if (full(list, MAXROW)) return; list.push(cleanRow(L.fields, {})); openCards.add(`${p}:${list.length - 1}`); save(); redraw(`#i-lists-${p}-${list.length - 1}-${L.fields[0].k}`); },
    seed() { const f = L.fields[0].k, have = new Set(list.map(r => r[f])), a = L.seed.filter(r => !have.has(r[f])); if (!a.length) return say("建議項目都已經在清單裡。"); if (addAll(a)) done(`已帶入 ${a.length} 筆，內容可以自己改。`); },
    sample() { if (addAll(L.sample)) done("已加入範例，看懂填法後可以刪除。"); },
    del() { const a = at(p), k = p.split(".")[1]; if (!confirm(`確定要刪除「${headOf(k, a[i])}」嗎？刪除後無法復原。`)) return; a.splice(i, 1); openCards.clear(); save(); const n = Math.min(i, a.length - 1); redraw(n < 0 ? `[data-w="add"][data-p="${k}"]` : `[data-card="${k}:${n}"] summary`); },
    csvOut() { const f = L.fields; download(`${L.name}_${day}.csv`, R.toCSV([...f.map(x => x.t), ...(L.check ? [CHKCOL] : [])], list.map(r => [...f.map(x => optT(x, r[x.k])), ...(L.check ? [R.termIssues(r).map(x => x.m).join("；")] : [])])), "text/csv"); say("已匯出 CSV。"); },
    csvIn() { pickFile(".csv,text/csv", t => csvImport(p, t)); },
    print() { doPrint(p); },
    docNew() { if (full(S.forms[p], MAXDOC)) return; S.forms[p].push(cleanDoc(p, { title: newTitle(p) })); setDoc(p, S.forms[p].length - 1); save(); redraw(`#i-forms-${p}-${curDoc[p]}-title`); },
    docDel() { const t = docName(S.forms[p][curDoc[p]]); if (!confirm(`確定要刪除「${t}」嗎？刪除後無法復原，建議先匯出。`)) return; S.forms[p].splice(curDoc[p], 1); setDoc(p, Math.max(0, Math.min(curDoc[p], S.forms[p].length - 1))); save(); redraw('[data-w="docNew"]'); done(`已刪除「${t}」。`); },
    docOut() { const d = S.forms[p][curDoc[p]]; download(`${FORMS[p].t}_${(d.title || day).replace(/[^\p{L}\p{N}-]+/gu, "_").slice(0, 40)}.json`, envelope("form", { form: p, doc: d }), "application/json"); say("已匯出這一份表單。"); },
    docIn() { pickFile(".json,application/json", t => { const j = readJson(t, "form"); if (j.form !== p) throw new Error(`這是「${(Object.hasOwn(FORMS, j.form) && FORMS[j.form].t) || "其他"}」，請到那一張表單匯入。`); const d = cleanDoc(p, j.doc); scan([d]); if (full(S.forms[p], MAXDOC)) return; S.forms[p].push(d); setDoc(p, S.forms[p].length - 1); save(); redraw(); done("已匯入成新的一份。"); }); },
    critAdd() { if (full(C.crit, 20)) return; const id = nextId(C.crit, "c"); C.crit.push({ id, ...cleanRow(CRIT, { lo: "0", hi: "100" }), w: "20" }); C.base[id] = "20"; C.alts.forEach(a => a.v[id] = ""); chooseDone(`#i-choose-crit-${C.crit.length - 1}-name`); },
    critDel() { if (!confirm(`刪除準則「${C.crit[i].name || "未命名"}」會一起刪掉各方案在這一項的值，確定嗎？`)) return; const [c] = C.crit.splice(i, 1); delete C.base[c.id]; C.alts.forEach(a => delete a.v[c.id]); chooseDone('[data-w="critAdd"]'); },
    altAdd() { if (full(C.alts, 20)) return; C.alts.push({ id: nextId(C.alts, "h"), name: "", v: Object.fromEntries(C.crit.map(c => [c.id, ""])) }); chooseDone(`#i-choose-alts-${C.alts.length - 1}-name`); },
    altDel() { if (!confirm(`確定要刪除方案「${C.alts[i].name || "未命名"}」嗎？無法復原。`)) return; C.alts.splice(i, 1); chooseDone('[data-w="altAdd"]'); },
    chSample() { if ((C.crit.length || C.alts.length) && !confirm("載入範例會取代這一頁目前的準則與方案，確定嗎？")) return; S.choose = cleanChoose(DATA.choose); chooseDone(); done("已載入教材的合成範例。"); },
    chClear() { if (!confirm("確定要清空這一頁的準則與方案嗎？無法復原。")) return; S.choose = cleanChoose(null); chooseDone('[data-w="critAdd"]'); },
    chBase() { C.crit.forEach(c => C.base[c.id] = c.w); chooseDone('[data-w="chBase"]'); done("已設成基準，之後的名次變化會和它比較。"); },
    chReset() { C.crit.forEach(c => c.w = C.base[c.id] ?? c.w); chooseDone('[data-w="chReset"]'); },
    now() { S.clock.aware = R.taipeiText(Date.now()).replace(" ", "T"); save(); redraw("#i-clock-aware"); },
    clockClear() { if (!confirm("清空後無法復原，建議先列印。確定要清空嗎？")) return; S.clock = BLANK().clock; save(); redraw("#i-clock-aware"); },
    copy() { const pre = b.previousElementSibling, sel = () => { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); say("已選取，請按複製快速鍵。"); }; navigator.clipboard ? navigator.clipboard.writeText(pre.textContent).then(() => say("已複製。"), sel) : sel(); },
    badOut() { download(`無法讀取的舊資料_${day}.txt`, damaged(p), "text/plain"); },
    badDel() { if (confirm("確定要刪除這份讀不懂的舊資料嗎？無法復原。")) { localStorage.removeItem(p + "-damaged"); redraw(); done("已刪除。"); } },
    allOut() { download(`自學站備份_${day}.json`, envelope("all", { data: S, notes: window.NOTES ? window.NOTES.get() : null }), "application/json"); try { localStorage.setItem(EXP, day); } catch (err) { /* 只影響提醒 */ } redraw('[data-w="allOut"]'); say("已匯出工作台與學習進度。"); },
    allIn() { pickFile(".json,application/json", t => { const j = readJson(t, "all"); if (!obj(j.data)) throw new Error("備份檔裡沒有工作台資料。"); const n = clean(j.data), notes = obj(j.notes) && window.NOTES ? window.NOTES.clean(j.notes) : null; scan(n); if (notes) scan(notes);
      const c = Object.keys(LISTS).map(k => `${LISTS[k].name} ${n.lists[k].length} 筆`).join("、");
      if (!confirm(`備份檔有${c}、審查表單 ${Object.values(n.forms).flat().length} 份、方案 ${n.choose.alts.length} 個${notes ? `，以及 ${Object.keys(notes).filter(k => k !== "_last").length} 個單元的學習進度` : "，沒有學習進度"}。匯入會取代目前的內容，確定嗎？`)) return;
      S = n; openCards.clear(); save(); const ok = notes ? window.NOTES.set(notes) : true; redraw(); if (!ok) return say("工作台已還原，但學習進度存不下來，瀏覽器空間可能不足。", true); done("已還原備份。"); }); },
    allDel() { if (confirm("確定要清除工作台的全部資料嗎？另外保留的舊資料也會一起刪除。無法復原，建議先匯出備份。")) wipe(false); },
    allDel2() { if (confirm("確定要清除工作台和全部單元的學習進度嗎？無法復原，建議先匯出備份。")) wipe(true); }
  };
  const wipe = notes => { try { localStorage.removeItem(KEY + "-damaged"); if (notes && window.NOTES) localStorage.removeItem(window.NOTES.key + "-damaged"); } catch (err) { /* 不允許儲存 */ } S = BLANK(); openCards.clear(); save(); if (notes) window.NOTES?.set({}); redraw(); done("已清除。"); };
  if (Object.hasOwn(act, b.dataset.w)) act[b.dataset.w]();
});
// 另一個分頁改了資料：重新讀取；正在輸入時不打斷
const editing = () => { const a = document.activeElement; return !!a && root.contains(a) && a.matches("input,select,textarea"); };
window.addEventListener("storage", e => {
  if (e.key !== KEY && e.key !== null) return;
  if (!root || !$("#wk", root)) return load();
  if (editing()) { stale = true; return say("另一個分頁改了資料。請先點這一頁的空白處，再繼續編輯。", true); }
  reload(); redraw();
});
// 重新讀取後，表單仍停在原本那一份（另一個分頁可能刪掉了前面的）
const reload = () => { const id = FORMS[tab] && tab, was = id && JSON.stringify(S.forms[id][curDoc[id]]); load(); if (was) { const i = S.forms[id].findIndex(d => JSON.stringify(d) === was); if (i >= 0) setDoc(id, i); } };
// 正在寫的那一格：所在的那一筆沒有被另一個分頁改過，才把剛打的字放回去；位置可能已經換成別筆，不能只看編號
const freshen = el => {
  if (!stale) return false; stale = false;
  const b = el?.dataset?.b, up = b?.startsWith("choose.alts.") ? b.split(".").slice(0, 3).join(".") : b?.replace(/\.[^.]+$/, ""), was = up && JSON.stringify(at(up)), v = el?.value;
  reload(); const card = up && /^lists\.(\w+)\.(\d+)$/.exec(up), same = !!was && was === JSON.stringify(at(up));
  openCards.clear(); if (card && same) openCards.add(`${card[1]}:${card[2]}`);
  if (!root || !$("#wk", root)) return false; redraw();
  const now = same ? document.getElementById(el.id) : null;
  if (!now) { say("已載入另一個分頁的最新內容，剛才這一步沒有存下來，請再做一次。", true); return true; }
  now.value = v; now.focus({ preventScroll: true }); try { now.setSelectionRange(v.length, v.length); } catch (err) { /* 日期與選單沒有游標 */ }
  say("已載入另一個分頁的最新內容，你正在填的這一格有保留。"); onInput({ target: now, type: "input" }); return true;
};
document.addEventListener("focusout", () => setTimeout(() => { if (stale && root && !editing()) freshen(); }, 0));
// 換頁就清掉列印內容，避免在別頁按 Ctrl+P 印出舊表單（不用 afterprint：部分手機瀏覽器會太早觸發）
window.addEventListener("hashchange", () => $("#printArea")?.replaceChildren());

const W = window.WORK = {
  view(app, t) {
    if (stale) { stale = false; load(); } $("#printArea")?.replaceChildren();
    root = app; tab = Object.keys({ ...FORMS, ...V }).includes(t) ? t : "today"; const on = FORMS[tab] ? "review" : tab;
    drawing = true; try { app.innerHTML = `<div id="wk"><nav class="wk-tabs" aria-label="工作台分頁">${DATA.tabs.map(x => `<a href="#work/${x.k}" class="${x.k === on ? "on" : ""}" ${x.k === on ? 'aria-current="page"' : ""}>${esc(x.t)}</a>`).join("")}</nav>
      <div class="wk-go"><label for="wkGo">工作台分頁</label><select id="wkGo">${DATA.tabs.map(x => `<option value="${x.k}" ${x.k === on ? "selected" : ""}>${esc(x.t)}</option>`).join("")}</select></div>
      <div class="wk-body">${FORMS[tab] ? formView(tab) : V[tab]()}</div><div id="wkSay" class="wk-say" role="status" aria-live="polite"></div></div>`; } finally { drawing = false; }
    if (!saveOk) say("這台裝置的瀏覽器不允許儲存，請先匯出備份。", true);
  }
};
})();
