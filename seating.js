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


  App.BUILTIN_LOGO_INLINE_SVG =
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' aria-label='Logo'>" +
      "<circle cx='50' cy='50' r='46' fill='#ffffff' stroke='#000000' stroke-width='3.5'/>" +
      "<circle cx='50' cy='50' r='39' fill='none' stroke='#000000' stroke-width='1.5' stroke-dasharray='3,2'/>" +
      "<path d='M50 16 L54 27 L66 27 L56 34 L60 45 L50 38 L40 45 L44 34 L34 27 L46 27 Z' fill='#000000'/>" +
      "<path d='M22 65 Q36 55 50 63 Q64 55 78 65 L78 76 Q64 67 50 75 Q36 67 22 76 Z' fill='none' stroke='#000000' stroke-width='3'/>" +
      "<line x1='50' y1='63' x2='50' y2='75' stroke='#000000' stroke-width='2.5'/>" +
      "<path d='M36 52 Q50 44 64 52' fill='none' stroke='#000000' stroke-width='2'/>" +
      "<text x='50' y='87' text-anchor='middle' font-family='Arial,sans-serif' font-size='8.5' font-weight='bold' fill='#000000'>VIDYA</text>" +
    "</svg>";

  App.getActiveLogoMarkup = function (small) {
    var mode = (App.state.ui && App.state.ui.prLogoMode) || "BUILTIN";
    if (mode === "NONE") return "";
    var cls = small ? "print-logo-sm" : "print-logo-img";
    if (mode === "CUSTOM" && App.state.profile && App.state.profile.logoDataUrl) {
      return "<img class='" + cls + "' src='" + App.state.profile.logoDataUrl + "' alt='Logo' />";
    }
    return "<span class='" + cls + " print-logo-svg-wrap'>" + App.BUILTIN_LOGO_INLINE_SVG + "</span>";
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
      { name: "Room No. 01", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO", flexLock: true },
      { name: "Room No. 02", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "11,9", colClasses: [], invigCount: "AUTO", flexLock: true },
      { name: "Room No. 03", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO", flexLock: true },
      { name: "Room No. 04", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,10", colClasses: [], invigCount: "AUTO", flexLock: true },
      { name: "Room No. 05", wing: "Hall", rows: 9, cols: 8, maxSeats: 65, mode: "AUTO", pair: "9,11,7", colClasses: [], invigCount: "AUTO", flexLock: false },
      { name: "Room No. 06", wing: "Hall", rows: 11, cols: 5, maxSeats: 55, mode: "AUTO", pair: "7,9", colClasses: [], invigCount: "AUTO", flexLock: false },
      { name: "Room No. 07", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO", flexLock: true },
      { name: "Room No. 10", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "6,9", colClasses: [], invigCount: "AUTO", flexLock: true }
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
      rmPresetMode: "AUTO_SMART",
      rmControlMode: "AUTO",
      annualSameTimeGroup: true,
      slotSwapsBySlot: {},
      prCompactGrid: "2x2",
      stPreset: "ST24",
      stShiftMode: "BOTH",
      stColorOn: "YES",
      stMarginTop: 0,
      stMarginLeft: 0,
      stCustomRows: 8,
      stCustomCols: 3,
      rmCheckShift: "प्रथम पारी",
      rmDistMode: "BEST_FIT",
      rmVocMode: "SEPARATE_ROOM",
      uiLang: "HI",
      rmSubTab: "ALLOCATION",
      rmAvoidOrphan: "YES",
      skippedRoomsByDate: {},
      rmSkipModeBySlot: {},
      roomConfigBySlot: {},
      slotAdvBySlot: {},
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
    blank.ui.slotAdvBySlot = {};
    blank.ui.slotSwapsBySlot = {};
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
      var isHall = (parseInt(r && r.maxSeats, 10) || 0) >= 50 || /hall/i.test((r && r.wing) || ""); return Object.assign({ name: "Room", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "", colClasses: [], invigCount: "AUTO", benchType: "SINGLE", floor: "GROUND", flexLock: !isHall }, r);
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
    if (!mergedUi.slotAdvBySlot || typeof mergedUi.slotAdvBySlot !== "object") mergedUi.slotAdvBySlot = {};
    if (!mergedUi.slotSwapsBySlot || typeof mergedUi.slotSwapsBySlot !== "object") mergedUi.slotSwapsBySlot = {};
    if (typeof mergedUi.annualSameTimeGroup !== "boolean") mergedUi.annualSameTimeGroup = true;
    if (!mergedUi.attendancePresent || typeof mergedUi.attendancePresent !== "object") mergedUi.attendancePresent = {};
    if (!mergedUi.rmCheckShift) mergedUi.rmCheckShift = "प्रथम पारी";
    if (!mergedUi.rmPresetMode || mergedUi.rmPresetMode === "STANDARD_MIN" || mergedUi.rmPresetMode === "TWO_TRACK_ZERO") {
      mergedUi.rmPresetMode = "AUTO_SMART";
    }
    if (!mergedUi.rmControlMode) mergedUi.rmControlMode = "AUTO";
    if (!mergedUi.rmVocMode) mergedUi.rmVocMode = "SEPARATE_ROOM";
    if (!mergedUi.uiLang) mergedUi.uiLang = "HI";
    if (!mergedUi.rmSubTab) mergedUi.rmSubTab = "ALLOCATION";
    if (mergedUi.rmControlMode === "AUTO") {
      mergedUi.defaultPattern = "VERTICAL_CONT";
      mergedUi.prPattern = "VERTICAL_CONT";
    }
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
      pairCounts: (ov && ov.pairCounts && typeof ov.pairCounts === "object") ? Object.assign({}, ov.pairCounts) : {},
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


  App.masterResetSeatingOverrides = function (resetRoomModes) {
    if (App.pushUndoSnapshot) App.pushUndoSnapshot("Master Reset से पूर्व");
    var ui = App.state.ui || {};
    ui.slotAdvBySlot = {};
    ui.roomConfigBySlot = {};
    ui.skippedRoomsByDate = {};
    ui.rmSkipModeBySlot = {};
    ui.slotSwapsBySlot = {};
    ui.rmControlMode = "AUTO";
    ui.rmPresetMode = "AUTO_SMART";
    ui.rmDistMode = "BEST_FIT";
    ui.rmVocMode = "SEPARATE_ROOM";
    ui.defaultPattern = "VERTICAL_CONT";
    ui.prPattern = "VERTICAL_CONT";
    ui.flipRooms = "YES";
    ui.antiAdjacent = "YES";
    ui.rmAvoidOrphan = "YES";
    if (resetRoomModes && Array.isArray(App.state.rooms)) {
      App.state.rooms.forEach(function (rm) {
        rm.mode = "AUTO";
      });
    }
    App.state.ui = ui;
  };


  App.masterResetPreFilledData = function () {
    if (App.pushUndoSnapshot) App.pushUndoSnapshot("Master Reset (Pre-filled Data) से पूर्व");
    var keptUi = App.deepClone(App.state.ui || {});
    var keptRooms = App.deepClone(App.state.rooms || []);
    var blank = App.createBlankSchoolState();
    blank.rooms = keptRooms.map(function (rm) {
      rm.mode = "AUTO";
      return rm;
    });
    // Preserve all user rules/preferences, clear only stale overrides & attendance
    blank.ui = Object.assign(blank.ui, {
      uiLang: keptUi.uiLang || "HI",
      rmControlMode: "AUTO",
      rmPresetMode: "AUTO_SMART",
      rmDistMode: "BEST_FIT",
      rmVocMode: "SEPARATE_ROOM",
      defaultPattern: "VERTICAL_CONT",
      prPattern: "VERTICAL_CONT",
      flipRooms: keptUi.flipRooms || "YES",
      antiAdjacent: keptUi.antiAdjacent || "YES",
      rmAvoidOrphan: keptUi.rmAvoidOrphan || "YES",
      annualSameTimeGroup: keptUi.annualSameTimeGroup !== false,
      prLogoMode: keptUi.prLogoMode || "BUILTIN",
      prShowClassTag: keptUi.prShowClassTag || "NO",
      prRoomPageBreak: keptUi.prRoomPageBreak || "YES"
    });
    blank.timetable = [];
    App.state = blank;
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
    if (App.state.ui.slotAdvBySlot && App.state.ui.slotAdvBySlot[sKey]) {
      delete App.state.ui.slotAdvBySlot[sKey];
    }
    if (App.state.ui.slotSwapsBySlot && App.state.ui.slotSwapsBySlot[sKey]) {
      delete App.state.ui.slotSwapsBySlot[sKey];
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
      if (App.state.ui.slotAdvBySlot && App.state.ui.slotAdvBySlot[srcKey]) {
        App.state.ui.slotAdvBySlot[dKey] = App.deepClone(App.state.ui.slotAdvBySlot[srcKey]);
      }
      copied++;
    });
    return copied;
  };

  App.getSlotAdvConfig = function (dateVal, shiftName) {
    var map = (App.state.ui && App.state.ui.slotAdvBySlot) || {};
    var cfg = map[App.getSlotKey(dateVal, shiftName)];
    return (cfg && typeof cfg === "object") ? cfg : {};
  };

  App.setSlotAdvConfig = function (dateVal, shiftName, patch) {
    if (!dateVal) return;
    if (!App.state.ui.slotAdvBySlot || typeof App.state.ui.slotAdvBySlot !== "object") {
      App.state.ui.slotAdvBySlot = {};
    }
    var k = App.getSlotKey(dateVal, shiftName);
    if (!patch) { delete App.state.ui.slotAdvBySlot[k]; return; }
    App.state.ui.slotAdvBySlot[k] = Object.assign({}, App.state.ui.slotAdvBySlot[k] || {}, patch);
  };


  // =========================================================================
  // [v6.0 SAFE IN-ROOM LINE / SEAT SWAP LAYER (100% DATA-INTEGRITY LOCKED)]
  // =========================================================================
  App.computeRoomMatrixSig = function (rd) {
    if (!rd || !rd.seatedList) return "";
    return rd.rows + "x" + rd.cols + "|" + rd.seatedList.map(function (st) { return st.cls + ":" + st.roll; }).sort().join(",");
  };

  App.getRoomSwapData = function (dateVal, shiftName, roomName) {
    var map = (App.state.ui && App.state.ui.slotSwapsBySlot) || {};
    var slot = map[App.getSlotKey(dateVal, shiftName)];
    return (slot && slot[roomName]) ? slot[roomName] : null;
  };

  App.setRoomSwapData = function (dateVal, shiftName, roomName, swapObj) {
    if (!dateVal || !roomName) return;
    if (!App.state.ui.slotSwapsBySlot || typeof App.state.ui.slotSwapsBySlot !== "object") {
      App.state.ui.slotSwapsBySlot = {};
    }
    var k = App.getSlotKey(dateVal, shiftName);
    if (!App.state.ui.slotSwapsBySlot[k]) App.state.ui.slotSwapsBySlot[k] = {};
    if (!swapObj) {
      delete App.state.ui.slotSwapsBySlot[k][roomName];
      if (!Object.keys(App.state.ui.slotSwapsBySlot[k]).length) delete App.state.ui.slotSwapsBySlot[k];
      return;
    }
    App.state.ui.slotSwapsBySlot[k][roomName] = swapObj;
  };

  App.recomputeRoomConflicts = function (matrix, rows, cols, benchType) {
    var roomConflicts = 0, aisleSoft = 0, conflictCells = {};
    var isTwoSeater = (benchType === "TWO_SEATER");
    for (var cr = 0; cr < rows; cr++) {
      for (var cc2 = 0; cc2 < cols - 1; cc2++) {
        var aCell = matrix[cr][cc2];
        var bCell = matrix[cr][cc2 + 1];
        if (aCell && bCell) {
          var sameCls = String(aCell.cls) === String(bCell.cls);
          var sameTrade = String(aCell.trade || "") === String(bCell.trade || "");
          if (sameCls && sameTrade) {
            if (isTwoSeater && (cc2 % 2 === 1)) {
              // Across walking aisle in 2-seater bench room -> soft note, not hard bench conflict
              aisleSoft++;
            } else {
              roomConflicts++;
              conflictCells[cr + "," + cc2] = true;
              conflictCells[cr + "," + (cc2 + 1)] = true;
            }
          }
        }
      }
    }
    return { conflicts: roomConflicts, aisleSoft: aisleSoft, conflictCells: conflictCells };
  };

  App.applyRoomSwapsToMatrix = function (matrix, colLabels, rows, cols, swapObj) {
    if (!swapObj) return { matrix: matrix, colLabels: colLabels, applied: false };
    var mat = matrix.map(function (row) { return row.slice(); });
    var labels = colLabels.slice();
    if (Array.isArray(swapObj.ops)) {
      swapObj.ops.forEach(function (op) {
        if (op.type === "COL" && op.c1 >= 0 && op.c1 < cols && op.c2 >= 0 && op.c2 < cols && op.c1 !== op.c2) {
          for (var r = 0; r < rows; r++) {
            var tmp = mat[r][op.c1];
            mat[r][op.c1] = mat[r][op.c2];
            mat[r][op.c2] = tmp;
          }
          var tLb = labels[op.c1];
          labels[op.c1] = labels[op.c2];
          labels[op.c2] = tLb;
        } else if (op.type === "SEAT" && op.r1 >= 0 && op.r1 < rows && op.c1 >= 0 && op.c1 < cols && op.r2 >= 0 && op.r2 < rows && op.c2 >= 0 && op.c2 < cols) {
          var tmp2 = mat[op.r1][op.c1];
          mat[op.r1][op.c1] = mat[op.r2][op.c2];
          mat[op.r2][op.c2] = tmp2;
        }
      });
    }
    return { matrix: mat, colLabels: labels, applied: Boolean(swapObj.ops && swapObj.ops.length) };
  };

  App.applyRoomPresetMode = function (presetKey) {
    var ui = App.state.ui;
    ui.rmPresetMode = presetKey || "AUTO_SMART";
    if (presetKey === "AUTO_SMART" || presetKey === "TWO_TRACK_ZERO" || presetKey === "STANDARD_MIN" || presetKey === "ZERO_CONFLICT") {
      ui.defaultPattern = "VERTICAL_CONT";
      ui.prPattern = "VERTICAL_CONT";
      ui.rmDistMode = "BEST_FIT";
      ui.flipRooms = "YES";
      ui.antiAdjacent = "YES";
      ui.rmAvoidOrphan = "YES";
    } else if (presetKey === "CLEAN_SPLIT" || presetKey === "EQUAL_BALANCE") {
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
              name: rInfo ? (rInfo.name || "") : "", father: rInfo ? (rInfo.father || "") : "",
              cwsn: Boolean(rInfo && rInfo.cwsn)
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
              name: rInfo2 ? (rInfo2.name || "") : "", father: rInfo2 ? (rInfo2.father || "") : "",
              cwsn: Boolean(rInfo2 && rInfo2.cwsn)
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

  // Helper: Exact per-column seat capacities for any (rows, cols, maxSeats)
  App.computeColumnCaps = function (rows, cols, maxSeats) {
    var base = Math.floor(maxSeats / cols);
    var rem = maxSeats % cols;
    var caps = [];
    for (var c = 0; c < cols; c++) caps.push(base);
    // Assign extra seats (e.g. Room 5 Row 9 on 67/69) to odd columns first, then even
    for (var c1 = 0; c1 < cols && rem > 0; c1 += 2) {
      if (caps[c1] < rows) { caps[c1]++; rem--; }
    }
    for (var c2 = 1; c2 < cols && rem > 0; c2 += 2) {
      if (caps[c2] < rows) { caps[c2]++; rem--; }
    }
    var oddCap = 0, evenCap = 0;
    for (var k = 0; k < cols; k++) {
      if (k % 2 === 0) oddCap += caps[k]; else evenCap += caps[k];
    }
    return { colCaps: caps, oddCap: oddCap, evenCap: evenCap };
  };

  // Helper: Partition pool keys into 2 tracks (Track A / Track B) + optimal room flip flags for 0-conflict
  function planTwoTrackPartition(poolKeys, pools, chosenRoomInfos) {
    var live = poolKeys.filter(function (k) { return pools[k] && pools[k].length > 0; });
    live.sort(function (a, b) { return pools[b].length - pools[a].length; });
    if (live.length < 2 || !chosenRoomInfos.length) return null;

    var totalN = 0;
    live.forEach(function (k) { totalN += pools[k].length; });

    var roomCaps = chosenRoomInfos.map(function (ri) {
      var cc = App.computeColumnCaps(ri.rows, ri.cols, ri.effectiveCap);
      return { rIdx: ri.idx, rows: ri.rows, cols: ri.cols, cap: ri.effectiveCap, oddCap: cc.oddCap, evenCap: cc.evenCap, colCaps: cc.colCaps };
    });

    var totalCap = 0, maxOddSum = 0;
    roomCaps.forEach(function (rc) {
      totalCap += rc.cap;
      maxOddSum += Math.max(rc.oddCap, rc.evenCap);
    });

    function bestFlipForTargetA(sumA, sumB) {
      // Choose flip[i] in {false, true} so trackACap >= sumA and trackBCap >= sumB (or minimize overflow)
      var flips = roomCaps.map(function () { return false; });
      var curA = 0, curB = 0;
      roomCaps.forEach(function (rc) { curA += rc.oddCap; curB += rc.evenCap; });

      function evalLoss(aC, bC) {
        return Math.max(0, sumA - aC) + Math.max(0, sumB - bC);
      }

      var bestLoss = evalLoss(curA, curB);
      var bestFlips = flips.slice();

      // Exact search up to 14 rooms; greedy refinement for larger schools
      if (roomCaps.length <= 14) {
        var lim = 1 << roomCaps.length;
        for (var m = 0; m < lim; m++) {
          var aC = 0, bC = 0, flipCount = 0;
          for (var i = 0; i < roomCaps.length; i++) {
            if (m & (1 << i)) { aC += roomCaps[i].evenCap; bC += roomCaps[i].oddCap; flipCount++; }
            else { aC += roomCaps[i].oddCap; bC += roomCaps[i].evenCap; }
          }
          var loss = evalLoss(aC, bC);
          if (loss < bestLoss || (loss === bestLoss && flipCount < bestFlips.filter(Boolean).length)) {
            bestLoss = loss;
            bestFlips = [];
            for (var j = 0; j < roomCaps.length; j++) bestFlips.push(Boolean(m & (1 << j)));
            if (bestLoss === 0 && flipCount === 0) break;
          }
        }
      } else {
        // Greedy flip on rooms with largest (oddCap - evenCap)
        var order = roomCaps.map(function (rc, idx) { return { idx: idx, diff: rc.oddCap - rc.evenCap }; });
        order.sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
        for (var g = 0; g < order.length && bestLoss > 0; g++) {
          var oi = order[g].idx;
          var tryA = curA - roomCaps[oi].oddCap + roomCaps[oi].evenCap;
          var tryB = curB - roomCaps[oi].evenCap + roomCaps[oi].oddCap;
          var tryLoss = evalLoss(tryA, tryB);
          if (tryLoss < bestLoss) {
            curA = tryA; curB = tryB; bestLoss = tryLoss; bestFlips[oi] = true;
          }
        }
      }
      return { loss: bestLoss, flips: bestFlips };
    }

    var bestPlan = null;
    if (live.length <= 10) {
      var pLim = 1 << (live.length - 1); // Fix live[0] in Track A to avoid mirror duplicates
      for (var pm = 0; pm < pLim; pm++) {
        var tA = [live[0]], tB = [];
        var sA = pools[live[0]].length, sB = 0;
        for (var k = 1; k < live.length; k++) {
          if (pm & (1 << (k - 1))) { tA.push(live[k]); sA += pools[live[k]].length; }
          else { tB.push(live[k]); sB += pools[live[k]].length; }
        }
        if (!tB.length) continue;
        var fl = bestFlipForTargetA(sA, sB);
        var balanceGap = Math.abs(sA - sB);
        if (!bestPlan || fl.loss < bestPlan.loss || (fl.loss === bestPlan.loss && balanceGap < bestPlan.balanceGap)) {
          bestPlan = { trackA: tA, trackB: tB, sumA: sA, sumB: sB, loss: fl.loss, flips: fl.flips, balanceGap: balanceGap, roomCaps: roomCaps };
          if (fl.loss === 0 && balanceGap <= 4) break;
        }
      }
    } else {
      var gA = [], gB = [], gsA = 0, gsB = 0;
      live.forEach(function (k) {
        if (gsA <= gsB) { gA.push(k); gsA += pools[k].length; }
        else { gB.push(k); gsB += pools[k].length; }
      });
      var fl2 = bestFlipForTargetA(gsA, gsB);
      bestPlan = { trackA: gA, trackB: gB, sumA: gsA, sumB: gsB, loss: fl2.loss, flips: fl2.flips, balanceGap: Math.abs(gsA - gsB), roomCaps: roomCaps };
    }
    return bestPlan;
  }

  function allocateShiftSeatingCore(dateVal, shiftName, pattern, simOverride) {
    var ov = (simOverride && typeof simOverride === "object") ? simOverride : null;
    var slotAdv = ov ? Object.assign({}, App.getSlotAdvConfig(dateVal, shiftName), ov) : App.getSlotAdvConfig(dateVal, shiftName);

    var effPattern = (slotAdv.pattern) ? slotAdv.pattern : (pattern || App.state.ui.defaultPattern || "VERTICAL_CONT");
    var meta = App.getShiftMeta(dateVal, shiftName);
    var rawActiveClasses = meta.classes;
    var built = App.buildActiveStudentPools();
    var pools = built.pools, nsoByCls = built.nsoByCls, statsByCls = built.statsByCls;
    var flipRooms = (slotAdv.flipRooms != null ? slotAdv.flipRooms : App.state.ui.flipRooms) !== "NO";
    var antiAdjacent = (slotAdv.antiAdjacent != null ? slotAdv.antiAdjacent : App.state.ui.antiAdjacent) !== "NO";
    var distMode = slotAdv.distMode || App.state.ui.rmDistMode || "BEST_FIT";
    var vocMode = slotAdv.vocMode || App.state.ui.rmVocMode || "NORMAL_TAG";
    var avoidOrphan = (slotAdv.avoidOrphan != null ? slotAdv.avoidOrphan : App.state.ui.rmAvoidOrphan) !== "NO";
    var useTwoTrack = Boolean(slotAdv.twoTrack || (!ov && App.state.ui.rmPresetMode === "TWO_TRACK_ZERO" && slotAdv.twoTrack !== false));
    var extraRoomsReq = Math.max(0, parseInt(slotAdv.extraRooms, 10) || 0);
    var slotSkipMode = slotAdv.forceAutoSkip ? "AUTO" : App.getSlotSkipMode(dateVal, shiftName);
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
    var capOverrides = (slotAdv.roomCapOverrides && typeof slotAdv.roomCapOverrides === "object") ? slotAdv.roomCapOverrides : {};
    var unskipList = Array.isArray(slotAdv.unskipRoomNames) ? slotAdv.unskipRoomNames : [];

    var roomInfos = App.state.rooms.map(function (rm, idx) {
      var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
      var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
      var gridTotal = rows * cols;
      var rawCap = capOverrides[rm.name] != null ? parseInt(capOverrides[rm.name], 10) : parseInt(rm.maxSeats, 10);
      if (capOverrides[rm.name] != null && rawCap > gridTotal) {
        var sg = App.suggestAutoGrid(rawCap);
        rows = sg.rows; cols = sg.cols; gridTotal = rows * cols;
      }
      var maxSeats = (rawCap > 0 && rawCap <= gridTotal) ? rawCap : gridTotal;
      var slotCfg = App.getRoomSlotConfig(dateVal, shiftName, rm);
      var isSkipped = slotCfg.skip;
      if (slotAdv.forceAutoSkip) isSkipped = false;
      if (unskipList.indexOf(rm.name) !== -1) isSkipped = false;
      if (slotAdv.clearManualSlot) {
        slotCfg = Object.assign({}, slotCfg, { mode: "AUTO", pair: "", colClasses: [] });
      }
      if (!isSkipped) activeCap += maxSeats;
      return { idx: idx, rm: rm, rows: rows, cols: cols, maxSeats: maxSeats, effectiveCap: maxSeats, skipped: isSkipped, slotCfg: slotCfg };
    });

    var usableRooms = roomInfos.filter(function (ri) { return !ri.skipped; });
    var isSeparateTradeMode = (hasVocInShift && vocMode === "SEPARATE_ROOM" && Object.keys(separateTradePools).length > 1);
    var vocAutoMergeNote = "";
    if (isSeparateTradeMode && usableRooms.length > 0) {
      var tradeKeysSep = Object.keys(separateTradePools);
      var avgCapSep = Math.max(20, Math.floor(activeCap / usableRooms.length));
      var minCapSep = usableRooms.reduce(function (m, r) { return Math.min(m, r.maxSeats); }, 999);
      var roomsIfSep = 0;
      var hasSmallTrade = false;
      tradeKeysSep.forEach(function (tk) {
        var tCnt = vocTradeTotals[tk] || 0;
        if (tCnt > 0) {
          roomsIfSep += Math.max(1, Math.ceil(tCnt / avgCapSep));
          if (tCnt <= 15 || tCnt < Math.floor(minCapSep * 0.45)) hasSmallTrade = true;
        }
      });
      var roomsIfMerged = Math.max(1, Math.ceil(totalEligible / avgCapSep));
      if ((hasSmallTrade && roomsIfSep > roomsIfMerged) || roomsIfSep > usableRooms.length) {
        // Golden Rule: Smart Auto-Merge into dedicated trade lines (Option 2) to save rooms & invigilators
        isSeparateTradeMode = false;
        vocAutoMergeNote = "गोल्डन रूल (Smart Auto-Merge): छोटे ट्रेड हेतु अतिरिक्त कक्ष न खोलकर एक ही कक्ष की अलग लाइनों में ट्रेड-वार समायोजित किया गया है।";
      }
    }
    // v6.0 Optional Annual Exam Same Time-Slot Grouping
    var isAnnualExam = String((App.state.profile && App.state.profile.examType) || "").indexOf("वार्षिक") !== -1 &&
                       String((App.state.profile && App.state.profile.examType) || "").indexOf("अर्द्ध") === -1;
    var annualTimeGroupingActive = false;
    if (isAnnualExam && App.state.ui && App.state.ui.annualSameTimeGroup !== false && !isSeparateTradeMode && slotAdv.disableAnnualTimeGroup !== true) {
      var timeBuckets = {};
      activeClasses.forEach(function (pk) {
        var baseC = pk.indexOf("::") !== -1 ? pk.split("::")[0] : pk;
        var tmKey = String((meta.timeByCls && meta.timeByCls[baseC]) || "DEFAULT").trim() || "DEFAULT";
        if (!timeBuckets[tmKey]) timeBuckets[tmKey] = [];
        timeBuckets[tmKey].push(pk);
      });
      var tbKeys = Object.keys(timeBuckets);
      if (tbKeys.length > 1) {
        // Estimate rooms needed per time bucket; only keep separate if total rooms suffice
        var estRoomsNeeded = 0;
        var avgRoomCap = usableRooms.length ? Math.floor(activeCap / usableRooms.length) : 35;
        tbKeys.forEach(function (tk) {
          var bSum = 0;
          timeBuckets[tk].forEach(function (pk) { bSum += (pools[pk] ? pools[pk].length : 0); });
          estRoomsNeeded += Math.max(1, Math.ceil(bSum / Math.max(15, avgRoomCap)));
        });
        if (estRoomsNeeded <= usableRooms.length) {
          separateTradePools = timeBuckets;
          isSeparateTradeMode = true;
          annualTimeGroupingActive = true;
        } else {
          slotWarnings.push("वार्षिक परीक्षा समान-समय समूह: कम कक्ष होने के कारण अलग समय की कक्षाओं को सुरक्षित रूप से एक साथ मिलाया गया है।");
        }
      }
    }

    // Build room fill order & per-room cap based on distMode (+ optional extraRoomsReq)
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
            var fiPos = avail.indexOf(finishers[0]);
            if (fiPos !== -1) avail.splice(fiPos, 1);
            remBest = 0;
            break;
          }
          avail.sort(function (a, b) { return b.maxSeats - a.maxSeats; });
          chosen.push(avail[0]);
          remBest -= avail[0].maxSeats;
          avail.shift();
        }
        // If Smart Solver requested extra room(s) to eliminate conflicts (e.g. 3 -> 4 rooms)
        if (extraRoomsReq > 0 && avail.length > 0) {
          avail.sort(function (a, b) { return a.idx - b.idx; });
          for (var ex = 0; ex < extraRoomsReq && avail.length > 0; ex++) {
            chosen.push(avail.shift());
          }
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
        if (extraRoomsReq > 0) {
          var nextU = neededRooms.length;
          for (var ex2 = 0; ex2 < extraRoomsReq && nextU < usableRooms.length; ex2++, nextU++) {
            neededRooms.push(usableRooms[nextU]);
            capSum += usableRooms[nextU].maxSeats;
          }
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
      } else if (extraRoomsReq > 0 && usableRooms.length > 0) {
        // SEQUENTIAL_FILL with extraRoomsReq behaves like spreading across minRooms + extraRoomsReq
        var seqNeed = [], seqSum = 0;
        for (var su = 0; su < usableRooms.length; su++) {
          seqNeed.push(usableRooms[su]);
          seqSum += usableRooms[su].maxSeats;
          if (seqSum >= totalEligible) break;
        }
        for (var ex3 = 0; ex3 < extraRoomsReq && seqNeed.length < usableRooms.length; ex3++) {
          seqNeed.push(usableRooms[seqNeed.length]);
        }
        fillOrderIndices = seqNeed.map(function (x) { return x.idx; });
      }
    }

    // v5.5 AUTO-FLEX SMALL-ROOM GUARD (1 to 5 students => 100% close extra room via Flex seats)
    var autoFlexApplied = [];
    var closedSmallRooms = [];
    var totalFlexSeatsUsed = 0;
    var allowAutoFlex = (slotAdv.disableAutoFlex !== true && !isSeparateTradeMode && extraRoomsReq === 0 && totalEligible > 0 && fillOrderIndices.length >= 2);
    if (allowAutoFlex) {
      var chosenCopy = fillOrderIndices.slice();
      // Check if dropping the smallest/last AUTO room leaves 1..5 students that remaining rooms can absorb
      var dropPos = -1, dropOverflow = 0;
      for (var dp = chosenCopy.length - 1; dp >= 0; dp--) {
        var candRi = roomInfos[chosenCopy[dp]];
        if ((candRi.slotCfg.mode || "AUTO") !== "AUTO") continue;
        var sumWithout = 0;
        for (var sp = 0; sp < chosenCopy.length; sp++) {
          if (sp !== dp) sumWithout += roomInfos[chosenCopy[sp]].maxSeats;
        }
        var over = totalEligible - sumWithout;
        if (over >= 1 && over <= 5) {
          dropPos = dp;
          dropOverflow = over;
          break;
        }
      }
      if (dropPos !== -1) {
        var droppedRi = roomInfos[chosenCopy[dropPos]];
        var absorbers = [];
        for (var ab = 0; ab < chosenCopy.length; ab++) {
          if (ab === dropPos) continue;
          var aRi = roomInfos[chosenCopy[ab]];
          var rmObj = aRi.rm || {};
          var isUnlocked = (rmObj.flexLock === false) || (aRi.maxSeats >= 50 && rmObj.flexLock !== true);
          var defaultFlex = (aRi.maxSeats >= 50) ? 5 : (aRi.maxSeats >= 20 ? 2 : 0);
          var capLimit = (rmObj.flexMaxAdd != null) ? Math.max(0, parseInt(rmObj.flexMaxAdd, 10) || 0) : defaultFlex;
          var maxFlexAdd = isUnlocked ? capLimit : 0;
          if (maxFlexAdd > 0) absorbers.push({ ri: aRi, capAdd: maxFlexAdd });
        }
        // Prefer larger halls first so regular 35-seat rooms stay untouched whenever possible
        absorbers.sort(function (a, b) { return b.ri.maxSeats - a.ri.maxSeats; });
        var totalFlexAvail = 0;
        absorbers.forEach(function (x) { totalFlexAvail += x.capAdd; });
        if (totalFlexAvail >= dropOverflow) {
          chosenCopy.splice(dropPos, 1);
          fillOrderIndices = chosenCopy;
          closedSmallRooms.push(droppedRi.rm.name);
          var remToAbsorb = dropOverflow;
          for (var ax = 0; ax < absorbers.length && remToAbsorb > 0; ax++) {
            var addNow = Math.min(remToAbsorb, absorbers[ax].capAdd);
            var targetRi = absorbers[ax].ri;
            var oldSeats = targetRi.maxSeats;
            targetRi.maxSeats = oldSeats + addNow;
            targetRi.effectiveCap = targetRi.maxSeats;
            if (targetRi.maxSeats > (targetRi.rows * targetRi.cols)) {
              var flexGrid = App.suggestAutoGrid(targetRi.maxSeats);
              targetRi.rows = flexGrid.rows;
              targetRi.cols = flexGrid.cols;
            }
            activeCap += addNow;
            totalFlexSeatsUsed += addNow;
            remToAbsorb -= addNow;
            autoFlexApplied.push(targetRi.rm.name + ": " + oldSeats + "→" + targetRi.maxSeats + " (+" + addNow + " Flex)");
          }
          // Rebalance target cap map if AUTO_BALANCE was active
          if (distMode === "AUTO_BALANCE") {
            roomTargetCapMap = {};
            var newCapSum = 0;
            fillOrderIndices.forEach(function (fidx) { newCapSum += roomInfos[fidx].maxSeats; });
            if (newCapSum > totalEligible && fillOrderIndices.length > 1) {
              var rTD = totalEligible, rC = newCapSum;
              fillOrderIndices.forEach(function (fidx, pos) {
                var nr2 = roomInfos[fidx];
                var tgt2 = (pos === fillOrderIndices.length - 1)
                  ? rTD
                  : Math.min(nr2.maxSeats, Math.round(rTD * (nr2.maxSeats / rC)));
                tgt2 = Math.max(1, Math.min(nr2.maxSeats, tgt2));
                roomTargetCapMap[fidx] = tgt2;
                rTD -= tgt2;
                rC -= nr2.maxSeats;
              });
            }
          }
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

    // Check if Smart 2-Track Odd-Even Balancing can run on all chosen AUTO rooms
    var chosenInfosForTrack = fillOrderIndices.map(function (idx) {
      var ri = roomInfos[idx];
      ri.effectiveCap = roomTargetCapMap[idx] != null ? roomTargetCapMap[idx] : ri.maxSeats;
      return ri;
    });
    var allAutoChosen = chosenInfosForTrack.every(function (ri) { return (ri.slotCfg.mode || "AUTO") === "AUTO"; });
    var twoTrackPlan = (useTwoTrack && !isSeparateTradeMode && allAutoChosen && (effPattern === "VERTICAL_CONT" || effPattern === "VERTICAL_ALT"))
      ? planTwoTrackPartition(activeClasses, pools, chosenInfosForTrack)
      : null;

    var totalSeated = 0;
    var totalConflicts = 0;
    var sepTradeOrder = Object.keys(separateTradePools);
    var sepTradeCursor = 0;

    function popFromTrack(trackKeys) {
      for (var ti = 0; ti < trackKeys.length; ti++) {
        var tk = trackKeys[ti];
        if (pools[tk] && pools[tk].length > 0) return { key: tk, stu: pools[tk].shift() };
      }
      return null;
    }

    function countTrackRemaining(trackKeys) {
      var s = 0;
      for (var ti = 0; ti < trackKeys.length; ti++) {
        var tk = trackKeys[ti];
        if (pools[tk]) s += pools[tk].length;
      }
      return s;
    }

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

      var seatedInRoom = [], colLabels = [], seatsPlaced = 0;
      var ignoredRoomList = [], effectiveMode = slotCfg.mode || "AUTO";

      // FAST PATH: SMART 2-TRACK ODD-EVEN BALANCER (Guarantees 0 horizontal conflicts whenever mathematically possible!)
      if (twoTrackPlan) {
        var rcInfo = twoTrackPlan.roomCaps[fi];
        var isFlipped = Boolean(twoTrackPlan.flips[fi]);
        var oddTrack = isFlipped ? twoTrackPlan.trackB : twoTrackPlan.trackA;
        var evenTrack = isFlipped ? twoTrackPlan.trackA : twoTrackPlan.trackB;
        var colCaps = rcInfo.colCaps;
        var lastRoom = (fi === fillOrderIndices.length - 1);

        // Compute remaining capacity of future rooms on each track so we don't over-empty early
        var futOddCap = 0, futEvenCap = 0;
        for (var fj = fi + 1; fj < fillOrderIndices.length; fj++) {
          var fRc = twoTrackPlan.roomCaps[fj];
          var fFlip = Boolean(twoTrackPlan.flips[fj]);
          futOddCap += (fFlip === isFlipped) ? fRc.oddCap : fRc.evenCap;
          futEvenCap += (fFlip === isFlipped) ? fRc.evenCap : fRc.oddCap;
        }

        for (var col2 = 0; col2 < cols; col2++) {
          var isOddCol = (col2 % 2 === 0);
          var primaryTrack = isOddCol ? oddTrack : evenTrack;
          var fallbackTrack = isOddCol ? evenTrack : oddTrack;
          var cCap = colCaps[col2];
          var colFirstCls = "";

          for (var row2 = 0; row2 < cCap; row2++) {
            if (seatsPlaced >= maxSeats) break;
            var picked = popFromTrack(primaryTrack);
            // Spillover ONLY if primary track is completely exhausted AND fallback track won't fit in remaining rooms
            if (!picked && effPattern === "VERTICAL_CONT") {
              var fbRem = countTrackRemaining(fallbackTrack);
              var fbFutCap = isOddCol ? futEvenCap : futOddCap;
              // Count remaining columns of fallbackTrack inside THIS room
              var fbThisRoomRem = 0;
              for (var cRem = col2 + 1; cRem < cols; cRem++) {
                if ((cRem % 2 === 0) !== isOddCol) fbThisRoomRem += colCaps[cRem];
              }
              if (fbRem > (fbThisRoomRem + fbFutCap) || lastRoom) {
                if (fbRem > fbThisRoomRem) {
                  picked = popFromTrack(fallbackTrack);
                }
              }
            }
            if (picked) {
              if (!colFirstCls) colFirstCls = picked.key;
              matrix[row2][col2] = picked.stu;
              seatedInRoom.push(picked.stu);
              seatsPlaced++;
            }
          }
          colLabels.push(colFirstCls ? (colFirstCls.indexOf("::") !== -1 ? ("Cl-" + colFirstCls.split("::")[0] + " " + App.shortTradeTag(colFirstCls.split("::")[1])) : ("Cl-" + colFirstCls)) : "—");
        }
      } else {
        // STANDARD / MANUAL / VOCATIONAL ENGINE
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

        var ignoredSeen = {};
        function noteIgnored(label) {
          var k = String(label || "").trim();
          if (!k || ignoredSeen[k]) return;
          ignoredSeen[k] = true;
          ignoredRoomList.push(k);
        }

        var roomClassList = [];
        var resolvedCols = [];

        var manualCountQuota = null;
        var manualCountStrictBlank = false;
        if (effectiveMode === "MANUAL_COUNT") {
          var pcMap = (slotCfg.pairCounts && typeof slotCfg.pairCounts === "object") ? slotCfg.pairCounts : {};
          var sumRequested = 0;
          manualCountQuota = {};
          Object.keys(pcMap).forEach(function (rawK) {
            var cntVal = parseInt(pcMap[rawK], 10) || 0;
            if (cntVal <= 0) return;
            var hitsC = resolveActiveTokens(rawK, candidatePoolKeys);
            if (hitsC.length) {
              var kHit = hitsC[0];
              if (roomClassList.indexOf(kHit) === -1) roomClassList.push(kHit);
              manualCountQuota[kHit] = (manualCountQuota[kHit] || 0) + cntVal;
              sumRequested += cntVal;
            } else {
              noteIgnored(rawK);
            }
          });
          if (sumRequested > maxSeats) {
            slotWarnings.push(rm.name + ": मैन्युअल छात्र योग (" + sumRequested + ") कक्ष क्षमता (" + maxSeats + ") से अधिक है — अधिकतम " + maxSeats + " छात्र ही बैठेंगे।");
          }
          if (roomClassList.length > 0 && sumRequested > 0) {
            roomClassList.sort(function (a, b) { return (manualCountQuota[b] || 0) - (manualCountQuota[a] || 0); });
            maxSeats = Math.min(maxSeats, sumRequested);
            manualCountStrictBlank = true;
          } else {
            effectiveMode = "AUTO";
            manualCountQuota = null;
            roomClassList = liveClasses.length ? liveClasses.slice() : candidatePoolKeys.slice();
          }
        } else if (effectiveMode === "MANUAL_PAIR") {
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

        var roomQuota = manualCountQuota ? Object.assign({}, manualCountQuota) : null;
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

        if (effPattern === "CHECKERBOARD") {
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
        } else if (effPattern === "SEQUENTIAL") {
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
            } else if (manualCountStrictBlank) {
              chosenColCls = pickNextAvailable(roomClassList, col, roomQuota, avoidCol);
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
              if (manualCountStrictBlank && seatCls && roomQuota && roomQuota[seatCls] <= 0) {
                seatCls = pickNextAvailable(roomClassList, col + 1, roomQuota, avoidSeat);
              } else if (effPattern === "VERTICAL_CONT" && (!seatCls || !pools[seatCls] || pools[seatCls].length === 0)) {
                seatCls = manualCountStrictBlank
                  ? pickNextAvailable(roomClassList, col + 1, roomQuota, avoidSeat)
                  : (pickNextAvailable(roomClassList, col + 1, roomQuota, avoidSeat) ||
                     pickNextAvailable(candidatePoolKeys, 0, null, avoidSeat));
              }
              if (seatCls && pools[seatCls] && pools[seatCls].length > 0) {
                var student = pools[seatCls].shift();
                if (roomQuota && roomQuota[seatCls] > 0) roomQuota[seatCls]--;
                matrix[row][col] = student; seatedInRoom.push(student); seatsPlaced++;
              }
            }
          }
        }
      }

      // v6.0 Apply Safe In-Room Line/Seat Swaps (only if signature matches current seated students!)
      var baseSig = rows + "x" + cols + "|" + seatedInRoom.map(function (st) { return st.cls + ":" + st.roll; }).sort().join(",");
      var savedSwap = (!ov && App.getRoomSwapData) ? App.getRoomSwapData(dateVal, shiftName, rm.name) : null;
      var swapApplied = false;
      if (savedSwap && savedSwap.sig === baseSig && Array.isArray(savedSwap.ops) && savedSwap.ops.length) {
        var swRes = App.applyRoomSwapsToMatrix(matrix, colLabels, rows, cols, savedSwap);
        matrix = swRes.matrix;
        colLabels = swRes.colLabels;
        swapApplied = swRes.applied;
      }

      // Compute Horizontal Adjacency Conflicts (2-Seater Bench Aisle-Aware!)
      var confRes = App.recomputeRoomConflicts(matrix, rows, cols, rm.benchType || "SINGLE");
      var roomConflicts = confRes.conflicts;
      var conflictCells = confRes.conflictCells;
      totalConflicts += roomConflicts;
      totalSeated += seatedInRoom.length;
      var sumRows = App.summarizeRoomAlloc(seatedInRoom, nsoByCls);
      roomsOut[rIdx] = {
        room: rm, rows: rows, cols: cols, maxSeats: ri.maxSeats,
        benchType: rm.benchType || "SINGLE", floor: rm.floor || "GROUND",
        skipped: false, autoUnused: seatedInRoom.length === 0,
        matrix: matrix, colLabels: colLabels, count: seatedInRoom.length,
        summaryRows: sumRows, seatedList: seatedInRoom,
        singleClassWarn: (sumRows.length === 1 && seatedInRoom.length > rows),
        conflicts: roomConflicts, aisleSoft: confRes.aisleSoft || 0, conflictCells: conflictCells,
        effectiveMode: twoTrackPlan ? "TWO_TRACK" : effectiveMode, ignoredManual: ignoredRoomList,
        matrixSig: baseSig, hasManualSwap: swapApplied
      };
    }

    // v6.0 CWSN (Divyang) Ground-Floor Pin (Safe Swap with same-class or front-row Ground-Floor seat)
    var groundRooms = roomsOut.filter(function (rd) { return rd.count > 0 && (rd.floor || "GROUND") === "GROUND"; });
    if (groundRooms.length > 0) {
      roomsOut.forEach(function (rd) {
        if (!rd.count || (rd.floor || "GROUND") === "GROUND") return;
        for (var r = 0; r < rd.rows; r++) {
          for (var c = 0; c < rd.cols; c++) {
            var st = rd.matrix[r][c];
            if (st && st.cwsn) {
              // Find a non-CWSN student in a Ground-Floor room (prefer same class, Row 0)
              var swapped = false;
              for (var g = 0; g < groundRooms.length && !swapped; g++) {
                var grd = groundRooms[g];
                for (var gr = 0; gr < grd.rows && !swapped; gr++) {
                  for (var gc = 0; gc < grd.cols && !swapped; gc++) {
                    var gst = grd.matrix[gr][gc];
                    if (gst && !gst.cwsn && String(gst.cls) === String(st.cls)) {
                      grd.matrix[gr][gc] = st;
                      rd.matrix[r][c] = gst;
                      swapped = true;
                    }
                  }
                }
              }
              if (swapped) {
                // Recompute seatedList, summaryRows & conflicts cleanly for affected rooms
                [rd].concat(groundRooms).forEach(function (ar) {
                  var flat = [];
                  for (var ac = 0; ac < ar.cols; ac++) {
                    for (var ar2 = 0; ar2 < ar.rows; ar2++) {
                      if (ar.matrix[ar2][ac]) flat.push(ar.matrix[ar2][ac]);
                    }
                  }
                  ar.seatedList = flat;
                  ar.summaryRows = App.summarizeRoomAlloc(flat, nsoByCls);
                  var cr2 = App.recomputeRoomConflicts(ar.matrix, ar.rows, ar.cols, ar.benchType);
                  ar.conflicts = cr2.conflicts;
                  ar.conflictCells = cr2.conflictCells;
                });
              }
            }
          }
        }
      });
      totalConflicts = roomsOut.reduce(function (acc, x) { return acc + (x.conflicts || 0); }, 0);
    }

    var remaining = 0;
    activeClasses.forEach(function (c) { remaining += (pools[c] ? pools[c].length : 0); });
    var usedRoomsCount = roomsOut.filter(function (x) { return x.count > 0; }).length;
    var singleClassRooms = roomsOut.filter(function (x) { return x.singleClassWarn; }).length;

    return {
      date: dateVal, shiftName: shiftName, timing: meta.timing, timeByCls: meta.timeByCls,
      slotKey: App.getSlotKey(dateVal, shiftName), slotSkipMode: slotSkipMode, slotWarnings: slotWarnings,
      usedTwoTrack: Boolean(twoTrackPlan), extraRoomsReq: extraRoomsReq, appliedPattern: effPattern, appliedDistMode: distMode,
      activeClasses: rawActiveClasses, poolKeys: activeClasses, subjByCls: meta.subjByCls, statsByCls: statsByCls,
      vocUnlinkedCount: vocUnlinkedCount, vocTradeTotals: vocTradeTotals, hasVocInShift: hasVocInShift,
      activeCap: activeCap, usedRoomsCount: usedRoomsCount, totalConflicts: totalConflicts, singleClassRooms: singleClassRooms,
      totalEligible: totalEligible, totalSeated: totalSeated, remaining: remaining, roomsOut: roomsOut,
      autoFlexApplied: autoFlexApplied, closedSmallRooms: closedSmallRooms, totalFlexSeatsUsed: totalFlexSeatsUsed,
      autoEngineMode: slotAdv.autoEngineMode || "", annualTimeGroupingActive: annualTimeGroupingActive, groundNotes: vocAutoMergeNote ? [vocAutoMergeNote] : []
    };
  }

  // =========================================================================
  // [CORE 3A-v5.5: AUTO-SCORING PRIORITY ENGINE (1 FINAL PRACTICAL PLAN)]
  // Priority: 0 Unseated -> 0 Small (1-5) Rooms -> Min Rooms -> 0 Orphans -> Min Conflicts
  // =========================================================================
  function scoreAllocationPlan(alloc, modeKey) {
    if (!alloc) return 1e15;
    var usedRooms = alloc.usedRoomsCount || 0;
    var smallRooms = 0;
    var orphanSlices = 0;
    var crowdedSmallRooms = 0;

    alloc.roomsOut.forEach(function (rd) {
      if (rd.count <= 0) return;
      if (usedRooms > 1 && rd.count <= 5) smallRooms++;
      if (rd.maxSeats < 45 && rd.summaryRows && rd.summaryRows.length >= 3) {
        crowdedSmallRooms += (rd.summaryRows.length - 2);
      }
      if (usedRooms > 1 && rd.summaryRows) {
        rd.summaryRows.forEach(function (sr) {
          var clsTot = (alloc.statsByCls && alloc.statsByCls[sr.cls]) ? (alloc.statsByCls[sr.cls].active || 0) : 0;
          if (sr.count >= 1 && sr.count <= 2 && clsTot > 5) orphanSlices++;
        });
      }
    });

    var rem = alloc.remaining || 0;
    var conf = alloc.totalConflicts || 0;
    var singleR = alloc.singleClassRooms || 0;
    var flexU = alloc.totalFlexSeatsUsed || 0;

    if (modeKey === "ZERO_CONFLICT") {
      return (rem * 100000) + (conf * 8000) + (smallRooms * 25000) + (usedRooms * 400) + (orphanSlices * 150) + (singleR * 80) + (flexU * 8);
    }
    if (modeKey === "CLEAN_SPLIT") {
      return (rem * 100000) + (smallRooms * 50000) + (crowdedSmallRooms * 500) + (orphanSlices * 220) + (usedRooms * 200) + (conf * 60) + (singleR * 40) + (flexU * 15);
    }
    // Default AUTO_SMART: Staff-saving + 1-5 room closed + minimum conflicts inside those rooms
    return (rem * 100000) + (smallRooms * 50000) + (usedRooms * 600) + (orphanSlices * 180) + (crowdedSmallRooms * 90) + (conf * 45) + (singleR * 30) + (flexU * 4);
  }


  // =========================================================================
  // [CORE 3A-v7.1: STRICT SEQUENTIAL SEAMLESS-CONTINUATION AUTO ENGINE]
  // 1. Universal Minimum-Room Subset + Auto-Adjustable Unlocked Flex (Case a & Case b)
  // 2. Strict Gap-Free Column Shapes (Full rows in halls; left-to-right full lines in partial rooms)
  // 3. Senior-First Strict Sequential Roll Order + Seamless Mid-Line Class Continuation
  // 4. Exact 2-Track + Room Flip + Edge Column Wall Absorb + Cyclic Fallback (3+ classes)
  // =========================================================================
  function strictColumnCaps(rows, cols, target, baseSeats) {
    var caps = [];
    for (var i = 0; i < cols; i++) caps.push(0);
    if (cols <= 0 || rows <= 0 || target <= 0) return caps;
    var tgt = Math.min(target, rows * cols);
    if (tgt < baseSeats) {
      // Partially filled room: fill full columns left-to-right (empty seats ONLY at end)
      var remP = tgt;
      for (var c0 = 0; c0 < cols; c0++) {
        var take = Math.min(rows, remP);
        caps[c0] = take;
        remP -= take;
      }
      return caps;
    }
    // Full room or Flex-expanded hall: fill all base rows evenly, extra seats in bottom row (odd cols first)
    var base = Math.min(rows, Math.floor(tgt / cols));
    var rem = tgt - (base * cols);
    for (var c1 = 0; c1 < cols; c1++) caps[c1] = base;
    for (var c2 = 0; c2 < cols && rem > 0; c2 += 2) {
      if (caps[c2] < rows) { caps[c2]++; rem--; }
    }
    for (var c3 = 1; c3 < cols && rem > 0; c3 += 2) {
      if (caps[c3] < rows) { caps[c3]++; rem--; }
    }
    return caps;
  }

  function clsNumKey(k) {
    var base = String(k || "").split("::")[0];
    var n = parseInt(base, 10);
    return isNaN(n) ? 0 : n;
  }

  function isRoomFlexUnlocked(ri) {
    var rm = ri.rm || {};
    if (rm.flexLock === false) return true;
    if (rm.flexLock === true) return false;
    return ri.maxSeats >= 50 || /hall/i.test(rm.wing || "");
  }

  function selectUnifiedRoomSubset(usableRooms, totalEligible, extraRoomsReq) {
    var n = usableRooms.length;
    var flexAdds = {};
    if (n === 0 || totalEligible <= 0) return { chosen: [], flexAdds: flexAdds, closedSmall: [] };

    var baseCapSum = 0;
    for (var i = 0; i < n; i++) baseCapSum += usableRooms[i].maxSeats;

    var chosen = [];
    var closedSmall = [];

    if (totalEligible > baseCapSum) {
      // CASE b: Peak load exceeds total base capacity -> use ALL usable rooms + Auto-Flex Unlocked rooms
      chosen = usableRooms.slice();
      var deficit = totalEligible - baseCapSum;
      var unlocked = usableRooms.filter(isRoomFlexUnlocked).sort(function (a, b) {
        return (b.maxSeats - a.maxSeats) || (a.idx - b.idx);
      });
      if (unlocked.length > 0) {
        if (deficit <= 10) {
          flexAdds[unlocked[0].idx] = deficit;
        } else {
          var uSum = 0;
          unlocked.forEach(function (u) { uSum += u.maxSeats; });
          var remDef = deficit;
          unlocked.forEach(function (u, pos) {
            var add = (pos === unlocked.length - 1) ? remDef : Math.round(deficit * (u.maxSeats / Math.max(1, uSum)));
            flexAdds[u.idx] = Math.max(0, add);
            remDef -= Math.max(0, add);
          });
        }
      }
      return { chosen: chosen, flexAdds: flexAdds, closedSmall: closedSmall };
    }

    // CASE a: Minimum room count subset; absorb 1..7 overflow into unlocked rooms before opening new room
    var bestSub = null;
    if (n <= 16) {
      var lim = 1 << n;
      for (var mask = 1; mask < lim; mask++) {
        var idxs = [], capSum = 0, idxSum = 0, hasUnlocked = false;
        for (var b = 0; b < n; b++) {
          if (mask & (1 << b)) {
            idxs.push(b);
            capSum += usableRooms[b].maxSeats;
            idxSum += usableRooms[b].idx;
            if (isRoomFlexUnlocked(usableRooms[b])) hasUnlocked = true;
          }
        }
        var flexNeed = 0, waste = 0;
        if (capSum >= totalEligible) {
          waste = capSum - totalEligible;
        } else if (hasUnlocked && (totalEligible - capSum) <= 7) {
          flexNeed = totalEligible - capSum;
        } else {
          continue;
        }
        var rCnt = idxs.length;
        if (!bestSub ||
            rCnt < bestSub.rCnt ||
            (rCnt === bestSub.rCnt && flexNeed < bestSub.flexNeed) ||
            (rCnt === bestSub.rCnt && flexNeed === bestSub.flexNeed && waste < bestSub.waste) ||
            (rCnt === bestSub.rCnt && flexNeed === bestSub.flexNeed && waste === bestSub.waste && idxSum < bestSub.idxSum)) {
          bestSub = { rCnt: rCnt, flexNeed: flexNeed, waste: waste, idxSum: idxSum, idxs: idxs };
        }
      }
    }

    if (bestSub) {
      chosen = bestSub.idxs.map(function (b) { return usableRooms[b]; });
      if (bestSub.flexNeed > 0) {
        var unlIn = chosen.filter(isRoomFlexUnlocked).sort(function (a, b) {
          return (b.maxSeats - a.maxSeats) || (a.idx - b.idx);
        });
        if (unlIn.length) flexAdds[unlIn[0].idx] = bestSub.flexNeed;
        for (var s = 0; s < n; s++) {
          if (bestSub.idxs.indexOf(s) === -1) { closedSmall.push(usableRooms[s].rm.name); break; }
        }
      }
    } else {
      var sorted = usableRooms.slice().sort(function (a, b) { return (b.maxSeats - a.maxSeats) || (a.idx - b.idx); });
      var run = 0;
      for (var g = 0; g < sorted.length; g++) {
        chosen.push(sorted[g]);
        run += sorted[g].maxSeats;
        if (run >= totalEligible) break;
      }
      if (chosen.length >= 2) {
        var lastG = chosen[chosen.length - 1];
        var overG = totalEligible - (run - lastG.maxSeats);
        var unlG = chosen.slice(0, -1).filter(isRoomFlexUnlocked).sort(function (a, b) { return b.maxSeats - a.maxSeats; });
        if (overG >= 1 && overG <= 7 && unlG.length > 0) {
          chosen.pop();
          flexAdds[unlG[0].idx] = overG;
          closedSmall.push(lastG.rm.name);
        }
      }
    }

    if (extraRoomsReq > 0) {
      var usedSet = {};
      chosen.forEach(function (x) { usedSet[x.idx] = true; });
      var extras = usableRooms.filter(function (x) { return !usedSet[x.idx]; });
      for (var ex = 0; ex < extraRoomsReq && ex < extras.length; ex++) chosen.push(extras[ex]);
    }
    chosen.sort(function (a, b) { return a.idx - b.idx; });
    return { chosen: chosen, flexAdds: flexAdds, closedSmall: closedSmall };
  }

  function runUnifiedAutoAllocation(dateVal, shiftName, pattern, simOverride) {
    var ov = (simOverride && typeof simOverride === "object") ? simOverride : null;
    var meta = App.getShiftMeta(dateVal, shiftName);
    var rawActiveClasses = meta.classes;
    var built = App.buildActiveStudentPools();
    var poolsOrig = built.pools, nsoByCls = built.nsoByCls, statsByCls = built.statsByCls;
    var vocMode = (ov && ov.vocMode) || App.state.ui.rmVocMode || "NORMAL_TAG";
    var extraRoomsReq = Math.max(0, parseInt((ov && ov.extraRooms) || 0, 10) || 0);
    var slotSkipMode = (ov && ov.forceAutoSkip) ? "AUTO" : App.getSlotSkipMode(dateVal, shiftName);

    var activeClasses = [], vocUnlinkedCount = 0, vocTradeTotals = {}, hasVocInShift = false;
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
          statsByCls[cn] = { boys: vInfo.boys, girls: vInfo.girls, bgtTotal: vInfo.total, total: vInfo.total, active: vInfo.total, nsoCount: 0 };
          if (vocMode === "NORMAL_TAG") {
            poolsOrig[cn] = vInfo.allSorted.slice();
            activeClasses.push(cn);
          } else {
            vInfo.tradeOrder.forEach(function (tr) {
              var pKey = cn + "::" + tr;
              poolsOrig[pKey] = vInfo.byTrade[tr].slice();
              activeClasses.push(pKey);
            });
          }
          return;
        }
      }
      activeClasses.push(cn);
    });

    if (hasVocInShift && vocMode === "SEPARATE_ROOM") return null;

    var totalEligible = 0;
    activeClasses.forEach(function (c) { totalEligible += (poolsOrig[c] ? poolsOrig[c].length : 0); });

    var activeCap = 0;
    var roomInfos = App.state.rooms.map(function (rm, idx) {
      var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
      var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
      var gridTotal = rows * cols;
      var rawCap = parseInt(rm.maxSeats, 10);
      var maxSeats = (rawCap > 0 && rawCap <= gridTotal) ? rawCap : gridTotal;
      var slotCfg = App.getRoomSlotConfig(dateVal, shiftName, rm);
      var isSkipped = (ov && ov.forceAutoSkip) ? false : slotCfg.skip;
      if (!isSkipped) activeCap += maxSeats;
      return { idx: idx, rm: rm, rows: rows, cols: cols, baseSeats: maxSeats, maxSeats: maxSeats, skipped: isSkipped, slotCfg: slotCfg };
    });

    var usableRooms = roomInfos.filter(function (ri) { return !ri.skipped; });
    if (usableRooms.some(function (ri) { return (ri.slotCfg.mode || "AUTO") !== "AUTO"; })) return null;

    var subRes = selectUnifiedRoomSubset(usableRooms, totalEligible, extraRoomsReq);
    var autoFlexApplied = [], totalFlexSeatsUsed = 0, groundNotes = [];
    var effRooms = [];
    var capRunning = 0;

    subRes.chosen.forEach(function (ri) {
      var add = subRes.flexAdds[ri.idx] || 0;
      var newCap = ri.baseSeats + add;
      var rows = ri.rows, cols = ri.cols;
      if (newCap > rows * cols) {
        var sg = App.suggestAutoGrid(newCap);
        rows = sg.rows; cols = sg.cols;
      }
      if (add > 0) {
        activeCap += add;
        totalFlexSeatsUsed += add;
        autoFlexApplied.push(ri.rm.name + ": " + ri.baseSeats + "→" + newCap + " (+" + add + " Flex)");
        if (add > Math.max(5, Math.round(ri.baseSeats * 0.15))) {
          groundNotes.push("सूचना: " + ri.rm.name + " में +" + add + " अतिरिक्त डेस्क (Flex) लगाई गई हैं — कृपया बैठने की व्यवस्था जाँच लें।");
        }
      }
      effRooms.push({ ri: ri, idx: ri.idx, rm: ri.rm, rows: rows, cols: cols, cap: newCap, flexAdd: add, target: newCap, colCaps: [], oddCap: 0, evenCap: 0 });
      capRunning += newCap;
    });

    // Trim excess seats cleanly from the last room
    var excess = Math.max(0, capRunning - totalEligible);
    for (var trI = effRooms.length - 1; trI >= 0 && excess > 0; trI--) {
      var take = Math.min(excess, Math.max(0, effRooms[trI].target - 1));
      effRooms[trI].target -= take;
      excess -= take;
    }

    // Lock strict gap-free column shapes for EVERY active room
    effRooms.forEach(function (er) {
      er.colCaps = strictColumnCaps(er.rows, er.cols, er.target, er.ri.baseSeats);
      var oc = 0, ec = 0;
      for (var c = 0; c < er.cols; c++) {
        if (c % 2 === 0) oc += er.colCaps[c]; else ec += er.colCaps[c];
      }
      er.oddCap = oc;
      er.evenCap = ec;
    });

    var liveKeys = activeClasses.filter(function (k) { return poolsOrig[k] && poolsOrig[k].length > 0; });
    liveKeys.sort(function (a, b) {
      return (clsNumKey(b) - clsNumKey(a)) || (poolsOrig[b].length - poolsOrig[a].length);
    });

    function clonePools() {
      var cp = {};
      activeClasses.forEach(function (k) { cp[k] = poolsOrig[k] ? poolsOrig[k].slice() : []; });
      return cp;
    }

    // --- STRATEGY 1: STRICT SEQUENTIAL 2-TRACK + SEAMLESS CONTINUATION + WALL EDGE COLUMN ---
    function solveStrictSequentialTwoTrack() {
      var pools = clonePools();
      var tA = [], tB = [], sA = 0, sB = 0, capA = 0, capB = 0, bestFm = 0;

      if (liveKeys.length <= 1) {
        tA = liveKeys.slice();
        sA = liveKeys.length ? pools[liveKeys[0]].length : 0;
        effRooms.forEach(function (er) { capA += er.oddCap; capB += er.evenCap; });
      } else {
        var best = null;
        var pLim = (liveKeys.length <= 10) ? (1 << (liveKeys.length - 1)) : 1;
        var roomLim = (effRooms.length <= 13) ? (1 << effRooms.length) : 1;

        for (var pm = 0; pm < pLim; pm++) {
          var cA, cB, csA = 0, csB = 0;
          if (liveKeys.length <= 10) {
            cA = [liveKeys[0]]; cB = [];
            csA = pools[liveKeys[0]].length;
            for (var lk = 1; lk < liveKeys.length; lk++) {
              if (pm & (1 << (lk - 1))) { cA.push(liveKeys[lk]); csA += pools[liveKeys[lk]].length; }
              else { cB.push(liveKeys[lk]); csB += pools[liveKeys[lk]].length; }
            }
            if (!cB.length) continue;
          } else {
            cA = []; cB = [];
            liveKeys.forEach(function (k) {
              if (csA <= csB) { cA.push(k); csA += pools[k].length; }
              else { cB.push(k); csB += pools[k].length; }
            });
          }
          // Keep senior classes first inside each track so Room 1 starts naturally with 12th/11th/10th
          cA.sort(function (a, b) { return (clsNumKey(b) - clsNumKey(a)) || (pools[b].length - pools[a].length); });
          cB.sort(function (a, b) { return (clsNumKey(b) - clsNumKey(a)) || (pools[b].length - pools[a].length); });

          for (var fm = 0; fm < roomLim; fm++) {
            var cCapA = 0, cCapB = 0, fCnt = 0;
            for (var ri = 0; ri < effRooms.length; ri++) {
              var er = effRooms[ri];
              var isF = Boolean(fm & (1 << ri));
              if (isF) { fCnt++; cCapA += er.evenCap; cCapB += er.oddCap; }
              else { cCapA += er.oddCap; cCapB += er.evenCap; }
            }
            var ov = Math.max(0, csA - cCapA) + Math.max(0, csB - cCapB);
            var r1Flip = (fm & 1) ? 1 : 0;
            var hasLive0 = (cA.indexOf(liveKeys[0]) !== -1) ? 0 : 1;
            var gap = Math.abs(csA - csB);
            if (!best ||
                ov < best.ov ||
                (ov === best.ov && hasLive0 < best.hasLive0) ||
                (ov === best.ov && hasLive0 === best.hasLive0 && r1Flip < best.r1Flip) ||
                (ov === best.ov && hasLive0 === best.hasLive0 && r1Flip === best.r1Flip && fCnt < best.fCnt) ||
                (ov === best.ov && hasLive0 === best.hasLive0 && r1Flip === best.r1Flip && fCnt === best.fCnt && gap < best.gap)) {
              best = { ov: ov, hasLive0: hasLive0, r1Flip: r1Flip, fCnt: fCnt, gap: gap, tA: cA, tB: cB, sA: csA, sB: csB, capA: cCapA, capB: cCapB, fm: fm };
            }
          }
        }
        tA = best.tA; tB = best.tB; sA = best.sA; sB = best.sB; capA = best.capA; capB = best.capB; bestFm = best.fm;
      }

      // Edge Column Wall Absorb (ONLY when mathematical overflow exists, e.g. 9th=105 in 3 rooms)
      // Keeps ALL rows 100% solid and ALL rolls strictly sequential!
      var edgeOverride = {}; // roomIndex -> track ("A" or "B") for rightmost wall column
      var overA = Math.max(0, sA - capA);
      var overB = Math.max(0, sB - capB);
      if (overA > 0 || overB > 0) {
        var heavyTk = overA >= overB ? "A" : "B";
        var remOver = Math.max(overA, overB);
        for (var riE = 0; riE < effRooms.length && remOver > 0; riE++) {
          var erE = effRooms[riE];
          if (erE.cols % 2 === 0 && erE.colCaps[erE.cols - 1] > 0) {
            var isFE = Boolean(bestFm & (1 << riE));
            var rightTk = isFE ? "A" : "B"; // rightmost col (cols-1) is an even index (1-based even)
            if (rightTk !== heavyTk) {
              edgeOverride[riE] = heavyTk;
              remOver -= erE.colCaps[erE.cols - 1];
            }
          }
        }
      }

      function popFrom(tkList) {
        for (var ti = 0; ti < tkList.length; ti++) {
          var k = tkList[ti];
          if (pools[k] && pools[k].length > 0) return { key: k, stu: pools[k].shift() };
        }
        return null;
      }

      var placedRooms = [], totConf = 0;
      for (var ri2 = 0; ri2 < effRooms.length; ri2++) {
        var er2 = effRooms[ri2];
        var rows = er2.rows, cols = er2.cols, caps = er2.colCaps;
        var isF2 = Boolean(bestFm & (1 << ri2));
        var oddTk = isF2 ? tB : tA;
        var evenTk = isF2 ? tA : tB;
        var mat = [];
        for (var r0 = 0; r0 < rows; r0++) {
          var rowA = [];
          for (var c0 = 0; c0 < cols; c0++) rowA.push(null);
          mat.push(rowA);
        }

        // Strict sequential fill: Line 1 -> Line C, Row 1 -> caps[c]
        // Seamless continuation: whenever a class finishes mid-line, next class in track starts immediately!
        for (var c = 0; c < cols; c++) {
          var capC = caps[c];
          if (capC <= 0) continue;
          var primTk = (c % 2 === 0) ? oddTk : evenTk;
          var fbTk = (c % 2 === 0) ? evenTk : oddTk;
          if (c === cols - 1 && edgeOverride[ri2]) {
            primTk = (edgeOverride[ri2] === "A") ? tA : tB;
            fbTk = (edgeOverride[ri2] === "A") ? tB : tA;
          }
          for (var r = 0; r < capC; r++) {
            var picked = popFrom(primTk) || popFrom(fbTk);
            if (picked) mat[r][c] = picked.stu;
          }
        }

        var cRes = App.recomputeRoomConflicts(mat, rows, cols, er2.rm.benchType || "SINGLE");
        totConf += cRes.conflicts;
        placedRooms.push({ er: er2, matrix: mat, confRes: cRes });
      }
      var remLeft = 0;
      activeClasses.forEach(function (k) { remLeft += (pools[k] ? pools[k].length : 0); });
      return { strategy: "STRICT_SEQ_2TRACK", conflicts: totConf, remaining: remLeft, placedRooms: placedRooms };
    }

    // --- STRATEGY 2: STRICT SEQUENTIAL CYCLIC COLUMNS (3+ CLASSES WHEN 2-TRACK HAS CONFLICTS) ---
    function solveStrictSequentialCyclic() {
      var pools = clonePools();
      var placedRooms = [], totConf = 0;
      for (var ri = 0; ri < effRooms.length; ri++) {
        var er = effRooms[ri];
        var rows = er.rows, cols = er.cols, caps = er.colCaps;
        var mat = [];
        for (var r0 = 0; r0 < rows; r0++) {
          var rowA = [];
          for (var c0 = 0; c0 < cols; c0++) rowA.push(null);
          mat.push(rowA);
        }
        var prevColCls = "";
        for (var c = 0; c < cols; c++) {
          var capC = caps[c];
          if (capC <= 0) continue;
          var liveNow = activeClasses.filter(function (k) { return pools[k] && pools[k].length > 0; });
          if (!liveNow.length) break;
          var nonPrev = liveNow.filter(function (k) { return k !== prevColCls; });
          var cand = nonPrev.length ? nonPrev : liveNow;
          cand.sort(function (a, b) { return (pools[b].length - pools[a].length) || (clsNumKey(b) - clsNumKey(a)); });
          var colCls = cand[0];

          for (var r = 0; r < capC; r++) {
            var leftCell = (c > 0) ? mat[r][c - 1] : null;
            var leftKey = leftCell ? (leftCell.trade ? (leftCell.cls + "::" + leftCell.trade) : String(leftCell.cls)) : "";
            var pickK = (pools[colCls] && pools[colCls].length > 0 && colCls !== leftKey) ? colCls : "";
            if (!pickK) {
              var lv2 = activeClasses.filter(function (k) { return pools[k] && pools[k].length > 0 && k !== leftKey; });
              if (lv2.length) {
                lv2.sort(function (a, b) { return (pools[b].length - pools[a].length) || (clsNumKey(b) - clsNumKey(a)); });
                pickK = lv2[0];
              } else {
                var lv3 = activeClasses.filter(function (k) { return pools[k] && pools[k].length > 0; });
                if (lv3.length) {
                  lv3.sort(function (a, b) { return (pools[b].length - pools[a].length) || (clsNumKey(b) - clsNumKey(a)); });
                  pickK = lv3[0];
                }
              }
            }
            if (pickK && pools[pickK].length > 0) {
              mat[r][c] = pools[pickK].shift();
              colCls = pickK; // Seamless continuation inside the same line
              prevColCls = pickK;
            }
          }
        }
        var cRes = App.recomputeRoomConflicts(mat, rows, cols, er.rm.benchType || "SINGLE");
        totConf += cRes.conflicts;
        placedRooms.push({ er: er, matrix: mat, confRes: cRes });
      }
      var remLeft = 0;
      activeClasses.forEach(function (k) { remLeft += (pools[k] ? pools[k].length : 0); });
      return { strategy: "STRICT_SEQ_CYCLIC", conflicts: totConf, remaining: remLeft, placedRooms: placedRooms };
    }

    var res1 = solveStrictSequentialTwoTrack();
    var winner = res1;
    if (liveKeys.length >= 3 && (res1.conflicts > 0 || res1.remaining > 0)) {
      var res2 = solveStrictSequentialCyclic();
      if (res2.remaining < res1.remaining || (res2.remaining === res1.remaining && res2.conflicts < res1.conflicts)) {
        winner = res2;
      }
    }

    var roomsOut = roomInfos.map(function (ri) {
      var emptyMat = [];
      for (var r0 = 0; r0 < ri.rows; r0++) {
        var rowA = [];
        for (var c0 = 0; c0 < ri.cols; c0++) rowA.push(null);
        emptyMat.push(rowA);
      }
      return {
        room: ri.rm, rows: ri.rows, cols: ri.cols, maxSeats: ri.baseSeats,
        benchType: ri.rm.benchType || "SINGLE", floor: ri.rm.floor || "GROUND",
        skipped: ri.skipped, autoUnused: !ri.skipped, flexAdd: 0,
        matrix: emptyMat, colLabels: [], count: 0,
        summaryRows: [], seatedList: [], singleClassWarn: false,
        conflicts: 0, aisleSoft: 0, conflictCells: {}, effectiveMode: "AUTO_UNIFIED", ignoredManual: []
      };
    });

    var totalSeated = 0, totalConflicts = 0;
    winner.placedRooms.forEach(function (pr) {
      var er = pr.er, mat = pr.matrix, rows = er.rows, cols = er.cols;
      var colLabels = [], seatedInRoom = [];
      for (var c = 0; c < cols; c++) {
        var firstCell = null;
        for (var r = 0; r < rows; r++) {
          if (mat[r][c]) {
            if (!firstCell) firstCell = mat[r][c];
            seatedInRoom.push(mat[r][c]);
          }
        }
        colLabels.push(firstCell ? ("Cl-" + firstCell.cls + (firstCell.trade ? (" " + App.shortTradeTag(firstCell.trade)) : "")) : "—");
      }

      var baseSig = rows + "x" + cols + "|" + seatedInRoom.map(function (st) { return st.cls + ":" + st.roll; }).sort().join(",");
      var savedSwap = (!ov && App.getRoomSwapData) ? App.getRoomSwapData(dateVal, shiftName, er.rm.name) : null;
      var swapApplied = false;
      if (savedSwap && savedSwap.sig === baseSig && Array.isArray(savedSwap.ops) && savedSwap.ops.length) {
        var swRes = App.applyRoomSwapsToMatrix(mat, colLabels, rows, cols, savedSwap);
        mat = swRes.matrix; colLabels = swRes.colLabels; swapApplied = swRes.applied;
      }

      var cRes = App.recomputeRoomConflicts(mat, rows, cols, er.rm.benchType || "SINGLE");
      var sumRows = App.summarizeRoomAlloc(seatedInRoom, nsoByCls);
      totalSeated += seatedInRoom.length;
      totalConflicts += cRes.conflicts;

      roomsOut[er.idx] = {
        room: er.rm, rows: rows, cols: cols, maxSeats: er.cap, baseSeats: er.ri.baseSeats, flexAdd: er.flexAdd,
        benchType: er.rm.benchType || "SINGLE", floor: er.rm.floor || "GROUND",
        skipped: false, autoUnused: seatedInRoom.length === 0,
        matrix: mat, colLabels: colLabels, count: seatedInRoom.length,
        summaryRows: sumRows, seatedList: seatedInRoom,
        singleClassWarn: (sumRows.length === 1 && seatedInRoom.length > rows),
        conflicts: cRes.conflicts, aisleSoft: cRes.aisleSoft || 0, conflictCells: cRes.conflictCells,
        effectiveMode: "AUTO_UNIFIED", ignoredManual: [],
        matrixSig: baseSig, hasManualSwap: swapApplied
      };
    });

    // CWSN Ground-Floor Pin
    var groundRooms = roomsOut.filter(function (rd) { return rd.count > 0 && (rd.floor || "GROUND") === "GROUND"; });
    if (groundRooms.length > 0) {
      roomsOut.forEach(function (rd) {
        if (!rd.count || (rd.floor || "GROUND") === "GROUND") return;
        for (var r = 0; r < rd.rows; r++) {
          for (var c = 0; c < rd.cols; c++) {
            var st = rd.matrix[r][c];
            if (st && st.cwsn) {
              var swapped = false;
              for (var g = 0; g < groundRooms.length && !swapped; g++) {
                var grd = groundRooms[g];
                for (var gr = 0; gr < grd.rows && !swapped; gr++) {
                  for (var gc = 0; gc < grd.cols && !swapped; gc++) {
                    var gst = grd.matrix[gr][gc];
                    if (gst && !gst.cwsn && String(gst.cls) === String(st.cls)) {
                      grd.matrix[gr][gc] = st; rd.matrix[r][c] = gst; swapped = true;
                    }
                  }
                }
              }
              if (swapped) {
                [rd].concat(groundRooms).forEach(function (ar) {
                  var flat = [];
                  for (var ac = 0; ac < ar.cols; ac++) for (var ar2 = 0; ar2 < ar.rows; ar2++) if (ar.matrix[ar2][ac]) flat.push(ar.matrix[ar2][ac]);
                  ar.seatedList = flat; ar.summaryRows = App.summarizeRoomAlloc(flat, nsoByCls);
                  var cr2 = App.recomputeRoomConflicts(ar.matrix, ar.rows, ar.cols, ar.benchType);
                  ar.conflicts = cr2.conflicts; ar.conflictCells = cr2.conflictCells;
                });
              }
            }
          }
        }
      });
      totalConflicts = roomsOut.reduce(function (acc, x) { return acc + (x.conflicts || 0); }, 0);
    }

    var usedRoomsCount = roomsOut.filter(function (x) { return x.count > 0; }).length;
    var singleClassRooms = roomsOut.filter(function (x) { return x.singleClassWarn; }).length;

    if (winner.remaining > 0) {
      groundNotes.push("क्षमता सीमा: सभी अनलॉक कक्ष भरने के बाद भी " + winner.remaining + " छात्र शेष हैं — किसी एक लॉक कक्ष को 🔓 अनलॉक करें या नया कक्ष जोड़ें।");
    } else if (totalConflicts > 0 && totalEligible > 0) {
      var maxCls = "", maxCnt = 0;
      rawActiveClasses.forEach(function (cn) {
        var cAct = (statsByCls[cn] && statsByCls[cn].active) ? statsByCls[cn].active : 0;
        if (cAct > maxCnt) { maxCnt = cAct; maxCls = cn; }
      });
      var pct = Math.round((maxCnt * 100) / totalEligible);
      var hasSpareRoom = (usableRooms.length > usedRoomsCount);
      groundNotes.push(
        "गणितीय सीमा: कक्षा " + maxCls + " की संख्या " + pct + "% (" + maxCnt + "/" + totalEligible + ") है — नियमित क्रम (Sequential) बनाए रखते हुए न्यूनतम " +
        usedRoomsCount + " कक्षों में टकराव न्यूनतम (" + totalConflicts + ") रखे गए हैं।" +
        (hasSpareRoom ? " (0 टकराव हेतु Manual मोड में 1 अतिरिक्त कक्ष खोलें, या प्रभावित कक्ष में 2 वीक्षक लगाएँ।)" : " (प्रभावित कक्ष में बेंच दूरी बढ़ाएँ या 2 वीक्षक लगाएँ।)")
      );
    }

    var __uOut = {
      date: dateVal, shiftName: shiftName, timing: meta.timing, timeByCls: meta.timeByCls,
      slotKey: App.getSlotKey(dateVal, shiftName), slotSkipMode: slotSkipMode, slotWarnings: [],
      usedTwoTrack: (winner.strategy === "STRICT_SEQ_2TRACK"), unifiedEngineUsed: true, unifiedStrategy: winner.strategy,
      extraRoomsReq: extraRoomsReq, appliedPattern: "VERTICAL_CONT", appliedDistMode: "BEST_FIT",
      activeClasses: rawActiveClasses, poolKeys: activeClasses, subjByCls: meta.subjByCls, statsByCls: statsByCls,
      vocUnlinkedCount: vocUnlinkedCount, vocTradeTotals: vocTradeTotals, hasVocInShift: hasVocInShift,
      activeCap: activeCap, usedRoomsCount: usedRoomsCount, totalConflicts: totalConflicts, singleClassRooms: singleClassRooms,
      totalEligible: totalEligible, totalSeated: totalSeated, remaining: winner.remaining, roomsOut: roomsOut,
      autoFlexApplied: autoFlexApplied, closedSmallRooms: subRes.closedSmall, totalFlexSeatsUsed: totalFlexSeatsUsed,
      autoEngineMode: "UNIFIED_AUTO", annualTimeGroupingActive: false, groundNotes: groundNotes
    };
    App.runMasterAllocationChecker(__uOut);
    return __uOut;
  }

  function hasMeaningfulSlotAdv(cfg) {
    if (!cfg || typeof cfg !== "object") return false;
    var keys = Object.keys(cfg);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], v = cfg[k];
      if (v === undefined || v === null || v === "") continue;
      if (typeof v === "object" && Object.keys(v).length === 0) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      return true;
    }
    return false;
  }

  App.allocateShiftSeating = function (dateVal, shiftName, pattern, simOverride) {
    var preset = (App.state.ui && App.state.ui.rmPresetMode) || "AUTO_SMART";
    var ctrlMode = (App.state.ui && App.state.ui.rmControlMode) || "AUTO";
    var effPat = pattern || (App.state.ui && App.state.ui.defaultPattern) || "VERTICAL_CONT";
    var slotAdv = App.getSlotAdvConfig(dateVal, shiftName);
    var hasManualSlotAdv = hasMeaningfulSlotAdv(slotAdv);
    var isAutoPreset = (preset === "AUTO_SMART" || preset === "CLEAN_SPLIT" || preset === "ZERO_CONFLICT");

    // ZERO-CHOICE UNIFIED AUTO ENGINE (v7.4: Always active in AUTO mode unless real manual overrides exist)
    if (!simOverride && !hasManualSlotAdv && ctrlMode !== "MANUAL") {
      var unifiedRes = runUnifiedAutoAllocation(dateVal, shiftName, "VERTICAL_CONT", null);
      if (unifiedRes) return unifiedRes;
    }

    if (simOverride || hasManualSlotAdv || !isAutoPreset) {
      return allocateShiftSeatingCore(dateVal, shiftName, pattern, simOverride);
    }

    var candidates = [
      { distMode: "BEST_FIT", twoTrack: true, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset },
      { distMode: "BEST_FIT", twoTrack: false, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset },
      { distMode: "AUTO_BALANCE", twoTrack: true, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset },
      { distMode: "SEQUENTIAL_FILL", twoTrack: true, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset }
    ];

    if (preset === "ZERO_CONFLICT") {
      candidates.push({ distMode: "BEST_FIT", twoTrack: true, extraRooms: 1, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset });
      candidates.push({ distMode: "AUTO_BALANCE", twoTrack: true, extraRooms: 1, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset });
      candidates.push({ distMode: "BEST_FIT", twoTrack: true, extraRooms: 2, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset });
      candidates.push({ distMode: "BEST_FIT", pattern: "CHECKERBOARD", twoTrack: false, flipRooms: "YES", antiAdjacent: "YES", avoidOrphan: "YES", autoEngineMode: preset });
    }

    var bestRes = null, bestScore = 1e18;
    for (var ci = 0; ci < candidates.length; ci++) {
      var res = allocateShiftSeatingCore(dateVal, shiftName, pattern, candidates[ci]);
      var sc = scoreAllocationPlan(res, preset);
      if (sc < bestScore) {
        bestScore = sc;
        bestRes = res;
      }
    }

    // Add calm practical ground note when a single class is >58% and conflicts are mathematically natural in min-rooms mode
    if (bestRes && bestRes.totalConflicts > 0 && bestRes.totalEligible > 0) {
      var maxCls = "", maxCnt = 0;
      (bestRes.activeClasses || []).forEach(function (cn) {
        var cAct = (bestRes.statsByCls && bestRes.statsByCls[cn]) ? (bestRes.statsByCls[cn].active || 0) : 0;
        if (cAct > maxCnt) { maxCnt = cAct; maxCls = cn; }
      });
      var pct = Math.round((maxCnt * 100) / bestRes.totalEligible);
      if (pct >= 58) {
        bestRes.groundNotes = [
          "कक्षा " + maxCls + " की संख्या " + pct + "% (" + maxCnt + "/" + bestRes.totalEligible + ") है — कम कमरों में कुछ टकराव गणितीय रूप से स्वाभाविक है। प्रभावित कक्ष में बेंच दूरी बढ़ाएँ या 2 वीक्षक लगाएँ (0 टकराव हेतु ऊपर '🛡️ 3. 100% शून्य टकराव' चुनें)।"
        ];
      }
    }
    return bestRes;
  };

  // =========================================================================
  // [CORE 3B: SMART PRIORITY PROBLEM-SOLVER & WHAT-IF SIMULATION ENGINE (v5.1)]
  // =========================================================================
  App.analyzeSeatingProblemsAndSolutions = function (dateVal, shiftName, basePattern, baseAlloc) {
    var cur = baseAlloc || App.allocateShiftSeating(dateVal, shiftName, basePattern);
    var problems = [];
    var conflictRooms = cur.roomsOut.filter(function (rd) { return rd.conflicts > 0; });
    var skippedRooms = cur.roomsOut.filter(function (rd) { return rd.skipped; });
    var unusedAutoRooms = cur.roomsOut.filter(function (rd) { return !rd.skipped && rd.count === 0; });

    if (cur.remaining > 0) {
      problems.push({
        type: "OVERFLOW",
        severity: "HIGH",
        text: "सीटें कम पड़ रही हैं: " + cur.remaining + " छात्र बिना सीट के शेष हैं।"
      });
    }
    if (cur.totalConflicts > 0) {
      problems.push({
        type: "CONFLICT",
        severity: "HIGH",
        text: conflictRooms.length + " कक्ष (" + conflictRooms.map(function (x) { return x.room.name + ": " + x.conflicts; }).join(", ") + ") में कुल " + cur.totalConflicts + " क्षैतिज टकराव जोड़े हैं।"
      });
    }
    if (cur.singleClassRooms > 0) {
      problems.push({
        type: "SINGLE_CLASS",
        severity: "MED",
        text: cur.singleClassRooms + " कक्ष में केवल एक ही कक्षा के छात्र बैठे हैं।"
      });
    }
    if (cur.slotWarnings && cur.slotWarnings.length > 0) {
      problems.push({
        type: "MANUAL_WARN",
        severity: "MED",
        text: cur.slotWarnings.length + " कक्ष में ग़लत/गैर-सक्रिय कक्षा की मैन्युअल एंट्री थी।"
      });
    }

    if (!problems.length) {
      return { hasProblems: false, problems: [], mathNote: "", options: [], current: cur };
    }

    // Pigeonhole Math Check across ALL school rooms
    var maxPoolSize = 0, maxPoolName = "";
    cur.activeClasses.forEach(function (cn) {
      var act = (cur.statsByCls[cn] && cur.statsByCls[cn].active) ? cur.statsByCls[cn].active : 0;
      if (act > maxPoolSize) { maxPoolSize = act; maxPoolName = "कक्षा " + cn; }
    });
    var totalSchoolCap = 0, totalSchoolOddMax = 0;
    App.state.rooms.forEach(function (rm) {
      var r = Math.max(1, parseInt(rm.rows, 10) || 7);
      var c = Math.max(1, parseInt(rm.cols, 10) || 5);
      var cap = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= r * c) ? parseInt(rm.maxSeats, 10) : (r * c);
      totalSchoolCap += cap;
      var cc = App.computeColumnCaps(r, c, cap);
      totalSchoolOddMax += Math.max(cc.oddCap, cc.evenCap);
    });

    var mathNote = "";
    if (cur.totalEligible > totalSchoolCap) {
      mathNote = "गणितीय सीमा: इस पारी में कुल " + cur.totalEligible + " छात्र हैं, जबकि विद्यालय के सभी " + App.state.rooms.length + " कमरों की कुल क्षमता केवल " + totalSchoolCap + " सीटें हैं (न्यूनतम " + (cur.totalEligible - totalSchoolCap) + " अतिरिक्त सीटों की आवश्यकता है)।";
    } else if (cur.activeClasses.length === 1 && cur.totalEligible > 12) {
      mathNote = "गणितीय सीमा: इस पारी में केवल 1 ही कक्षा (" + maxPoolName + ") का पेपर है, इसलिए बिना खाली सीट छोड़े 0 टकराव संभव नहीं है — नीचे सबसे सुरक्षित व्यवस्था विकल्प दिए गए हैं।";
    } else if (maxPoolSize > totalSchoolOddMax) {
      mathNote = "गणितीय सीमा: " + maxPoolName + " में " + maxPoolSize + " छात्र हैं, जबकि विद्यालय के सभी कमरों के विषम कॉलम मिलाकर अधिकतम " + totalSchoolOddMax + " सीटें ही बनती हैं — इसलिए कम से कम " + (maxPoolSize - totalSchoolOddMax) + " छात्रों का अगल-बगल बैठना अनिवार्य है।";
    }

    // Build candidate simulations
    var candidates = [];

    function pushSim(id, title, detail, setupSteps, simOverride, applyAction, disruptionPenalty) {
      var res = App.allocateShiftSeating(dateVal, shiftName, basePattern, simOverride);
      var improvesOverflow = res.remaining < cur.remaining;
      var improvesConflict = (res.remaining <= cur.remaining) && (res.totalConflicts < cur.totalConflicts);
      var improvesSingle = (res.remaining <= cur.remaining && res.totalConflicts <= cur.totalConflicts) && (res.singleClassRooms < cur.singleClassRooms);
      var improvesWarn = (res.remaining <= cur.remaining && res.totalConflicts <= cur.totalConflicts) && ((res.slotWarnings || []).length < (cur.slotWarnings || []).length);
      if (!improvesOverflow && !improvesConflict && !improvesSingle && !improvesWarn) return;

      var extraUsed = Math.max(0, res.usedRoomsCount - cur.usedRoomsCount);
      var score = (res.remaining * 100000) + (res.totalConflicts * 1000) + (extraUsed * 85) + (res.singleClassRooms * 35) + (disruptionPenalty || 0);
      var sig = res.remaining + "|" + res.totalConflicts + "|" + res.usedRoomsCount + "|" + res.roomsOut.map(function (x) { return x.count; }).join(",");

      candidates.push({
        id: id, title: title, detail: detail, setupSteps: setupSteps,
        simOverride: simOverride, applyAction: applyAction, alloc: res,
        score: score, sig: sig, extraUsed: extraUsed, isActionOnly: false
      });
    }

    // 1. Smart 2-Track Odd-Even Balancer (Same rooms — often gives instant 0 conflicts!)
    pushSim(
      "TWO_TRACK_SAME",
      "स्मार्ट 2-ट्रैक सम–विषम संतुलन लागू करें (कमरे वही रहेंगे)",
      "बिना अतिरिक्त कमरा बढ़ाए, कक्षाओं को 2 बराबर ट्रैक (विषम व सम कॉलम) में बाँटकर प्रत्येक कमरे का क्रम संतुलित करता है।",
      ["प्रयुक्त कक्ष: वही " + cur.usedRoomsCount + " कक्ष (कोई अतिरिक्त वीक्षक नहीं)", "इंजन: 2-ट्रैक सम–विषम ऑटो-फ़्लिप (A | B | A)", "लागू दायरा: केवल " + App.formatShortDate(dateVal) + " • " + shiftName],
      { twoTrack: true, antiAdjacent: "YES", flipRooms: "YES", avoidOrphan: "YES" },
      { kind: "SLOT_ADV", patch: { twoTrack: true, antiAdjacent: "YES", flipRooms: "YES", avoidOrphan: "YES" } },
      10
    );

    // 2. If manual skips caused overflow or conflicts -> Reset to Auto OR Unskip 1 best room
    if (skippedRooms.length > 0) {
      pushSim(
        "RESET_SKIP_AUTO",
        "मैन्युअल बंद (Skip) कमरे वापस ऑटो मोड पर खोलें",
        "सभी बंद कक्षों को पुनः उपलब्ध कराकर सॉफ्टवेयर को न्यूनतम कक्ष व 0-टकराव चुनने देता है।",
        ["Skip मोड: मैन्युअल → ऑटो मोड", "सभी " + App.state.rooms.length + " कक्ष आवश्यकतानुसार उपलब्ध"],
        { forceAutoSkip: true, twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" },
        { kind: "RESET_AUTO_AND_TWOTRACK" },
        20
      );

      // Try unskipping just 1 best skipped room
      skippedRooms.forEach(function (sr) {
        pushSim(
          "UNSKIP_" + sr.room.name,
          "केवल 1 बंद कक्ष (" + sr.room.name + " — " + sr.maxSeats + " सीट) खोलें",
          "बाकी बंद कमरे सुरक्षित रखते हुए केवल " + sr.room.name + " को इस पारी में सक्रिय करता है।",
          ["सक्रिय होगा: " + sr.room.name + " (" + sr.maxSeats + " सीट)", "2-ट्रैक सम–विषम संतुलन सहित"],
          { unskipRoomNames: [sr.room.name], twoTrack: true, antiAdjacent: "YES" },
          { kind: "UNSKIP_ONE", roomName: sr.room.name, twoTrack: true },
          25
        );
      });
    }

    // 3. Open +1 or +2 Extra Room (for cases like 30/11 Shift 1: 3 rooms -> 4 rooms = 0 conflicts!)
    if (unusedAutoRooms.length >= 1) {
      pushSim(
        "EXTRA_1_TWOTRACK",
        "1 अतिरिक्त कक्ष खोलें + 2-ट्रैक संतुलन (सबसे सुरक्षित 0-टकराव विकल्प)",
        "बड़ी कक्षा को अतिरिक्त विषम कॉलम देने के लिए 1 खाली कमरा और खोलकर सभी कमरों में संतुलित सीटिंग बनाता है।",
        ["अतिरिक्त कक्ष: +1 कमरा खुलेगा", "इंजन: 2-ट्रैक सम–विषम संतुलन", "लागू दायरा: केवल " + App.formatShortDate(dateVal) + " • " + shiftName],
        { extraRooms: cur.extraRoomsReq + 1, twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" },
        { kind: "SLOT_ADV", patch: { extraRooms: cur.extraRoomsReq + 1, twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" } },
        15
      );
      pushSim(
        "EXTRA_1_BALANCE",
        "1 अतिरिक्त कक्ष खोलें + बराबर बंटवारा (Auto-Balance)",
        "1 कमरा बढ़ाकर सभी सक्रिय कमरों में छात्रों को समान अनुपात में बाँटता है।",
        ["अतिरिक्त कक्ष: +1 कमरा", "वितरण: बराबर बंटवारा (Auto-Balance)"],
        { extraRooms: cur.extraRoomsReq + 1, distMode: "AUTO_BALANCE", twoTrack: true, antiAdjacent: "YES" },
        { kind: "SLOT_ADV", patch: { extraRooms: cur.extraRoomsReq + 1, distMode: "AUTO_BALANCE", twoTrack: true, antiAdjacent: "YES" } },
        28
      );
    }
    if (unusedAutoRooms.length >= 2) {
      pushSim(
        "EXTRA_2_TWOTRACK",
        "2 अतिरिक्त कक्ष खोलें + 2-ट्रैक संतुलन",
        "बहुत बड़ी एकल कक्षा होने पर 2 अतिरिक्त कमरे खोलकर अगल-बगल टकराव को न्यूनतम/शून्य करता है।",
        ["अतिरिक्त कक्ष: +2 कमरे खुलेंगे", "इंजन: 2-ट्रैक सम–विषम संतुलन"],
        { extraRooms: cur.extraRoomsReq + 2, twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" },
        { kind: "SLOT_ADV", patch: { extraRooms: cur.extraRoomsReq + 2, twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" } },
        35
      );
    }

    // 4. Distribution Mode Switches (Equal Balance / Sequential Fill / Best-Fit)
    if (cur.appliedDistMode !== "AUTO_BALANCE") {
      pushSim(
        "DIST_EQUAL",
        "वितरण बदलें: बराबर बंटवारा (Auto-Balance)",
        "हर सक्रिय कमरे में छात्रों को बराबर अनुपात में बाँटकर आखिरी कमरे का दबाव कम करता है।",
        ["कमरा वितरण: Auto-Balance (समान अनुपात)", "Anti-Adjacent व Flip सक्रिय"],
        { distMode: "AUTO_BALANCE", antiAdjacent: "YES", flipRooms: "YES", avoidOrphan: "YES" },
        { kind: "SLOT_ADV", patch: { distMode: "AUTO_BALANCE", antiAdjacent: "YES", flipRooms: "YES", avoidOrphan: "YES" } },
        22
      );
    }
    if (cur.appliedDistMode !== "SEQUENTIAL_FILL") {
      pushSim(
        "DIST_SEQ",
        "वितरण बदलें: कमरा 1 से क्रमवार भराव (Sequential Fill)",
        "कक्ष 1 से क्रमशः भरते हुए 2-ट्रैक संतुलन के साथ टकराव घटाता है।",
        ["कमरा वितरण: Sequential Fill (कक्ष 1 से क्रमवार)", "2-ट्रैक सम–विषम संतुलन"],
        { distMode: "SEQUENTIAL_FILL", twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" },
        { kind: "SLOT_ADV", patch: { distMode: "SEQUENTIAL_FILL", twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" } },
        26
      );
    }

    // 5. Pattern Switch: Checkerboard (Alternate Seat Mixing) & Strict Vertical
    if (cur.appliedPattern !== "CHECKERBOARD") {
      pushSim(
        "PAT_CHECKER",
        "पैटर्न बदलें: शतरंज क्रम (Alternate Seat Mixing)",
        "लाइन-वार के बजाय हर बगल की सीट पर बारी-बारी से अलग कक्षा बैठाकर टकराव कम करता है।",
        ["सीटिंग पैटर्न: शतरंज क्रम (Checkerboard)", "प्रयुक्त कक्ष: वही " + cur.usedRoomsCount + " कक्ष"],
        { pattern: "CHECKERBOARD", twoTrack: false, antiAdjacent: "YES", flipRooms: "YES" },
        { kind: "SLOT_ADV", patch: { pattern: "CHECKERBOARD", twoTrack: false, antiAdjacent: "YES", flipRooms: "YES" } },
        45
      );
    }

    // 6. Vocational Mode Switch (if vocational exam day)
    if (cur.hasVocInShift) {
      pushSim(
        "VOC_MIX_LINES",
        "वोकेशनल मोड बदलें: एक कक्ष में अलग लाइन (Mix Trade)",
        "Automobile और Electrical अलग प्रश्न-पत्र होने से अलग लाइनों में बैठकर टकराव शून्य करते हैं।",
        ["वोकेशनल मोड: Mix Trade (अलग-अलग लाइन)", "2-ट्रैक सम–विषम संतुलन"],
        { vocMode: "MIX_LINES", twoTrack: true, antiAdjacent: "YES" },
        { kind: "SLOT_ADV", patch: { vocMode: "MIX_LINES", twoTrack: true, antiAdjacent: "YES" } },
        18
      );
      pushSim(
        "VOC_SEP_ROOM",
        "वोकेशनल मोड बदलें: हर ट्रेड के अलग कक्ष (Separate Room)",
        "प्रत्येक ट्रेड (जैसे Auto अलग, Elec अलग) के छात्रों को अलग-अलग कमरों में बैठाता है।",
        ["वोकेशनल मोड: Separate Room per Trade", "एक कमरे में केवल एक ही ट्रेड का प्रश्न-पत्र"],
        { vocMode: "SEPARATE_ROOM", twoTrack: false, antiAdjacent: "YES" },
        { kind: "SLOT_ADV", patch: { vocMode: "SEPARATE_ROOM", twoTrack: false, antiAdjacent: "YES" } },
        30
      );
    }

    // 7. Hall Flex Capacity Tweak (if a hall >= 50 seats is used, test -2 / +2 seats)
    var bigHalls = cur.roomsOut.filter(function (rd) { return rd.count > 0 && rd.maxSeats >= 50; });
    if (bigHalls.length > 0 && cur.totalConflicts > 0) {
      var h0 = bigHalls[0];
      [-2, 2].forEach(function (delta) {
        var newC = Math.max(20, Math.min(150, h0.maxSeats + delta));
        if (newC === h0.maxSeats) return;
        var capMap = {};
        capMap[h0.room.name] = newC;
        pushSim(
          "HALL_CAP_" + newC,
          h0.room.name + " की क्षमता " + h0.maxSeats + " से " + newC + " सीट करें (Flex)",
          "बड़े हॉल की डेस्क संख्या थोड़ा समायोजित कर इस पारी में टकराव कम करता है।",
          [h0.room.name + " क्षमता: " + h0.maxSeats + " → " + newC + " सीट (केवल इस पारी हेतु)", "2-ट्रैक सम–विषम संतुलन"],
          { roomCapOverrides: capMap, twoTrack: true, antiAdjacent: "YES" },
          { kind: "SLOT_ADV", patch: { roomCapOverrides: capMap, twoTrack: true, antiAdjacent: "YES" } },
          32
        );
      });
    }

    // 8. Clear Invalid Manual Class Entries if slotWarnings exist
    if (cur.slotWarnings && cur.slotWarnings.length > 0) {
      pushSim(
        "CLEAR_MANUAL_SLOT",
        "इस पारी की अमान्य मैन्युअल कक्षा एंट्री साफ़ कर AUTO करें",
        "जिन कमरों में गैर-सक्रिय कक्षा लिखी थी उन्हें साफ़ करके इस पारी की असली कक्षाओं के लिए AUTO मोड सेट करता है।",
        ["सभी अमान्य मैन्युअल एंट्री हटेंगी", "केवल इस पारी (" + shiftName + ") के कक्ष AUTO होंगे"],
        { clearManualSlot: true, twoTrack: true, antiAdjacent: "YES" },
        { kind: "CLEAR_MANUAL_SLOT" },
        12
      );
    }

    // Deduplicate by identical outcome signature (keep lowest score / cleanest)
    candidates.sort(function (a, b) { return a.score - b.score; });
    var unique = [], seenSig = {};
    candidates.forEach(function (cand) {
      if (!seenSig[cand.sig]) {
        seenSig[cand.sig] = true;
        unique.push(cand);
      }
    });
    var topOptions = unique.slice(0, 4);

    // 9. Action-only practical fallbacks when seats still overflow or conflicts are mathematically unavoidable
    if (cur.totalEligible > totalSchoolCap) {
      var deficit = cur.totalEligible - totalSchoolCap;
      var suggestCap = Math.max(20, Math.min(80, Math.ceil(deficit / 5) * 5));
      topOptions.unshift({
        id: "ADD_NEW_ROOM_" + suggestCap,
        title: "नया अतिरिक्त कक्ष जोड़ें (" + suggestCap + " सीट) — कुल क्षमता बढ़ाने हेतु",
        detail: "स्कूल के सभी कक्ष मिलाकर भी " + deficit + " सीटें कम हैं; 1 क्लिक में " + suggestCap + " सीट का नया कक्ष जोड़कर सभी छात्र बैठाएँ।",
        setupSteps: ["नया कक्ष जुड़ेगा: " + suggestCap + " सीट (Auto-Grid सहित)", "सभी " + cur.totalEligible + " छात्र पूरे बैठ जाएँगे"],
        applyAction: { kind: "ADD_EXTRA_ROOM", seats: suggestCap },
        alloc: null,
        isActionOnly: true,
        badgeOverride: "अति आवश्यक"
      });
    } else if (cur.totalConflicts > 0 && (!topOptions.length || topOptions[0].alloc.totalConflicts > 0)) {
      topOptions.push({
        id: "SET_2_INVIG_CONFLICT",
        title: "टकराव वाले कक्षों (" + conflictRooms.map(function (x) { return x.room.name; }).join(", ") + ") में 2 वीक्षक तय करें",
        detail: "जहाँ गणितीय कारण से कुछ टकराव अनिवार्य हैं, वहाँ सख़्त निगरानी हेतु उन कमरों में 2-2 वीक्षक लॉक कर देता है।",
        setupSteps: ["प्रभावित कक्षों में वीक्षक: Auto/1 → 2 वीक्षक", "वीक्षण ड्यूटी आदेश (Tab 7) स्वतः अपडेट होगा"],
        applyAction: { kind: "SET_TWO_INVIG", roomNames: conflictRooms.map(function (x) { return x.room.name; }) },
        alloc: cur,
        isActionOnly: true,
        badgeOverride: "ज़मीनी सुरक्षा"
      });
    }

    return {
      hasProblems: true,
      problems: problems,
      mathNote: mathNote,
      options: topOptions.slice(0, 4),
      current: cur
    };
  };

  App.applySmartSolution = function (dateVal, shiftName, optionObj) {
    if (!optionObj || !optionObj.applyAction) return false;
    var act = optionObj.applyAction;
    if (App.pushUndoSnapshot) App.pushUndoSnapshot("स्मार्ट समाधान: " + optionObj.title);

    if (act.kind === "SLOT_ADV") {
      App.setSlotAdvConfig(dateVal, shiftName, act.patch || {});
      return true;
    }
    if (act.kind === "RESET_AUTO_AND_TWOTRACK") {
      App.resetSlotConfigToAuto(dateVal, shiftName);
      App.setSlotAdvConfig(dateVal, shiftName, { twoTrack: true, antiAdjacent: "YES", flipRooms: "YES" });
      return true;
    }
    if (act.kind === "UNSKIP_ONE") {
      App.toggleRoomSkipForDate(dateVal, act.roomName, false, shiftName);
      if (act.twoTrack) App.setSlotAdvConfig(dateVal, shiftName, { twoTrack: true, antiAdjacent: "YES" });
      return true;
    }
    if (act.kind === "CLEAR_MANUAL_SLOT") {
      App.state.rooms.forEach(function (rm) {
        App.setRoomSlotConfig(dateVal, shiftName, rm.name, { mode: "AUTO", pair: "", colClasses: [] });
      });
      App.setSlotAdvConfig(dateVal, shiftName, { twoTrack: true, antiAdjacent: "YES" });
      return true;
    }
    if (act.kind === "ADD_EXTRA_ROOM") {
      var cap = Math.max(12, Math.min(150, parseInt(act.seats, 10) || 35));
      var g = App.suggestAutoGrid(cap);
      var n = App.state.rooms.length + 1;
      App.state.rooms.push({
        name: "Room No. " + String(n).padStart(2, "0"),
        wing: cap >= 50 ? "Hall" : "Extra",
        rows: g.rows, cols: g.cols, maxSeats: cap,
        mode: "AUTO", pair: "", colClasses: [], invigCount: "AUTO"
      });
      App.setSlotAdvConfig(dateVal, shiftName, { twoTrack: true, antiAdjacent: "YES" });
      return true;
    }
    if (act.kind === "SET_TWO_INVIG") {
      var rNames = Array.isArray(act.roomNames) ? act.roomNames : [];
      App.state.rooms.forEach(function (rm) {
        if (rNames.indexOf(rm.name) !== -1) rm.invigCount = "2";
      });
      return true;
    }
    return false;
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


  // =========================================================================
  // [v6.0 ALL-DATES HEALTH X-RAY & 1-SECOND STUDENT/ROLL FINDER]
  // =========================================================================

  // =========================================================================
  // [CORE 5: MASTER LOGIC CHECKER (v7.4)]
  // Validates every shift allocation: no duplicate rolls, no unseated overflow,
  // clean column-wise continuity, and accurate conflict recount.
  // =========================================================================
  App.runMasterAllocationChecker = function (alloc) {
    if (!alloc || !Array.isArray(alloc.roomsOut)) return { ok: false, issues: ["No alloc"] };
    var seenRolls = {};
    var issues = [];
    var recountedTotal = 0;
    var recountedConflicts = 0;

    alloc.roomsOut.forEach(function (rd) {
      if (!rd || rd.skipped || !rd.count) return;
      var roomCount = 0;
      for (var r = 0; r < rd.rows; r++) {
        for (var c = 0; c < rd.cols; c++) {
          var st = rd.matrix[r] && rd.matrix[r][c];
          if (!st) continue;
          roomCount++;
          var key = String(st.cls) + "|" + String(st.roll) + "|" + String(st.trade || "");
          if (seenRolls[key]) {
            issues.push("Duplicate roll in " + rd.room.name + ": " + key);
          }
          seenRolls[key] = true;
        }
      }
      if (roomCount !== rd.count) {
        issues.push("Count mismatch in " + rd.room.name + ": " + roomCount + " vs " + rd.count);
      }
      recountedTotal += roomCount;
      var cr = App.recomputeRoomConflicts(rd.matrix, rd.rows, rd.cols, rd.benchType || "SINGLE");
      rd.conflicts = cr.conflicts;
      rd.conflictCells = cr.conflictCells;
      recountedConflicts += cr.conflicts;
    });

    if (alloc.remaining > 0) {
      issues.push("Unseated students remaining: " + alloc.remaining);
    }
    alloc.totalSeated = recountedTotal;
    alloc.totalConflicts = recountedConflicts;
    alloc.masterCheck = { ok: issues.length === 0, issues: issues };
    return alloc.masterCheck;
  };

  App.getAllDatesHealthSummary = function () {
    var dates = App.getUniqueExamDates();
    var pat = (App.state.ui && App.state.ui.defaultPattern) || "VERTICAL_CONT";
    var rows = [];
    dates.forEach(function (d) {
      ["प्रथम पारी", "द्वितीय पारी"].forEach(function (sh) {
        var meta = App.getShiftMeta(d, sh);
        if (!meta.classes || !meta.classes.length) return;
        var al = App.allocateShiftSeating(d, sh, pat);
        rows.push({
          date: d,
          shortDate: App.formatShortDate(d),
          shift: sh,
          classes: meta.classes.join(", "),
          total: al.totalEligible,
          seated: al.totalSeated,
          remaining: al.remaining,
          rooms: al.usedRoomsCount,
          conflicts: al.totalConflicts,
          flexCount: (al.autoFlexApplied || []).length
        });
      });
    });
    return rows;
  };

  App.findStudentSeat = function (queryStr, dateVal, shiftName) {
    var q = String(queryStr || "").trim().toLowerCase();
    if (!q) return [];
    var dVal = dateVal || (App.state.ui && App.state.ui.prDate) || App.getUniqueExamDates()[0] || "";
    var pat = (App.state.ui && App.state.ui.defaultPattern) || "VERTICAL_CONT";
    var shifts = shiftName ? [shiftName] : ["प्रथम पारी", "द्वितीय पारी"];
    var hits = [];
    shifts.forEach(function (sh) {
      var al = App.allocateShiftSeating(dVal, sh, pat);
      al.roomsOut.forEach(function (rd) {
        if (!rd.count) return;
        for (var c = 0; c < rd.cols; c++) {
          for (var r = 0; r < rd.rows; r++) {
            var st = rd.matrix[r][c];
            if (!st) continue;
            var hay = (String(st.roll || "") + " " + String(st.name || "") + " " + String(st.srno || "")).toLowerCase();
            if (hay.indexOf(q) !== -1) {
              hits.push({
                date: dVal,
                shift: sh,
                roomName: rd.room.name,
                wing: rd.room.wing || "",
                floor: rd.floor || "GROUND",
                line: c + 1,
                row: r + 1,
                roll: st.roll,
                cls: st.cls,
                sec: st.sec || "A",
                name: st.name || "",
                father: st.father || "",
                trade: st.trade || "",
                subject: st.trade ? ("Voc: " + st.trade) : ((al.subjByCls && al.subjByCls[st.cls]) || "")
              });
            }
          }
        }
      });
    });
    return hits.slice(0, 12);
  };

})(window.ExamApp = window.ExamApp || {});
