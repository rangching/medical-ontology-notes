// ============================================================
//  工作台資料：只改這個檔就能換內容，不用動 work.js
//  欄位說明
//    tabs    ：[{ k 路由鍵, t 分頁名, d 首頁卡片說明 }]，k 要和引擎的分頁相同
//    route   ：stages[{ id, from, to, t, goal, tasks[{ id, lv: must|suggest|demo, t, go 分頁鍵, u 單元 id }] }]
//              gates [{ id, day, t, ask, items[{ id, t, auto? }] }]；auto＝{ list, ok:{欄位:[可接受的值]}, distinct 欄位, min }
//    lists   ：可多列的清單。fields 是欄位宣告；seed＝可直接帶入的真實項目；sample＝虛構範例
//    forms   ：審查表單。groups[{ t, items[{ id, t, hint, legal }] }]；legal＝1 代表法遵或臨床判定，要有權責人員
//    refs    ：查詢表。cols 欄位、rows 資料、filters 可篩選的欄位；每列都要有 src（來源網址）與 checked（查證日）
//    notices ：授權聲明 [{ n, t, src, checked }]，顯示在「標準與法規」頁尾
//    clock   ：時限規則；每條要有 cond 適用條件、law 依據、src、checked；第二項依據用 law2、src2
//    choose  ：方案比較的虛構範例
//    kit     ：下載與安裝；ready 改成 true 並填 file 後才會出現下載按鈕
//  欄位宣告：{ k 鍵, t 名稱, area 多行, type: date, o 選項, w:2 佔兩欄, ph 提示文字 }
//  已經有人使用後，id 與 k 不要改名，否則舊資料對不上。
// ============================================================
(function () {
"use strict";
const F = (k, t, o = {}) => ({ k, t, ...o });
const opt = (...a) => a.map(x => Array.isArray(x) ? x : [x, x]);
const D = "2026-12-30"; // 本次查證日
const UNITS8 = ["腎臟透析中心", "急診", "神經內科與復健科", "藥劑科", "檢驗科", "病房護理站", "轉診中心", "長照銜接與出院準備"];

const tabs = [
  { k: "today", t: "今天", d: "還沒完成和快到期的事，集中在一頁" },
  { k: "route", t: "路線", d: "填到職日，算出第 30／60／90／180／365 天與三道關卡" },
  { k: "visit", t: "訪談與盤點", d: "八個單位訪談、系統介面清單、管考佐證清單" },
  { k: "terms", t: "詞彙與代碼", d: "院內用詞對到 LOINC、SNOMED CT、ICD-10-CM，並檢查格式" },
  { k: "fhir", t: "FHIR 速查", d: "資源用途、必填欄位、常見錯誤，臺灣各實作指引對照" },
  { k: "review", t: "審查表單", d: "廠商資安與退場、AI 試點准入、醫療器材軟體初判" },
  { k: "choose", t: "方案比較", d: "先過硬門檻，再調權重，看排名怎麼變" },
  { k: "clock", t: "事故倒數", d: "輸入知悉時間，並列三條通報線的時限" },
  { k: "std", t: "標準與法規", d: "名稱、版本、狀態、查證日與官方來源" },
  { k: "kit", t: "工具下載", d: "練習用程式專案與環境安裝步驟" },
  { k: "data", t: "備份", d: "" }
];

/* ============================== 路線與關卡 ============================== */
const LV = { must: "必做", suggest: "建議", demo: "示範" };
const T = (id, lv, t, go, u) => ({ id, lv, t, go, u });
const route = {
  note: "到職日算第 1 天。項目整理自自學教材的建議，實際順序與範圍以單位主管安排為準。前 90 天只列本體論與 FHIR 的專屬任務。",
  stages: [
    { id: "s1", from: 1, to: 30, t: "聽懂現場怎麼用詞", goal: "知道同一個詞在哪些單位有不同意思，先不選工具。", tasks: [
      T("t101", "must", "約好八個單位的訪談，先問用詞、重複登打與退件原因", "visit", "u01"),
      T("t102", "must", "把訪談聽到的詞分成人、過程、檢驗或量測值、診斷紀錄、文件，先記下不確定的", "terms", "u04"),
      T("t103", "must", "列出檢驗、病歷、影像、護理、轉診系統之間的介面，標出方向與格式", "visit", "u02"),
      T("t104", "suggest", "把訪談摘要寄回受訪單位確認，內容不寫任何病人資料", "visit", "u01"),
      T("t105", "suggest", "讀完 FHIR 速查的 Patient、Observation、Condition 三列", "fhir", "u08"),
      T("t106", "demo", "用「同一個血壓」的例子，向主管說明欄位同名不等於同一件事", "", "u01")] },
    { id: "s2", from: 31, to: 60, t: "把詞對到標準代碼", goal: "交出第一版詞彙表和代碼缺口清冊。", tasks: [
      T("t201", "must", "完成詞彙表第一版，先收 30–50 個和透析、急診、藥局、轉診最相關的詞", "terms", "u07"),
      T("t202", "must", "檢驗項目對到 LOINC，補上 UCUM 單位，列出缺單位的項目", "terms", "u07"),
      T("t203", "must", "請病歷室或疾病分類人員確認診斷碼，請檢驗科確認檢驗碼，寫下確認者職稱", "terms", "u07"),
      T("t204", "must", "向廠商確認支援的 FHIR 版本、Profile 與匯出格式，記在介面盤點", "visit", "u08"),
      T("t205", "suggest", "對照 TW Core IG 1.0.0，列出院內缺少的必填欄位", "fhir", "u08"),
      T("t206", "suggest", "把「未記錄」和「確認沒有」分成兩種寫法，和臨床窗口對齊", "terms", "u03"),
      T("t207", "demo", "把一筆診斷拆成病變、疾病傾向、診斷紀錄，請臨床窗口看是否說得通", "terms", "u05")] },
    { id: "s3", from: 61, to: 90, t: "用合成資料跑通一條路", goal: "在隔離環境驗證一包合成資料，不碰正式系統。", tasks: [
      T("t301", "must", "建好隔離的練習環境，只放合成資料，不連正式系統", "kit", "u09"),
      T("t302", "must", "跑完練習專案的全部測試，保存結果", "kit", "u12"),
      T("t303", "must", "用 HL7 官方檢查工具驗一包合成 Bundle，指定 TW Core IG 1.0.0", "fhir", "u08"),
      T("t304", "must", "準備會通過和應該被擋下的樣本各一組，確認錯誤資料真的被擋", "kit", "u12"),
      T("t305", "suggest", "把詞彙表、檢核規則與測試放進版本控管，寫好交接說明", "terms", "u07"),
      T("t306", "suggest", "選出一個試點流程，寫下範圍與不做的事", "review", "u09"),
      T("t307", "demo", "向臨床窗口展示 30 分鐘，畫面用現場的話，不放代碼網址", "", "u09")] },
    { id: "s4", from: 91, to: 180, t: "做一個唯讀試點", goal: "一個流程做完整：唯讀檢核、人工覆核、可以隨時停用。", tasks: [
      T("t401", "must", "試點先唯讀，不寫回正式系統；由臨床窗口確認每一條檢核規則", "review", "u09"),
      T("t402", "must", "AI 試點先填准入審查單，IRB 與醫療器材軟體的判定交給權責人員", "review", "u15"),
      T("t403", "must", "演練停用：閘道或 AI 中斷時，現場能退回原本作業", "", "u13"),
      T("t404", "suggest", "開一次跨單位討論，決定哪些提醒要擋、要提示、只留紀錄", "", "u12"),
      T("t405", "suggest", "分開記錄節省的時間與漏掉的錯誤，兩者一起報告", "visit", "u14"),
      T("t406", "demo", "用合成資料示範：引用別的病人、沒有出處的句子會被擋下", "kit", "u14")] },
    { id: "s5", from: 181, to: 365, t: "變成別人也能接手的制度", goal: "規則、代碼、會議與佐證都有固定負責人。", tasks: [
      T("t501", "must", "資安、資料、AI 三種治理會議排進年度行事曆，寫明負責單位", "visit", "u15"),
      T("t502", "must", "管考佐證逐項核對來源，不放未去識別的資料，也不寫沒驗證的效益", "visit", "u02"),
      T("t503", "must", "安排第二位能維護規則與代碼對照的人，並實際交接一次", "terms", "u07"),
      T("t504", "suggest", "每季查一次標準與法規版本，更新狀態表的查證日", "std", "u08"),
      T("t505", "suggest", "檢查 AI 使用情形是否改變：全部照單接受、大幅重寫、繞過提醒", "review", "u13"),
      T("t506", "suggest", "評估長照轉銜需要的欄位，對照長照實作指引", "fhir", "u10")] }
  ],
  gates: [
    { id: "g1", day: 90, t: "關卡一：可以開始試點嗎", ask: "詞彙、介面與練習環境都準備好了，才談試點。", items: [
      { id: "g11", t: "八個單位的訪談摘要都由對方確認過", auto: { list: "visits", ok: { st: ["對方已確認"] }, distinct: "unit", min: 8 } },
      { id: "g12", t: "詞彙表至少 30 個詞已對齊，而且寫了確認者", auto: { list: "terms", ok: { st: ["已對齊"] }, need: ["owner"], min: 30 } },
      { id: "g13", t: "主要介面都評估過脆弱度，並寫明負責單位", auto: { list: "ifaces", ok: { risk: ["低", "中", "高"] }, need: ["owner"], min: 1, all: 1 } },
      { id: "g14", t: "練習環境經資安窗口檢視，沒有真實病人資料" },
      { id: "g15", t: "練習專案測試全部通過，正反兩組樣本結果符合預期" },
      { id: "g16", t: "試點流程、範圍與停用方式有主管同意" }] },
    { id: "g2", day: 180, t: "關卡二：可以擴大嗎", ask: "先看錯誤有沒有變多，再看省了多少時間。", items: [
      { id: "g21", t: "試點穩定運作至少 4 週（教學示範），有紀錄可查" },
      { id: "g22", t: "每一條檢核規則都有臨床窗口確認與版本號" },
      { id: "g23", t: "IRB 或品質改善的界定文件齊備，由權責單位出具" },
      { id: "g24", t: "停用演練成功，正式系統不受影響" },
      { id: "g25", t: "安全與效益的結果已向主管報告，下半年人力與預算有答覆" }] },
    { id: "g3", day: 365, t: "關卡三：可以常態運作嗎", ask: "換人接手也能繼續，才算完成。", items: [
      { id: "g31", t: "管考佐證四個範疇都有項目，而且都完成去識別檢查", auto: { list: "evidence", ok: { deid: ["已檢查，沒有個資"] }, distinct: "scope", min: 4 } },
      { id: "g32", t: "三種治理會議已運作兩季以上，下一年度日期已排定" },
      { id: "g33", t: "第二位維護者完成一次獨立更新" },
      { id: "g34", t: "下一年度要做、要停的項目已由主管確認" }] }
  ]
};

/* ============================== 清單 ============================== */
const V8 = (unit, pri, q, ent, fhir) => ({ unit, pri, q, ent, fhir, st: "未約" });
const lists = {
  visits: { name: "單位訪談", add: "新增一筆訪談", head: "unit", sum: ["pri", "st"], due: "date", open: { st: ["未約", "已約", "已訪談"] },
    d: "八個單位的提問可以一次帶入。先問現場怎麼說、哪裡重打、為什麼退件，不急著談系統。",
    fields: [F("unit", "單位"), F("pri", "優先序", { o: opt("未排", "第一波", "第二波") }), F("date", "訪談日", { type: "date" }), F("st", "狀態", { o: opt("未約", "已約", "已訪談", "對方已確認") }),
      F("who", "窗口（填職稱）", { ph: "例：護理長，不填姓名" }), F("kind", "主要痛點類型", { o: opt("", "介面操作", "編碼與語意", "跨系統介面", "法規或合約") }), F("q", "想問的問題", { area: 1, w: 2 }),
      F("pain", "聽到的痛點", { area: 1, w: 2, ph: "描述流程，不寫病人資料" }), F("ent", "提到的事物", { area: 1, w: 2, ph: "例：檢驗值、診斷紀錄、轉診單" }),
      F("fhir", "可能對應的 FHIR 資源", { w: 2 }), F("next", "下一步", { w: 2 })],
    seedText: "帶入八個單位",
    seed: [
      V8(UNITS8[0], "第一波", "透析前檢驗異常怎麼通知醫師？轉入、轉出時最常缺哪些欄位？", "檢驗值、透析過程、轉診單", "Observation、Procedure、ServiceRequest"),
      V8(UNITS8[1], "第一波", "從檢傷到看診，哪一段登打最花時間？哪些警示常常是假的？", "生命徵象、檢傷過程、警示", "Encounter、Observation"),
      V8(UNITS8[2], "第二波", "急性期轉到復健時，哪些功能評估或用藥變更最容易漏？", "功能量表、診斷紀錄、用藥計畫", "Condition、Observation、CarePlan"),
      V8(UNITS8[3], "第一波", "調劑覆核時，最擔心系統沒攔住什麼？過敏紀錄多久更新一次？", "處方、過敏紀錄、檢驗值", "MedicationRequest、AllergyIntolerance"),
      V8(UNITS8[4], "第一波", "院內檢驗碼有多少已對到 LOINC？哪些項目常缺單位或把備註混在數值裡？", "檢驗值、檢體、單位", "Observation、Specimen、DiagnosticReport"),
      V8(UNITS8[5], "第一波", "交班時哪一段最常複製上一班內容？哪些變更最怕漏掉？", "交班文件、管路、用藥變更", "Composition、DocumentReference"),
      V8(UNITS8[6], "第一波", "轉診單最常因為什麼被退件或補電話？和上游醫院的格式差在哪？", "轉診單、診斷紀錄、簽署", "ServiceRequest、Composition、Provenance"),
      V8(UNITS8[7], "第二波", "出院轉到長照時，還有哪些資料靠紙本、傳真或照片傳遞？", "照護計畫、同意書、量表", "CarePlan、Consent、Observation")],
    sampleText: "加入虛構範例",
    sample: [{ unit: "檢驗科（範例）", pri: "第一波", st: "已訪談", who: "檢驗組長", kind: "編碼與語意", q: "哪些項目常缺單位？", pain: "舊系統匯出的血鉀沒有單位欄，跨院比對時要人工確認。", ent: "檢驗值、單位", fhir: "Observation", next: "先列出缺單位的項目" }] },
  ifaces: { name: "介面", add: "新增一個介面", head: ["from", "to"], sum: ["dir", "risk"], open: { risk: ["未評估", "高"] },
    d: "介面指兩個系統之間交換資料的地方。脆弱度看三件事：壞了多久會發現、有沒有文件、換廠商或改版會不會斷。",
    fields: [F("from", "來源系統"), F("to", "目的系統"), F("dir", "方向", { o: opt("未確認", "單向送出", "單向接收", "雙向", "人工轉登") }), F("fmt", "格式", { o: opt("未確認", "HL7 v2", "FHIR R4", "DICOM", "CSV 或 Excel", "資料庫檢視", "其他 API", "紙本或傳真") }),
      F("what", "交換的內容", { area: 1, w: 2 }), F("freq", "頻率", { ph: "例：即時、每日 02:00" }), F("owner", "負責單位", { ph: "填單位，不填人名" }),
      F("risk", "脆弱度", { o: opt("未評估", "低", "中", "高") }), F("doc", "規格文件", { o: opt("未確認", "有，而且是最新版", "有，但過期", "沒有") }), F("why", "為什麼脆弱", { area: 1, w: 2 }),
      F("exit", "換廠商時能不能匯出", { o: opt("未確認", "可以，開放格式", "可以，專用格式", "不行") }), F("next", "下一步")],
    sampleText: "加入虛構範例",
    sample: [{ from: "檢驗系統（範例）", to: "病歷系統", dir: "單向送出", fmt: "HL7 v2", what: "檢驗報告與異常註記", freq: "即時", owner: "資訊室", risk: "高", doc: "有，但過期", why: "欄位改過三次，文件只到第一版；斷線時沒有通知。", exit: "未確認", next: "請廠商提供現行欄位表" }] },
  evidence: { name: "管考佐證", add: "新增一項佐證", head: "item", sum: ["scope", "st"], due: "due", open: { st: ["未開始", "收集中", "待覆核"] },
    d: "把平常就會產生的紀錄存下來，年底不用重找。指標與截止日以核定計畫書和承辦通知為準。",
    fields: [F("item", "佐證名稱", { w: 2 }), F("scope", "計畫範疇", { o: opt("未分類", "優化醫療工作條件", "規劃多元人才培訓", "導入智慧科技醫療", "社會責任醫療永續") }), F("st", "狀態", { o: opt("未開始", "收集中", "待覆核", "已完成") }),
      F("due", "期限", { type: "date" }), F("owner", "提供單位"), F("form", "文件形式", { ph: "例：會議紀錄、測試報告" }), F("deid", "去識別檢查", { o: opt("未檢查", "已檢查，沒有個資", "含個資，不可使用") }),
      F("where", "存放位置", { ph: "填資料夾代稱，不貼完整路徑", w: 2 }), F("note", "備註", { area: 1, w: 2 })],
    seedText: "帶入建議清單",
    seed: [
      { item: "交班或轉診流程改善前後的時間紀錄", scope: "優化醫療工作條件", form: "計時紀錄、問卷摘要" }, { item: "提醒分級的討論與決議", scope: "優化醫療工作條件", form: "會議紀錄" },
      { item: "本體論、FHIR 與 AI 查證的訓練紀錄", scope: "規劃多元人才培訓", form: "講義、時數與完訓名單統計" }, { item: "練習專案的實作紀錄", scope: "規劃多元人才培訓", form: "測試報告" },
      { item: "系統架構圖與介面清單", scope: "導入智慧科技醫療", form: "圖與清冊" }, { item: "資安、資料、AI 三種治理的會議紀錄", scope: "導入智慧科技醫療", form: "會議紀錄" }, { item: "檢核規則的測試報告（正反兩組樣本）", scope: "導入智慧科技醫療", form: "測試報告" },
      { item: "轉診與長照轉銜電子化的件數統計", scope: "社會責任醫療永續", form: "彙總統計" }] },
  terms: { name: "詞彙對照", add: "新增一個詞", head: "zh", sum: ["type", "st"], open: { st: ["未對齊", "部分對齊", "有疑問"] }, check: "terms",
    fields: [F("zh", "院內用詞"), F("sys", "用在哪個系統", { ph: "例：檢驗系統" }), F("type", "實體類型", { o: opt(["", "還沒決定"], "病變", "疾病傾向", "症狀", "徵象", ["檢驗值", "檢驗或量測值"], "診斷紀錄", "文件", "過程", "人、機構或設備", "角色") }), F("st", "對齊狀態", { o: opt("未對齊", "部分對齊", "已對齊", "有疑問") }),
      F("def", "這個詞在院內的意思", { area: 1, w: 2 }), F("not", "不等於", { w: 2, ph: "例：診斷紀錄不等於疾病本身" }),
      F("loinc", "LOINC", { ph: "例：2823-3" }), F("snomed", "SNOMED CT", { ph: "例：433146000" }), F("icd", "ICD-10-CM", { ph: "例：N18.5" }), F("ucum", "UCUM 單位", { ph: "例：mmol/L" }),
      F("owner", "由誰確認（填職稱）", { ph: "例：檢驗組長" }), F("due", "希望確認的日期", { type: "date" }), F("note", "備註", { area: 1, w: 2 })], due: "due",
    sampleText: "加入教學範例",
    sample: [
      { zh: "血壓（範例）", sys: "急診檢傷、床邊監視器、透析機", type: "檢驗值", st: "有疑問", def: "某一次量到的血壓紀錄，要寫明量法、部位與時間", not: "病人此刻的血壓；也不等於另一台機器量到的同一個數字", loinc: "85354-9", ucum: "mm[Hg]", note: "教學示範。85354-9 是收縮壓與舒張壓一組；三個系統的量法與部位不同，先問清楚再對齊。" },
      { zh: "血清鉀（範例）", sys: "檢驗系統", type: "檢驗值", st: "部分對齊", def: "一次抽血量到的鉀濃度紀錄", not: "病人體內此刻的鉀濃度", loinc: "2823-3", ucum: "mmol/L", note: "教學示範。溶血檢體要另外註記。" },
      { zh: "腎絲球過濾率估算值（範例）", sys: "檢驗系統", type: "檢驗值", st: "有疑問", def: "由肌酸酐推算的數值", not: "直接量到的過濾率", loinc: "62238-1", ucum: "mL/min/{1.73_m2}", note: "教學示範。62238-1 是 2021 年以前的 CKD-EPI 公式，2021 版是 98979-8；先問檢驗科用哪個公式。" },
      { zh: "慢性腎臟病第五期（範例）", sys: "病歷系統診斷欄", type: "診斷紀錄", st: "未對齊", def: "醫師寫下的判斷", not: "腎臟的病變，也不是疾病本身", snomed: "433146000", icd: "N18.5", note: "教學示範。單次檢驗值不能判定分期；長期透析病人該用哪個診斷碼，由疾病分類人員確認。" },
      { zh: "其他（範例）", sys: "多個系統", type: "", st: "未對齊", def: "選單裡找不到適合項目時選的", not: "一種疾病", note: "先統計最常被寫進備註的內容，再決定要不要拆項。" }] }
};
const ENTITY = [ // 詞彙頁的實體類型說明
  ["病變", "身體裡實際存在的異常組織或構造，例如纖維化的腎臟組織", "SNOMED CT"], ["疾病傾向", "因為有病變，身體在某些條件下會出現病程的傾向", "SNOMED CT"], ["症狀", "病人自己感覺到、說出來的不舒服，例如頭暈", "SNOMED CT"], ["徵象", "檢查者能觀察到的表現，例如下肢水腫", "SNOMED CT"],
  ["檢驗或量測值", "一次檢驗或量測留下的數字紀錄，例如血鉀、血壓、心率", "LOINC＋UCUM"], ["診斷紀錄", "醫師寫下的判斷，可以修正或撤回", "ICD-10-CM、SNOMED CT"], ["文件", "轉診單、同意書、交班單等", "LOINC 文件類別"], ["過程", "有開始和結束的事，例如一次透析", "SNOMED CT"],
  ["人、機構或設備", "可以單獨存在的東西，例如病人本人、透析室、透析機", "通常不用臨床代碼"], ["角色", "由制度給的身分，有起迄時間，例如病人、主治醫師、代理人", "通常不用臨床代碼"]
];

/* ============================== 審查表單 ============================== */
const I = (id, t, hint, legal) => ({ id, t, hint, legal });
const forms = {
  r1: { t: "廠商資安與資料退場", d: "簽約、續約前逐項核對證據。沒有證據就是未確認。",
    fields: [F("name", "系統或專案名稱", { w: 2 }), F("vendor", "廠商"), F("date", "審查日期", { type: "date" }), F("pii", "會碰到病歷或個資嗎", { o: opt("未確認", "會", "不會") }), F("from", "合約起日", { type: "date" }), F("to", "合約迄日", { type: "date" })],
    groups: [
      { t: "法規與資安", items: [
        I("a1", "資料儲存地點在我國境內，或已有核准文件", "衛福部給護理機構的注意事項把備份、備援與暫存也算在內；醫院怎麼適用請法遵確認", 1), I("a2", "受託機構通過主管機關認可的資安標準驗證，證書還在效期內", "受託建置與雲端業者要求的項目不同，請核對衛福部公告；證書範圍要包含這個系統或服務", 1),
        I("a3", "廠商資格與資金來源限制已查核", "沒有現成名單可查；限制的範圍請核對衛福部公告，或向主管機關確認", 1), I("a4", "管理機制的執行紀錄至少保存 5 年", "這是管理紀錄。病歷至少保存 7 年，病歷的存取紀錄要跟著病歷一起保存", 1),
        I("a5", "合約寫明事故發生時要立刻通知院方，並配合調查", "通報期限從院方知悉或發現起算", 1), I("a6", "維運連線有名單、有紀錄，用完就關", "包含廠商的遠端連線"), I("a7", "測試環境不放真實病歷", "改用合成資料")] },
      { t: "資料退場", items: [
        I("b1", "合約寫明終止後幾天內歸還全部資料", "寫出天數"), I("b2", "歸還格式是開放格式，並附欄位說明", "例如 FHIR、JSON、CSV、DICOM"), I("b3", "實際試匯出過一次，院方打得開也對得上筆數", "附測試紀錄"),
        I("b4", "驗收後會刪除所有副本，並出具證明", "包含備份"), I("b5", "退場期間的支援與費用已寫明", "避免到期才談價")] }],
    tail: [F("missing", "缺少的文件與補件日期", { area: 1, w: 2 }), F("result", "審查結論（由權責主管填）", { o: opt("尚未決定", "通過", "補件後再審", "不通過") }), F("by", "做決定的人（填職稱）")] },
  r2: { t: "AI 試點准入", d: "一個用途填一份。先說清楚做什麼、不做什麼，再談成效。",
    fields: [F("name", "試點名稱", { w: 2 }), F("unit", "申請單位"), F("date", "申請日期", { type: "date" }), F("use", "用途與使用者", { area: 1, w: 2 }), F("notuse", "明確不做的事", { area: 1, w: 2, ph: "例：不提供診斷或劑量建議" }),
      F("mode", "執行方式", { o: opt("未決定", "只在背景產出，不給第一線使用", "產出草稿，由人簽核後才寫入") }), F("place", "模型在哪裡執行", { o: opt("未確認", "院內機房", "境內雲端", "境外或不清楚") })],
    groups: [
      { t: "資料與出處", items: [I("a1", "輸入資料的範圍經過核准，只取必要欄位", "附欄位清單", 1), I("a2", "供應者書面承諾不保留、不拿去訓練", "附條款", 1), I("a3", "每一句主張都能連回同一位病人的原始紀錄", "只檢查「有沒有引用」不夠，要核對是同一位病人"), I("a4", "會區分「沒有記錄」和「確認沒有」", "用合成案例測試")] },
      { t: "人與安全", items: [I("b1", "由有權限的人員審閱後才寫入正式病歷", "寫明職類", 1), I("b2", "測過會編造、引用錯人、漏掉重要資訊的情況", "附測試案例與結果"), I("b3", "異常時可以立刻停用，現場能退回原本作業", "附演練紀錄"), I("b4", "寫明哪些情況要立刻暫停", "由臨床負責人確認", 1), I("b5", "同時記錄省下的時間和漏掉的錯誤", "附紀錄方式")] },
      { t: "倫理與法規", items: [I("c1", "是品質改善或人體研究，已由權責單位界定", "附界定文件，不自行判斷", 1), I("c2", "是否屬於醫療器材軟體，已由權責單位判定", "可先填「醫療器材軟體初判」整理資料", 1), I("c3", "已確認是否要在國家 AI 註冊管理平台登錄", "深耕計畫受補助單位導入的 AI 應用適用，見 115-07-31 治理注意事項", 1)] }],
    tail: [F("benefit", "預期效益與量法", { area: 1, w: 2 }), F("stop", "立刻暫停的條件", { area: 1, w: 2 }), F("result", "審查結論（由 AI 治理小組填）", { o: opt("尚未決定", "可以在背景試跑", "可以小範圍使用", "退回補充") }), F("by", "做決定的人（填職稱）")] },
  r3: { t: "醫療器材軟體初判", d: "SaMD 指本身就是醫療器材的軟體。這張表只整理送判定需要的事實，不會判定是不是醫療器材。", mode: "facts",
    fields: [F("name", "軟體名稱與版本", { w: 2 }), F("date", "整理日期", { type: "date" }), F("maker", "開發單位"), F("claim", "廠商宣稱的用途（照原文抄）", { area: 1, w: 2 }), F("user", "誰使用、在什麼情境使用", { area: 1, w: 2 })],
    groups: [{ t: "用途事實", items: [
      I("a1", "輸出會用來診斷疾病或判斷病灶", "包含標示可疑位置"), I("a2", "輸出會用來篩檢，或預測個別病人的風險", "例如敗血症風險分數"), I("a3", "輸出會建議治療方式、用藥或劑量", "包含排序或推薦"),
      I("a4", "輸出會決定誰先看、誰先處理", "例如檢傷或影像排序"), I("a5", "會分析醫學影像、波形或生理訊號", "例如心電圖"), I("a6", "使用者沒有時間或資訊去查證輸出", "例如急救情境"), I("a7", "上線後模型會再更新或自動學習", "要一併說明變更怎麼管制")] }],
    tail: [F("cert", "已有的許可證字號或申請文件", { w: 2 }), F("result", "判定結果（由醫工與法遵填）", { o: opt("尚未判定", "屬於醫療器材", "不屬於醫療器材", "需要函詢食藥署") }), F("by", "判定單位或職稱"), F("basis", "判定依據與日期", { area: 1, w: 2 })],
    foot: "判定請看食藥署「醫用軟體分類分級參考指引」，修正版在 2026-12-29 發布，請用新版。個案有疑義，可以向食藥署申請分類分級查詢。" }
};

/* ============================== 查詢表 ============================== */
const R4 = "https://hl7.org/fhir/R4/", TWC = "https://twcore.mohw.gov.tw/ig/twcore/";
const Rz = (n, zh, use, req, tw, common, err, u, prof) => ({ n, zh, use, req, tw, common, err, u, src: R4 + n.toLowerCase() + ".html", src2: prof ? TWC + "StructureDefinition-" + prof + ".html" : "", checked: D });
const fhir = { cols: [["n", "資源"], ["use", "用途"], ["req", "R4 必填"], ["tw", "TW Core 1.0.0 必填"], ["common", "常用欄位"], ["err", "常見錯誤"], ["u", "單元"]], rows: [
  Rz("Patient", "病人", "病人的行政紀錄", "沒有單一必填欄位", "identifier、name（text 或 family）、gender、birthDate", "telecom、managingOrganization", "把病人這個人和病人紀錄當成同一件事；重複建檔後用姓名合併", "u08", "Patient-twcore"),
  Rz("Practitioner", "醫事人員", "人員基本資料", "沒有單一必填欄位", "沒有單一必填欄位", "identifier、name、qualification", "把「主治醫師」這個角色寫成人的固定屬性；角色要用 PractitionerRole", "u04", "Practitioner-twcore"),
  Rz("Organization", "機構或單位", "醫院、科別、檢驗中心", "identifier 或 name 至少一項", "沒有單一必填欄位", "type、partOf", "把機構和建築物混在一起；地點要用 Location", "u04", "Organization-twcore"),
  Rz("Encounter", "就醫", "一次門診、急診或住院", "status、class", "status、class", "subject、period、participant", "把就醫當成狀態而不是一段過程，漏填開始與結束時間", "u04", "Encounter-twcore"),
  Rz("Condition", "診斷或問題", "醫師記下的診斷、問題清單", "subject", "clinicalStatus、category、subject", "code、verificationStatus、recordedDate、onset[x]", "直接當成疾病本身；排除的診斷沒有用 verificationStatus 表示", "u05", "Condition-twcore"),
  Rz("Observation", "觀察或檢驗結果", "檢驗值、生命徵象、量表", "status、code", "檢驗：status、category、code、subject、effective[x]；沒有子項目時要有數值或缺值原因", "value[x]、method、bodySite、specimen、dataAbsentReason", "缺單位；只寫血壓，沒有寫量測方法、時間與部位", "u08", "Observation-laboratoryResult-twcore"),
  Rz("DiagnosticReport", "檢查報告", "把一組檢驗或影像結果集成報告", "status、code", "status、code、subject", "result、conclusion、performer", "只放結論文字，沒有連回原始結果", "u08", "DiagnosticReport-twcore"),
  Rz("Specimen", "檢體", "血液、尿液等檢體", "沒有單一必填欄位", "subject", "type、collection、condition", "溶血等檢體狀況寫在備註，程式讀不到", "u06", "Specimen-twcore"),
  Rz("MedicationRequest", "處方", "開立用藥的醫囑", "status、intent、medication[x]、subject", "status、intent、medication[x]、subject", "dosageInstruction、authoredOn、requester（非必填）、supportingInformation", "把開立當成已經給藥；給藥要用 MedicationAdministration", "u09", "MedicationRequest-twcore"),
  Rz("MedicationDispense", "調劑", "藥局實際交付的藥", "status、medication[x]", "status、medication[x]、subject", "authorizingPrescription、quantity、whenHandedOver", "沒有連回原處方", "u06", "MedicationDispense-twcore"),
  Rz("MedicationAdministration", "給藥", "病人實際用了藥", "status、medication[x]、subject、effective[x]", "", "dosage、request", "用處方時間代替實際給藥時間；沒看 status，把 not-done 算成已執行", "u06", ""),
  Rz("AllergyIntolerance", "過敏或不耐", "過敏紀錄", "patient", "code、patient", "clinicalStatus、verificationStatus、reaction", "欄位空白就當成沒有過敏", "u03", "AllergyIntolerance-twcore"),
  Rz("ServiceRequest", "申請或轉診", "轉診、檢驗、會診的申請", "status、intent、subject", "status、intent、code、subject", "reasonCode、supportingInfo、authoredOn、requester", "欄位名稱和處方不同：這裡是 supportingInfo，處方是 supportingInformation", "u08", "ServiceRequest-twcore"),
  Rz("Procedure", "處置", "已經做的處置，例如一次透析", "status、subject", "status、code、subject", "performed[x]、reasonReference", "把計畫要做的處置寫成已完成；沒看 status，把 not-done 算成已執行", "u06", "Procedure-twcore"),
  Rz("Composition", "結構化文件", "出院病摘、轉診病摘的骨架", "status、type、date、author、title", "status、type、date、author、title", "section、attester、subject", "把整份文件塞進一段文字，沒有分段引用原始資料", "u06", "Composition-twcore"),
  Rz("DocumentReference", "文件索引", "PDF、掃描檔、草稿的索引", "status、content", "status、subject、content", "docStatus、type、author、authenticator、context", "把 status 當成文件是否定稿，其實要看 docStatus；佐證放在 relatesTo，其實要放 context.related", "u14", "DocumentReference-twcore"),
  Rz("Provenance", "來源與簽署", "誰在何時產生或簽署資料", "target、recorded、agent", "target、recorded、agent", "signature、entity、activity", "只記最後修改者，看不出誰簽核", "u12", "Provenance-twcore"),
  Rz("AuditEvent", "稽核紀錄", "誰在何時查了或改了什麼", "type、recorded、agent、source", "", "entity、outcome、purposeOfEvent", "只記成功的操作，沒有記下被拒絕的操作", "u12", ""),
  Rz("Consent", "同意", "資料使用或處置的同意", "status、scope、category", "", "patient、dateTime、provision", "把條文、簽署動作和產生的義務當成同一件事", "u06", ""),
  Rz("CarePlan", "照護計畫", "一段期間要做的照護", "status、intent、subject", "status、intent、category、subject", "goal、activity、period", "把計畫內容當成已經執行", "u06", "CarePlan-twcore"),
  Rz("ImagingStudy", "影像檢查", "一次影像檢查的索引", "status、subject", "status、subject", "series、modality、started", "把影像當成病灶本身", "u05", "ImagingStudy-twcore"),
  Rz("Bundle", "資料包", "把多個資源包在一起傳送", "type", "文件型：identifier、type、timestamp、entry", "entry、signature", "包裡的引用指到包外不存在的資源", "u08", "Bundle-document-twcore")
] };
const S = (n, ver, st, use, src, note) => ({ n, ver, st, use, src, note, checked: D });
const ig = { cols: [["n", "實作指引"], ["ver", "版本"], ["st", "狀態"], ["use", "什麼時候用"], ["note", "提醒"], ["src", "來源"], ["checked", "查證日"]], rows: [
  S("TW Core IG（臺灣核心）", "1.0.0（2025-12-10）", "試行版", "跨院與院內交換的共同基礎，先符合這一份", TWC + "package-list.json", "以 FHIR R4.0.1 為基礎"),
  S("EMR-IG（電子病歷交換單張）", "0.2.0（2025-01-20）", "試行版", "交換門診病歷、出院病摘、檢驗報告等單張", "https://twcore.mohw.gov.tw/ig/emr/package-list.json", "衛福部發布；導入前確認是否有新版；套件目前相依 TW Core 0.3.2，不是 1.0.0"),
  S("TW EMPD IG（電子處方與調劑）", "0.2.3（2026-12-02）", "試行版", "處方箋開立、調劑與回饋", "https://nhicore.nhi.gov.tw/empd/package-list.json", "健保署發布，規格仍在變動；套件目前相依 TW Core 0.3.2，不是 1.0.0"),
  S("TWCI IG（重大傷病）", "1.0.2（2026-06-25）", "試行版", "健保重大傷病申請", "https://nhicore.nhi.gov.tw/ci/package-list.json", "健保署發布；套件目前相依 TW Core 0.3.2，不是 1.0.0"),
  S("TWPAS IG（健保事前審查）", "1.3.1（2026-11-25）", "試行版", "健保用藥等事前審查", "https://nhicore.nhi.gov.tw/pas/package-list.json", "健保署發布；套件目前相依 TW Core 0.3.2，不是 1.0.0"),
  S("TWNGS IG（次世代基因定序）", "1.0.0（2025-07-22）", "試行版", "基因定序檢測資料", "https://nhicore.nhi.gov.tw/ngs/package-list.json", "健保署發布；套件目前相依 TW Core 0.3.2，不是 1.0.0"),
  S("TW LTC IG（長期照顧）", "1.1.0（2026-09-29）", "試行版", "長照轉介、評估與醫療銜接", "https://ltc-ig.fhir.tw/", "發布單位標示為經濟部產業發展署；實際採用前先問主管機關與合作機構")
] };
const L = (kind, n, ver, st, note, src) => ({ kind, n, ver, st, note, src, checked: D });
const std = { filters: ["kind", "st"], cols: [["n", "名稱"], ["ver", "版本或日期"], ["st", "狀態"], ["note", "對工作的意思"], ["src", "來源"], ["checked", "查證日"]], rows: [
  L("交換標準", "HL7 FHIR R4", "4.0.1", "正式", "臺灣各實作指引目前都以這一版為基礎", R4 + "index.html"),
  L("交換標準", "TW Core IG", "1.0.0（2025-12-10）", "試行版", "驗收時寫明版本號，不寫「最新版」", TWC + "package-list.json"),
  L("交換標準", "TWCDI 臺灣核心互通資料元素", "109 個元素、20 類", "正式", "盤點院內最少要能交換哪些資料", TWC + "TWCDI.html"),
  L("本體與語意網", "BFO（ISO/IEC 21838-2）", "2021", "正式", "最上層的分類骨架，區分事物、過程與資訊", "https://webstore.iec.ch/en/publication/72703"),
  L("本體與語意網", "OWL 2", "2012-12-11", "正式", "寫類別與關係；沒寫的事不當成否定", "https://www.w3.org/TR/owl2-overview/"),
  L("本體與語意網", "RDF 1.1", "2014-02-25", "正式", "正式環境先用這一版", "https://www.w3.org/TR/rdf11-concepts/"),
  L("本體與語意網", "SPARQL 1.1", "2013-03-21", "正式", "查詢知識圖譜；正式環境先用這一版", "https://www.w3.org/TR/sparql11-query/"),
  L("本體與語意網", "SHACL", "2017-07-20", "正式", "檢查必填與格式。只要有警告也算不符合，要分級處理得由程式讀嚴重度", "https://www.w3.org/TR/shacl/"),
  L("本體與語意網", "RDF 1.2", "2026-11-16", "草案", "候選推薦草案，只在練習環境試", "https://www.w3.org/TR/rdf12-concepts/"),
  L("本體與語意網", "SPARQL 1.2", "2026-12-22", "草案", "工作草案，先追蹤", "https://www.w3.org/TR/sparql12-query/"),
  L("本體與語意網", "SHACL 1.2 Core", "2026-12-17", "草案", "工作草案，先追蹤", "https://www.w3.org/TR/shacl12-core/"),
  L("代碼系統", "LOINC", "2.83", "正式", "檢驗與觀察項目代碼；版本取自查詢當天的術語伺服器", "https://loinc.org/"),
  L("代碼系統", "SNOMED CT 國際版", "2026-07-01", "正式", "臨床用詞代碼；版本取自查詢當天的術語伺服器。臺灣 2024 年以衛福部名義加入，院內使用方式請洽衛福部", "https://www.snomed.org/"),
  L("代碼系統", "全國檢驗代碼與 LOINC 對照表", "2026-06-10 發表", "正式", "院內檢驗碼對 LOINC 時先查這份，再請檢驗科確認", "https://www.mohw.gov.tw/cp-2704-86905-1.html"),
  L("臺灣法規", "醫療機構電子病歷製作及管理辦法", "111-07-18 修正", "現行", "事故影響營運或當事人權益時，知悉起 72 小時內通報；管理紀錄至少保存 5 年，存取紀錄跟著病歷保存；雲端資料儲存地點在境內；跨院交換要病人同意；來不及簽章時用醫事機構憑證代替，本人事後補簽", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020121"),
  L("臺灣法規", "醫療法第 70 條", "115-09-23 修正（第 70 條未變）", "現行", "病歷至少保存 7 年，未成年人至少保存到成年後 7 年，人體試驗病歷永久保存", "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=L0020021&flno=70"),
  L("臺灣法規", "醫院個人資料檔案安全維護計畫實施辦法", "111-09-23 修正", "現行", "適用條文定義的醫院（總床數一百床以上的私立醫院等）；發現個資事故起 72 小時內書面通報", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020218"),
  L("臺灣法規", "資通安全管理法", "114-09-24 修正，114-12-01 施行", "現行", "公務機關（公立醫院先當成適用）與被納管的「特定非公務機關」都受規範；特定非公務機關未通報資安事件可處罰鍰", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=A0030297"),
  L("臺灣法規", "資通安全事件通報應變及演練辦法", "115-01-05 修正", "現行", "公務機關（第 6 條）與特定非公務機關（第 11 條）知悉資安事件後，都要在 1 小時內通報", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=A0030305"),
  L("臺灣法規", "個人資料保護法", "114-11-11 修正", "修正尚未施行", "病歷屬於第 6 條的特種個資；這次修正的施行日由行政院另定，目前仍看舊條文", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=I0050021"),
  L("臺灣法規", "人工智慧基本法", "115-01-14 公布", "現行", "共 20 條；政府須在施行後 2 年內檢討相關法規", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=H0160093"),
  L("臺灣法規", "電子病歷受託機構的驗證與資格公告", "未讀到公告原文", "需再確認", "受託建置與雲端業者的驗證要求不同，廠商資格另有限制；項目、期限與範圍請核對衛福部公告", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020121"),
  L("食藥署指引", "醫用軟體分類分級參考指引", "2026-12-29 發布", "現行", "判斷軟體是不是醫療器材時先看這份；舊版同時停止適用", "https://www.fda.gov.tw/TC/siteListContent.aspx?sid=11652&id=52326"),
  L("食藥署指引", "人工智慧醫療器材優良機器學習實務：發展與管理原則", "2026-06-08", "現行", "十項原則，屬參考性質", "https://www.fda.gov.tw/TC/siteListContent.aspx?sid=11652&id=50869"),
  L("食藥署指引", "人工智慧／機器學習醫療器材軟體查驗登記技術指引", "110 年修訂", "需再確認", "文號取自轉載，上簽前請核對食藥署原公告", "https://www.fda.gov.tw/TC/siteList.aspx?sid=11652"),
  L("食藥署指引", "預定變更控制計畫（PCCP）指引", "2024-09-25", "現行", "先核定要怎麼改模型；只有核定範圍內的變更，才免逐次申請變更登記", "https://www.fda.gov.tw/TC/siteListContent.aspx?sid=11652&id=47477"),
  L("臺灣法規", "醫療器材管理法", "110-05-01 施行", "現行", "醫療器材的定義包含軟體；發現嚴重不良事件時，醫事機構也有通報義務", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0030106"),
  L("臺灣法規", "人體研究法", "現行條文", "現行", "用病歷做研究要先經審查會通過；是不是品質改善，由審查會判斷", "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020176"),
  L("國外法規", "歐盟人工智慧法（EU AI Act）", "2026-07-24 刊登修正", "分階段適用", "沒有在歐盟提供或使用就不直接適用，可當採購參考；高風險系統從 2027-12-02 起分批適用", "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai"),
  L("計畫與政策", "深耕計畫資安、資料、AI 治理注意事項", "2026-07-31", "現行", "適用受補助單位：備援、弱點掃描、最小權限、勒索軟體演練，AI 應用要登錄", "https://htsprout.nhri.org.tw/dhplan_11507311438.html"),
  L("計畫與政策", "健康台灣深耕計畫", "114–118 年", "現行", "全國 5 年共 489 億元，不是單一醫院的金額；第二階段（116–118 年）核定名單在 2026-11-12 公告", "https://htsprout.nhri.org.tw/dhplan.html"),
  L("計畫與政策", "衛福部「333」架構", "2026-05-14 說明", "現行", "三個健康空間、三大國際標準（LOINC、SNOMED CT、RxNorm）、三個 AI 中心", "https://blog.mohw.gov.tw/2114/")
] };

/* ============================== 方案比較 ============================== */
const choose = {
  note: "範例是教材的合成數字，不是任何廠商報價，也不是任何醫院的評估結果。",
  crit: [
    { id: "c1", name: "三年總成本", unit: "萬元", dir: "down", lo: "250", hi: "2200", w: "22", gate: "" }, { id: "c2", name: "文書時間縮減", unit: "%", dir: "up", lo: "5", hi: "45", w: "20", gate: "" },
    { id: "c3", name: "FHIR 互通程度", unit: "分", dir: "up", lo: "15", hi: "100", w: "22", gate: "" }, { id: "c4", name: "安全檢核能力", unit: "分", dir: "up", lo: "20", hi: "100", w: "22", gate: "70" },
    { id: "c5", name: "資安與法遵", unit: "分", dir: "up", lo: "30", hi: "100", w: "14", gate: "70" }],
  alts: [
    { id: "h1", name: "點對點客製介面", v: { c1: "480", c2: "10", c3: "25", c4: "38", c5: "62" } }, { id: "h2", name: "雲端 AI 外掛", v: { c1: "320", c2: "38", c3: "40", c4: "28", c5: "42" } },
    { id: "h3", name: "FHIR 加語意閘道", v: { c1: "690", c2: "36", c3: "94", c4: "92", c5: "93" } }, { id: "h4", name: "院內自建大型模型", v: { c1: "1980", c2: "40", c3: "78", c4: "86", c5: "96" } }]
};

/* ============================== 事故時限 ============================== */
const clock = {
  who: "由資安與法遵窗口判定",
  rules: [
    { id: "h1", h: 1, t: "1 小時內通報：資安事件", to: "依主管機關或中央目的事業主管機關指定的方式通報",
      cond: ["本院是公務機關（公立醫院先當成適用），或被納管的「特定非公務機關」（關鍵基礎設施提供者以書面通知為準；公營事業或政府捐助的財團法人請窗口確認）", "發生的是資通安全事件"], after: "通報後還有損害控制或復原的期限：第一、二級事件 72 小時，重大事件 36 小時。",
      law: "資通安全事件通報應變及演練辦法第 6、8、11、13 條", src: "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=A0030305", checked: D },
    { id: "h72", h: 72, t: "72 小時內通報：電子病歷事故", to: "通報直轄市或縣（市）主管機關",
      cond: ["發生電子病歷安全事故", "影響醫療機構營運或當事人權益"], after: "從「知悉」起算。另外要依個資規定通知當事人。",
      law: "醫療機構電子病歷製作及管理辦法第 5 條", src: "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020121", checked: D },
    { id: "p72", h: 72, t: "72 小時內書面通報：個資事故", to: "書面通報直轄市或縣（市）主管機關，並副知中央主管機關",
      cond: ["總床數 100 床以上的私立醫院、醫療法人醫院或法人附設醫院；公立醫院準用，床數怎麼算請窗口確認", "發生個資事故；條文沒有「影響營運」這個條件"], after: "起算點是「發現」。如果比上面的知悉時間早，請以發現時間另算。也要通知當事人。",
      law: "醫院個人資料檔案安全維護計畫實施辦法第 4、14、19 條", src: "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020218", checked: D }],
  steps: ["記下知悉時間與知悉的人（填職稱）", "通知資安與法遵窗口，由他們判定適用哪幾條；病人可能受影響時，同時通知病安單位", "先控制損害：隔離、停用帳號或功能", "保留紀錄檔與畫面，不要先重灌或清除", "通報後記下時間與案號"]
};

/* ============================== 下載與安裝 ============================== */
const kit = {
  ready: true, file: "downloads/kit_v2.zip", size: "約 158 KB",
  t: "練習用程式專案", d: "把合成的 FHIR 資料轉成知識圖譜，再逐層檢查錯誤。全部是合成資料，只能在練習環境使用。",
  pending: "檔案正在修正與測試，完成後會在這裡提供下載。",
  steps: [
    { t: "準備一個隔離的資料夾", b: "不要放在正式主機，也不要放任何真實病歷。" },
    { t: "安裝 uv", b: "uv 是管理 Python 套件的工具。請依官方文件安裝，院內電腦先問資訊室能不能裝。", link: ["uv 官方安裝說明", "https://docs.astral.sh/uv/getting-started/installation/"] },
    { t: "解壓縮後，在專案資料夾執行測試", code: "uv run --with rdflib --with pyshacl --with networkx --with pytest pytest -v" },
    { t: "檢查一包有問題的資料，看它擋在哪條規則", code: "uv run cli.py check fhir_samples/bad_01_missing_drug_code.json --stage pre_submit" },
    { t: "換成合法的資料，比較結果", code: "uv run cli.py check fhir_samples/twcore_bundle_hemodialysis.json --stage pre_release" },
    { t: "保存測試結果", b: "第一次執行會連網下載套件。測試結果可以列入管考佐證。" }]
};

/* 授權聲明：英文照原文，不翻譯後取代。src、checked 同查詢表 */
const notices = [
  { n: "HL7 FHIR", t: "HL7, FHIR and the FHIR [FLAME DESIGN] are the registered trademarks of Health Level Seven International and their use does not constitute endorsement by HL7.", src: "https://hl7.org/fhir/R4/license.html", checked: D },
  { n: "LOINC", t: "This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.", src: "https://loinc.org/license/", checked: D },
  { n: "SNOMED CT", t: "本站只放少量示範碼，不提供對照表或代碼集下載。院內使用前，請依衛福部規定取得授權。", src: "https://www.snomed.org/snomed-ct/get-snomed", checked: D }
];

window.WORK_DATA = {
  notices, tabs, LV, route, lists, ENTITY, forms, refs: { fhir, ig, std }, choose, clock, kit,
  oldSite: { t: "計畫管理工作台（另一個站）", url: "https://rangching.github.io/htsp-it-notes/#work", d: "一般的 90 天檢核、每週節奏、KPI 定義卡與資本門試算在" }
};
window.WORK_TABS = tabs;
})();
