(function (App) {
  "use strict";

  // =========================================================================
  // [CORE 1: STATE, SAFE BINDERS, STORAGE & UNIVERSAL BLANK/DEMO PRESETS]
  // =========================================================================
  App.STORAGE_KEY = "master_exam_seating_offline_v1";

  App.$ = function (id) { return document.getElementById(id); };

  App.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  App.deepClone = function (obj) { return JSON.parse(JSON.stringify(obj)); };

  var toastTimer = null;
  App.showToast = function (msg) {
    var box = App.$("toastBox");
    if (!box) return;
    box.textContent = msg;
    box.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.style.display = "none"; }, 3000);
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
    { trade: "Automobile", keys: ["automobile", "automotive"] },
    { trade: "Health Care", keys: ["health care", "healthcare"] },
    { trade: "IT", keys: ["information technology", "it/ites", "ites", "it & ites", "it /", "vocational: it"] },
    { trade: "Beauty and Wellness", keys: ["beauty", "wellness"] },
    { trade: "Security", keys: ["security"] },
    { trade: "Travel and Tourism", keys: ["travel", "tourism"] },
    { trade: "Retail", keys: ["retail"] },
    { trade: "Electrical & Electronics", keys: ["electrical", "electronics", "hardware"] },
    { trade: "Micro Irrigation", keys: ["micro irrigation", "irrigation"] },
    { trade: "Apparel Made-up & Home Furnishing", keys: ["apparel", "made-up", "made up", "home furnishing", "furnishing"] }
  ];

  App.normalizeVocationalTrade = function (rawText) {
    var t = String(rawText || "").replace(/[^a-zA-Z0-9&/\s\-]/g, " ").toLowerCase();
    for (var i = 0; i < App.VOC_TRADE_KEYWORDS.length; i++) {
      var item = App.VOC_TRADE_KEYWORDS[i];
      for (var k = 0; k < item.keys.length; k++) {
        if (t.indexOf(item.keys[k]) !== -1) return item.trade;
      }
    }
    if (/\bit\b/.test(t)) return "IT";
    return "";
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
        : App.ALL_VOCATIONAL_TRADES.slice();
      return { isVoc: true, mode: "ALL_ACTIVE", trades: activeT };
    }
    return { isVoc: false, trades: [] };
  };

  // Fictional Universal Demo Data (Safe for sharing across Rajasthan schools!)
  App.DEFAULT_STATE = {
    profile: {
      schoolHi: "राजकीय उच्च माध्यमिक विद्यालय, आदर्श नगर",
      schoolEn: "GSSS ADARSH NAGAR",
      exam: "अर्द्ध वार्षिक परीक्षा 2026-27",
      session: "2026-27",
      block: "आदर्श ब्लॉक",
      district: "जयपुर",
      state: "राजस्थान",
      peeo: "GSSS ADARSH NAGAR",
      nic: "100001",
      udise: "08000000001",
      ddo: "10001",
      boardCode: "1100001",
      principal: "प्रधानाचार्य",
      superintendent: "श्री रमेश शर्मा",
      incharge: "श्री सुरेश वर्मा",
      streamPreset: "SCIENCE",
      selectedSubjects: App.STREAM_PRESETS.SCIENCE.slice(),
      customSubjects: "",
      vocationalTrades: []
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
      { name: "Room No. 01", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [] },
      { name: "Room No. 02", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "11,9", colClasses: [] },
      { name: "Room No. 03", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [] },
      { name: "Room No. 04", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,10", colClasses: [] },
      { name: "Room No. 05", wing: "Hall", rows: 9, cols: 8, maxSeats: 69, mode: "AUTO", pair: "9,11,7", colClasses: [] },
      { name: "Room No. 06", wing: "Hall", rows: 11, cols: 5, maxSeats: 55, mode: "AUTO", pair: "7,9", colClasses: [] },
      { name: "Room No. 07", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "9,11", colClasses: [] },
      { name: "Room No. 10", wing: "East", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "6,9", colClasses: [] }
    ],
    staff: [
      { name: "श्री रमेश शर्मा", post: "Principal / व्याख्याता", subject: "अंग्रेजी", tier: "EXEMPT_SUPER" },
      { name: "श्री सुरेश वर्मा", post: "व्याख्याता (I Gr.)", subject: "रसायन विज्ञान", tier: "EXEMPT_INCHARGE" },
      { name: "सुश्री पूजा मीणा", post: "वरिष्ठ अध्यापक (II Gr.)", subject: "विज्ञान", tier: "INVIGILATOR" },
      { name: "श्री महेश पाटीदार", post: "अध्यापक (III Gr.) L-2", subject: "गणित/विज्ञान", tier: "INVIGILATOR" },
      { name: "श्रीमती कविता जोशी", post: "अध्यापक (III Gr.) L-2", subject: "हिन्दी", tier: "INVIGILATOR" },
      { name: "श्री दिनेश चौहान", post: "अध्यापक (III Gr.) L-1", subject: "सामान्य", tier: "INVIGILATOR" },
      { name: "श्रीमती सुनीता पटेल", post: "अध्यापक (III Gr.) L-2", subject: "सामाजिक विज्ञान", tier: "INVIGILATOR" },
      { name: "श्री राजेन्द्र सिंह", post: "अध्यापक (III Gr.) L-2", subject: "संस्कृत", tier: "INVIGILATOR" },
      { name: "सुश्री अंजलि जैन", post: "प्रयोगशाला सहायक", subject: "विज्ञान", tier: "INVIGILATOR" },
      { name: "श्री प्रकाश कुमार", post: "अध्यापक (III Gr.) L-1", subject: "सामान्य", tier: "INVIGILATOR" },
      { name: "श्री विक्रम सिंह", post: "अध्यापक (III Gr.) L-2", subject: "अंग्रेजी", tier: "INVIGILATOR" },
      { name: "श्री मोहन लाल", post: "चतुर्थ श्रेणी कर्मचारी", subject: "—", tier: "CLASS4" }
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
      prDate: "2026-12-05",
      prDateLabel: "",
      prShift: "प्रथम पारी",
      prPattern: "VERTICAL_CONT",
      prFormat: "ROOMS_COMBINED",
      prRoomPageBreak: "YES",
      prShowClassTag: "NO",
      dutyHallInvig: "2",
      dutyRotateSeed: 0,
      attendancePresent: {}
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
    blank.profile.incharge = "";
    blank.classes = ["6", "7", "8", "9", "10", "11", "12"].map(function (c) {
      return { cls: c, sec: "A", boys: 0, girls: 0, bgtTotal: 0, start: parseInt(c, 10) * 100 + 1, end: 0, nso: "", exactRolls: null };
    });
    blank.roster = [];
    blank.vocational = [];
    blank.profile.vocationalTrades = [];
    blank.staff = [];
    blank.ui.attendancePresent = {};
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
      return Object.assign({ name: "Room", wing: "Main", rows: 7, cols: 5, maxSeats: 35, mode: "AUTO", pair: "", colClasses: [] }, r);
    }) : base.rooms;
    var mergedStaff = Array.isArray(src.staff) ? src.staff.map(function (st) {
      return Object.assign({ name: "", post: "", subject: "—", tier: "INVIGILATOR" }, st);
    }) : base.staff;

    return {
      profile: Object.assign(base.profile, src.profile || {}),
      classes: mergedClasses,
      roster: Array.isArray(src.roster) ? src.roster : [],
      vocational: Array.isArray(src.vocational) ? src.vocational : [],
      timetable: Array.isArray(src.timetable) ? src.timetable : base.timetable,
      rooms: mergedRooms,
      staff: mergedStaff,
      ui: Object.assign(base.ui, src.ui || {})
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
    var classes = [], timings = [], subjByCls = {};
    activeTT.forEach(function (t) {
      if (classes.indexOf(t.cls) === -1) classes.push(t.cls);
      if (t.time && timings.indexOf(t.time) === -1) timings.push(t.time);
      subjByCls[t.cls] = subjByCls[t.cls] ? (subjByCls[t.cls] + ", " + t.subject) : t.subject;
    });
    classes.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    return { classes: classes, timing: timings.join(" / "), subjByCls: subjByCls };
  };

  // Auto Date-Grouping: Groups exam dates that share identical classes in 1st & 2nd shift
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
  // [CORE 3: AUTO-GRID CALCULATOR, STUDENT POOLS & ANTI-ADJACENT SEATING]
  // =========================================================================
  App.suggestAutoGrid = function (capacity) {
    var cap = Math.max(1, parseInt(capacity, 10) || 35);
    var presets = {
      16: [4,4], 20: [5,4], 24: [6,4], 25: [5,5], 28: [7,4], 30: [6,5], 32: [8,4],
      35: [7,5], 36: [6,6], 40: [8,5], 42: [7,6], 45: [9,5], 48: [8,6], 50: [10,5],
      55: [11,5], 60: [10,6], 64: [8,8], 65: [9,8], 67: [9,8], 69: [9,8], 70: [10,7], 72: [9,8]
    };
    if (presets[cap]) return { rows: presets[cap][0], cols: presets[cap][1] };
    var best = { rows: Math.ceil(cap / 5), cols: 5, waste: 999 };
    for (var cols = 4; cols <= 8; cols++) {
      var rows = Math.ceil(cap / cols);
      if (rows < 3 || rows > 14) continue;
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

  App.buildActiveStudentPools = function () {
    var pools = {}, nsoByCls = {}, statsByCls = {};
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
            pools[cn].push({ cls: cn, sec: c.sec || "A", roll: String(rStr), numRoll: rNum });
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
            pools[cn].push({ cls: cn, sec: c.sec || "A", roll: rStr, numRoll: rNum });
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

    // Group by trade so different trades get separate pool keys (different question papers!)
    var byTrade = {}, tradeOrder = [], boys = 0, girls = 0, unlinkedRolls = 0;
    filtered.forEach(function (v) {
      var tr = v.trade || "Vocational";
      if (!byTrade[tr]) { byTrade[tr] = []; tradeOrder.push(tr); }
      var hasRoll = Boolean(v.roll && String(v.roll).trim() !== "");
      if (!hasRoll) unlinkedRolls++;
      var rollDisp = hasRoll ? String(v.roll).trim() : ("SR-" + String(v.srno || ""));
      var numR = parseInt(hasRoll ? v.roll : v.srno, 10) || 0;
      if (v.gender === "Female") girls++; else if (v.gender === "Male") boys++;
      byTrade[tr].push({
        cls: String(clsStr),
        sec: v.sec || "A",
        roll: rollDisp,
        numRoll: numR,
        srno: String(v.srno || ""),
        name: v.name || "",
        trade: tr
      });
    });

    tradeOrder.forEach(function (tr) {
      byTrade[tr].sort(function (a, b) { return a.numRoll - b.numRoll; });
    });

    return {
      byTrade: byTrade,
      tradeOrder: tradeOrder,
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
      var firstNum = arr[0].numRoll, lastNum = arr[arr.length - 1].numRoll;
      var skippedNso = grp.trade ? [] : (nsoByCls[cn] || []).filter(function (x) {
        return x.numRoll >= firstNum && x.numRoll <= lastNum;
      }).map(function (x) { return x.roll; });
      return {
        cls: cn,
        trade: grp.trade,
        firstRoll: arr[0].roll,
        lastRoll: arr[arr.length - 1].roll,
        range: arr[0].roll + "-" + arr[arr.length - 1].roll,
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

    // Trade-aware pool expansion for Vocational exams (excludes Non-Vocational students!)
    var activeClasses = [];
    var vocUnlinkedCount = 0;
    var vocTradeTotals = {};

    rawActiveClasses.forEach(function (cn) {
      var vf = App.detectVocationalFilter(meta.subjByCls[cn]);
      if (vf.isVoc) {
        var vInfo = App.getVocationalClassPool(cn, vf.trades);
        if (vInfo && vInfo.total > 0) {
          vocUnlinkedCount += vInfo.unlinkedRolls;
          vInfo.tradeOrder.forEach(function (tr) {
            var pKey = cn + "::" + tr;
            pools[pKey] = vInfo.byTrade[tr].slice();
            activeClasses.push(pKey);
            vocTradeTotals[tr] = (vocTradeTotals[tr] || 0) + vInfo.byTrade[tr].length;
          });
          // Adjust shift-specific registered stats for PEEO attendance report
          statsByCls[cn] = {
            boys: vInfo.boys,
            girls: vInfo.girls,
            bgtTotal: vInfo.total,
            total: vInfo.total,
            active: vInfo.total,
            nsoCount: 0
          };
          return;
        }
      }
      activeClasses.push(cn);
    });

    var totalEligible = 0;
    activeClasses.forEach(function (c) { totalEligible += (pools[c] ? pools[c].length : 0); });

    function pickNextAvailable(preferList, startIdx, roomQuota) {
      for (var i = 0; i < preferList.length; i++) {
        var cand = preferList[(startIdx + i) % preferList.length];
        var hasLeft = pools[cand] && pools[cand].length > 0;
        var withinQuota = !roomQuota || roomQuota[cand] == null || roomQuota[cand] > 0;
        if (hasLeft && withinQuota) return cand;
      }
      // Fallback ignoring soft quota
      for (var j = 0; j < preferList.length; j++) {
        var cand2 = preferList[(startIdx + j) % preferList.length];
        if (pools[cand2] && pools[cand2].length > 0) return cand2;
      }
      return "";
    }

    var roomsOut = [], totalSeated = 0;

    for (var rIdx = 0; rIdx < App.state.rooms.length; rIdx++) {
      var rm = App.state.rooms[rIdx];
      var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
      var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
      var gridTotal = rows * cols;
      var maxSeats = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= gridTotal) ? parseInt(rm.maxSeats, 10) : gridTotal;

      var matrix = [];
      for (var rr = 0; rr < rows; rr++) {
        var rArr = [];
        for (var cc = 0; cc < cols; cc++) rArr.push(null);
        matrix.push(rArr);
      }

      var totalRemainingNow = 0;
      activeClasses.forEach(function (c) { totalRemainingNow += (pools[c] ? pools[c].length : 0); });

      var liveClasses = activeClasses.filter(function (c) { return pools[c] && pools[c].length > 0; });
      liveClasses.sort(function (a, b) { return (pools[b].length - pools[a].length); });

      var roomClassList = [];
      if (rm.mode === "MANUAL_PAIR") {
        roomClassList = String(rm.pair || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      } else {
        roomClassList = liveClasses.length ? liveClasses.slice() : activeClasses.slice();
      }
      if (flipRooms && rIdx % 2 === 1 && roomClassList.length >= 2 && rm.mode !== "MANUAL_COLS") {
        roomClassList = roomClassList.slice(1).concat(roomClassList[0]);
      }

      // Proportional Partner Quota for Anti-Adjacent Balancing in AUTO mode
      var roomQuota = null;
      if (antiAdjacent && rm.mode === "AUTO" && liveClasses.length >= 2 && totalRemainingNow > maxSeats) {
        roomQuota = {};
        var seatsTarget = Math.min(maxSeats, totalRemainingNow);
        liveClasses.forEach(function (c) {
          var exactShare = Math.round(seatsTarget * (pools[c].length / totalRemainingNow));
          roomQuota[c] = Math.max(Math.min(pools[c].length, rows), exactShare);
        });
      }

      var seatedInRoom = [], colLabels = [], seatsPlaced = 0;

      if (pattern === "CHECKERBOARD") {
        var cbIdx = 0;
        for (var c1 = 0; c1 < cols; c1++) {
          colLabels.push("Mix");
          for (var r1 = 0; r1 < rows; r1++) {
            if (seatsPlaced >= maxSeats) break;
            var clsPick = pickNextAvailable(roomClassList, cbIdx, roomQuota) || pickNextAvailable(activeClasses, cbIdx, null);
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
            var seqCls = pickNextAvailable(roomClassList, 0, null) || pickNextAvailable(activeClasses, 0, null);
            if (seqCls && pools[seqCls] && pools[seqCls].length) {
              var st2 = pools[seqCls].shift();
              matrix[r2][c2] = st2; seatedInRoom.push(st2); seatsPlaced++;
            }
          }
        }
      } else {
        var pairForRoom = (rm.mode === "AUTO" && roomClassList.length >= 2) ? roomClassList.slice(0, 2) : roomClassList;
        for (var col = 0; col < cols; col++) {
          var chosenColCls = "";
          if (rm.mode === "MANUAL_COLS") {
            var manualC = (rm.colClasses && rm.colClasses[col]) ? rm.colClasses[col] : "";
            if (manualC && manualC !== "EMPTY") chosenColCls = manualC;
          } else {
            chosenColCls = pickNextAvailable(pairForRoom, col, roomQuota) ||
                           pickNextAvailable(roomClassList, col, roomQuota) ||
                           pickNextAvailable(activeClasses, col, null);
          }
          colLabels.push(chosenColCls ? (chosenColCls.indexOf("::") !== -1 ? ("Cl-" + chosenColCls.split("::")[0] + " " + chosenColCls.split("::")[1].slice(0, 4)) : ("Cl-" + chosenColCls)) : "—");

          for (var row = 0; row < rows; row++) {
            if (seatsPlaced >= maxSeats) break;
            var seatCls = chosenColCls;
            if (pattern === "VERTICAL_CONT" && (!seatCls || !pools[seatCls] || pools[seatCls].length === 0)) {
              seatCls = pickNextAvailable(roomClassList, col + 1, roomQuota) || pickNextAvailable(activeClasses, 0, null);
            }
            if (seatCls && pools[seatCls] && pools[seatCls].length > 0) {
              var student = pools[seatCls].shift();
              if (roomQuota && roomQuota[seatCls] > 0) roomQuota[seatCls]--;
              matrix[row][col] = student; seatedInRoom.push(student); seatsPlaced++;
            }
          }
        }
      }

      totalSeated += seatedInRoom.length;
      var sumRows = App.summarizeRoomAlloc(seatedInRoom, nsoByCls);
      roomsOut.push({
        room: rm, rows: rows, cols: cols, maxSeats: maxSeats,
        matrix: matrix, colLabels: colLabels, count: seatedInRoom.length,
        summaryRows: sumRows,
        singleClassWarn: (sumRows.length === 1 && seatedInRoom.length > rows)
      });
    }

    var remaining = 0;
    activeClasses.forEach(function (c) { remaining += (pools[c] ? pools[c].length : 0); });

    return {
      date: dateVal, shiftName: shiftName, timing: meta.timing,
      activeClasses: rawActiveClasses, poolKeys: activeClasses, subjByCls: meta.subjByCls, statsByCls: statsByCls,
      vocUnlinkedCount: vocUnlinkedCount, vocTradeTotals: vocTradeTotals,
      totalEligible: totalEligible, totalSeated: totalSeated, remaining: remaining, roomsOut: roomsOut
    };
  };

  // =========================================================================
  // [CORE 4: 3-TIER INVIGILATION DUTY ALLOCATION ENGINE]
  // =========================================================================
  App.generateDutyRoster = function (alloc) {
    var staff = Array.isArray(App.state.staff) ? App.state.staff : [];
    var hallInvigCount = parseInt(App.state.ui.dutyHallInvig, 10) === 1 ? 1 : 2;
    var seed = Math.max(0, parseInt(App.state.ui.dutyRotateSeed, 10) || 0);

    var tier1Exempt = staff.filter(function (s) { return s.tier && s.tier.indexOf("EXEMPT") === 0; });
    var tier2Pool = staff.filter(function (s) { return s.tier === "INVIGILATOR"; });
    var tier3Class4 = staff.filter(function (s) { return s.tier === "CLASS4"; });

    // Rotate invigilators by seed + shift offset
    var shiftOff = alloc.shiftName === "द्वितीय पारी" ? 2 : 0;
    var rotated = tier2Pool.slice();
    if (rotated.length > 1) {
      var shiftBy = (seed + shiftOff) % rotated.length;
      rotated = rotated.slice(shiftBy).concat(rotated.slice(0, shiftBy));
    }

    var activeRooms = alloc.roomsOut.filter(function (rd) { return rd.count > 0; });
    var cursor = 0;
    var roomAssignments = activeRooms.map(function (rd) {
      var needed = rd.maxSeats >= 50 ? hallInvigCount : 1;
      var assigned = [];
      for (var k = 0; k < needed; k++) {
        if (cursor < rotated.length) {
          assigned.push(rotated[cursor++]);
        } else {
          assigned.push({ name: "— (रिक्त / अतिरिक्त वीक्षक लगाएँ)", post: "", subject: "" });
        }
      }
      return {
        roomName: rd.room.name,
        wing: rd.room.wing || "",
        students: rd.count,
        classesText: rd.summaryRows.map(function (sr) { return sr.cls + "th" + (sr.trade ? ("-" + sr.trade) : "") + " (" + sr.range + ")"; }).join(", "),
        invigilators: assigned
      };
    });

    var relievers = rotated.slice(cursor);
    return {
      alloc: alloc,
      tier1Exempt: tier1Exempt,
      roomAssignments: roomAssignments,
      relievers: relievers,
      tier3Class4: tier3Class4
    };
  };

})(window.ExamApp = window.ExamApp || {});
