(function (App) {
  "use strict";

  // =========================================================================
  // [CORE 1: STATE, SAFE BINDERS, STORAGE, LOGO & UNDO SAFETY SHIELD]
  // =========================================================================
  App.STORAGE_KEY = "master_exam_seating_offline_v1";

  App.$ = function (id) { return document.getElementById(id); };

  App.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  App.deepClone = function (obj) { return JSON.parse(JSON.stringify(obj)); };

  // Built-in Offline B&W Print-Friendly Official Education Emblem (SVG Data URI)
  App.BUILTIN_LOGO_SVG = "data:image/svg+xml;utf8," + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>" +
      "<circle cx='50' cy='50' r='46' fill='#ffffff' stroke='#000000' stroke-width='3.5'/>" +
      "<circle cx='50' cy='50' r='39' fill='none' stroke='#000000' stroke-width='1.5' stroke-dasharray='3,2'/>" +
      "<path d='M50 16 L54 27 L66 27 L56 34 L60 45 L50 38 L40 45 L44 34 L34 27 L46 27 Z' fill='#000000'/>" +
      "<path d='M22 65 Q36 55 50 63 Q64 55 78 65 L78 76 Q64 67 50 75 Q36 67 22 76 Z' fill='none' stroke='#000000' stroke-width='3'/>" +
      "<line x1='50' y1='63' x2='50' y2='75' stroke='#000000' stroke-width='2.5'/>" +
      "<path d='M36 52 Q50 44 64 52' fill='none' stroke='#000000' stroke-width='2'/>" +
      "<text x='50' y='87' text-anchor='middle' font-family='Arial,sans-serif' font-size='8.5' font-weight='bold' fill='#000000'>VIDYA</text>" +
    "</svg>"
  );

  // Undo Safety Stack (protects against accidental file upload / overwrite)
  App.undoStack = [];
  App.pushUndoSnapshot = function (label) {
    try {
      App.undoStack.push({ label: label || "पिछला डेटा", state: App.deepClone(App.state) });
      if (App.undoStack.length > 5) App.undoStack.shift();
      App.updateUndoButton();
    } catch (e) {}
  };

  App.updateUndoButton = function () {
    var btn = App.$("btnTopUndo");
    if (!btn) return;
    if (App.undoStack.length > 0) {
      var last = App.undoStack[App.undoStack.length - 1];
      btn.style.display = "inline-flex";
      btn.title = "वापस लाएँ: " + last.label;
    } else {
      btn.style.display = "none";
    }
  };

  App.undoLastAction = function () {
    if (!App.undoStack.length) {
      App.showToast("वापस लाने के लिए कोई पिछला बदलाव उपलब्ध नहीं है।");
      return;
    }
    var snap = App.undoStack.pop();
    App.state = App.mergeState(snap.state);
    App.saveState(false);
    App.updateUndoButton();
    if (App.renderAll) App.renderAll();
    App.showToast("↩️ पिछली स्थिति (" + snap.label + ") सफलतापूर्वक वापस आ गई!");
  };

  var toastTimer = null;
  App.showToast = function (msg) {
    var box = App.$("toastBox");
    if (!box) return;
    box.textContent = msg;
    box.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.style.display = "none"; }, 3200);
  };

  // Safe event binder — prevents any single error from breaking other tabs/buttons
  App.on = function (id, evt, handler) {
    var el = App.$(id);
    if (!el) return false;
    el.addEventListener(evt, function (e) {
      try {
        handler.call(this, e);
      } catch (err) {
        console.error("Handler error on #" + id + ":", err);
        App.showToast("त्रुटि: " + (err && err.message ? err.message : "कृपया पुनः प्रयास करें"));
      }
    });
    return true;
  };

  App.ALL_11_12_SUBJECTS = [
    "हिन्दी अनिवार्य", "अंग्रेजी अनिवार्य",
    "भौतिक विज्ञान", "रसायन विज्ञान", "जीव विज्ञान", "ऐच्छिक गणित",
    "कृषि जीवविज्ञान", "कृषि रसायन", "कृषि विज्ञान", "कम्प्यूटर विज्ञान",
    "इतिहास", "भूगोल", "राजनीति विज्ञान", "समाज शास्त्र", "अर्थशास्त्र",
    "अंग्रेजी साहित्य", "हिन्दी साहित्य", "संस्कृत साहित्य", "गृह विज्ञान", "चित्रकला", "लोकप्रशासन",
    "लेखाशास्त्र", "व्यावसायिक अध्ययन"
  ];

  App.STREAM_PRESETS = {
    SCIENCE: ["हिन्दी अनिवार्य", "अंग्रेजी अनिवार्य", "भौतिक विज्ञान", "रसायन विज्ञान", "जीव विज्ञान", "ऐच्छिक गणित", "कम्प्यूटर विज्ञान"],
    ARTS: ["हिन्दी अनिवार्य", "अंग्रेजी अनिवार्य", "इतिहास", "भूगोल", "राजनीति विज्ञान", "समाज शास्त्र", "अर्थशास्त्र", "अंग्रेजी साहित्य", "हिन्दी साहित्य", "संस्कृत साहित्य", "गृह विज्ञान", "चित्रकला", "लोकप्रशासन"],
    COMMERCE: ["हिन्दी अनिवार्य", "अंग्रेजी अनिवार्य", "लेखाशास्त्र", "व्यावसायिक अध्ययन", "अर्थशास्त्र", "कम्प्यूटर विज्ञान"],
    AGRI: ["हिन्दी अनिवार्य", "अंग्रेजी अनिवार्य", "कृषि जीवविज्ञान", "कृषि रसायन", "कृषि विज्ञान"],
    ALL: []
  };

  App.ALL_VOCATIONAL_TRADES = [
    "Automobile",
    "Health Care",
    "IT",
    "Beauty and Wellness",
    "Security",
    "Travel and Tourism",
    "Retail",
    "Electrical & Electronics",
    "Micro Irrigation",
    "Apparel Made-up & Home Furnishing"
  ];

  App.VOC_TRADE_KEYWORDS = [
    { trade: "Automobile", keys: ["automobile", "automotive", "automob", "auto mob", "automo"] },
    { trade: "Health Care", keys: ["health care", "healthcare", "health c", "healt"] },
    { trade: "IT", keys: ["information technology", "it/ites", "ites", "it & ites", "it /", "vocational: it", "info tech"] },
    { trade: "Beauty and Wellness", keys: ["beauty", "wellness", "beaut"] },
    { trade: "Security", keys: ["security", "securit"] },
    { trade: "Travel and Tourism", keys: ["travel", "tourism", "touris"] },
    { trade: "Retail", keys: ["retail", "retai"] },
    { trade: "Electrical & Electronics", keys: ["electrical", "electronics", "electron", "electri", "hardware"] },
    { trade: "Micro Irrigation", keys: ["micro irrigation", "irrigation", "irrigat"] },
    { trade: "Apparel Made-up & Home Furnishing", keys: ["apparel", "made-up", "made up", "home furnishing", "furnishing", "appare"] }
  ];

  App.getAllVocationalTrades = function () {
    var list = App.ALL_VOCATIONAL_TRADES.slice();
    var custom = (App.state && App.state.profile && Array.isArray(App.state.profile.customVocTrades))
      ? App.state.profile.customVocTrades : [];
    custom.forEach(function (tr) {
      var clean = String(tr || "").trim();
      if (clean && list.indexOf(clean) === -1) list.push(clean);
    });
    return list;
  };

  App.normalizeVocationalTrade = function (rawText) {
    var raw = String(rawText || "").replace(/[^a-zA-Z0-9&/\s\-]/g, " ").replace(/\s+/g, " ").trim();
    var t = raw.toLowerCase();
    // Collapse single stray watermark letter inserted inside known trade words
    var tCompact = t.replace(/\s+/g, "");
    for (var i = 0; i < App.VOC_TRADE_KEYWORDS.length; i++) {
      var item = App.VOC_TRADE_KEYWORDS[i];
      for (var k = 0; k < item.keys.length; k++) {
        var key = item.keys[k];
        if (t.indexOf(key) !== -1 || tCompact.indexOf(key.replace(/\s+/g, "")) !== -1) return item.trade;
      }
    }
    var custom = (App.state && App.state.profile && Array.isArray(App.state.profile.customVocTrades))
      ? App.state.profile.customVocTrades : [];
    for (var c = 0; c < custom.length; c++) {
      var ct = String(custom[c] || "").trim();
      if (ct && t.indexOf(ct.toLowerCase()) !== -1) return ct;
    }
    if (/\bit\b/.test(t)) return "IT";
    return "";
  };

  App.shortTradeTag = function (tradeName) {
    var t = String(tradeName || "").trim();
    if (!t) return "";
    var low = t.toLowerCase();
    if (low.indexOf("auto") !== -1) return "Auto";
    if (low.indexOf("elect") !== -1) return "Elec";
    if (low.indexOf("health") !== -1) return "Hlth";
    if (low === "it" || low.indexOf("information") !== -1) return "IT";
    if (low.indexOf("beauty") !== -1) return "Bty";
    if (low.indexOf("secur") !== -1) return "Sec";
    if (low.indexOf("travel") !== -1) return "Trvl";
    if (low.indexOf("retail") !== -1) return "Retl";
    if (low.indexOf("irrig") !== -1) return "Irri";
    if (low.indexOf("apparel") !== -1) return "Appr";
    return t.slice(0, 5);
  };

  App.detectVocationalFilter = function (subjectStr) {
    var raw = String(subjectStr || "").trim();
    if (!raw) return { isVoc: false, trades: [] };
    var low = raw.toLowerCase();
    var matchedTrades = [];
    App.VOC_TRADE_KEYWORDS.forEach(function (item) {
      if (item.keys.some(function (k) { return low.indexOf(k) !== -1; })) {
        if (matchedTrades.indexOf(item.trade) === -1) matchedTrades.push(item.trade);
      }
    });
    var custom = (App.state && App.state.profile && Array.isArray(App.state.profile.customVocTrades))
      ? App.state.profile.customVocTrades : [];
    custom.forEach(function (ct) {
      var clean = String(ct || "").trim();
      if (clean && low.indexOf(clean.toLowerCase()) !== -1 && matchedTrades.indexOf(clean) === -1) {
        matchedTrades.push(clean);
      }
    });
    if (/\bit\b/i.test(raw) && /vocational|nsqf|trade/i.test(raw) && matchedTrades.indexOf("IT") === -1) {
      matchedTrades.push("IT");
    }
    var isGenericVoc = /vocational|व्यावसायिक|nsqf/i.test(raw);
    if (matchedTrades.length > 0) {
      return { isVoc: true, mode: "SPECIFIC", trades: matchedTrades };
    }
    if (isGenericVoc) {
      var activeT = (App.state.profile && Array.isArray(App.state.profile.vocationalTrades) && App.state.profile.vocationalTrades.length)
        ? App.state.profile.vocationalTrades.slice()
        : App.getAllVocationalTrades();
      return { isVoc: true, mode: "ALL_ACTIVE", trades: activeT };
    }
    return { isVoc: false, trades: [] };
  };

  App.getShiftOfficers = function (shiftName) {
    var p = App.state.profile || {};
    var isSecond = String(shiftName || "").indexOf("द्वितीय") !== -1 || String(shiftName || "").indexOf("2") !== -1;
    var sup = (isSecond && p.superintendent2 && String(p.superintendent2).trim())
      ? String(p.superintendent2).trim()
      : String(p.superintendent || "").trim();
    var inc = (isSecond && p.incharge2 && String(p.incharge2).trim())
      ? String(p.incharge2).trim()
      : String(p.incharge || "").trim();
    return {
      principal: String(p.principal || "प्रधानाचार्य").trim(),
      superintendent: sup,
      incharge: inc
    };
  };

  App.getActiveLogoSrc = function () {
    var mode = (App.state.ui && App.state.ui.prLogoMode) || "BUILTIN";
    if (mode === "NONE") return "";
    if (mode === "CUSTOM") {
      return (App.state.profile && App.state.profile.logoDataUrl) ? App.state.profile.logoDataUrl : App.BUILTIN_LOGO_SVG;
    }
    return App.BUILTIN_LOGO_SVG;
  };

  // =========================================================================
  // [STAFF CADRE HIERARCHY (1 TO 9 OFFICIAL RAJASTHAN GOVT SCHOOL ORDER)]
  // =========================================================================
  App.getStaffCadreRank = function (postStr, tier) {
    var raw = String(postStr || "").trim();
    var low = raw.toLowerCase();
    if (tier === "CLASS4" || /class[\s\-]*iv|class[\s\-]*4|fourth|चतुर्थ|mts|peon/i.test(low)) return 9;
    if (/vice[\s\-]*principal|उप[\s\-]*प्रधानाचार्य|vp\b/i.test(low)) return 2;
    if (/principal|प्रधानाचार्य|head[\s\-]*master|प्रधानाध्यापक|\bhm\b/i.test(low)) return 1;
    if (/lecturer|व्याख्याता|प्राध्यापक|1st\s*gr|i\s*gr|grade[\s\-]*i\b|school\s*lect/i.test(low)) return 3;
    if (/senior\s*teacher|sr\.?\s*teacher|वरिष्ठ\s*अध्यापक|2nd\s*gr|ii\s*gr|grade[\s\-]*ii\b|वरिष्ठ\s*शारीरिक|sr\.?\s*pti|वरिष्ठ\s*कंप्यूटर|senior\s*computer|librarian\s*(ii|2)/i.test(low)) return 4;
    if (/level[\s\-]*2|l[\s\-]*2\b|लेवल[\s\-]*2|लेवल[\s\-]*द्वितीय/i.test(low)) return 5;
    if (/level[\s\-]*1|l[\s\-]*1\b|लेवल[\s\-]*1|लेवल[\s\-]*प्रथम|pti|शारीरिक\s*शिक्षक|physical|basic\s*computer|बेसिक\s*कंप्यूटर|computer\s*instructor|कंप्यूटर\s*अनुदेशक|librarian|पुस्तकालयाध्यक्ष/i.test(low)) return 6;
    if (/vocational|व्यावसायिक|\bvt\b|trainer|प्रशिक्षक/i.test(low)) return 7;
    if (/lab\s*ass|प्रयोगशाला|ldc|udc|कनिष्ठ\s*सहायक|वरिष्ठ\s*सहायक|assistant|aao|aso|clerk|मंत्रालयिक|ministerial|junior\s*assistant|senior\s*assistant/i.test(low)) return 8;
    if (/3rd\s*gr|iii\s*gr|grade[\s\-]*iii|अध्यापक|teacher|शिक्षक/i.test(low)) return 5.5;
    return 6.5;
  };

  App.sortStaffByCadre = function () {
    if (!Array.isArray(App.state.staff)) return;
    App.state.staff.forEach(function (st, idx) { st._origIdx = idx; });
    App.state.staff.sort(function (a, b) {
      var ra = App.getStaffCadreRank(a.post, a.tier);
      var rb = App.getStaffCadreRank(b.post, b.tier);
      if (ra !== rb) return ra - rb;
      return (a._origIdx || 0) - (b._origIdx || 0);
    });
    App.state.staff.forEach(function (st) { delete st._origIdx; });
  };

  // Fictional Universal Demo Data (Safe for sharing across Rajasthan schools!)
  App.DEFAULT_STATE = {
    profile: {
      schoolHi: "राजकीय उच्च माध्यमिक विद्यालय, आदर्श नगर",
      schoolEn: "GSSS ADARSH NAGAR",
      examType: "अर्द्धवार्षिक परीक्षा",
      exam: "अर्द्धवार्षिक परीक्षा 2026-27",
      session: "2026-27",
      block: "आदर्श ब्लॉक",
      district: "जयपुर",
      state: "राजस्थान",
      peeo: "GSSS ADARSH NAGAR",
      nic: "100001",
      udise: "08000000001",
      ddo: "",
      boardCode: "1100001",
      principal: "प्रधानाचार्य",
      superintendent: "श्री रमेश शर्मा",
      superintendent2: "",
      incharge: "श्री सुरेश वर्मा",
      incharge2: "",
      streamPreset: "SCIENCE",
      selectedSubjects: App.STREAM_PRESETS.SCIENCE.slice(),
      customSubjects: "",
      vocationalTrades: [],
      customVocTrades: [],
      logoDataUrl: ""
    },
    classes: [
      { cls: "6", sec: "A", boys: 25, girls: 27, bgtTotal: 52, start: 601, end: 652, nso: "", exactRolls: null },
      { cls: "7", sec: "A", boys: 28, girls: 24, bgtTotal: 52, start: 701, end: 752, nso: "", exactRolls: null },
      { cls: "8", sec: "A", boys: 25, girls: 25, bgtTotal: 50, start: 801, end: 850, nso: "", exactRolls: null },
      { cls: "9", sec: "A", boys: 45, girls: 60, bgtTotal: 105, start: 901, end: 1005, nso: "", exactRolls: null },
      { cls: "10", sec: "A", boys: 34, girls: 41, bgtTotal: 75, start: 1011, end: 1087, nso: "1053, 1085", exactRolls: null },
      { cls: "11", sec: "A", boys: 27, girls: 38, bgtTotal: 65, start: 1101, end: 1165, nso: "", exactRolls: null },
      { cls: "12", sec: "A", boys: 18, girls: 34, bgtTotal: 52, start: 1201, end: 1252, nso: "", exactRolls: null }
    ],
    roster: [],
    vocational: [],
    timetable: [
      { date: "2026-11-25", shift: "प्रथम पारी", time: "प्रातः 10:00 से 12:30", cls: "7", subject: "अंग्रेजी" },
      { date: "2026-11-25", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "9", subject: "अंग्रेजी" },
      { date: "2026-11-25", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "11", subject: "अंग्रेजी अनिवार्य" },
      { date: "2026-11-25", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "6", subject: "हिन्दी" },
      { date: "2026-11-25", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "8", subject: "अंग्रेजी" },
      { date: "2026-11-25", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "10", subject: "अंग्रेजी" },
      { date: "2026-11-25", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "12", subject: "अंग्रेजी अनिवार्य" },
      { date: "2026-11-26", shift: "प्रथम पारी", time: "प्रातः 10:00 से 12:30", cls: "7", subject: "हिन्दी" },
      { date: "2026-11-26", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "9", subject: "हिन्दी" },
      { date: "2026-11-26", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "11", subject: "हिन्दी अनिवार्य" },
      { date: "2026-11-26", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "6", subject: "अंग्रेजी" },
      { date: "2026-11-26", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "8", subject: "हिन्दी" },
      { date: "2026-11-26", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "10", subject: "हिन्दी" },
      { date: "2026-11-26", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "12", subject: "हिन्दी अनिवार्य" },
      { date: "2026-11-30", shift: "प्रथम पारी", time: "प्रातः 10:00 से 12:30", cls: "7", subject: "संस्कृत/उर्दू" },
      { date: "2026-11-30", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "9", subject: "संस्कृत/उर्दू" },
      { date: "2026-11-30", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "6", subject: "विज्ञान" },
      { date: "2026-11-30", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "8", subject: "संस्कृत/उर्दू" },
      { date: "2026-11-30", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "10", subject: "संस्कृत/उर्दू" },
      { date: "2026-12-05", shift: "प्रथम पारी", time: "प्रातः 10:00 से 12:30", cls: "7", subject: "गणित" },
      { date: "2026-12-05", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "9", subject: "सूचना प्रौद्योगिकी" },
      { date: "2026-12-05", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "10", subject: "शारीरिक शिक्षा" },
      { date: "2026-12-05", shift: "प्रथम पारी", time: "प्रातः 09:30 से 12:45", cls: "11", subject: "भौतिक विज्ञान" },
      { date: "2026-12-05", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "6", subject: "संस्कृत/उर्दू" },
      { date: "2026-12-05", shift: "द्वितीय पारी", time: "दोप. 01:15 से 03:45", cls: "8", subject: "सा. विज्ञान" },
      { date: "2026-12-05", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "9", subject: "शारीरिक शिक्षा" },
      { date: "2026-12-05", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "10", subject: "सूचना प्रौद्योगिकी" },
      { date: "2026-12-05", shift: "द्वितीय पारी", time: "अपराह्न 01:15 से 04:30", cls: "12", subject: "भौतिक विज्ञान" }
    ],
    rooms: [
      { name: "Room No. 01", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 02", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "11,9", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 03", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 04", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,10", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 05", wing: "Hall", rows: 9, cols: 8, maxSeats: 69, mode: "AUTO", pair: "9,11,7", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 06", wing: "Hall", rows: 11, cols: 5, maxSeats: 55, mode: "AUTO", pair: "7,9", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 07", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO" },
      { name: "Room No. 10", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "6,9", colClasses: [], invigCount: "AUTO" }
    ],
    staff: [
      { name: "श्री रमेश शर्मा", post: "प्रधानाचार्य (Principal)", subject: "अंग्रेजी", tier: "EXEMPT_SUPER", exemptShift: "BOTH", onLeave: false },
      { name: "श्री सुरेश वर्मा", post: "व्याख्याता (I Gr.)", subject: "रसायन विज्ञान", tier: "EXEMPT_INCHARGE", exemptShift: "BOTH", onLeave: false },
      { name: "सुश्री पूजा मीणा", post: "वरिष्ठ अध्यापक (II Gr.)", subject: "विज्ञान", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री महेश पाटीदार", post: "अध्यापक लेवल-2 (III Gr.)", subject: "गणित/विज्ञान", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्रीमती कविता जोशी", post: "अध्यापक लेवल-2 (III Gr.)", subject: "हिन्दी", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्रीमती सुनीता पटेल", post: "अध्यापक लेवल-2 (III Gr.)", subject: "सामाजिक विज्ञान", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री राजेन्द्र सिंह", post: "अध्यापक लेवल-2 (III Gr.)", subject: "संस्कृत", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री विक्रम सिंह", post: "अध्यापक लेवल-2 (III Gr.)", subject: "अंग्रेजी", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री दिनेश चौहान", post: "अध्यापक लेवल-1 (III Gr.)", subject: "सामान्य", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री प्रकाश कुमार", post: "अध्यापक लेवल-1 (III Gr.)", subject: "सामान्य", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "सुश्री अंजलि जैन", post: "प्रयोगशाला सहायक", subject: "विज्ञान", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false },
      { name: "श्री मोहन लाल", post: "चतुर्थ श्रेणी कर्मचारी", subject: "—", tier: "CLASS4", exemptShift: "BOTH", onLeave: false }
    ],
    ui: {
      activeTab: "instructions",
      ttGroup: "6-8",
      ttMode: "UPLOAD",
      nsoDummyFilterOn: "YES",
      nsoDummyMax: 200,
      defaultPattern: "VERTICAL_CONT",
      flipRooms: "YES",
      antiAdjacent: "YES",
      rmPresetMode: "STANDARD_MIN",
      rmCheckShift: "प्रथम पारी",
      rmDistMode: "BEST_FIT",
      rmVocMode: "NORMAL_TAG",
      rmAvoidOrphan: "YES",
      skippedRoomsByDate: {},
      rmSkipModeBySlot: {},
      roomConfigBySlot: {},
      rmRoomMapOpen: true,
      prRoomMapOpen: false,
      prOutPassMode: "ROOM",
      prAttachOutPass: "NO",
      prDate: "2026-12-05",
      prDateLabel: "",
      prShift: "प्रथम पारी",
      prPattern: "VERTICAL_CONT",
      prFormat: "ROOMS_COMBINED",
      prRoomPageBreak: "YES",
      prShowClassTag: "NO",
      prLogoMode: "BUILTIN",
      dutyInvigMode: "AUTO",
      dutyHallInvig: "2",
      dutyAvoidSubject: false,
      dutyRotateSeed: 0,
      attendancePresent: {},
      awClassSec: "ALL",
      awLayout: "MARKET_FOLD",
      awExamType: "AUTO",
      awMarksCols: "TWO",
      awSubject: "",
      awMaxMarks: "",
      awPassMarks: "",
      awShowFather: "YES"
    }
  };

  App.createBlankSchoolState = function () {
    var blank = App.deepClone(App.DEFAULT_STATE);
    blank.profile.schoolHi = "";
    blank.profile.schoolEn = "";
    blank.profile.block = "";
    blank.profile.district = "";
    blank.profile.peeo = "";
    blank.profile.nic = "";
    blank.profile.udise = "";
    blank.profile.ddo = "";
    blank.profile.boardCode = "";
    blank.profile.principal = "प्रधानाचार्य";
    blank.profile.superintendent = "";
    blank.profile.superintendent2 = "";
    blank.profile.incharge = "";
    blank.profile.incharge2 = "";
    blank.profile.logoDataUrl = "";
    blank.classes = ["6", "7", "8", "9", "10", "11", "12"].map(function (c) {
      return { cls: c, sec: "A", boys: 0, girls: 0, bgtTotal: 0, start: parseInt(c, 10) * 100 + 1, end: 0, nso: "", exactRolls: null };
    });
    blank.roster = [];
    blank.vocational = [];
    blank.profile.vocationalTrades = [];
    blank.profile.customVocTrades = [];
    blank.staff = [];
    blank.ui.attendancePresent = {};
    blank.ui.skippedRoomsByDate = {};
    blank.ui.rmSkipModeBySlot = {};
    blank.ui.roomConfigBySlot = {};
    blank.ui.prDateLabel = "";
    return blank;
  };

  App.safeStorageGet = function (k) {
    try { return window.localStorage ? window.localStorage.getItem(k) : null; } catch (e) { return null; }
  };
  App.safeStorageSet = function (k, v) {
    try { if (window.localStorage) window.localStorage.setItem(k, v); return true; } catch (e) { return false; }
  };
  App.safeStorageRemove = function (k) {
    try { if (window.localStorage) window.localStorage.removeItem(k); } catch (e) {}
  };

  App.mergeState = function (src) {
    var base = App.deepClone(App.DEFAULT_STATE);
    if (!src || typeof src !== "object") return base;
    var mergedClasses = Array.isArray(src.classes) && src.classes.length ? src.classes.map(function (c) {
      return Object.assign({ cls: "6", sec: "A", boys: 0, girls: 0, bgtTotal: null, start: 0, end: 0, nso: "", exactRolls: null }, c);
    }) : base.classes;
    var mergedRooms = Array.isArray(src.rooms) && src.rooms.length ? src.rooms.map(function (r) {
      return Object.assign({ name: "Room", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "", colClasses: [], invigCount: "AUTO" }, r);
    }) : base.rooms;
    var mergedStaff = Array.isArray(src.staff) ? src.staff.map(function (st) {
      var obj = Object.assign({ name: "", post: "", subject: "—", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false }, st);
      if (obj.tier === "CLASS4" && /peon|चपरासी/i.test(obj.post || "")) obj.post = "चतुर्थ श्रेणी कर्मचारी";
      return obj;
    }) : base.staff;

    var mergedProfile = Object.assign(base.profile, src.profile || {});
    if (!Array.isArray(mergedProfile.customVocTrades)) mergedProfile.customVocTrades = [];
    if (!Array.isArray(mergedProfile.vocationalTrades)) mergedProfile.vocationalTrades = [];

    var mergedUi = Object.assign(base.ui, src.ui || {});
    if (!mergedUi.skippedRoomsByDate || typeof mergedUi.skippedRoomsByDate !== "object") mergedUi.skippedRoomsByDate = {};
    if (!mergedUi.rmSkipModeBySlot || typeof mergedUi.rmSkipModeBySlot !== "object") mergedUi.rmSkipModeBySlot = {};
    if (!mergedUi.roomConfigBySlot || typeof mergedUi.roomConfigBySlot !== "object") mergedUi.roomConfigBySlot = {};
    if (!mergedUi.attendancePresent || typeof mergedUi.attendancePresent !== "object") mergedUi.attendancePresent = {};
    if (!mergedUi.rmCheckShift) mergedUi.rmCheckShift = "प्रथम पारी";
    if (!mergedUi.rmPresetMode) mergedUi.rmPresetMode = "CUSTOM";
    if (!mergedUi.prOutPassMode) mergedUi.prOutPassMode = "ROOM";
    if (!mergedUi.prAttachOutPass) mergedUi.prAttachOutPass = "NO";

    return {
      profile: mergedProfile,
      classes: mergedClasses,
      roster: Array.isArray(src.roster) ? src.roster : [],
      vocational: Array.isArray(src.vocational) ? src.vocational : [],
      timetable: Array.isArray(src.timetable) ? src.timetable : base.timetable,
      rooms: mergedRooms,
      staff: mergedStaff,
      ui: mergedUi
    };
  };

  App.loadState = function () {
    try {
      var saved = App.safeStorageGet(App.STORAGE_KEY);
      if (saved) return App.mergeState(JSON.parse(saved));
    } catch (e) {}
    return App.deepClone(App.DEFAULT_STATE);
  };

  App.state = App.loadState();

  App.saveState = function (notify) {
    var ok = App.safeStorageSet(App.STORAGE_KEY, JSON.stringify(App.state));
    var now = new Date();
    var ts = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    var badge = App.$("saveBadge");
    var dockSt = App.$("dockSaveStatus");
    if (badge) {
      badge.textContent = ok ? ("Saved " + ts) : "Session Only";
      badge.className = ok ? "status-pill" : "status-pill warn";
    }
    if (dockSt) {
      dockSt.textContent = ok
        ? ("✅ डेटा सेव है (" + ts + ") • सभी 7 टैब सक्रिय")
        : ("⚠️ ब्राउज़र स्टोरेज सीमित — Backup JSON सेव करें");
    }
    if (notify) App.showToast(ok ? "सारा डेटा सुरक्षित रूप से Save हो गया!" : "ब्राउज़र स्टोरेज लॉक है — Backup JSON उपयोग करें।");
  };

  App.downloadFile = function (content, filename, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  };

  // =========================================================================
  // [CORE 2: TIMETABLE STREAM FILTER & AUTO DATE-GROUPING]
  // =========================================================================
  App.getAllowed1112Subjects = function () {
    var pr = App.state.profile.streamPreset || "SCIENCE";
    if (pr === "ALL") return [];
    var list = Array.isArray(App.state.profile.selectedSubjects) ? App.state.profile.selectedSubjects.slice() : [];
    var extra = String(App.state.profile.customSubjects || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    extra.forEach(function (x) { if (list.indexOf(x) === -1) list.push(x); });
    return list;
  };

  App.filterSubjectByStream = function (clsStr, rawSubj) {
    var sub = String(rawSubj || "").trim();
    if (!sub) return "";
    var vf = App.detectVocationalFilter(sub);
    if (vf.isVoc) {
      var selTrades = (App.state.profile && Array.isArray(App.state.profile.vocationalTrades)) ? App.state.profile.vocationalTrades : [];
      var hasVocData = Array.isArray(App.state.vocational) && App.state.vocational.length > 0;
      if (!selTrades.length && !hasVocData) return sub;
      if (vf.mode === "ALL_ACTIVE") return sub;
      var okTrades = vf.trades.filter(function (tr) { return !selTrades.length || selTrades.indexOf(tr) !== -1; });
      return okTrades.length ? sub : null;
    }
    var cn = String(clsStr || "").trim();
    if (cn !== "11" && cn !== "12") return sub;
    var allowed = App.getAllowed1112Subjects();
    if (!allowed.length) return sub;
    var parts = sub.split("/").map(function (p) { return p.trim(); }).filter(Boolean);
    var matched = parts.filter(function (part) {
      return allowed.some(function (sel) { return part.indexOf(sel) !== -1 || sel.indexOf(part) !== -1; });
    });
    return matched.length ? matched.join(" / ") : null;
  };

  App.shiftOrder = function (sh) {
    var s = String(sh || "");
    if (s.indexOf("प्रथम") !== -1 || s.indexOf("1") !== -1) return 1;
    if (s.indexOf("द्वितीय") !== -1 || s.indexOf("2") !== -1) return 2;
    return 3;
  };

  App.getActiveTimetableRows = function () {
    var out = [];
    for (var i = 0; i < App.state.timetable.length; i++) {
      var row = App.state.timetable[i];
      var filteredSub = App.filterSubjectByStream(row.cls, row.subject);
      if (filteredSub === null) continue;
      out.push({ idx: i, date: row.date, shift: row.shift, time: row.time, cls: String(row.cls).trim(), subject: filteredSub });
    }
    return out;
  };

  App.sortTimetableData = function () {
    App.state.timetable.sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) ||
        (App.shiftOrder(a.shift) - App.shiftOrder(b.shift)) ||
        (parseInt(a.cls, 10) - parseInt(b.cls, 10));
    });
  };

  App.getUniqueExamDates = function () {
    var dates = [];
    App.getActiveTimetableRows().forEach(function (r) {
      if (r.date && dates.indexOf(r.date) === -1) dates.push(r.date);
    });
    dates.sort();
    return dates;
  };

  App.formatShortDate = function (isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? (m[3] + "." + m[2] + "." + m[1]) : String(isoDate || "—");
  };

  App.getShiftMeta = function (dateVal, shiftName) {
    var activeTT = App.getActiveTimetableRows().filter(function (t) { return t.date === dateVal && t.shift === shiftName; });
    var classes = [], timings = [], subjByCls = {}, timeByCls = {};
    activeTT.forEach(function (t) {
      if (classes.indexOf(t.cls) === -1) classes.push(t.cls);
      if (t.time && timings.indexOf(t.time) === -1) timings.push(t.time);
      if (t.time && !timeByCls[t.cls]) timeByCls[t.cls] = t.time;
      subjByCls[t.cls] = subjByCls[t.cls] ? (subjByCls[t.cls] + ", " + t.subject) : t.subject;
    });
    classes.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    return { classes: classes, timing: timings.join(" / "), subjByCls: subjByCls, timeByCls: timeByCls };
  };

  App.getAutoDateGroups = function () {
    var dates = App.getUniqueExamDates();
    var map = {}, order = [];
    dates.forEach(function (d) {
      var m1 = App.getShiftMeta(d, "प्रथम पारी").classes.join(",");
      var m2 = App.getShiftMeta(d, "द्वितीय पारी").classes.join(",");
      var sig = "S1[" + m1 + "]|S2[" + m2 + "]";
      if (!map[sig]) {
        map[sig] = { sig: sig, dates: [], s1: m1, s2: m2 };
        order.push(sig);
      }
      map[sig].dates.push(d);
    });
    return order.map(function (sig) {
      var g = map[sig];
      g.label = g.dates.map(App.formatShortDate).join(", ");
      return g;
    });
  };

  // =========================================================================
  // [CORE 3: AUTO-GRID, STUDENT POOLS, ROOM SKIP, SMART DIST & VOC MODES]
  // =========================================================================
  App.suggestAutoGrid = function (capacity) {
    var cap = Math.max(1, parseInt(capacity, 10) || 35);
    var presets = {
      12: [4,3], 15: [5,3], 16: [4,4], 18: [6,3], 20: [5,4], 24: [6,4], 25: [5,5],
      28: [7,4], 30: [6,5], 32: [8,4], 35: [7,5], 36: [6,6], 40: [8,5], 42: [7,6],
      45: [9,5], 48: [8,6], 50: [10,5], 55: [11,5], 60: [10,6], 64: [8,8], 65: [9,8],
      67: [9,8], 69: [9,8], 70: [10,7], 72: [9,8], 75: [10,8], 80: [10,8], 84: [12,7],
      88: [11,8], 90: [10,9], 96: [12,8], 100: [10,10], 108: [12,9], 110: [11,10],
      112: [14,8], 120: [12,10], 130: [13,10], 140: [14,10], 150: [15,10]
    };
    if (presets[cap]) return { rows: presets[cap][0], cols: presets[cap][1] };
    var maxCols = cap > 72 ? 10 : 8;
    var best = { rows: Math.ceil(cap / 5), cols: 5, waste: 999 };
    for (var cols = 4; cols <= maxCols; cols++) {
      var rows = Math.ceil(cap / cols);
      if (rows < 3 || rows > 16) continue;
      var waste = (rows * cols) - cap;
      if (waste < best.waste || (waste === best.waste && Math.abs(rows - cols) < Math.abs(best.rows - best.cols))) {
        best = { rows: rows, cols: cols, waste: waste };
      }
    }
    return { rows: best.rows, cols: best.cols };
  };

  App.parseNsoSet = function (nsoText) {
    var set = {};
    String(nsoText || "").split(/[,;\s]+/).forEach(function (tok) {
      var t = tok.trim();
      if (t) set[t] = true;
    });
    return set;
  };

  App.getSlotKey = function (dateVal, shiftName) {
    return String(dateVal || "") + "||" + String(shiftName || "प्रथम पारी");
  };

  App.getSlotSkipMode = function (dateVal, shiftName) {
    var ui = App.state.ui || {};
    var map = ui.rmSkipModeBySlot || {};
    var key = App.getSlotKey(dateVal, shiftName);
    if (map[key] === "MANUAL" || map[key] === "AUTO") return map[key];
    // Backward compatibility: if legacy date-level skips exist for this date, honor them
    var legacy = (ui.skippedRoomsByDate && ui.skippedRoomsByDate[String(dateVal || "")]) || [];
    if (Array.isArray(legacy) && legacy.length > 0) return "MANUAL";
    return "AUTO";
  };

  App.setSlotSkipMode = function (dateVal, shiftName, mode) {
    if (!App.state.ui.rmSkipModeBySlot || typeof App.state.ui.rmSkipModeBySlot !== "object") {
      App.state.ui.rmSkipModeBySlot = {};
    }
    App.state.ui.rmSkipModeBySlot[App.getSlotKey(dateVal, shiftName)] = (mode === "MANUAL") ? "MANUAL" : "AUTO";
  };

  App.isRoomSkippedForDate = function (dateVal, roomName, shiftName) {
    if (!dateVal || !roomName) return false;
    var ui = App.state.ui || {};
    var rName = String(roomName);
    if (shiftName) {
      var mode = App.getSlotSkipMode(dateVal, shiftName);
      if (mode === "AUTO") return false;
      var slotMap = ui.roomConfigBySlot || {};
      var slot = slotMap[App.getSlotKey(dateVal, shiftName)];
      if (slot && slot[rName] && typeof slot[rName].skip === "boolean") {
        return slot[rName].skip;
      }
    }
    var map = ui.skippedRoomsByDate || {};
    var arr = map[dateVal];
    return Array.isArray(arr) && arr.indexOf(rName) !== -1;
  };

  App.isRoomSkippedForSlot = function (dateVal, shiftName, roomName) {
    return App.isRoomSkippedForDate(dateVal, roomName, shiftName || "प्रथम पारी");
  };

  App.getRoomSlotConfig = function (dateVal, shiftName, rm) {
    var ui = App.state.ui || {};
    var slotMap = ui.roomConfigBySlot || {};
    var slot = slotMap[App.getSlotKey(dateVal, shiftName)];
    var rName = rm ? String(rm.name || "") : "";
    var ov = (slot && slot[rName]) ? slot[rName] : null;
    return {
      skip: App.isRoomSkippedForSlot(dateVal, shiftName, rName),
      mode: (ov && ov.mode) ? ov.mode : ((rm && rm.mode) || "AUTO"),
      pair: (ov && typeof ov.pair === "string") ? ov.pair : ((rm && rm.pair) || ""),
      colClasses: (ov && Array.isArray(ov.colClasses)) ? ov.colClasses.slice() : ((rm && Array.isArray(rm.colClasses)) ? rm.colClasses.slice() : [])
    };
  };

  App.setRoomSlotConfig = function (dateVal, shiftName, roomName, patch) {
    if (!dateVal || !roomName) return;
    if (!App.state.ui.roomConfigBySlot || typeof App.state.ui.roomConfigBySlot !== "object") {
      App.state.ui.roomConfigBySlot = {};
    }
    var sKey = App.getSlotKey(dateVal, shiftName);
    if (!App.state.ui.roomConfigBySlot[sKey]) App.state.ui.roomConfigBySlot[sKey] = {};
    var cur = App.state.ui.roomConfigBySlot[sKey][String(roomName)] || {};
    App.state.ui.roomConfigBySlot[sKey][String(roomName)] = Object.assign({}, cur, patch || {});
  };

  App.toggleRoomSkipForDate = function (dateVal, roomName, isSkipped, shiftName) {
    if (!dateVal || !roomName) return;
    if (shiftName) {
      App.setSlotSkipMode(dateVal, shiftName, "MANUAL");
      App.setRoomSlotConfig(dateVal, shiftName, roomName, { skip: Boolean(isSkipped) });
      return;
    }
    if (!App.state.ui.skippedRoomsByDate) App.state.ui.skippedRoomsByDate = {};
    var arr = Array.isArray(App.state.ui.skippedRoomsByDate[dateVal]) ? App.state.ui.skippedRoomsByDate[dateVal].slice() : [];
    var key = String(roomName);
    var pos = arr.indexOf(key);
    if (isSkipped && pos === -1) arr.push(key);
    if (!isSkipped && pos !== -1) arr.splice(pos, 1);
    App.state.ui.skippedRoomsByDate[dateVal] = arr;
  };

  App.resetSlotConfigToAuto = function (dateVal, shiftName) {
    if (!dateVal) return;
    var sKey = App.getSlotKey(dateVal, shiftName);
    App.setSlotSkipMode(dateVal, shiftName, "AUTO");
    if (App.state.ui.roomConfigBySlot && App.state.ui.roomConfigBySlot[sKey]) {
      var slotObj = App.state.ui.roomConfigBySlot[sKey];
      Object.keys(slotObj).forEach(function (rn) {
        if (slotObj[rn]) slotObj[rn].skip = false;
      });
    }
    if (App.state.ui.skippedRoomsByDate && App.state.ui.skippedRoomsByDate[dateVal]) {
      delete App.state.ui.skippedRoomsByDate[dateVal];
    }
  };

  App.copySlotConfigToGroup = function (dateVal, shiftName) {
    var groups = App.getAutoDateGroups();
    var targetGrp = null;
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].dates.indexOf(dateVal) !== -1) { targetGrp = groups[i]; break; }
    }
    if (!targetGrp || targetGrp.dates.length <= 1) return 0;
    var srcKey = App.getSlotKey(dateVal, shiftName);
    var srcMode = App.getSlotSkipMode(dateVal, shiftName);
    var srcCfg = (App.state.ui.roomConfigBySlot && App.state.ui.roomConfigBySlot[srcKey])
      ? App.deepClone(App.state.ui.roomConfigBySlot[srcKey]) : {};
    var copied = 0;
    targetGrp.dates.forEach(function (d) {
      if (d === dateVal) return;
      var dKey = App.getSlotKey(d, shiftName);
      App.setSlotSkipMode(d, shiftName, srcMode);
      if (!App.state.ui.roomConfigBySlot) App.state.ui.roomConfigBySlot = {};
      App.state.ui.roomConfigBySlot[dKey] = App.deepClone(srcCfg);
      copied++;
    });
    return copied;
  };

  App.applyRoomPresetMode = function (presetKey) {
    var ui = App.state.ui;
    ui.rmPresetMode = presetKey || "STANDARD_MIN";
    if (presetKey === "STANDARD_MIN") {
      ui.defaultPattern = "VERTICAL_CONT";
      ui.prPattern = "VERTICAL_CONT";
      ui.rmDistMode = "BEST_FIT";
      ui.flipRooms = "YES";
      ui.antiAdjacent = "YES";
      ui.rmAvoidOrphan = "YES";
    } else if (presetKey === "EQUAL_BALANCE") {
      ui.defaultPattern = "VERTICAL_CONT";
      ui.prPattern = "VERTICAL_CONT";
      ui.rmDistMode = "AUTO_BALANCE";
      ui.flipRooms = "YES";
      ui.antiAdjacent = "YES";
      ui.rmAvoidOrphan = "YES";
    } else if (presetKey === "SEQUENTIAL") {
      ui.defaultPattern = "VERTICAL_CONT";
      ui.prPattern = "VERTICAL_CONT";
      ui.rmDistMode = "SEQUENTIAL_FILL";
      ui.flipRooms = "YES";
      ui.antiAdjacent = "YES";
      ui.rmAvoidOrphan = "YES";
    }
  };

  App.buildActiveStudentPools = function () {
    var pools = {}, nsoByCls = {}, statsByCls = {};
    // Build flexible roster lookup for SR No., Name & Father Name (Attendance Sheet + Live Room Preview)
    var nameLookup = {};
    (App.state.roster || []).forEach(function (r) {
      if (!r.cls || !r.roll) return;
      var cClean = String(r.cls).replace(/[^\d]/g, "") || String(r.cls).trim();
      var rClean = String(r.roll).trim();
      var rNum = parseInt(rClean, 10);
      nameLookup[cClean + "|" + rClean] = r;
      if (!isNaN(rNum) && rNum > 0) nameLookup[cClean + "|#" + rNum] = r;
    });
    function findRosterRec(cn, rStr, rNum) {
      var cClean = String(cn || "").replace(/[^\d]/g, "") || String(cn || "").trim();
      return nameLookup[cClean + "|" + String(rStr || "").trim()] ||
             (rNum > 0 ? nameLookup[cClean + "|#" + rNum] : null) || null;
    }

    App.state.classes.forEach(function (c) {
      var cn = String(c.cls || "").trim();
      if (!cn) return;
      if (!pools[cn]) {
        pools[cn] = []; nsoByCls[cn] = [];
        statsByCls[cn] = { boys: 0, girls: 0, bgtTotal: 0, total: 0, active: 0, nsoCount: 0 };
      }
      var boys = Math.max(0, Number(c.boys) || 0);
      var girls = Math.max(0, Number(c.girls) || 0);
      var st = parseInt(c.start, 10) || 0;
      var en = parseInt(c.end, 10) || 0;
      var nsoSet = App.parseNsoSet(c.nso);
      var secActive = 0, secNso = 0;

      if (Array.isArray(c.exactRolls) && c.exactRolls.length > 0) {
        c.exactRolls.forEach(function (rStr) {
          var rNum = parseInt(rStr, 10) || 0;
          if (nsoSet[String(rStr)]) {
            nsoByCls[cn].push({ roll: String(rStr), numRoll: rNum });
            secNso++;
          } else {
            var rInfo = findRosterRec(cn, rStr, rNum);
            pools[cn].push({
              cls: cn, sec: c.sec || "A", roll: String(rStr), numRoll: rNum,
              srno: rInfo ? (rInfo.srno || "") : "",
              name: rInfo ? (rInfo.name || "") : "", father: rInfo ? (rInfo.father || "") : ""
            });
            secActive++;
          }
        });
        Object.keys(nsoSet).forEach(function (nr) {
          if (!nsoByCls[cn].some(function (x) { return x.roll === nr; })) {
            nsoByCls[cn].push({ roll: nr, numRoll: parseInt(nr, 10) || 0 });
            secNso++;
          }
        });
      } else {
        var countRange = (st > 0 && en >= st) ? (en - st + 1) : (boys + girls);
        for (var i = 0; i < countRange; i++) {
          var rNum = st > 0 ? (st + i) : (i + 1);
          var rStr = String(rNum);
          if (nsoSet[rStr]) {
            nsoByCls[cn].push({ roll: rStr, numRoll: rNum });
            secNso++;
          } else {
            var rInfo2 = findRosterRec(cn, rStr, rNum);
            pools[cn].push({
              cls: cn, sec: c.sec || "A", roll: rStr, numRoll: rNum,
              srno: rInfo2 ? (rInfo2.srno || "") : "",
              name: rInfo2 ? (rInfo2.name || "") : "", father: rInfo2 ? (rInfo2.father || "") : ""
            });
            secActive++;
          }
        }
      }

      statsByCls[cn].boys += boys;
      statsByCls[cn].girls += girls;
      if (c.bgtTotal) statsByCls[cn].bgtTotal += Number(c.bgtTotal) || 0;
      statsByCls[cn].total += (boys + girls) || secActive;
      statsByCls[cn].active += secActive;
      statsByCls[cn].nsoCount += secNso;
    });
    return { pools: pools, nsoByCls: nsoByCls, statsByCls: statsByCls };
  };

  App.syncVocationalWithRoster = function () {
    var voc = Array.isArray(App.state.vocational) ? App.state.vocational : [];
    var roster = Array.isArray(App.state.roster) ? App.state.roster : [];
    var bySrno = {}, byClsName = {};
    roster.forEach(function (r) {
      if (r.srno) bySrno[String(r.srno).trim()] = r;
      var nk = String(r.cls || "") + "|" + String(r.name || "").toLowerCase().replace(/\s+/g, " ").trim();
      if (r.name) byClsName[nk] = r;
    });

    var linked = 0;
    voc.forEach(function (v) {
      var match = (v.srno && bySrno[String(v.srno).trim()]) ||
                  byClsName[String(v.cls || "") + "|" + String(v.name || "").toLowerCase().replace(/\s+/g, " ").trim()];
      if (match) {
        v.roll = String(match.roll || "");
        v.gender = match.gender || v.gender || "";
        v.father = match.father || v.father || "";
        v.nso = Boolean(match.nso);
        if (v.roll) linked++;
      }
    });
    return { total: voc.length, linked: linked, unlinked: Math.max(0, voc.length - linked) };
  };

  App.getVocationalClassPool = function (clsStr, tradesList) {
    var voc = Array.isArray(App.state.vocational) ? App.state.vocational : [];
    if (!voc.length) return null;
    App.syncVocationalWithRoster();
    var allowedSet = {};
    (tradesList || []).forEach(function (t) { allowedSet[t] = true; });
    var hasFilter = (tradesList && tradesList.length > 0);

    var filtered = voc.filter(function (v) {
      if (String(v.cls) !== String(clsStr)) return false;
      if (v.nso) return false;
      if (hasFilter && !allowedSet[v.trade]) return false;
      return true;
    });
    if (!filtered.length) return null;

    var byTrade = {}, tradeOrder = [], allSorted = [], boys = 0, girls = 0, unlinkedRolls = 0;
    filtered.forEach(function (v) {
      var tr = v.trade || "Vocational";
      if (!byTrade[tr]) { byTrade[tr] = []; tradeOrder.push(tr); }
      var hasRoll = Boolean(v.roll && String(v.roll).trim() !== "");
      if (!hasRoll) unlinkedRolls++;
      var rollDisp = hasRoll ? String(v.roll).trim() : ("SR-" + String(v.srno || ""));
      var numR = parseInt(hasRoll ? v.roll : v.srno, 10) || 0;
      if (v.gender === "Female") girls++; else if (v.gender === "Male") boys++;
      var stObj = {
        cls: String(clsStr),
        sec: v.sec || "A",
        roll: rollDisp,
        numRoll: numR,
        srno: String(v.srno || ""),
        name: v.name || "",
        father: v.father || "",
        trade: tr
      };
      byTrade[tr].push(stObj);
      allSorted.push(stObj);
    });

    tradeOrder.forEach(function (tr) {
      byTrade[tr].sort(function (a, b) { return a.numRoll - b.numRoll; });
    });
    allSorted.sort(function (a, b) { return a.numRoll - b.numRoll; });

    return {
      byTrade: byTrade,
      tradeOrder: tradeOrder,
      allSorted: allSorted,
      total: filtered.length,
      boys: boys,
      girls: girls,
      unlinkedRolls: unlinkedRolls
    };
  };

  App.summarizeRoomAlloc = function (seatedList, nsoByCls) {
    var byKey = {}, order = [];
    seatedList.forEach(function (st) {
      var key = st.trade ? (st.cls + "::" + st.trade) : String(st.cls);
      if (!byKey[key]) { byKey[key] = { cls: String(st.cls), trade: st.trade || "", list: [] }; order.push(key); }
      byKey[key].list.push(st);
    });
    order.sort(function (a, b) {
      var A = byKey[a], B = byKey[b];
      return (parseInt(A.cls, 10) - parseInt(B.cls, 10)) || String(A.trade).localeCompare(String(B.trade));
    });
    return order.map(function (k) {
      var grp = byKey[k], arr = grp.list, cn = grp.cls;
      var sortedByRoll = arr.slice().sort(function (a, b) { return a.numRoll - b.numRoll; });
      var firstSt = sortedByRoll[0], lastSt = sortedByRoll[sortedByRoll.length - 1];
      var firstNum = firstSt.numRoll, lastNum = lastSt.numRoll;
      var skippedNso = grp.trade ? [] : (nsoByCls[cn] || []).filter(function (x) {
        return x.numRoll >= firstNum && x.numRoll <= lastNum;
      }).map(function (x) { return x.roll; });

      var rangeStr = firstSt.roll === lastSt.roll ? firstSt.roll : (firstSt.roll + "-" + lastSt.roll);
      var spanSize = (lastNum >= firstNum && firstNum > 0) ? (lastNum - firstNum + 1) : arr.length;
      var isNonContiguous = Boolean(grp.trade && spanSize > arr.length + 1);
      if (isNonContiguous) {
        rangeStr += " (चयनित " + arr.length + " — केवल " + grp.trade + ")";
      }

      return {
        cls: cn,
        trade: grp.trade,
        firstRoll: firstSt.roll,
        lastRoll: lastSt.roll,
        range: rangeStr,
        nonContiguous: isNonContiguous,
        count: arr.length,
        nso: skippedNso.join(", ")
      };
    });
  };

  App.allocateShiftSeating = function (dateVal, shiftName, pattern) {
    var meta = App.getShiftMeta(dateVal, shiftName);
    var rawActiveClasses = meta.classes;
    var built = App.buildActiveStudentPools();
    var pools = built.pools, nsoByCls = built.nsoByCls, statsByCls = built.statsByCls;
    var flipRooms = App.state.ui.flipRooms !== "NO";
    var antiAdjacent = App.state.ui.antiAdjacent !== "NO";
    var distMode = App.state.ui.rmDistMode || "BEST_FIT";
    var vocMode = App.state.ui.rmVocMode || "NORMAL_TAG";
    var avoidOrphan = App.state.ui.rmAvoidOrphan !== "NO";
    var slotSkipMode = App.getSlotSkipMode(dateVal, shiftName);
    var slotWarnings = [];

    // Trade-aware pool expansion for Vocational exams
    var activeClasses = [];
    var vocUnlinkedCount = 0;
    var vocTradeTotals = {};
    var hasVocInShift = false;
    var separateTradePools = {}; // tradeName -> [poolKeys]

    rawActiveClasses.forEach(function (cn) {
      var vf = App.detectVocationalFilter(meta.subjByCls[cn]);
      if (vf.isVoc) {
        var vInfo = App.getVocationalClassPool(cn, vf.trades);
        if (vInfo && vInfo.total > 0) {
          hasVocInShift = true;
          vocUnlinkedCount += vInfo.unlinkedRolls;
          vInfo.tradeOrder.forEach(function (tr) {
            vocTradeTotals[tr] = (vocTradeTotals[tr] || 0) + vInfo.byTrade[tr].length;
          });
          statsByCls[cn] = {
            boys: vInfo.boys, girls: vInfo.girls, bgtTotal: vInfo.total,
            total: vInfo.total, active: vInfo.total, nsoCount: 0
          };

          if (vocMode === "NORMAL_TAG") {
            pools[cn] = vInfo.allSorted.slice();
            activeClasses.push(cn);
          } else {
            vInfo.tradeOrder.forEach(function (tr) {
              var pKey = cn + "::" + tr;
              pools[pKey] = vInfo.byTrade[tr].slice();
              activeClasses.push(pKey);
              if (!separateTradePools[tr]) separateTradePools[tr] = [];
              separateTradePools[tr].push(pKey);
            });
          }
          return;
        }
      }
      activeClasses.push(cn);
    });

    var totalEligible = 0;
    activeClasses.forEach(function (c) { totalEligible += (pools[c] ? pools[c].length : 0); });

    function resolveActiveTokens(rawTok, activeList) {
      var t = String(rawTok || "").trim();
      if (!t) return [];
      if (activeList.indexOf(t) !== -1) return [t];
      var clean = t.replace(/^(cl|class)[\s.\-]*/i, "").replace(/(th|st|nd|rd)$/i, "").trim();
      if (activeList.indexOf(clean) !== -1) return [clean];
      return activeList.filter(function (k) { return k.indexOf(clean + "::") === 0; });
    }

    // Determine room capacities & shift-wise active/skipped status
    var activeCap = 0;
    var roomInfos = App.state.rooms.map(function (rm, idx) {
      var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
      var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
      var gridTotal = rows * cols;
      var maxSeats = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= gridTotal) ? parseInt(rm.maxSeats, 10) : gridTotal;
      var slotCfg = App.getRoomSlotConfig(dateVal, shiftName, rm);
      if (!slotCfg.skip) activeCap += maxSeats;
      return { idx: idx, rm: rm, rows: rows, cols: cols, maxSeats: maxSeats, skipped: slotCfg.skip, slotCfg: slotCfg };
    });

    var usableRooms = roomInfos.filter(function (ri) { return !ri.skipped; });
    var isSeparateTradeMode = (hasVocInShift && vocMode === "SEPARATE_ROOM" && Object.keys(separateTradePools).length > 1);

    // Build room fill order & per-room cap based on distMode
    var fillOrderIndices = usableRooms.map(function (ri) { return ri.idx; });
    var roomTargetCapMap = {};

    if (!isSeparateTradeMode && totalEligible > 0 && usableRooms.length > 0) {
      if (distMode === "BEST_FIT") {
        var remBest = totalEligible;
        var avail = usableRooms.slice();
        var chosen = [];
        while (remBest > 0 && avail.length > 0) {
          var finishers = avail.filter(function (x) { return x.maxSeats >= remBest; });
          if (finishers.length > 0) {
            finishers.sort(function (a, b) { return a.maxSeats - b.maxSeats; });
            chosen.push(finishers[0]);
            remBest = 0;
            break;
          }
          avail.sort(function (a, b) { return b.maxSeats - a.maxSeats; });
          chosen.push(avail[0]);
          remBest -= avail[0].maxSeats;
          avail.shift();
        }
        chosen.sort(function (a, b) { return a.idx - b.idx; });
        fillOrderIndices = chosen.map(function (x) { return x.idx; });
      } else if (distMode === "AUTO_BALANCE") {
        var neededRooms = [], capSum = 0;
        for (var u = 0; u < usableRooms.length; u++) {
          neededRooms.push(usableRooms[u]);
          capSum += usableRooms[u].maxSeats;
          if (capSum >= totalEligible) break;
        }
        fillOrderIndices = neededRooms.map(function (x) { return x.idx; });
        if (capSum > totalEligible && neededRooms.length > 1) {
          var remToDist = totalEligible, remCap = capSum;
          neededRooms.forEach(function (nr, pos) {
            var target = (pos === neededRooms.length - 1)
              ? remToDist
              : Math.min(nr.maxSeats, Math.round(remToDist * (nr.maxSeats / remCap)));
            target = Math.max(1, Math.min(nr.maxSeats, target));
            roomTargetCapMap[nr.idx] = target;
            remToDist -= target;
            remCap -= nr.maxSeats;
          });
        }
      }
    }

    function pickNextAvailable(preferList, startIdx, roomQuota, avoidKey) {
      if (!preferList || !preferList.length) return "";
      if (avoidKey) {
        for (var a1 = 0; a1 < preferList.length; a1++) {
          var cA1 = preferList[(startIdx + a1) % preferList.length];
          if (cA1 === avoidKey) continue;
          var hasL1 = pools[cA1] && pools[cA1].length > 0;
          var inQ1 = !roomQuota || roomQuota[cA1] == null || roomQuota[cA1] > 0;
          if (hasL1 && inQ1) return cA1;
        }
      }
      for (var i = 0; i < preferList.length; i++) {
        var cand = preferList[(startIdx + i) % preferList.length];
        var hasLeft = pools[cand] && pools[cand].length > 0;
        var withinQuota = !roomQuota || roomQuota[cand] == null || roomQuota[cand] > 0;
        if (hasLeft && withinQuota) return cand;
      }
      if (avoidKey) {
        for (var a2 = 0; a2 < preferList.length; a2++) {
          var cA2 = preferList[(startIdx + a2) % preferList.length];
          if (cA2 === avoidKey) continue;
          if (pools[cA2] && pools[cA2].length > 0) return cA2;
        }
      }
      for (var j = 0; j < preferList.length; j++) {
        var cand2 = preferList[(startIdx + j) % preferList.length];
        if (pools[cand2] && pools[cand2].length > 0) return cand2;
      }
      return "";
    }

    // Prepare output array aligned to App.state.rooms indices
    var roomsOut = roomInfos.map(function (ri) {
      var emptyMat = [];
      for (var r0 = 0; r0 < ri.rows; r0++) {
        var rowA = [];
        for (var c0 = 0; c0 < ri.cols; c0++) rowA.push(null);
        emptyMat.push(rowA);
      }
      return {
        room: ri.rm, rows: ri.rows, cols: ri.cols, maxSeats: ri.maxSeats,
        skipped: ri.skipped, autoUnused: !ri.skipped,
        matrix: emptyMat, colLabels: [], count: 0,
        summaryRows: [], seatedList: [], singleClassWarn: false,
        conflicts: 0, conflictCells: {}, effectiveMode: ri.slotCfg.mode || "AUTO", ignoredManual: []
      };
    });

    var totalSeated = 0;
    var totalConflicts = 0;
    var sepTradeOrder = Object.keys(separateTradePools);
    var sepTradeCursor = 0;

    for (var fi = 0; fi < fillOrderIndices.length; fi++) {
      var rIdx = fillOrderIndices[fi];
      var ri = roomInfos[rIdx];
      var rm = ri.rm, rows = ri.rows, cols = ri.cols;
      var slotCfg = ri.slotCfg;
      var maxSeats = roomTargetCapMap[rIdx] != null ? roomTargetCapMap[rIdx] : ri.maxSeats;

      var matrix = [];
      for (var rr = 0; rr < rows; rr++) {
        var rArr = [];
        for (var cc = 0; cc < cols; cc++) rArr.push(null);
        matrix.push(rArr);
      }

      // Filter candidate classes for this room (supports SEPARATE_ROOM trade isolation)
      var candidatePoolKeys = activeClasses.slice();
      if (isSeparateTradeMode) {
        while (sepTradeCursor < sepTradeOrder.length) {
          var trKey = sepTradeOrder[sepTradeCursor];
          var trPools = separateTradePools[trKey] || [];
          var hasAnyInTrade = trPools.some(function (pk) { return pools[pk] && pools[pk].length > 0; });
          if (hasAnyInTrade) {
            candidatePoolKeys = trPools.slice();
            break;
          }
          sepTradeCursor++;
        }
        if (sepTradeCursor >= sepTradeOrder.length) {
          candidatePoolKeys = activeClasses.filter(function (pk) { return pk.indexOf("::") === -1 && pools[pk] && pools[pk].length > 0; });
        }
      }

      var totalRemainingNow = 0;
      candidatePoolKeys.forEach(function (c) { totalRemainingNow += (pools[c] ? pools[c].length : 0); });
      if (totalRemainingNow === 0) continue;

      var liveClasses = candidatePoolKeys.filter(function (c) { return pools[c] && pools[c].length > 0; });
      liveClasses.sort(function (a, b) { return (pools[b].length - pools[a].length); });

      // STRICT ACTIVE-CLASS FILTER FOR MANUAL_PAIR & MANUAL_COLS (Prevents 901/1101 ghost rolls!)
      var ignoredRoomList = [], ignoredSeen = {};
      function noteIgnored(label) {
        var k = String(label || "").trim();
        if (!k || ignoredSeen[k]) return;
        ignoredSeen[k] = true;
        ignoredRoomList.push(k);
      }

      var effectiveMode = slotCfg.mode || "AUTO";
      var roomClassList = [];
      var resolvedCols = [];

      if (effectiveMode === "MANUAL_PAIR") {
        var rawPairs = String(slotCfg.pair || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        rawPairs.forEach(function (tok) {
          var hits = resolveActiveTokens(tok, candidatePoolKeys);
          if (hits.length) hits.forEach(function (h) { if (roomClassList.indexOf(h) === -1) roomClassList.push(h); });
          else noteIgnored(tok);
        });
        if (!roomClassList.length) {
          effectiveMode = "AUTO";
          roomClassList = liveClasses.length ? liveClasses.slice() : candidatePoolKeys.slice();
        }
      } else if (effectiveMode === "MANUAL_COLS") {
        var validColCount = 0, blankColCount = 0;
        for (var mc = 0; mc < cols; mc++) {
          var mVal = (slotCfg.colClasses && slotCfg.colClasses[mc]) ? String(slotCfg.colClasses[mc]).trim() : "";
          if (!mVal || mVal === "EMPTY") {
            resolvedCols.push("EMPTY");
            if (mVal === "EMPTY") blankColCount++;
          } else {
            var cHits = resolveActiveTokens(mVal, candidatePoolKeys);
            if (cHits.length) {
              var liveHit = cHits.find(function (k) { return pools[k] && pools[k].length > 0; }) || cHits[0];
              resolvedCols.push(liveHit);
              validColCount++;
            } else {
              noteIgnored(mVal);
              resolvedCols.push("INVALID");
            }
          }
        }
        if (validColCount === 0 && blankColCount === 0) {
          effectiveMode = "AUTO";
        }
        roomClassList = liveClasses.length ? liveClasses.slice() : candidatePoolKeys.slice();
      } else {
        roomClassList = liveClasses.length ? liveClasses.slice() : candidatePoolKeys.slice();
      }

      if (ignoredRoomList.length) {
        slotWarnings.push(
          rm.name + ": कक्षा [" + ignoredRoomList.join(", ") + "] इस पारी (" + shiftName +
          ") के टाइम-टेबल में नहीं है — इसे छोड़कर सक्रिय कक्षाएँ AUTO से ली गईं।"
        );
      }

      if (flipRooms && fi % 2 === 1 && roomClassList.length >= 2 && effectiveMode !== "MANUAL_COLS") {
        roomClassList = roomClassList.slice(1).concat(roomClassList[0]);
      }

      // Proportional Partner Quota for Anti-Adjacent Balancing + Avoid Orphan 1-2 Students
      var roomQuota = null;
      var hasMoreRoomsAfter = (fi < fillOrderIndices.length - 1);
      if (antiAdjacent && effectiveMode === "AUTO" && liveClasses.length >= 2 && totalRemainingNow > maxSeats && hasMoreRoomsAfter) {
        roomQuota = {};
        var seatsTarget = Math.min(maxSeats, totalRemainingNow);
        liveClasses.forEach(function (c) {
          var exactShare = Math.round(seatsTarget * (pools[c].length / totalRemainingNow));
          var q = Math.max(Math.min(pools[c].length, rows), exactShare);
          if (avoidOrphan && pools[c].length > q && (pools[c].length - q) <= 2 && q > 3) {
            q = Math.max(1, q - (3 - (pools[c].length - q)));
          }
          roomQuota[c] = q;
        });
      } else if (avoidOrphan && effectiveMode === "AUTO" && liveClasses.length >= 2 && totalRemainingNow > maxSeats && hasMoreRoomsAfter) {
        roomQuota = {};
        liveClasses.forEach(function (c) {
          var q2 = Math.min(pools[c].length, maxSeats);
          if (pools[c].length > q2 && (pools[c].length - q2) <= 2 && q2 > 3) {
            q2 = q2 - (3 - (pools[c].length - q2));
          }
          roomQuota[c] = q2;
        });
      }

      var seatedInRoom = [], colLabels = [], seatsPlaced = 0;

      if (pattern === "CHECKERBOARD") {
        var cbIdx = 0;
        for (var c1 = 0; c1 < cols; c1++) {
          colLabels.push("Mix");
          for (var r1 = 0; r1 < rows; r1++) {
            if (seatsPlaced >= maxSeats) break;
            var leftCell1 = (c1 > 0) ? matrix[r1][c1 - 1] : null;
            var avoid1 = (antiAdjacent && leftCell1) ? (leftCell1.trade ? (leftCell1.cls + "::" + leftCell1.trade) : leftCell1.cls) : "";
            var clsPick = pickNextAvailable(roomClassList, cbIdx, roomQuota, avoid1) || pickNextAvailable(candidatePoolKeys, cbIdx, null, avoid1);
            cbIdx++;
            if (clsPick && pools[clsPick] && pools[clsPick].length) {
              var st1 = pools[clsPick].shift();
              if (roomQuota && roomQuota[clsPick] > 0) roomQuota[clsPick]--;
              matrix[r1][c1] = st1; seatedInRoom.push(st1); seatsPlaced++;
            }
          }
        }
      } else if (pattern === "SEQUENTIAL") {
        for (var c2 = 0; c2 < cols; c2++) {
          colLabels.push("Seq");
          for (var r2 = 0; r2 < rows; r2++) {
            if (seatsPlaced >= maxSeats) break;
            var seqCls = pickNextAvailable(roomClassList, 0, null, "") || pickNextAvailable(candidatePoolKeys, 0, null, "");
            if (seqCls && pools[seqCls] && pools[seqCls].length) {
              var st2 = pools[seqCls].shift();
              matrix[r2][c2] = st2; seatedInRoom.push(st2); seatsPlaced++;
            }
          }
        }
      } else {
        var pairForRoom = (effectiveMode === "AUTO" && roomClassList.length >= 2) ? roomClassList.slice(0, 2) : roomClassList;
        var prevColKey = "";
        for (var col = 0; col < cols; col++) {
          var chosenColCls = "";
          var isExplicitBlank = false;
          var avoidCol = antiAdjacent ? prevColKey : "";

          if (effectiveMode === "MANUAL_COLS") {
            var rCode = resolvedCols[col] || "EMPTY";
            if (rCode === "EMPTY") {
              isExplicitBlank = true;
            } else if (rCode === "INVALID") {
              chosenColCls = pickNextAvailable(roomClassList, col, roomQuota, avoidCol) ||
                             pickNextAvailable(candidatePoolKeys, col, null, avoidCol);
            } else {
              chosenColCls = rCode;
            }
          } else {
            chosenColCls = pickNextAvailable(pairForRoom, col, roomQuota, avoidCol) ||
                           pickNextAvailable(roomClassList, col, roomQuota, avoidCol) ||
                           pickNextAvailable(candidatePoolKeys, col, null, avoidCol);
          }

          if (isExplicitBlank) {
            colLabels.push("Blank");
            prevColKey = "";
            continue;
          }

          prevColKey = chosenColCls;
          colLabels.push(chosenColCls ? (chosenColCls.indexOf("::") !== -1 ? ("Cl-" + chosenColCls.split("::")[0] + " " + App.shortTradeTag(chosenColCls.split("::")[1])) : ("Cl-" + chosenColCls)) : "—");

          for (var row = 0; row < rows; row++) {
            if (seatsPlaced >= maxSeats) break;
            var seatCls = chosenColCls;
            var leftSeat = (col > 0) ? matrix[row][col - 1] : null;
            var avoidSeat = (antiAdjacent && leftSeat) ? (leftSeat.trade ? (leftSeat.cls + "::" + leftSeat.trade) : leftSeat.cls) : "";
            if (pattern === "VERTICAL_CONT" && (!seatCls || !pools[seatCls] || pools[seatCls].length === 0)) {
              seatCls = pickNextAvailable(roomClassList, col + 1, roomQuota, avoidSeat) ||
                        pickNextAvailable(candidatePoolKeys, 0, null, avoidSeat);
            }
            if (seatCls && pools[seatCls] && pools[seatCls].length > 0) {
              var student = pools[seatCls].shift();
              if (roomQuota && roomQuota[seatCls] > 0) roomQuota[seatCls]--;
              matrix[row][col] = student; seatedInRoom.push(student); seatsPlaced++;
            }
          }
        }
      }

      // Compute Horizontal Adjacency Conflicts for Live Room Preview & Audit Bar
      var roomConflicts = 0;
      var conflictCells = {};
      for (var cr = 0; cr < rows; cr++) {
        for (var cc2 = 0; cc2 < cols - 1; cc2++) {
          var aCell = matrix[cr][cc2];
          var bCell = matrix[cr][cc2 + 1];
          if (aCell && bCell) {
            var sameCls = String(aCell.cls) === String(bCell.cls);
            var sameTrade = String(aCell.trade || "") === String(bCell.trade || "");
            if (sameCls && sameTrade) {
              roomConflicts++;
              conflictCells[cr + "," + cc2] = true;
              conflictCells[cr + "," + (cc2 + 1)] = true;
            }
          }
        }
      }
      totalConflicts += roomConflicts;
      totalSeated += seatedInRoom.length;
      var sumRows = App.summarizeRoomAlloc(seatedInRoom, nsoByCls);
      roomsOut[rIdx] = {
        room: rm, rows: rows, cols: cols, maxSeats: ri.maxSeats,
        skipped: false, autoUnused: seatedInRoom.length === 0,
        matrix: matrix, colLabels: colLabels, count: seatedInRoom.length,
        summaryRows: sumRows, seatedList: seatedInRoom,
        singleClassWarn: (sumRows.length === 1 && seatedInRoom.length > rows),
        conflicts: roomConflicts, conflictCells: conflictCells,
        effectiveMode: effectiveMode, ignoredManual: ignoredRoomList
      };
    }

    var remaining = 0;
    activeClasses.forEach(function (c) { remaining += (pools[c] ? pools[c].length : 0); });
    var usedRoomsCount = roomsOut.filter(function (x) { return x.count > 0; }).length;

    return {
      date: dateVal, shiftName: shiftName, timing: meta.timing, timeByCls: meta.timeByCls,
      slotKey: App.getSlotKey(dateVal, shiftName), slotSkipMode: slotSkipMode, slotWarnings: slotWarnings,
      activeClasses: rawActiveClasses, poolKeys: activeClasses, subjByCls: meta.subjByCls, statsByCls: statsByCls,
      vocUnlinkedCount: vocUnlinkedCount, vocTradeTotals: vocTradeTotals, hasVocInShift: hasVocInShift,
      activeCap: activeCap, usedRoomsCount: usedRoomsCount, totalConflicts: totalConflicts,
      totalEligible: totalEligible, totalSeated: totalSeated, remaining: remaining, roomsOut: roomsOut
    };
  };

  // =========================================================================
  // [CORE 4: 3-TIER INVIGILATION DUTY ENGINE (SHIFT-AWARE, 1/2 INVIG, LEAVE)]
  // =========================================================================
  App.isExemptInShift = function (staffObj, shiftName) {
    var scope = staffObj.exemptShift || "BOTH";
    if (scope === "BOTH") return true;
    var isFirst = String(shiftName || "").indexOf("प्रथम") !== -1 || String(shiftName || "").indexOf("1") !== -1;
    if (scope === "S1") return isFirst;
    if (scope === "S2") return !isFirst;
    return true;
  };

  App.generateDutyRoster = function (alloc) {
    var staff = Array.isArray(App.state.staff) ? App.state.staff : [];
    var invigMode = App.state.ui.dutyInvigMode || (parseInt(App.state.ui.dutyHallInvig, 10) === 1 ? "ONE" : "AUTO");
    var avoidSubj = Boolean(App.state.ui.dutyAvoidSubject);
    var seed = Math.max(0, parseInt(App.state.ui.dutyRotateSeed, 10) || 0);

    var onLeaveList = [];
    var tier1Exempt = [];
    var dedicatedRelievers = [];
    var tier2Pool = [];
    var tier3Class4 = [];

    staff.forEach(function (s) {
      if (s.onLeave) { onLeaveList.push(s); return; }
      if (s.tier === "CLASS4") { tier3Class4.push(s); return; }
      if (s.tier === "EXEMPT_RELIEVER") {
        if (App.isExemptInShift(s, alloc.shiftName)) dedicatedRelievers.push(s);
        else tier2Pool.push(s);
        return;
      }
      if (s.tier && s.tier.indexOf("EXEMPT") === 0) {
        if (App.isExemptInShift(s, alloc.shiftName)) tier1Exempt.push(s);
        else tier2Pool.push(s);
        return;
      }
      tier2Pool.push(s);
    });

    // Rotate invigilators by seed + shift offset
    var shiftOff = alloc.shiftName === "द्वितीय पारी" ? 2 : 0;
    var rotated = tier2Pool.slice();
    if (rotated.length > 1) {
      var shiftBy = (seed + shiftOff) % rotated.length;
      rotated = rotated.slice(shiftBy).concat(rotated.slice(0, shiftBy));
    }

    var activeRooms = alloc.roomsOut.filter(function (rd) { return rd.count > 0; });
    var roomNeeds = activeRooms.map(function (rd) {
      var override = rd.room && rd.room.invigCount ? String(rd.room.invigCount) : "AUTO";
      if (override === "1") return 1;
      if (override === "2") return 2;
      if (invigMode === "ONE") return 1;
      if (invigMode === "TWO") return 2;
      return (rd.maxSeats >= 50 || rd.count >= 40) ? 2 : 1;
    });

    var assignedByRoom = activeRooms.map(function () { return []; });
    var available = rotated.slice();

    function pickInvigilatorForRoom(rd) {
      if (!available.length) return null;
      if (!avoidSubj) return available.shift();
      // Optional soft preference: avoid teacher whose subject is being examined in this room
      var roomSubjs = rd.summaryRows.map(function (sr) {
        return String((alloc.subjByCls && alloc.subjByCls[sr.cls]) || "").toLowerCase();
      }).join(" ");
      for (var i = 0; i < available.length; i++) {
        var tSub = String(available[i].subject || "").toLowerCase().trim();
        var conflict = tSub && tSub !== "—" && tSub !== "सामान्य" && tSub !== "general" && roomSubjs.indexOf(tSub) !== -1;
        if (!conflict) return available.splice(i, 1)[0];
      }
      return available.shift();
    }

    // PASS 1: Guarantee at least 1 invigilator in every active room first (short-staff safety!)
    for (var i1 = 0; i1 < activeRooms.length; i1++) {
      var t1 = pickInvigilatorForRoom(activeRooms[i1]);
      assignedByRoom[i1].push(t1 || { name: "— (रिक्त / अतिरिक्त वीक्षक लगाएँ)", post: "", subject: "" });
    }

    // PASS 2: Assign 2nd invigilator to rooms needing 2
    for (var i2 = 0; i2 < activeRooms.length; i2++) {
      if (roomNeeds[i2] >= 2) {
        var t2 = pickInvigilatorForRoom(activeRooms[i2]);
        assignedByRoom[i2].push(t2 || { name: "— (द्वितीय वीक्षक रिक्त)", post: "", subject: "" });
      }
    }

    var roomAssignments = activeRooms.map(function (rd, idx) {
      return {
        roomName: rd.room.name,
        wing: rd.room.wing || "",
        students: rd.count,
        neededInvig: roomNeeds[idx],
        classesText: rd.summaryRows.map(function (sr) { return sr.cls + "th" + (sr.trade ? ("-" + sr.trade) : "") + " (" + sr.range + ")"; }).join(", "),
        invigilators: assignedByRoom[idx]
      };
    });

    var relievers = dedicatedRelievers.concat(available);
    return {
      alloc: alloc,
      tier1Exempt: tier1Exempt,
      roomAssignments: roomAssignments,
      relievers: relievers,
      tier3Class4: tier3Class4,
      onLeaveList: onLeaveList
    };
  };

})(window.ExamApp = window.ExamApp || {});
