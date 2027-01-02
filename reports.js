(function (App) {
  "use strict";

  var $ = App.$;
  var on = App.on;
  var esc = App.esc;
  var inlineUploadTargetIndex = -1;
  var seatMapFilter = "ALL";
  var seatMapStore = {};
  var smartSolverStore = {};
  var smartSolverSelected = { rm: 0, pr: -1, stu: -1, duty: -1 };
  var smartSolverShowMap = { rm: false, pr: false };
  var zoomSwapState = null;
  var patternModalTarget = "rmDefaultPattern";

  // =========================================================================
  // [UI 1: NAVIGATION & SYSTEM HEALTH CHECK]
  // =========================================================================
  App.switchTab = function (tabId) {
    App.state.ui.activeTab = tabId;
    var pages = document.querySelectorAll(".tab-page");
    var btns = document.querySelectorAll(".tab-btn");
    for (var i = 0; i < pages.length; i++) pages[i].classList.remove("active");
    for (var j = 0; j < btns.length; j++) btns[j].classList.toggle("active", btns[j].getAttribute("data-tab") === tabId);
    var target = $("tab-" + tabId);
    if (target) target.classList.add("active");
    if (tabId === "rooms") renderRoomsTab();
    if (tabId === "print") { fillPrintSelectors(); renderPrintOutput(); }
    if (tabId === "duty") renderDutyTab();
    if (tabId === "examday") renderExamDayTab();
    if ($("btnTopHomeBack")) $("btnTopHomeBack").style.display = (tabId === "instructions") ? "none" : "inline-flex";
    var activeSbBtn = document.querySelector(".sidebar .tab-btn.active");
    if (activeSbBtn && activeSbBtn.closest) {
      var pGrp = activeSbBtn.closest(".sb-group");
      if (pGrp) pGrp.classList.remove("collapsed");
    }
    if ($("advMenuPop")) $("advMenuPop").style.display = "none";
    window.scrollTo(0, 0);
  };

  function runSystemHealthCheck() {
    var tabs = document.querySelectorAll(".tab-page").length;
    var inIframe = false;
    try { inIframe = window.self !== window.top; } catch (e) { inIframe = true; }
    var storageOk = App.safeStorageSet("__health_test__", "1");
    if (storageOk) App.safeStorageRemove("__health_test__");
    var pdfReady = Boolean(window.pdfjsLib);
    var xlsxReady = Boolean(window.XLSX);

    if ($("iframePrintNotice")) $("iframePrintNotice").style.display = inIframe ? "block" : "none";
    if ($("healthCheckBox")) {
      $("healthCheckBox").innerHTML =
        "✅ 5-फ़ाइल मॉड्यूलर जाँच (v10): <strong>" + tabs + "/7 टैब्स सक्रिय</strong> | " +
        "Save स्टोरेज: <strong>" + (storageOk ? "सक्रिय" : "सीमित") + "</strong> | " +
        "Print इंजन: <strong>14 A4 प्रपत्र + लाइव प्रीव्यू Ready" + (inIframe ? " (Iframe Popup)" : "") + "</strong> | " +
        "Hybrid रीडर: PDF " + (pdfReady ? "✅" : "⏳") + " • Excel " + (xlsxReady ? "✅" : "⏳");
    }
    if (App.updateUndoButton) App.updateUndoButton();
  }

  // =========================================================================
  // [UI 2: TABS 1 TO 5 RENDERERS]
  // =========================================================================
  function renderHeaderAndDash() {
    var p = App.state.profile;
    $("hdrSchool").textContent = p.schoolHi || p.schoolEn || "नया विद्यालय (प्रोफ़ाइल / BGT भरें)";
    $("hdrSub").textContent = [p.exam, p.block ? ("ब्लॉक: " + p.block) : "", p.district ? ("जिला: " + p.district) : "", p.nic ? ("NIC: " + p.nic) : ""].filter(Boolean).join(" • ") || "स्टेट-लेवल यूनिवर्सल मॉड्यूलर परीक्षा प्रणाली (v10)";

    var built = App.buildActiveStudentPools();
    var totActive = 0, totNso = 0;
    Object.keys(built.statsByCls).forEach(function (k) { totActive += built.statsByCls[k].active; totNso += built.statsByCls[k].nsoCount; });
    var cap = App.state.rooms.reduce(function (acc, r) {
      var g = (parseInt(r.rows, 10) || 7) * (parseInt(r.cols, 10) || 5);
      return acc + ((parseInt(r.maxSeats, 10) > 0 && parseInt(r.maxSeats, 10) <= g) ? parseInt(r.maxSeats, 10) : g);
    }, 0);

    if ($("mobSchoolTitle")) $("mobSchoolTitle").textContent = p.schoolHi || p.schoolEn || "Exam Seating Pro v10";
    if ($("sbProfileSchool")) $("sbProfileSchool").textContent = p.schoolHi || p.schoolEn || "नया विद्यालय";
    if ($("sbProfileSub")) $("sbProfileSub").textContent = (p.session ? ("सत्र " + p.session) : "100% ऑफ़लाइन") + (p.nic ? (" • NIC: " + p.nic) : "");
    var examDatesCount = App.getUniqueExamDates().length;
    var invigEligible = (App.state.staff || []).filter(function (s) { return !s.onLeave && s.tier === "INVIGILATOR"; }).length;
    $("dashOverviewStats").innerHTML =
      "<div class='stat-card'><div class='kpi-top'><span>सक्रिय परीक्षार्थी</span><span class='kpi-ico'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><path d=\'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\'/><circle cx=\'9\' cy=\'7\' r=\'4\'/><path d=\'M22 21v-2a4 4 0 0 0-3-3.87\'/><path d=\'M16 3.13a4 4 0 0 1 0 7.75\'/></svg></span></div><b>" + totActive + "</b><span class='kpi-foot'>कक्षा 6–12 • NSO अलग: " + totNso + "</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>परीक्षा कक्ष एवं क्षमता</span><span class='kpi-ico ico-teal'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><rect x=\'4\' y=\'2\' width=\'16\' height=\'20\' rx=\'2\'/><path d=\'M9 22v-4h6v4\'/><path d=\'M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01\'/></svg></span></div><b>" + App.state.rooms.length + " <small style='font-size:14px;font-weight:700;color:var(--muted);'>(" + cap + " सीट)</small></b><span class='kpi-foot'>प्रति पारी कुल उपलब्ध क्षमता</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>पंजीकृत स्टाफ़ / वीक्षक</span><span class='kpi-ico ico-purple'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><rect x=\'8\' y=\'2\' width=\'8\' height=\'4\' rx=\'1\'/><path d=\'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\'/></svg></span></div><b>" + App.state.staff.length + " <small style='font-size:14px;font-weight:700;color:var(--teal);'>(" + invigEligible + " वीक्षक)</small></b><span class='kpi-foot'>पात्र कक्ष वीक्षक संख्या</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>परीक्षा तिथियाँ</span><span class='kpi-ico ico-amber'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><line x1=\'18\' y1=\'20\' x2=\'18\' y2=\'10\'/><line x1=\'12\' y1=\'20\' x2=\'12\' y2=\'4\'/><line x1=\'6\' y1=\'20\' x2=\'6\' y2=\'14\'/></svg></span></div><b>" + examDatesCount + "</b><span class='kpi-foot'>सक्रिय समय-सारणी दिवस</span><div class='kpi-mini-bar'><div class='kpi-mini-fill amber' style='width:" + Math.min(100, examDatesCount * 15) + "%'></div></div></div>";
    if ($("v10HeroSchool")) $("v10HeroSchool").textContent = (p.schoolHi || p.schoolEn || "Exam Seating Pro") + " — कमांड सेंटर";
    if ($("v10HeroSub")) $("v10HeroSub").textContent = [p.exam, p.session ? ("सत्र " + p.session) : "", p.nic ? ("NIC: " + p.nic) : "", "100% ऑफ़लाइन व सुरक्षित"].filter(Boolean).join(" • ");
    var readySteps = (Boolean(p.schoolHi || p.schoolEn) ? 1 : 0) + (totActive > 0 ? 1 : 0) + (App.state.rooms.length > 0 ? 1 : 0) + (examDatesCount > 0 ? 1 : 0);
    var readyPct = Math.round((readySteps / 4) * 100);
    if ($("v10ReadyPct")) $("v10ReadyPct").textContent = readyPct + "%";
    if ($("v10ReadyFill")) $("v10ReadyFill").style.width = readyPct + "%";
    if ($("v10ReadyNote")) $("v10ReadyNote").textContent = readySteps + "/4 मुख्य चरण तैयार (प्रोफ़ाइल, छात्र, कक्ष, समय-सारणी)";

    renderQuickStartHub(totActive, totNso, cap);
    renderV102DashboardVisuals();

    // v6.0 Fill 1-Second Roll Finder dates
    var rdSel = $("dashRollDate");
    if (rdSel) {
      var uDates = App.getUniqueExamDates();
      var prevD = rdSel.value || App.state.ui.prDate || uDates[0] || "";
      rdSel.innerHTML = uDates.map(function (d) { return "<option value='" + esc(d) + "'>" + esc(App.formatShortDate(d)) + "</option>"; }).join("") || "<option value=''>No Dates</option>";
      if (uDates.indexOf(prevD) !== -1) rdSel.value = prevD;
      else if (uDates.length) rdSel.value = uDates[0];
    }

    // v6.0 Render All-Dates 1-Screen Health X-Ray
    var xrayBox = $("allDatesHealthBox");
    if (xrayBox && App.getAllDatesHealthSummary) {
      var xRows = App.getAllDatesHealthSummary();
      if (!xRows.length) {
        xrayBox.innerHTML = "<div class='hint'>टाइम-टेबल भरते ही यहाँ पूरी परीक्षा का एक्स-रे दिखेगा।</div>";
      } else {
        xrayBox.innerHTML = "<div class='table-wrap'><table class='xray-table'><thead><tr>" +
          "<th>दिनांक</th><th>पारी</th><th>कक्षाएँ</th><th>छात्र</th><th>कक्ष</th><th>टकराव</th><th>स्थिति (टैप करें)</th>" +
          "</tr></thead><tbody>" +
          xRows.map(function (xr) {
            var stBadge = xr.remaining > 0
              ? ("<span class='seat-badge-err'>⚠️ शेष " + xr.remaining + "</span>")
              : (xr.conflicts > 0
                  ? ("<span class='seat-badge-err'>⚠️ " + xr.conflicts + " टकराव</span>")
                  : "<span class='seat-badge-ok'>✅ 0 टकराव</span>");
            return "<tr class='xray-row-btn' data-xray-date='" + esc(xr.date) + "' data-xray-shift='" + esc(xr.shift) + "' title='टैप करके इस पारी की सीटिंग खोलें'>" +
              "<td><strong>" + esc(xr.shortDate) + "</strong></td>" +
              "<td>" + esc(xr.shift === "प्रथम पारी" ? "☀️ प्रथम" : "🌤️ द्वितीय") + "</td>" +
              "<td>" + esc(xr.classes) + "</td>" +
              "<td>" + xr.seated + "/" + xr.total + "</td>" +
              "<td><strong>" + xr.rooms + "</strong>" + (xr.flexCount ? " ✨" : "") + "</td>" +
              "<td>" + xr.conflicts + "</td>" +
              "<td>" + stBadge + "</td>" +
            "</tr>";
          }).join("") +
        "</tbody></table></div>";
      }
    }
  }


  // =========================================================================
  // [v6.1 3-STEP QUICK START HUB & AUTO BEST SEATING PLANS RENDERER]
  // =========================================================================
  function renderQuickStartHub(totActive, totNso, cap) {
    var sp = $("qsStatusProfile"), mp = $("qsMetaProfile"), cp = $("qsCardProfile");
    if (sp) {
      var p = App.state.profile || {};
      var hasProf = Boolean((p.schoolHi || p.schoolEn) && p.exam);
      sp.className = hasProf ? "qs-status-pill" : "qs-status-pill pending";
      sp.textContent = hasProf ? "✅ प्रोफ़ाइल तैयार" : "⚠️ विद्यालय प्रोफ़ाइल भरें";
      if (cp) cp.classList.toggle("ready", hasProf);
      if (mp && hasProf) mp.textContent = (p.schoolHi || p.schoolEn) + (p.nic ? (" • NIC: " + p.nic) : "");
    }
    var s1 = $("qsStatus1"), m1 = $("qsMeta1"), c1 = $("qsCard1");
    var s2 = $("qsStatus2"), m2 = $("qsMeta2"), c2 = $("qsCard2");
    var s3 = $("qsStatus3"), m3 = $("qsMeta3"), c3 = $("qsCard3");
    if (!s1 || !s3) return;

    // Card 1: Students
    if (totActive > 0) {
      s1.className = "qs-status-pill";
      s1.textContent = "✅ " + totActive + " छात्र तैयार (100% सिंक)";
      if (c1) c1.classList.add("ready");
      if (m1) m1.textContent = "कक्षा 6–12 सक्रिय • NSO (" + totNso + ") स्वतः पृथक • रोल लिस्ट: " + (App.state.roster ? App.state.roster.length : 0);
    } else {
      s1.className = "qs-status-pill pending";
      s1.textContent = "⚠️ छात्र डेटा अपलोड बाकी";
      if (c1) c1.classList.remove("ready");
    }

    var uDates = App.getUniqueExamDates();
    if (s2) {
      if (uDates.length > 0) {
        s2.className = "qs-status-pill";
        s2.textContent = "✅ " + uDates.length + " परीक्षा तिथियाँ तैयार";
        if (c2) c2.classList.add("ready");
        if (m2) m2.textContent = App.formatShortDate(uDates[0]) + " से " + App.formatShortDate(uDates[uDates.length - 1]) + " • प्रथम व द्वितीय पारी (6–12)";
      } else {
        s2.className = "qs-status-pill pending";
        s2.textContent = "⚠️ टाइम-टेबल अपलोड बाकी";
        if (c2) c2.classList.remove("ready");
      }
    }

    // Card 3: Rooms
    var rLen = App.state.rooms ? App.state.rooms.length : 0;
    if (rLen > 0) {
      s3.className = "qs-status-pill";
      s3.textContent = "✅ " + rLen + " कक्ष (" + cap + " सीटें) तैयार";
      if (c3) c3.classList.add("ready");
      if (m3) m3.textContent = "कमरे और क्षमता विवरण (1 बार सेटअप • Auto-Flex सक्रिय)";
    } else {
      s3.className = "qs-status-pill pending";
      s3.textContent = "⚠️ कक्ष क्षमता सेटअप बाकी";
      if (c3) c3.classList.remove("ready");
    }

    // Fill Quick Start Plan Date selector
    var pdSel = $("qsPlanDate");
    if (pdSel) {
      var prevD = pdSel.value || App.state.ui.prDate || uDates[0] || "";
      pdSel.innerHTML = uDates.map(function (d) {
        return "<option value='" + esc(d) + "'>" + esc(App.formatShortDate(d)) + "</option>";
      }).join("") || "<option value=''>No Dates</option>";
      if (uDates.indexOf(prevD) !== -1) pdSel.value = prevD;
      else if (uDates.length) pdSel.value = uDates[0];
    }

    renderQuickStartPlans();
  }

  function renderQuickStartPlans() {
    var grid = $("qsPlansGrid");
    if (!grid) return;
    var dVal = ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || App.getUniqueExamDates()[0] || "";
    if (!dVal) {
      grid.innerHTML = "<div class='hint'>टाइम-टेबल और छात्र डेटा अपलोड करते ही यहाँ 3 तैयार सीटिंग प्लान दिखेंगे।</div>";
      return;
    }

    var al1 = App.allocateShiftSeating(dVal, "प्रथम पारी", "VERTICAL_CONT");
    var al2 = App.allocateShiftSeating(dVal, "द्वितीय पारी", "VERTICAL_CONT");
    var maxRooms = Math.max(al1.usedRoomsCount || 0, al2.usedRoomsCount || 0);
    var totConf = (al1.totalConflicts || 0) + (al2.totalConflicts || 0);
    var confBadge = totConf === 0 ? "✅ 0 टकराव (100% नकल-मुक्त)" : ("📐 न्यूनतम " + totConf + " टकराव (Edge Column संतुलित)");
    var flexList = [].concat(al1.autoFlexApplied || [], al2.autoFlexApplied || []);
    var flexTxt = flexList.length ? (" • ✨ Auto-Flex: " + flexList.join(", ")) : "";
    var notesList = [].concat(al1.groundNotes || [], al2.groundNotes || []);
    var noteHtml = notesList.length ? ("<div class='ground-note-box' style='margin:6px 0 0;'>" + notesList.map(esc).join("<br/>") + "</div>") : "";

    grid.innerHTML = "<div class='qs-plan-card recommended v70-single-plan'>" +
      "<div style='display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;'>" +
        "<div class='qs-plan-title'>🤖 ऑटो-इंजन फाइनल प्लान (" + esc(App.formatShortDate(dVal)) + ")</div>" +
        "<div class='qs-plan-stats'>" + maxRooms + " अधिकतम कक्ष • " + confBadge + "</div>" +
      "</div>" +
      "<div class='qs-plan-detail'>" +
        "<strong>☀️ प्रथम पारी:</strong> " + al1.totalSeated + "/" + al1.totalEligible + " छात्र (" + al1.usedRoomsCount + " कक्ष, " + al1.totalConflicts + " टकराव) &nbsp;|&nbsp; " +
        "<strong>🌤️ द्वितीय पारी:</strong> " + al2.totalSeated + "/" + al2.totalEligible + " छात्र (" + al2.usedRoomsCount + " कक्ष, " + al2.totalConflicts + " टकराव)" +
        esc(flexTxt) +
      "</div>" +
      noteHtml +
      "<div class='qs-plan-btn-row' style='max-width:440px;'>" +
        "<button type='button' class='btn-sec' data-qs-preview-plan='AUTO_SMART'>👁️ लाइव कक्ष प्रीव्यू देखें</button>" +
        "<button type='button' class='btn-ok' data-qs-apply-plan='AUTO_SMART'>🖨️ प्रिंट सेंटर खोलें</button>" +
      "</div>" +
    "</div>";
  }


  // =========================================================================
  // [v6.3 VOICE & SMART TEXT COMMAND ENGINE + INLINE PLAN PREVIEW]
  // =========================================================================
  var qsPreviewPlanKey = "AUTO_SMART";
  var activeSpeechRec = null;

  function openQuickStartPlanPreview(planKey) {
    qsPreviewPlanKey = planKey || "AUTO_SMART";
    var drawer = $("qsPlanPreviewDrawer");
    var titleEl = $("qsPlanPreviewTitle");
    if (!drawer) return;
    var dVal = ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || App.getUniqueExamDates()[0] || "";
    var shVal = ($("qsPlanShift") && $("qsPlanShift").value) || "प्रथम पारी";
    var savedP = App.state.ui.rmPresetMode;
    App.state.ui.rmPresetMode = qsPreviewPlanKey;
    var alloc = App.allocateShiftSeating(dVal, shVal, "VERTICAL_CONT");
    App.state.ui.rmPresetMode = savedP;

    var pNames = { AUTO_SMART: "प्लान A (सर्वोत्तम)", CLEAN_SPLIT: "प्लान B (समान बंटवारा)", ZERO_CONFLICT: "प्लान C (100% शून्य टकराव)" };
    if (titleEl) {
      titleEl.textContent = "👁️ " + (pNames[qsPreviewPlanKey] || qsPreviewPlanKey) + " — " + App.formatShortDate(dVal) + " • " + shVal +
        " (" + alloc.usedRoomsCount + " कक्ष • " + alloc.totalSeated + "/" + alloc.totalEligible + " छात्र • " + alloc.totalConflicts + " टकराव)";
    }
    drawer.style.display = "block";
    renderLiveSeatMap("qsPlanPreviewHost", alloc);
    if (drawer.scrollIntoView) drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showVoiceFeedback(msg, isWarn) {
    var fb = $("qsVoiceFeedback");
    if (!fb) return;
    fb.style.display = "block";
    fb.style.background = isWarn ? "var(--amber-soft)" : "var(--green-soft)";
    fb.style.borderColor = isWarn ? "#f59e0b" : "#86efac";
    fb.style.color = isWarn ? "var(--amber)" : "var(--primary-dark)";
    fb.innerHTML = msg;
  }

  // v6.4 Hindi/Devanagari/English Number & Phrase Normalizer (100% Offline, Zero-API)
  function normalizeVoiceText(str) {
    var s = String(str || "").trim();
    // Convert Devanagari digits ०-९ to 0-9
    var devDigits = "०१२३४५६७८९";
    for (var i = 0; i < 10; i++) {
      s = s.split(devDigits[i]).join(String(i));
    }
    var low = s.toLowerCase();
    // Normalize common Hindi/Hinglish/English spoken number words
    var wordMap = [
      ["बारहवीं", "12"], ["बारह", "12"], ["twelve", "12"], ["12th", "12"], ["12वीं", "12"],
      ["ग्यारहवीं", "11"], ["ग्यारह", "11"], ["eleven", "11"], ["11th", "11"], ["11वीं", "11"],
      ["दसवीं", "10"], ["दस", "10"], ["ten", "10"], ["10th", "10"], ["10वीं", "10"],
      ["नौवीं", "9"], ["नवमी", "9"], ["नौ", "9"], ["नंबर नौ", "9"], ["nine", "9"], ["9th", "9"], ["9वीं", "9"],
      ["आठवीं", "8"], ["आठ", "8"], ["eight", "8"], ["8th", "8"], ["8वीं", "8"],
      ["सातवीं", "7"], ["सात", "7"], ["seven", "7"], ["7th", "7"], ["7वीं", "7"],
      ["छठी", "6"], ["छह", "6"], ["छ:", "6"], ["six", "6"], ["6th", "6"], ["6वीं", "6"],
      ["पांचवां", "5"], ["पाँच", "5"], ["पांच", "5"], ["five", "5"],
      ["चौथा", "4"], ["चार", "4"], ["four", "4"],
      ["तीसरा", "3"], ["तीन", "3"], ["three", "3"],
      ["दूसरा", "2"], ["दो", "2"], ["two", "2"],
      ["पहला", "1"], ["एक", "1"], ["one", "1"]
    ];
    wordMap.forEach(function (pair) {
      low = low.replace(new RegExp("(^|[\\s,.-])" + pair[0] + "(?=$|[\\s,.-])", "g"), "$1" + pair[1]);
    });
    return low;
  }

  function findRoomByNumber(rNum) {
    return App.state.rooms.find(function (rm) {
      var m = String(rm.name || "").match(/(\d+)/);
      return m && parseInt(m[1], 10) === rNum;
    }) || null;
  }

  function executeSingleClause(clauseRaw, ctx) {
    var low = normalizeVoiceText(clauseRaw);
    if (!low) return null;
    var dVal = ctx.dateVal, shVal = ctx.shiftName;

    // 1. Undo / Revert
    if (/(?:undo|वापस|रद्द|पिछला|pehle jaisa|पहले जैसा|गलत हो गया)/.test(low) && !/ऑटो|auto/.test(low)) {
      App.undoLastAction();
      return { ok: true, msg: "↩️ पिछला बदलाव सफलतापूर्वक वापस ले लिया गया।", handled: true };
    }

    // 2. Shift Switch ("दूसरी पारी दिखाओ", "शाम की पारी", "1st shift")
    if (/(?:दूसरी|द्वितीय|शाम|दोपहर|second|2nd|dusri|shaam).*(?:पारी|शिफ्ट|shift|दिखा|खोल|चुन|करो)/.test(low) || /^(?:दूसरी पारी|द्वितीय पारी|dusri pari|second shift)$/.test(low)) {
      ctx.shiftName = "द्वितीय पारी";
      if ($("qsPlanShift")) $("qsPlanShift").value = "द्वितीय पारी";
      App.state.ui.rmCheckShift = "द्वितीय पारी";
      return { ok: true, msg: "🌤️ <strong>द्वितीय पारी</strong> सक्रिय कर दी गई है।", refreshPreview: true };
    }
    if (/(?:पहली|प्रथम|सुबह|first|1st|pehli|subah).*(?:पारी|शिफ्ट|shift|दिखा|खोल|चुन|करो)/.test(low) || /^(?:पहली पारी|प्रथम पारी|pehli pari|first shift)$/.test(low)) {
      ctx.shiftName = "प्रथम पारी";
      if ($("qsPlanShift")) $("qsPlanShift").value = "प्रथम पारी";
      App.state.ui.rmCheckShift = "प्रथम पारी";
      return { ok: true, msg: "☀️ <strong>प्रथम पारी</strong> सक्रिय कर दी गई है।", refreshPreview: true };
    }

    // 3. Next / Previous / Specific Date Switch
    if (/(?:अगली|next|agli)\s*(?:तारीख|तारीख़|दिन|date|day)/.test(low)) {
      var uD1 = App.getUniqueExamDates();
      var ci1 = uD1.indexOf(dVal);
      if (uD1.length && ci1 < uD1.length - 1) {
        ctx.dateVal = uD1[ci1 + 1];
        App.state.ui.prDate = ctx.dateVal;
        if ($("qsPlanDate")) $("qsPlanDate").value = ctx.dateVal;
        return { ok: true, msg: "📅 अगली परीक्षा तिथि <strong>" + esc(App.formatShortDate(ctx.dateVal)) + "</strong> चुनी गई।", refreshPreview: true };
      }
    }
    if (/(?:पिछली|prev|pichli)\s*(?:तारीख|तारीख़|दिन|date|day)/.test(low)) {
      var uD2 = App.getUniqueExamDates();
      var ci2 = uD2.indexOf(dVal);
      if (uD2.length && ci2 > 0) {
        ctx.dateVal = uD2[ci2 - 1];
        App.state.ui.prDate = ctx.dateVal;
        if ($("qsPlanDate")) $("qsPlanDate").value = ctx.dateVal;
        return { ok: true, msg: "📅 पिछली परीक्षा तिथि <strong>" + esc(App.formatShortDate(ctx.dateVal)) + "</strong> चुनी गई।", refreshPreview: true };
      }
    }

    // 4. Roll / Student Finder ("रोल 1045", "1045 कहाँ बैठा है", "खोजो 612")
    var mRoll = low.match(/(?:रोल|roll|खोजो|find|search|कहाँ बैठा|kahan baitha|कहां बैठा)[\s:.#-]*([a-z0-9]+)/i) ||
                low.match(/\b(\d{3,6})\b.*(?:कहाँ|कहां|kahan|कक्ष|कमरा|room|seat|सीट)/i);
    if (mRoll && mRoll[1] && /\d/.test(mRoll[1])) {
      var hits = App.findStudentSeat ? App.findStudentSeat(mRoll[1], dVal, "") : [];
      if (hits.length) {
        var h0 = hits[0];
        return { ok: true, msg: "🔎 <strong>रोल नं. " + esc(h0.roll) + "</strong> (कक्षा " + esc(h0.cls) + "-" + esc(h0.sec) + (h0.name ? (" • " + esc(h0.name)) : "") + ") → <strong>" + esc(h0.roomName) + "</strong> (Line " + h0.line + ", Row " + h0.row + " • " + esc(h0.shift) + ")" };
      }
      return { ok: false, msg: "⚠️ दिनांक " + esc(App.formatShortDate(dVal)) + " में रोल <strong>" + esc(mRoll[1]) + "</strong> नहीं मिला।" };
    }

    // 5. Reset All Rooms to Auto ("सभी कमरे चालू", "सब वापस ऑटो", "reset auto")
    if (/(?:सभी|सब|all|sabhi|sab)\s*(?:कमरे|कक्ष|rooms?)\s*(?:चालू|खोल|ऑटो|open|auto|on)|(?:वापस ऑटो|reset auto)/.test(low)) {
      App.resetSlotConfigToAuto(dVal, "प्रथम पारी");
      App.resetSlotConfigToAuto(dVal, "द्वितीय पारी");
      return { ok: true, changed: true, msg: "🔓 दोनों पारियों के सभी कक्ष वापस ऑटो मोड पर चालू कर दिए गए हैं।" };
    }

    // 6. Add New Room ("नया कमरा 35 सीट का जोड़ो", "add room 40")
    if (/(?:नया|naya|new|add|जोड़ो|jodo).*(?:कमरा|कक्ष|हॉल|room|hall)|(?:कमरा|कक्ष|हॉल|room|hall).*(?:जोड़ो|jodo|बनाओ|add)/.test(low)) {
      var capM = low.match(/(\d{2,3})/);
      var newSeats = capM ? Math.max(10, Math.min(150, parseInt(capM[1], 10))) : 35;
      var agNew = App.suggestAutoGrid(newSeats);
      var rCount = App.state.rooms.length + 1;
      var newName = "Room No. " + String(rCount).padStart(2, "0");
      App.state.rooms.push({
        name: newName, wing: newSeats >= 50 ? "Hall" : "Main",
        rows: agNew.rows, cols: agNew.cols, maxSeats: newSeats,
        mode: "AUTO", pair: "", colClasses: [], invigCount: "AUTO", benchType: "SINGLE", floor: "GROUND"
      });
      return { ok: true, changed: true, msg: "➕ नया कक्ष <strong>" + esc(newName) + " (" + newSeats + " सीटें)</strong> जोड़ा गया।" };
    }

    // 7. Split Big Hall into A/B ("हॉल 5 बाँटो", "room 5 split")
    var mSplit = low.match(/(?:कमरा|कक्ष|हॉल|room|hall)\s*(?:नं\.?|नंबर|no\.?)?\s*(\d+).*(?:बाँटो|बांटो|split|दो भाग|a\/b|टुकड़े)/i);
    if (mSplit) {
      var spNum = parseInt(mSplit[1], 10);
      var spIdx = App.state.rooms.findIndex(function (rm) {
        var m = String(rm.name || "").match(/(\d+)/);
        return m && parseInt(m[1], 10) === spNum;
      });
      if (spIdx !== -1) {
        var rmSp = App.state.rooms[spIdx];
        var capSp = parseInt(rmSp.maxSeats, 10) || (rmSp.rows * rmSp.cols) || 60;
        var capA = Math.ceil(capSp / 2), capB = Math.floor(capSp / 2);
        var gA = App.suggestAutoGrid(capA), gB = App.suggestAutoGrid(capB);
        var baseNm = String(rmSp.name || "Hall").replace(/\s*\(भाग\s*[AB]\)\s*$/i, "").trim();
        var partA = Object.assign(App.deepClone(rmSp), { name: baseNm + " (भाग A)", maxSeats: capA, rows: gA.rows, cols: gA.cols, invigCount: "1" });
        var partB = Object.assign(App.deepClone(rmSp), { name: baseNm + " (भाग B)", maxSeats: capB, rows: gB.rows, cols: gB.cols, invigCount: "1" });
        App.state.rooms.splice(spIdx, 1, partA, partB);
        return { ok: true, changed: true, msg: "✂️ <strong>" + esc(baseNm) + "</strong> को भाग A (" + capA + ") व भाग B (" + capB + ") में बाँट दिया गया।" };
      }
    }

    // 8. Close / Open Big Halls or Upper Floor ("बड़ा हॉल मत खोलो", "हॉल बंद करो", "ऊपरी तल बंद करो")
    if (/(?:बड़ा हॉल|बड़े हॉल|हॉल|hall|bada hall).*(?:मत खोल|बंद|skip|हटा|close|band|mat kholo)/.test(low) && !/(?:हॉल|hall)\s*\d+/.test(low)) {
      var halls = App.state.rooms.filter(function (rm) { return (parseInt(rm.maxSeats, 10) || 0) >= 50 || /hall/i.test(rm.wing || ""); });
      if (halls.length) {
        halls.forEach(function (h) { App.toggleRoomSkipForDate(dVal, h.name, true, shVal); });
        return { ok: true, changed: true, msg: "⛔ बड़े हॉल (" + halls.map(function (x) { return esc(x.name); }).join(", ") + ") इस पारी (" + esc(shVal) + ") में बंद कर दिए गए।" };
      }
    }
    if (/(?:ऊपरी|upper|upari|first floor).*(?:बंद|skip|मत खोल|band|close)/.test(low)) {
      var upRooms = App.state.rooms.filter(function (rm) { return (rm.floor || "GROUND") === "UPPER"; });
      if (upRooms.length) {
        upRooms.forEach(function (u) { App.toggleRoomSkipForDate(dVal, u.name, true, shVal); });
        return { ok: true, changed: true, msg: "⛔ ऊपरी तल के कक्ष (" + upRooms.map(function (x) { return esc(x.name); }).join(", ") + ") बंद कर दिए गए।" };
      }
      return { ok: false, msg: "ℹ️ अभी कोई कक्ष 'ऊपरी तल' पर चिह्नित नहीं है (Tab 5 में सेट करें)।" };
    }

    // 9. Manual Class Pairing in Specific Room ("कमरा 1 में 9 और 11 बैठाओ", "room 2 mein 10 12")
    var mPairRm = low.match(/(?:कमरा|कक्ष|हॉल|room|hall)\s*(?:नं\.?|नंबर|no\.?)?\s*(\d+)/i);
    if (mPairRm && /(?:बैठा|बिता|bithao|baithao|रखो|rakho|डालो|dalo|में|mein)/.test(low) && !/(?:सीट|क्षमता|seat|वीक्षक|invig|लाइट|light|बंद|band|skip)/.test(low)) {
      var prNum = parseInt(mPairRm[1], 10);
      var prRoom = findRoomByNumber(prNum);
      var restAfterRoom = low.slice(low.indexOf(mPairRm[0]) + mPairRm[0].length);
      var clsMatches = (restAfterRoom.match(/\b(12|11|10|9|8|7|6)\b/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
      if (prRoom && clsMatches.length >= 1) {
        App.setRoomSlotConfig(dVal, shVal, prRoom.name, { mode: "MANUAL_PAIR", pair: clsMatches.join(",") });
        return { ok: true, changed: true, msg: "🪑 <strong>" + esc(prRoom.name) + "</strong> (" + esc(shVal) + ") में कक्षा <strong>" + esc(clsMatches.join(", ")) + "</strong> सेट कर दी गई।" };
      }
    }
    if (mPairRm && /(?:ऑटो करो|auto karo|ऑटो मोड)/.test(low)) {
      var auRoom = findRoomByNumber(parseInt(mPairRm[1], 10));
      if (auRoom) {
        App.setRoomSlotConfig(dVal, shVal, auRoom.name, { mode: "AUTO", pair: "" });
        return { ok: true, changed: true, msg: "🤖 <strong>" + esc(auRoom.name) + "</strong> को वापस AUTO मोड पर सेट किया गया।" };
      }
    }

    // 10. Room Invigilator Count ("कमरा 5 में 2 वीक्षक लगाओ", "स्टाफ़ कम है 1-1 वीक्षक", "ड्यूटी रोटेट करो")
    if (mPairRm && /(?:वीक्षक|ड्यूटी|टीचर|invig|teacher|duty)/.test(low)) {
      var ivRm = findRoomByNumber(parseInt(mPairRm[1], 10));
      var ivM = low.match(/\b([12])\s*(?:वीक्षक|टीचर|invig|teacher)/);
      if (ivRm && ivM) {
        ivRm.invigCount = ivM[1];
        return { ok: true, changed: true, msg: "👮 <strong>" + esc(ivRm.name) + "</strong> में <strong>" + ivM[1] + " वीक्षक</strong> लॉक कर दिया गया।" };
      }
    }
    if (/(?:स्टाफ़ कम|स्टाफ कम|staff kam|कम स्टाफ़|कम स्टाफ|1-1|1 1|एक-एक|एक एक|सिंगल).*(?:वीक्षक|ड्यूटी|टीचर|invig|लगा|करो|है)?/.test(low) && /(?:स्टाफ़|स्टाफ|staff|वीक्षक|invig|ड्यूटी)/.test(low)) {
      App.state.ui.dutyInvigMode = "ONE";
      return { ok: true, changed: true, msg: "👮 सीमित स्टाफ़ मोड लागू: सभी कक्षों में <strong>1-1 वीक्षक</strong> सेट हो गया (Tab 7 अपडेट)।" };
    }
    if (/(?:2-2|2 2|दो-दो|दो दो|डबल|double).*(?:वीक्षक|टीचर|invig|ड्यूटी)/.test(low)) {
      App.state.ui.dutyInvigMode = "TWO";
      return { ok: true, changed: true, msg: "👮 सभी कक्षों में <strong>2-2 वीक्षक</strong> सेट हो गए (Tab 7 अपडेट)।" };
    }
    if (/(?:रोटेट|rotate|बदलो|बदल दो).*(?:ड्यूटी|वीक्षक|duty)|(?:ड्यूटी|duty).*(?:रोटेट|rotate)/.test(low)) {
      App.state.ui.dutyRotateSeed = (parseInt(App.state.ui.dutyRotateSeed, 10) || 0) + 1;
      return { ok: true, changed: true, msg: "🔄 वीक्षण ड्यूटी कक्ष रोटेट कर दिए गए (रोटेशन #" + App.state.ui.dutyRotateSeed + ")।" };
    }

    // 11. Room Capacity Relative (+N / -N) or Exact ("कमरा 5 में 4 सीट बढ़ाओ", "कमरा 5 में 65 सीट करो")
    if (mPairRm && /(?:बढ़ा|जोड़|ज्यादा|ज़्यादा|plus|add|increase|badha|घटा|कम कर|minus|reduce|kam kar|ghata)/.test(low) && /(?:सीट|क्षमता|seat|डेस्क|desk)/.test(low)) {
      var capRmRel = findRoomByNumber(parseInt(mPairRm[1], 10));
      var afterRm = low.slice(low.indexOf(mPairRm[0]) + mPairRm[0].length);
      var deltaM = afterRm.match(/\b(\d{1,2})\b/);
      if (capRmRel && deltaM) {
        var dlt = parseInt(deltaM[1], 10);
        var isMinus = /(?:घटा|कम कर|minus|reduce|kam kar|ghata)/.test(low);
        var oldC = parseInt(capRmRel.maxSeats, 10) || (capRmRel.rows * capRmRel.cols) || 35;
        var newC = Math.max(6, Math.min(150, oldC + (isMinus ? -dlt : dlt)));
        capRmRel.maxSeats = newC;
        var gRel = App.suggestAutoGrid(newC);
        capRmRel.rows = gRel.rows; capRmRel.cols = gRel.cols;
        return { ok: true, changed: true, msg: "🪑 <strong>" + esc(capRmRel.name) + "</strong> की क्षमता " + oldC + " → <strong>" + newC + " सीटें</strong> कर दी गई।" };
      }
    }
    var mCap = low.match(/(?:कमरा|कक्ष|हॉल|room|hall)\s*(?:नं\.?|नंबर|no\.?)?\s*(\d+).{0,26}?(\d{2,3})\s*(?:सीट|क्षमता|seat|डेस्क|करो|रखो)?/i);
    if (mCap && /(?:सीट|क्षमता|seat|डेस्क|करो|रखो|karo)/.test(low)) {
      var rmCap = findRoomByNumber(parseInt(mCap[1], 10));
      var exactCap = parseInt(mCap[2], 10);
      if (rmCap && exactCap >= 6 && exactCap <= 150) {
        rmCap.maxSeats = exactCap;
        var gEx = App.suggestAutoGrid(exactCap);
        rmCap.rows = gEx.rows; rmCap.cols = gEx.cols;
        return { ok: true, changed: true, msg: "🪑 <strong>" + esc(rmCap.name) + "</strong> की क्षमता <strong>" + exactCap + " सीटें</strong> (" + gEx.rows + "×" + gEx.cols + ") कर दी गई।" };
      }
    }

    // 12. Room Close / Skip or Open (Supports multiple rooms & natural excuses like "लाइट नहीं है", "मरम्मत", "खराब है", "मत लो")
    var closeWords = /(?:बंद|skip|हटा|close|off|band|mat lo|मत लो|मत खोल|नहीं है|खराब|मरम्मत|repair|light nahi|लाइट नहीं|पंखा नहीं|छोड़ दो)/;
    var openWords = /(?:चालू|खोल|open|on|chalu|kholo|शामिल)/;
    if (/(?:कमरा|कक्ष|हॉल|room|hall)/.test(low) && (closeWords.test(low) || openWords.test(low))) {
      var numsFound = (low.match(/\b(\d{1,2})\b/g) || []).map(Number).filter(function (v, i, a) { return a.indexOf(v) === i; });
      if (numsFound.length) {
        var isClose = closeWords.test(low) && !openWords.test(low);
        var touched = [];
        numsFound.forEach(function (rn) {
          var rmT = findRoomByNumber(rn);
          if (rmT) {
            App.toggleRoomSkipForDate(dVal, rmT.name, isClose, shVal);
            touched.push(rmT.name);
          }
        });
        if (touched.length) {
          return { ok: true, changed: true, msg: (isClose ? "⛔ " : "✅ ") + "<strong>" + esc(touched.join(", ")) + "</strong> (" + esc(shVal) + ") को " + (isClose ? "बंद (Skip)" : "चालू") + " कर दिया गया।" };
        }
        return { ok: false, msg: "⚠️ कक्ष संख्या <strong>" + numsFound.join(", ") + "</strong> स्कूल की कक्ष सूची में नहीं मिली।" };
      }
    }

    // 13. Plan Selection / Optimization Goals
    if (/(?:टकराव|जीरो|ज़ीरो|नकल|zero|conflict|nakal|plan c|प्लान c)/.test(low)) {
      App.applyRoomPresetMode("ZERO_CONFLICT");
      return { ok: true, changed: true, openPlan: "ZERO_CONFLICT", msg: "🛡️ <strong>प्लान C (100% शून्य टकराव)</strong> लागू कर दिया गया!" };
    }
    if (/(?:बराबर|समान|बंटवारा|balance|barabar|saman|plan b|प्लान b)/.test(low)) {
      App.applyRoomPresetMode("CLEAN_SPLIT");
      return { ok: true, changed: true, openPlan: "CLEAN_SPLIT", msg: "⚖️ <strong>प्लान B (समान बंटवारा)</strong> लागू कर दिया गया!" };
    }
    if (/(?:कमरे कम|कम कमरा|स्टाफ़ बचा|स्टाफ बचा|kamre kam|best fit|plan a|प्लान a|सबसे अच्छा|सर्वोत्तम)/.test(low)) {
      App.applyRoomPresetMode("AUTO_SMART");
      return { ok: true, changed: true, openPlan: "AUTO_SMART", msg: "⭐ <strong>प्लान A (सर्वोत्तम — कम कमरे व स्टाफ़ बचत)</strong> लागू कर दिया गया!" };
    }

    // 14. Seating Pattern Switches
    if (/(?:शतरंज|checker|चेकर)/.test(low)) {
      App.state.ui.defaultPattern = "CHECKERBOARD"; App.state.ui.prPattern = "CHECKERBOARD";
      return { ok: true, changed: true, msg: "♟️ सीटिंग पैटर्न <strong>शतरंज क्रम (Checkerboard)</strong> सेट हो गया।" };
    }
    if (/(?:1 लाइन|एक लाइन|खाली सीट|vertical_alt)/.test(low)) {
      App.state.ui.defaultPattern = "VERTICAL_ALT"; App.state.ui.prPattern = "VERTICAL_ALT";
      return { ok: true, changed: true, msg: "📐 सीटिंग पैटर्न <strong>1 लाइन = 1 ही कक्षा</strong> सेट हो गया।" };
    }
    if (/(?:सीधा क्रम|sequential|लगातार)/.test(low)) {
      App.state.ui.defaultPattern = "SEQUENTIAL"; App.state.ui.prPattern = "SEQUENTIAL";
      return { ok: true, changed: true, msg: "📋 सीटिंग पैटर्न <strong>सीधा क्रम (Sequential)</strong> सेट हो गया।" };
    }
    if (/(?:सामान्य पैटर्न|normal pattern|पूरा भराव|vertical_cont)/.test(low)) {
      App.state.ui.defaultPattern = "VERTICAL_CONT"; App.state.ui.prPattern = "VERTICAL_CONT";
      return { ok: true, changed: true, msg: "✅ सीटिंग पैटर्न <strong>लाइन-वार अलग कक्षा + पूरा भराव (A|B|A)</strong> सेट हो गया।" };
    }

    // 15. WhatsApp Copy & Direct Print Navigation
    if (/(?:व्हाट्सऐप|whatsapp|वाट्सऐप|कॉपी|copy)/.test(low)) {
      if (/(?:ड्यूटी|duty)/.test(low)) copyWhatsappDutySummary();
      else copyWhatsappSeatingSummary();
      return { ok: true, msg: "📲 WhatsApp सारांश कॉपी हो गया — अब ग्रुप में पेस्ट करें!" };
    }
    if (/(?:स्टिकर|sticker|डेस्क)/.test(low)) { App.state.ui.prFormat = "DESK_STICKERS"; App.switchTab("print"); return { ok: true, msg: "🏷️ डेस्क स्टिकर प्रिंट सेंटर खुल गया।" }; }
    if (/(?:मास्टर|master)/.test(low)) { App.state.ui.prFormat = "MASTER"; App.switchTab("print"); return { ok: true, msg: "📄 मास्टर सारणी खुल गई।" }; }
    if (/(?:द्वार|पर्ची|slip)/.test(low)) { App.state.ui.prFormat = "SLIPS"; App.switchTab("print"); return { ok: true, msg: "🚪 द्वार पर्ची खुल गई।" }; }
    if (/(?:ड्यूटी|duty)/.test(low)) { App.state.ui.prFormat = "DUTY_ORDER"; App.switchTab("print"); return { ok: true, msg: "📋 वीक्षण ड्यूटी आदेश खुल गया।" }; }
    if (/(?:उपस्थिति|attendance)/.test(low)) { App.state.ui.prFormat = "ROOM_ATTENDANCE"; App.switchTab("print"); return { ok: true, msg: "📝 कक्ष उपस्थिति पत्रक खुल गया।" }; }
    if (/(?:अंक सूची|award)/.test(low)) { App.state.ui.prFormat = "AWARD_LIST"; App.switchTab("print"); return { ok: true, msg: "📊 अंक सूची (Award List) खुल गई।" }; }
    if (/(?:प्रिंट|print|रूम चार्ट|पीडीएफ|pdf)/.test(low)) { App.state.ui.prFormat = "ROOMS_COMBINED"; App.switchTab("print"); return { ok: true, msg: "🖨️ प्रिंट सेंटर खुल गया।" }; }

    return null;
  }

  function executeSmartCommand(rawText) {
    var cmd = String(rawText || "").trim();
    if (!cmd) {
      showVoiceFeedback("⚠️ कृपया कोई कमांड बोलें या लिखें (जैसे: <b>कमरा 4 बंद करो और स्टाफ़ कम है 1-1 वीक्षक लगाओ</b>)।", true);
      return;
    }

    var ctx = {
      dateVal: ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || App.getUniqueExamDates()[0] || "",
      shiftName: ($("qsPlanShift") && $("qsPlanShift").value) || "प्रथम पारी"
    };

    // Split multi-action spoken sentences cleanly without breaking "कमरा 3 और 4" or "9वीं और 11वीं"
    var protectedCmd = cmd
      .replace(/(\d+(?:वीं|th)?)\s*(?:और|एवं|व|aur|and)\s*(\d+(?:वीं|th)?)/gi, "$1 __NUM_AND__ $2");
    var clauses = protectedCmd
      .split(/\s*(?:;|।|\n|\s+(?:और|तथा|फिर|aur|and|then)\s+)\s*/i)
      .map(function (c) { return c.replace(/__NUM_AND__/g, " और ").trim(); })
      .filter(Boolean);

    if (!clauses.length) clauses = [cmd];

    var results = [], anyChanged = false, openPlanKey = "", refreshPrev = false;
    var snapTaken = false;

    clauses.forEach(function (cl) {
      if (!snapTaken && !/undo|वापस|रद्द|रोल|roll|खोजो|प्रिंट|print|दिखाओ/.test(cl.toLowerCase())) {
        if (App.pushUndoSnapshot) { App.pushUndoSnapshot("वॉइस कमांड से पूर्व"); snapTaken = true; }
      }
      var res = executeSingleClause(cl, ctx);
      if (res) {
        results.push(res);
        if (res.changed) anyChanged = true;
        if (res.openPlan) openPlanKey = res.openPlan;
        if (res.refreshPreview) refreshPrev = true;
      }
    });

    // If multi-split failed to match anything, try whole sentence once
    if (!results.length && clauses.length > 1) {
      var wholeRes = executeSingleClause(cmd, ctx);
      if (wholeRes) {
        results.push(wholeRes);
        if (wholeRes.changed) anyChanged = true;
        if (wholeRes.openPlan) openPlanKey = wholeRes.openPlan;
        if (wholeRes.refreshPreview) refreshPrev = true;
      }
    }

    if (!results.length) {
      showVoiceFeedback("ℹ️ यह वाक्य समझ नहीं आया: <i>\"" + esc(cmd) + "\"</i><br/>💡 उदाहरण: <b>कमरा 4 बंद करो</b> • <b>बड़ा हॉल मत खोलो</b> • <b>स्टाफ़ कम है 1-1 वीक्षक लगाओ</b> • <b>कमरा 1 में 9वीं और 11वीं बैठाओ</b> • <b>टकराव ज़ीरो करो</b>", true);
      return;
    }

    if (anyChanged || refreshPrev) {
      App.saveState(false);
      App.renderAll();
      if (openPlanKey) {
        openQuickStartPlanPreview(openPlanKey);
      } else if ($("qsPlanPreviewDrawer") && $("qsPlanPreviewDrawer").style.display !== "none") {
        openQuickStartPlanPreview(qsPreviewPlanKey);
      }
    }

    var allOk = results.every(function (r) { return r.ok; });
    showVoiceFeedback(results.map(function (r) { return r.msg; }).join("<br/>"), !allOk);
  }

  function startVoiceRecognition() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showVoiceFeedback("⚠️ इस ब्राउज़र में माइक (Speech API) उपलब्ध नहीं है — कृपया ऊपर बॉक्स में कमांड टाइप करके <b>⚡ लागू करें</b> दबाएँ।", true);
      if ($("qsVoiceInput")) $("qsVoiceInput").focus();
      return;
    }
    var micBtn = $("btnQsVoiceMic"), stEl = $("qsVoiceStatus");
    if (activeSpeechRec) {
      try { activeSpeechRec.stop(); } catch (e) {}
      activeSpeechRec = null;
      return;
    }
    var rec = new SR();
    activeSpeechRec = rec;
    rec.lang = "hi-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = function () {
      if (micBtn) { micBtn.classList.add("listening"); micBtn.textContent = "⏹️ सुन रहा है..."; }
      if (stEl) { stEl.classList.add("listening"); stEl.textContent = "🔴 बोलिए (हिंदी / English)..."; }
    };
    rec.onresult = function (event) {
      var transcript = (event.results && event.results[0] && event.results[0][0]) ? event.results[0][0].transcript : "";
      if ($("qsVoiceInput")) $("qsVoiceInput").value = transcript;
      executeSmartCommand(transcript);
    };
    rec.onerror = function (ev) {
      showVoiceFeedback("⚠️ माइक त्रुटि (" + esc(ev.error || "network") + ") — इंटरनेट जाँचें या कमांड टाइप करके लागू करें।", true);
    };
    rec.onend = function () {
      activeSpeechRec = null;
      if (micBtn) { micBtn.classList.remove("listening"); micBtn.textContent = "🎤 बोलें"; }
      if (stEl) { stEl.classList.remove("listening"); stEl.textContent = "तैयार"; }
    };
    try { rec.start(); } catch (err) {
      activeSpeechRec = null;
      showVoiceFeedback("⚠️ माइक चालू नहीं हो सका — कृपया कमांड टाइप करें।", true);
    }
  }

  function renderDashRollFinder() {
    var box = $("dashRollResults");
    var qEl = $("dashRollSearch");
    if (!box || !qEl) return;
    var q = qEl.value.trim();
    if (!q) { box.innerHTML = ""; box.style.display = "none"; return; }
    box.style.display = "block";
    var dVal = ($("dashRollDate") && $("dashRollDate").value) || App.state.ui.prDate || "";
    var hits = App.findStudentSeat ? App.findStudentSeat(q, dVal, "") : [];
    if (!hits.length) {
      box.innerHTML = "<div class='hint' style='color:var(--red);font-weight:700;padding:4px;'>इस दिनांक (" + esc(App.formatShortDate(dVal)) + ") में '" + esc(q) + "' से कोई छात्र नहीं मिला।</div>";
      return;
    }
    box.innerHTML = hits.map(function (h) {
      return "<div class='finder-hit-card'>" +
        "<div><strong>रोल नं. " + esc(h.roll) + "</strong> (कक्षा " + esc(h.cls) + "-" + esc(h.sec) + ")" +
          (h.name ? (" — <strong>" + esc(h.name) + "</strong>") : "") +
          "<div style='font-size:12px;color:var(--muted);'>" + esc(h.shift) + (h.subject ? (" • " + esc(h.subject)) : "") + "</div>" +
        "</div>" +
        "<div class='finder-room-pill'>" + esc(h.roomName) + " • Line " + h.line + ", Row " + h.row + "</div>" +
      "</div>";
    }).join("");
  }

  function renderProfileTab() {
    var p = App.state.profile;
    [
      ["pSchoolHi", p.schoolHi], ["pSchoolEn", p.schoolEn], ["pExam", p.exam], ["pSession", p.session],
      ["pBlock", p.block], ["pDistrict", p.district], ["pState", p.state], ["pPeeo", p.peeo],
      ["pNic", p.nic], ["pUdise", p.udise], ["pDdo", p.ddo], ["pBoardCode", p.boardCode],
      ["pPrincipal", p.principal], ["pSuper", p.superintendent], ["pSuper2", p.superintendent2],
      ["pIncharge", p.incharge], ["pIncharge2", p.incharge2], ["pCustomSubjects", p.customSubjects]
    ].forEach(function (f) { if ($(f[0])) $(f[0]).value = f[1] || ""; });

    if ($("pExamType")) $("pExamType").value = p.examType || "अर्द्धवार्षिक परीक्षा";
    if ($("pStreamPreset")) $("pStreamPreset").value = p.streamPreset || "SCIENCE";

    // Logo preview (inline SVG for built-in emblem so it never fails)
    if ($("pLogoPreviewWrap")) {
      $("pLogoPreviewWrap").innerHTML = p.logoDataUrl
        ? ("<img src='" + p.logoDataUrl + "' alt='Logo' />")
        : App.BUILTIN_LOGO_INLINE_SVG;
    }
    if ($("pLogoPreviewImg")) {
      $("pLogoPreviewImg").src = p.logoDataUrl ? p.logoDataUrl : App.BUILTIN_LOGO_SVG;
    }
    if ($("pLogoStatus")) {
      $("pLogoStatus").textContent = p.logoDataUrl
        ? "✅ आपका कस्टम विद्यालय/विभागीय लोगो अपलोड है"
        : "इन-बिल्ट ब्लैक-एंड-व्हाइट शिक्षा प्रतीक सक्रिय";
    }
    if ($("btnClearCustomLogo")) {
      $("btnClearCustomLogo").style.display = p.logoDataUrl ? "inline-flex" : "none";
    }

    var sel = Array.isArray(p.selectedSubjects) ? p.selectedSubjects : [];
    $("streamSubjectChips").innerHTML = App.ALL_11_12_SUBJECTS.map(function (sub) {
      var checked = (p.streamPreset === "ALL" || sel.indexOf(sub) !== -1) ? " checked" : "";
      return "<label class='chip-label'><input type='checkbox' data-sub='" + esc(sub) + "'" + checked + " /> " + esc(sub) + "</label>";
    }).join("");

    var selVoc = Array.isArray(p.vocationalTrades) ? p.vocationalTrades : [];
    var allVoc = App.getAllVocationalTrades();
    if ($("vocTradeChips")) {
      $("vocTradeChips").innerHTML = allVoc.map(function (tr) {
        var chk = selVoc.indexOf(tr) !== -1 ? " checked" : "";
        return "<label class='chip-label'><input type='checkbox' data-voctrade='" + esc(tr) + "'" + chk + " /> " + esc(tr) + "</label>";
      }).join("");
    }
  }

  function renderStudentsTab() {
    if ($("nsoDummyFilterOn")) $("nsoDummyFilterOn").value = App.state.ui.nsoDummyFilterOn || "YES";
    if ($("nsoDummyMax")) $("nsoDummyMax").value = App.state.ui.nsoDummyMax != null ? App.state.ui.nsoDummyMax : 200;

    var totB = 0, totG = 0, totA = 0, totN = 0;
    var builtPools = App.buildActiveStudentPools();
    var secCountByCls = {};
    App.state.classes.forEach(function (c) { var k = String(c.cls || ""); secCountByCls[k] = (secCountByCls[k] || 0) + 1; });

    $("classTableBody").innerHTML = App.state.classes.map(function (c, idx) {
      var b = Math.max(0, Number(c.boys) || 0);
      var g = Math.max(0, Number(c.girls) || 0);
      var bgtTot = c.bgtTotal || (b + g);
      var st = parseInt(c.start, 10) || 0;
      var en = parseInt(c.end, 10) || 0;
      var nsoSet = App.parseNsoSet(c.nso);

      var act = 0, nsoCnt = 0;
      if (Array.isArray(c.exactRolls) && c.exactRolls.length) {
        c.exactRolls.forEach(function (r) { if (nsoSet[String(r)]) nsoCnt++; else act++; });
        Object.keys(nsoSet).forEach(function (nr) { if (c.exactRolls.indexOf(nr) === -1) nsoCnt++; });
      } else {
        var rng = (st > 0 && en >= st) ? (en - st + 1) : bgtTot;
        for (var k = 0; k < rng; k++) { if (nsoSet[String(st > 0 ? st + k : k + 1)]) nsoCnt++; }
        act = Math.max(0, rng - nsoCnt);
      }
      totB += b; totG += g; totA += act; totN += nsoCnt;

      var isMultiSec = (secCountByCls[String(c.cls || "")] || 1) > 1;
      var clsStats = builtPools.statsByCls[String(c.cls || "")] || { active: act, bgtTotal: bgtTot };
      var compareAct = isMultiSec ? clsStats.active : act;
      var compareBgt = isMultiSec ? (clsStats.bgtTotal || bgtTot) : bgtTot;
      var matchBadge = compareBgt > 0
        ? (compareAct === compareBgt
            ? "<div class='match-ok'>✅ BGT: " + compareBgt + "</div>"
            : "<div class='match-diff'>BGT (कक्षा): " + compareBgt + "</div>")
        : "";
      var exactTag = (Array.isArray(c.exactRolls) && c.exactRolls.length) ? "<div style='font-size:10px;color:var(--blue);'>Exact List</div>" : "";

      return "<tr>" +
        "<td><input type='text' data-cidx='" + idx + "' data-ckey='cls' value='" + esc(c.cls) + "' /></td>" +
        "<td><input type='text' data-cidx='" + idx + "' data-ckey='sec' value='" + esc(c.sec || "A") + "' /></td>" +
        "<td><input type='number' min='0' data-cidx='" + idx + "' data-ckey='boys' value='" + b + "' /></td>" +
        "<td><input type='number' min='0' data-cidx='" + idx + "' data-ckey='girls' value='" + g + "' /></td>" +
        "<td><strong>" + bgtTot + "</strong></td>" +
        "<td><input type='number' min='0' data-cidx='" + idx + "' data-ckey='start' value='" + st + "' /></td>" +
        "<td><input type='number' min='0' data-cidx='" + idx + "' data-ckey='end' value='" + en + "' /></td>" +
        "<td><input type='text' data-cidx='" + idx + "' data-ckey='nso' value='" + esc(c.nso || "") + "' placeholder='1053, 1085' /></td>" +
        "<td><strong>" + act + "</strong>" + (nsoCnt ? (" <small style='color:var(--red);'>(-" + nsoCnt + ")</small>") : "") + matchBadge + exactTag + "</td>" +
        "<td><div style='display:flex;gap:4px;'>" +
          "<button class='btn-sec btn-mini' type='button' title='इस क्लास/सेक्शन की Excel/PDF अपलोड करें' data-cupload='" + idx + "'>📤</button>" +
          "<button class='btn-del' type='button' data-cdel='" + idx + "'>×</button>" +
        "</div></td></tr>";
    }).join("");

    $("stuStatsBar").innerHTML =
      "<div class='stat-card'><div class='kpi-top'><span>Active परीक्षार्थी</span><span class='kpi-ico'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><path d=\'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\'/><circle cx=\'9\' cy=\'7\' r=\'4\'/><path d=\'M22 21v-2a4 4 0 0 0-3-3.87\'/><path d=\'M16 3.13a4 4 0 0 1 0 7.75\'/></svg></span></div><b>" + totA + "</b><span class='kpi-foot'>रोल नंबर आवंटित</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>BGT संदर्भ (कक्षा)</span><span class='kpi-ico ico-teal'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><line x1=\'18\' y1=\'20\' x2=\'18\' y2=\'10\'/><line x1=\'12\' y1=\'20\' x2=\'12\' y2=\'4\'/><line x1=\'6\' y1=\'20\' x2=\'6\' y2=\'14\'/></svg></span></div><b>" + (totB + totG) + "</b><span class='kpi-foot'>छात्र " + totB + " / छात्रा " + totG + "</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>NSO / डमी अलग</span><span class='kpi-ico ico-amber'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><circle cx=\'12\' cy=\'12\' r=\'10\'/><line x1=\'4.93\' y1=\'4.93\' x2=\'19.07\' y2=\'19.07\'/></svg></span></div><b>" + totN + "</b><span class='kpi-foot'>सीटिंग से बाहर</span></div>" +
      "<div class='stat-card'><div class='kpi-top'><span>कक्षा / सेक्शन</span><span class='kpi-ico ico-purple'><svg class=\'lucide\' viewBox=\'0 0 24 24\'><rect x=\'4\' y=\'2\' width=\'16\' height=\'20\' rx=\'2\'/><path d=\'M9 22v-4h6v4\'/><path d=\'M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01\'/></svg></span></div><b>" + App.state.classes.length + "</b><span class='kpi-foot'>सक्रिय अनुभाग</span></div>";

    renderStudentSmartSolver(builtPools);
    renderVocationalSummaryBox(builtPools);
    renderRosterTable();
  }

  function renderVocationalSummaryBox(builtPools) {
    var box = $("vocSummaryBox");
    if (!box) return;
    var voc = Array.isArray(App.state.vocational) ? App.state.vocational : [];
    if (!voc.length) { box.innerHTML = ""; return; }
    var syncRes = App.syncVocationalWithRoster();

    var trades = [], byCls = {};
    voc.forEach(function (v) {
      if (trades.indexOf(v.trade) === -1) trades.push(v.trade);
      if (!byCls[v.cls]) byCls[v.cls] = { total: 0, trades: {} };
      byCls[v.cls].total++;
      byCls[v.cls].trades[v.trade] = (byCls[v.cls].trades[v.trade] || 0) + 1;
    });

    var clsKeys = Object.keys(byCls).sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    var ths = trades.map(function (t) { return "<th>" + esc(t) + "</th>"; }).join("");
    var trs = clsKeys.map(function (cn) {
      var bgtC = (builtPools && builtPools.statsByCls[cn]) ? (builtPools.statsByCls[cn].bgtTotal || builtPools.statsByCls[cn].active) : 0;
      var nonVoc = bgtC > 0 ? Math.max(0, bgtC - byCls[cn].total) : "—";
      var tds = trades.map(function (t) { return "<td>" + (byCls[cn].trades[t] || 0) + "</td>"; }).join("");
      return "<tr><td><strong>" + esc(cn) + "th</strong></td>" + tds + "<td><strong>" + byCls[cn].total + "</strong></td><td>" + (bgtC || "—") + "</td><td>" + nonVoc + "</td></tr>";
    }).join("");

    var linkHint = syncRes.unlinked > 0
      ? ("<div class='hint' style='color:var(--amber);font-weight:700;'>⚠️ रिमाइंडर: " + syncRes.linked + "/" + syncRes.total + " छात्रों के रोल नंबर SRNO से लिंक हुए हैं। बाकी के रोल नंबर जोड़ने के लिए Step 2 में कक्षा 9–12 की Roll Number .xls अपलोड करें (अभी SR-xxxx से सीटिंग बनेगी)।</div>")
      : ("<div class='hint' style='color:var(--green);font-weight:700;'>✅ सभी " + syncRes.total + " वोकेशनल छात्रों के रोल नंबर SRNO से 100% लिंक हो चुके हैं!</div>");

    box.innerHTML = linkHint +
      "<div class='table-wrap'><table><thead><tr><th>कक्षा</th>" + ths + "<th>कुल वोकेशनल</th><th>BGT कुल</th><th>Non-Vocational</th></tr></thead><tbody>" + trs + "</tbody></table></div>";
  }

  function renderRosterTable() {
    var q = ($("rosterSearch") ? $("rosterSearch").value : "").toLowerCase().trim();
    $("rosterCountSpan").textContent = App.state.roster.length;
    var filtered = App.state.roster.filter(function (s) {
      if (!q) return true;
      return (s.name + " " + s.roll + " " + s.cls + " " + s.father).toLowerCase().indexOf(q) !== -1;
    }).slice(0, 200);

    $("rosterTableBody").innerHTML = filtered.map(function (s) {
      var realIdx = App.state.roster.indexOf(s);
      return "<tr><td>" + esc(s.cls) + "</td><td>" + esc(s.sec) + "</td><td><strong>" + esc(s.roll) + "</strong></td><td>" + esc(s.name) + "</td><td>" + esc(s.father) + "</td><td>" + (s.gender === "Female" ? "छात्रा" : "छात्र") + "</td>" +
        "<td><label style='margin:0;display:inline-flex;align-items:center;gap:4px;cursor:pointer;'><input type='checkbox' data-rnso='" + realIdx + "'" + (s.nso ? " checked" : "") + " style='width:auto;min-height:auto;' /> NSO</label></td>" +
        "<td style='text-align:center;'><input type='checkbox' data-rcwsn='" + realIdx + "'" + (s.cwsn ? " checked" : "") + " style='width:auto;min-height:auto;cursor:pointer;' title='दिव्यांग छात्र (हमेशा भूतल कक्ष में)' /></td></tr>";
    }).join("") || "<tr><td colspan='8' style='text-align:center;color:var(--muted);'>अभी कोई व्यक्तिगत छात्र फ़ाइल अपलोड नहीं की गई है।</td></tr>";
  }

  function fillManualVocPresetDropdown() {
    var sel = $("mTtVocPreset");
    if (!sel) return;
    var activeTrades = (App.state.profile && Array.isArray(App.state.profile.vocationalTrades) && App.state.profile.vocationalTrades.length)
      ? App.state.profile.vocationalTrades
      : App.getAllVocationalTrades();
    sel.innerHTML =
      "<option value=''>— सामान्य विषय लिखें —</option>" +
      "<option value='Vocational (All Active Trades)'>Vocational (सभी चयनित ट्रेड)</option>" +
      activeTrades.map(function (tr) {
        return "<option value='" + esc("Vocational: " + tr) + "'>" + esc("Vocational: " + tr) + "</option>";
      }).join("");
  }

  function renderTimetableTab() {
    var grp = App.state.ui.ttGroup || "6-8", mode = App.state.ui.ttMode || "UPLOAD";
    $("btnTtGroup68").className = grp === "6-8" ? "seg-btn active" : "seg-btn";
    $("btnTtGroup912").className = grp === "9-12" ? "seg-btn active" : "seg-btn";
    $("btnTtGroupAll").className = grp === "ALL" ? "seg-btn active" : "seg-btn";
    $("btnTtModeUpload").className = mode === "UPLOAD" ? "seg-btn active" : "seg-btn";
    $("btnTtModeManual").className = mode === "MANUAL" ? "seg-btn active" : "seg-btn";
    $("ttUploadPanel").style.display = mode === "UPLOAD" ? "block" : "none";
    $("ttManualPanel").style.display = mode === "MANUAL" ? "block" : "none";
    if (grp === "6-8" || grp === "9-12") $("ttFileScope").value = grp;
    fillManualVocPresetDropdown();

    var activeRows = App.getActiveTimetableRows();
    var scoped = activeRows.filter(function (r) {
      if (grp === "6-8") return ["6", "7", "8"].indexOf(r.cls) !== -1;
      if (grp === "9-12") return ["9", "10", "11", "12"].indexOf(r.cls) !== -1;
      return true;
    });

    $("ttTableBody").innerHTML = scoped.map(function (r, seq) {
      return "<tr>" +
        "<td>" + (seq + 1) + "</td>" +
        "<td><input type='date' data-tidx='" + r.idx + "' data-tkey='date' value='" + esc(r.date) + "' /></td>" +
        "<td><select data-tidx='" + r.idx + "' data-tkey='shift'>" +
          "<option value='प्रथम पारी'" + (r.shift === "प्रथम पारी" ? " selected" : "") + ">प्रथम पारी</option>" +
          "<option value='द्वितीय पारी'" + (r.shift === "द्वितीय पारी" ? " selected" : "") + ">द्वितीय पारी</option>" +
        "</select></td>" +
        "<td><input type='text' data-tidx='" + r.idx + "' data-tkey='time' value='" + esc(r.time || "") + "' /></td>" +
        "<td><input type='text' data-tidx='" + r.idx + "' data-tkey='cls' value='" + esc(r.cls) + "' /></td>" +
        "<td><input type='text' data-tidx='" + r.idx + "' data-tkey='subject' value='" + esc(r.subject) + "' /></td>" +
        "<td><button class='btn-del' type='button' data-tdel='" + r.idx + "'>×</button></td>" +
        "</tr>";
    }).join("") || "<tr><td colspan='7' style='text-align:center;color:var(--muted);'>इस वर्ग में कोई टाइम-टेबल प्रविष्टि नहीं है।</td></tr>";

    var groups = App.getAutoDateGroups();
    $("ttAutoGroupBox").innerHTML = groups.length
      ? groups.map(function (g, gi) {
          return "<div><strong>समूह " + (gi + 1) + ":</strong> [" + esc(g.label) + "] → प्रथम पारी: Cl(" + esc(g.s1 || "—") + ") | द्वितीय पारी: Cl(" + esc(g.s2 || "—") + ")</div>";
        }).join("")
      : "टाइम-टेबल भरते ही समान दिनों के समूह यहाँ अपने-आप बन जाएँगे।";

    var built = App.buildActiveStudentPools();
    var slotMap = {}, order = [];
    activeRows.forEach(function (r) {
      var k = r.date + "||" + r.shift;
      if (!slotMap[k]) { slotMap[k] = { date: r.date, shift: r.shift, cls: [] }; order.push(k); }
      if (slotMap[k].cls.indexOf(r.cls) === -1) slotMap[k].cls.push(r.cls);
    });

    $("ttLoadSummary").innerHTML = order.slice(0, 14).map(function (k) {
      var item = slotMap[k], sum = 0;
      var meta = App.getShiftMeta(item.date, item.shift);
      var detail = item.cls.map(function (c) {
        var vf = App.detectVocationalFilter(meta.subjByCls[c]);
        if (vf.isVoc) {
          var vInfo = App.getVocationalClassPool(c, vf.trades);
          if (vInfo && vInfo.total > 0) {
            sum += vInfo.total;
            return "Cl-" + c + " Voc(" + vInfo.total + ")";
          }
        }
        var cnt = built.statsByCls[c] ? built.statsByCls[c].active : 0;
        sum += cnt;
        return "Cl-" + c + "(" + cnt + ")";
      });
      return "<div><strong>" + esc(item.date) + " • " + esc(item.shift) + ":</strong> " + sum + " बच्चे [" + esc(detail.join(", ")) + "]</div>";
    }).join("") || "<div>टाइम-टेबल जोड़ते ही यहाँ कुल परीक्षार्थियों की गणना दिखेगी।</div>";
  }

  var PRESET_EXPLAINS = {
    AUTO_SMART: "⭐ ऑटो-स्मार्ट फाइनल प्लान: कम से कम कमरे खुलेंगे, 1–5 बच्चों के लिए नया कमरा 100% बंद (Auto-Flex से समायोजन) रहेगा और उन्हीं कमरों में न्यूनतम/0 टकराव स्वतः लॉक होगा।",
    CLEAN_SPLIT: "⚖️ साफ़ बंटवारा: एक छोटे कमरे में 3–4 कक्षाओं की खिचड़ी नहीं बनेगी, बच्चों का बराबर बंटवारा होगा और 1–5 बच्चों के लिए अतिरिक्त कमरा बंद रहेगा।",
    ZERO_CONFLICT: "🛡️ 100% शून्य टकराव: अगल-बगल टकराव शून्य करने को सर्वोच्च प्राथमिकता दी जाएगी — बड़ी कक्षा (>60%) होने पर स्वतः 1 अतिरिक्त कक्ष खुल जाएगा।",
    TWO_TRACK_ZERO: "⭐ ऑटो-स्मार्ट फाइनल प्लान (2-ट्रैक सम–विषम सहित)।",
    STANDARD_MIN: "⭐ ऑटो-स्मार्ट फाइनल प्लान (कम कमरे व स्टाफ़ बचत)।",
    EQUAL_BALANCE: "⚖️ साफ़ बंटवारा (सभी कमरों में समान अनुपात)।",
    SEQUENTIAL: "📋 साधारण क्रम (कक्ष 1 से क्रमवार भराव)।",
    CUSTOM: "⚙️ कस्टम मोड: नीचे 'बारीक सेटिंग्स बदलें' खोलकर आप हर नियम अपनी मर्ज़ी से तय कर सकते हैं।"
  };

  function getClassColorCls(clsStr) {
    var c = String(clsStr || "").replace(/[^\d]/g, "");
    if (["6", "7", "8", "9", "10", "11", "12"].indexOf(c) !== -1) return "cls-" + c;
    return "cls-other";
  }

  function formatClassWiseTiming(alloc, rd) {
    if (!alloc) return "";
    var tMap = alloc.timeByCls || {};
    var classesHere = [];
    if (rd && rd.summaryRows && rd.summaryRows.length) {
      rd.summaryRows.forEach(function (sr) {
        if (classesHere.indexOf(String(sr.cls)) === -1) classesHere.push(String(sr.cls));
      });
    } else if (alloc.activeClasses && alloc.activeClasses.length) {
      classesHere = alloc.activeClasses.slice();
    }
    var byTime = {}, order = [];
    classesHere.forEach(function (cn) {
      var tm = tMap[cn];
      if (!tm) return;
      if (!byTime[tm]) { byTime[tm] = []; order.push(tm); }
      byTime[tm].push(cn);
    });
    if (order.length <= 1) return order[0] || alloc.timing || "";
    return order.map(function (tm) {
      return "कक्षा " + byTime[tm].join(",") + ": " + tm;
    }).join(" | ");
  }

  function renderLiveSeatMap(hostId, alloc) {
    var host = $(hostId);
    if (!host) return;
    if (!alloc) {
      host.innerHTML = "<div class='hint'>कोई डेटा उपलब्ध नहीं है।</div>";
      return;
    }
    seatMapStore[hostId] = alloc;

    // Collect classes present for legend filter
    var clsCounts = {}, clsOrder = [];
    alloc.roomsOut.forEach(function (rd) {
      if (!rd.seatedList) return;
      rd.seatedList.forEach(function (st) {
        var c = String(st.cls || "");
        if (!clsCounts[c]) { clsCounts[c] = 0; clsOrder.push(c); }
        clsCounts[c]++;
      });
    });
    clsOrder.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });

    if (seatMapFilter !== "ALL" && seatMapFilter !== "CONFLICT" && !clsCounts[seatMapFilter]) {
      seatMapFilter = "ALL";
    }
    if (seatMapFilter === "CONFLICT" && !alloc.totalConflicts) {
      seatMapFilter = "ALL";
    }

    var toolbarHtml = "<div class='seat-map-toolbar'>" +
      "<button type='button' class='seat-legend-pill" + (seatMapFilter === "ALL" ? " active" : "") + "' data-map-filter='ALL' data-map-host='" + esc(hostId) + "'>सभी (" + alloc.totalSeated + ")</button>" +
      clsOrder.map(function (c) {
        return "<button type='button' class='seat-legend-pill" + (seatMapFilter === c ? " active" : "") + "' data-map-filter='" + esc(c) + "' data-map-host='" + esc(hostId) + "'>" +
          "<span class='seat-dot " + getClassColorCls(c) + "'></span>कक्षा " + esc(c) + " (" + clsCounts[c] + ")</button>";
      }).join("") +
      (alloc.totalConflicts > 0
        ? ("<button type='button' class='seat-legend-pill" + (seatMapFilter === "CONFLICT" ? " active" : "") + "' style='border-color:#ef4444;color:" + (seatMapFilter === "CONFLICT" ? "#fff" : "#b91c1c") + ";' data-map-filter='CONFLICT' data-map-host='" + esc(hostId) + "'>⚠️ केवल टकराव (" + alloc.totalConflicts + ")</button>")
        : "<span class='seat-badge-ok' style='margin-left:auto;'>✅ पूरे विद्यालय में 0 टकराव</span>") +
    "</div>";

    var cardsHtml = alloc.roomsOut.map(function (rd, rIdx) {
      var isOff = rd.skipped || rd.count === 0;
      var cardCls = "seat-room-card" + (rd.conflicts > 0 ? " has-conflict" : "") + (isOff ? " room-off" : "");
      var badgeHtml = rd.skipped
        ? "<span class='status-chip man-off'>⛔ मैन्युअल बंद</span>"
        : (rd.count === 0
            ? "<span class='status-chip auto-off'>⚪ बंद (ऑटो)</span>"
            : (rd.conflicts > 0
                ? ("<span class='seat-badge-err'>⚠️ " + rd.conflicts + " टकराव</span>")
                : "<span class='seat-badge-ok'>✅ 0 टकराव</span>"));

      var gridHtml = "";
      if (isOff) {
        gridHtml = "<div style='text-align:center;font-size:11.5px;color:var(--muted);padding:14px 6px;'>" +
          (rd.skipped ? "इस पारी के लिए यह कक्ष मैन्युअल बंद (Skip) है।" : "इस पारी में इस कक्ष की आवश्यकता नहीं है (ऑटो बंद)।") +
        "</div>";
      } else {
        var cells = [];
        var validSeatBudget = rd.maxSeats;
        for (var r = 0; r < rd.rows; r++) {
          for (var c = 0; c < rd.cols; c++) {
            var st = rd.matrix[r][c];
            var colMajorIndex = c * rd.rows + r;
            var isConflict = Boolean(rd.conflictCells && rd.conflictCells[r + "," + c]);
            if (st) {
              var dimmed = (seatMapFilter === "CONFLICT" && !isConflict) ||
                           (seatMapFilter !== "ALL" && seatMapFilter !== "CONFLICT" && String(st.cls) !== seatMapFilter);
              var cellCls = "seat-cell " + getClassColorCls(st.cls) + (isConflict ? " seat-conflict" : "") + (dimmed ? " seat-dimmed" : "");
              cells.push(
                "<div class='" + cellCls + "' data-seat-host='" + esc(hostId) + "' data-seat-ri='" + rIdx + "' data-seat-r='" + r + "' data-seat-c='" + c + "'>" +
                  esc(st.roll) +
                "</div>"
              );
            } else if (colMajorIndex < validSeatBudget) {
              var empDim = (seatMapFilter !== "ALL") ? " seat-dimmed" : "";
              cells.push("<div class='seat-cell seat-empty" + empDim + "' data-seat-host='" + esc(hostId) + "' data-seat-ri='" + rIdx + "' data-seat-r='" + r + "' data-seat-c='" + c + "'>—</div>");
            } else {
              cells.push("<div class='seat-cell seat-na'></div>");
            }
          }
        }
        gridHtml = "<div class='seat-board-strip'>ब्लैकबोर्ड / वीक्षक की ओर (" + rd.rows + "×" + rd.cols + ")</div>" +
          "<div class='seat-mini-grid' style='grid-template-columns:repeat(" + rd.cols + ", minmax(0, 1fr));'>" + cells.join("") + "</div>";
      }

      var sumLine = rd.summaryRows && rd.summaryRows.length
        ? rd.summaryRows.map(function (sr) { return "Cl-" + sr.cls + (sr.trade ? ("-" + App.shortTradeTag(sr.trade)) : "") + ":" + sr.count; }).join(" • ")
        : ("क्षमता: " + rd.maxSeats);

      return "<div class='" + cardCls + "'>" +
        "<div class='seat-room-head'>" +
          "<div><div class='seat-room-title'>" + esc(rd.room.name) + (rd.room.wing ? (" <small style='color:var(--muted);'>(" + esc(rd.room.wing) + ")</small>") : "") + "</div>" +
          "<div class='seat-room-sub'>" + rd.count + "/" + rd.maxSeats + " सीटें • " + esc(sumLine) + "</div></div>" +
          "<div class='seat-room-badges'>" + badgeHtml +
            (rd.conflicts > 0 ? ("<button type='button' class='btn-warn btn-mini' data-open-solver='" + (hostId === "prLiveSeatMapContainer" ? "pr" : "rm") + "' title='इस कक्ष के टकराव का स्मार्ट समाधान देखें'>🛠️ समाधान</button>") : "") +
            (!isOff ? ("<button type='button' class='btn-sec btn-mini' data-zoom-host='" + esc(hostId) + "' data-zoom-ri='" + rIdx + "'>🔍 Zoom</button>") : "") +
          "</div>" +
        "</div>" + gridHtml + "</div>";
    }).join("");

    host.innerHTML = toolbarHtml + "<div class='seat-rooms-grid'>" + cardsHtml + "</div>";
  }

  function buildSeatInfoHtml(alloc, ri, r, c) {
    if (!alloc || !alloc.roomsOut || !alloc.roomsOut[ri]) return "";
    var rd = alloc.roomsOut[ri];
    var st = (rd.matrix[r] && rd.matrix[r][c]) ? rd.matrix[r][c] : null;
    var loc = esc(rd.room.name) + " • Line " + (c + 1) + ", Row " + (r + 1);
    if (!st) {
      return "<div><strong>" + loc + "</strong></div><div>स्थिति: <strong>खाली सीट (Empty Seat)</strong></div>";
    }
    var subj = st.trade ? ("Vocational: " + st.trade) : ((alloc.subjByCls && alloc.subjByCls[st.cls]) || "—");
    var isConf = Boolean(rd.conflictCells && rd.conflictCells[r + "," + c]);
    return "<div><strong>रोल नं.: " + esc(st.roll) + "</strong> (कक्षा " + esc(st.cls) + "-" + esc(st.sec || "A") + ")</div>" +
      (st.name ? ("<div>नाम: <strong>" + esc(st.name) + "</strong>" + (st.father ? (" / पिता: " + esc(st.father)) : "") + "</div>") : "") +
      (st.srno ? ("<div>SR नं.: " + esc(st.srno) + "</div>") : "") +
      "<div>विषय: " + esc(subj) + "</div>" +
      "<div style='opacity:0.85;font-size:11px;'>" + loc + "</div>" +
      (isConf ? "<div style='color:#fca5a5;font-weight:800;margin-top:2px;'>⚠️ चेतावनी: बगल वाली सीट पर भी यही कक्षा है!</div>" : "");
  }

  function renderZoomModalBody() {
    if (!zoomSwapState) return;
    var zs = zoomSwapState;
    var alloc = zs.alloc, rd = zs.rd;
    var bodyEl = $("seatZoomBody");
    if (!bodyEl) return;

    var curMat = zs.matrix, curLabels = zs.colLabels;
    var confRes = App.recomputeRoomConflicts(curMat, rd.rows, rd.cols, rd.benchType || "SINGLE");
    var isTwoSeater = (rd.benchType === "TWO_SEATER");

    var ths = "<th>पंक्ति</th>" + curLabels.map(function (lb, ci) {
      var selCol = (zs.selType === "COL" && zs.selC === ci) ? " swap-selected" : "";
      var aisleCls = (isTwoSeater && ci % 2 === 1 && ci < rd.cols - 1) ? " aisle-right" : "";
      return "<th class='swap-col-hdr" + selCol + aisleCls + "' draggable='true' data-zcol='" + ci + "' title='पूरी लाइन बदलने हेतु क्लिक/ड्रैग करें'>Line " + (ci + 1) + "<br/><small>(" + esc(lb) + ")</small></th>";
    }).join("");

    var trs = "";
    for (var r = 0; r < rd.rows; r++) {
      var tds = "<th>R" + (r + 1) + "</th>";
      for (var c = 0; c < rd.cols; c++) {
        var st = curMat[r][c];
        var isConf = Boolean(confRes.conflictCells && confRes.conflictCells[r + "," + c]);
        var selSeat = (zs.selType === "SEAT" && zs.selR === r && zs.selC === c) ? " swap-selected" : "";
        var aisleCls = (isTwoSeater && c % 2 === 1 && c < rd.cols - 1) ? " aisle-right" : "";
        if (st) {
          var clsCss = isConf ? "z-conflict" : getClassColorCls(st.cls);
          tds += "<td class='swap-cell " + clsCss + selSeat + aisleCls + "' draggable='true' data-zr='" + r + "' data-zc='" + c + "'><strong>" + esc(st.roll) + "</strong>" +
            "<span class='zoom-stu-sub'>Cl-" + esc(st.cls) + (st.trade ? ("-" + App.shortTradeTag(st.trade)) : "") +
            (st.name ? (" • " + esc(st.name.split(" ")[0])) : "") + (st.cwsn ? " ♿" : "") + "</span></td>";
        } else {
          tds += "<td class='swap-cell" + selSeat + aisleCls + "' data-zr='" + r + "' data-zc='" + c + "' style='color:#94a3b8;background:#f8fafc;'>—</td>";
        }
      }
      trs += "<tr>" + tds + "</tr>";
    }

    var sumRows = rd.summaryRows.map(function (sr) {
      var sub = sr.trade ? ("Vocational: " + sr.trade) : ((alloc.subjByCls && alloc.subjByCls[sr.cls]) || "—");
      return "<tr><td><strong>" + esc(sr.cls) + "th</strong></td><td style='text-align:left;'>" + esc(sub) + "</td><td><strong>" + esc(sr.range) + "</strong></td><td><strong>" + sr.count + "</strong></td><td>" + esc(sr.nso || "—") + "</td></tr>";
    }).join("");

    var deltaTxt = (zs.ops.length > 0)
      ? (" • <strong>बदलाव असर:</strong> टकराव " + zs.origConflicts + " → <strong>" + confRes.conflicts + "</strong> (" + zs.ops.length + " अदला-बदली)")
      : "";
    var selHint = zs.selType === "COL"
      ? ("👉 <strong>Line " + (zs.selC + 1) + "</strong> चुनी गई — अब दूसरी लाइन के हेडर पर टैप करें")
      : (zs.selType === "SEAT"
          ? ("👉 <strong>R" + (zs.selR + 1) + "-L" + (zs.selC + 1) + "</strong> चुनी गई — अब दूसरी सीट पर टैप करें")
          : "💡 <strong>सुरक्षित अदला-बदली:</strong> किसी भी लाइन हेडर या सीट को टैप/ड्रैग करके इसी कमरे के अंदर बदलें (योग व रोल संख्या 100% सुरक्षित)");

    var swapBar = "<div class='swap-toolbar'>" +
      "<div>" + selHint + deltaTxt + "</div>" +
      "<div style='display:flex;gap:6px;flex-wrap:wrap;'>" +
        (zs.ops.length > 0 ? "<button type='button' class='btn-ok btn-mini' id='btnZoomSaveSwap'>✅ बदलाव लॉक करें</button>" : "") +
        ((zs.ops.length > 0 || rd.hasManualSwap) ? "<button type='button' class='btn-warn btn-mini' id='btnZoomResetSwap'>↩️ ऑटो पर रीसेट</button>" : "") +
      "</div>" +
    "</div>";

    var confNote = confRes.conflicts > 0
      ? ("<div class='err-box' style='margin-bottom:8px;'>⚠️ इस कक्ष में <strong>" + confRes.conflicts + " टकराव जोड़े</strong> हैं" + (isTwoSeater ? " (2-सीटर बेंच नियम सक्रिय)" : "") + "।</div>")
      : "<div class='ok-box' style='margin-bottom:8px;'>✅ इस कक्ष में 0 टकराव हैं — अगल-बगल हर सीट सुरक्षित है।</div>";

    bodyEl.innerHTML = swapBar + confNote +
      "<div class='table-wrap'><table class='zoom-seat-table'><thead><tr>" + ths + "</tr></thead><tbody>" + trs + "</tbody></table></div>" +
      "<div class='table-wrap'><table class='official-table'><thead><tr><th>कक्षा</th><th>विषय</th><th>रोल नं. सीमा</th><th>छात्र संख्या</th><th>NSO</th></tr></thead><tbody>" +
      sumRows + "<tr><th colspan='3' style='text-align:right;'>कुल योग</th><th>" + rd.count + "</th><th></th></tr></tbody></table></div>";
  }

  function openRoomZoomModal(hostId, ri) {
    var alloc = seatMapStore[hostId];
    if (!alloc || !alloc.roomsOut || !alloc.roomsOut[ri]) return;
    var rd = alloc.roomsOut[ri];
    var modal = $("seatZoomModal"), titleEl = $("seatZoomTitle");
    if (!modal || !titleEl) return;

    titleEl.textContent = rd.room.name + (rd.room.wing ? (" (" + rd.room.wing + ")") : "") +
      " — " + alloc.shiftName + " (" + App.formatShortDate(alloc.date) + ") • " + rd.count + "/" + rd.maxSeats + " सीटें";

    var existingSw = App.getRoomSwapData ? App.getRoomSwapData(alloc.date, alloc.shiftName, rd.room.name) : null;
    zoomSwapState = {
      hostId: hostId, ri: ri, alloc: alloc, rd: rd,
      matrix: rd.matrix.map(function (row) { return row.slice(); }),
      colLabels: rd.colLabels.slice(),
      origConflicts: rd.conflicts,
      ops: (existingSw && existingSw.sig === rd.matrixSig && Array.isArray(existingSw.ops)) ? existingSw.ops.slice() : [],
      selType: null, selR: -1, selC: -1
    };
    renderZoomModalBody();
    modal.style.display = "flex";
  }

  // =========================================================================
  // [SMART PRIORITY PROBLEM-SOLVER UI & LIVE SETUP PREVIEW DRAWER (v5.2)]
  // =========================================================================
  function renderSmartSolverBox(scope, boxId, dateVal, shiftName, pat, curAlloc) {
    var box = $(boxId);
    if (!box) return;
    if (!dateVal || !curAlloc) { box.innerHTML = ""; return; }

    var analysis = App.analyzeSeatingProblemsAndSolutions(dateVal, shiftName, pat, curAlloc);
    smartSolverStore[scope] = {
      dateVal: dateVal, shiftName: shiftName, pat: pat,
      boxId: boxId, analysis: analysis
    };

    var curAdv = App.getSlotAdvConfig(dateVal, shiftName);
    var hasActiveSmart = curAdv && Object.keys(curAdv).length > 0;

    if (!analysis.hasProblems) {
      if (hasActiveSmart) {
        box.innerHTML = "<div class='smart-active-banner'>" +
          "<span>✨ <strong>स्मार्ट समाधान सक्रिय है</strong> (" + esc(App.formatShortDate(dateVal)) + " • " + esc(shiftName) + ") — ✅ 0 टकराव, 0 शेष, " + curAlloc.usedRoomsCount + " कक्ष।</span>" +
          "<button type='button' class='btn-sec btn-mini' data-solver-clear='" + esc(scope) + "'>↩️ स्मार्ट सेटिंग हटाएँ</button>" +
        "</div>";
      } else {
        box.innerHTML = "";
      }
      return;
    }

    var opts = analysis.options || [];
    var selIdx = smartSolverSelected[scope];
    if (scope === "rm" && (selIdx == null || selIdx < 0 || selIdx >= opts.length)) {
      selIdx = opts.length > 0 ? 0 : -1;
      smartSolverSelected[scope] = selIdx;
    }
    if (selIdx >= opts.length) {
      selIdx = -1;
      smartSolverSelected[scope] = -1;
    }

    var probPills = analysis.problems.map(function (pr) {
      return "<span class='smart-prob-pill'>⚠️ " + esc(pr.text) + "</span>";
    }).join("");

    var mathHtml = analysis.mathNote
      ? ("<div class='smart-math-note'>📐 " + esc(analysis.mathNote) + "</div>")
      : "";

    var cardsHtml = opts.map(function (opt, oi) {
      var isSel = (oi === selIdx);
      var isBest = (oi === 0);
      var pLabel = opt.badgeOverride
        ? ("⭐ " + opt.badgeOverride)
        : (oi === 0 ? "⭐ प्रायोरिटी 1 (सर्वोत्तम)" : ("प्रायोरिटी " + (oi + 1)));
      var pCls = oi === 0 ? "priority-badge p1" : (oi === 1 ? "priority-badge p2" : "priority-badge");

      var impactHtml = "";
      if (opt.alloc && !opt.isActionOnly) {
        var cBefore = curAlloc.totalConflicts, cAfter = opt.alloc.totalConflicts;
        var rBefore = curAlloc.remaining, rAfter = opt.alloc.remaining;
        var uBefore = curAlloc.usedRoomsCount, uAfter = opt.alloc.usedRoomsCount;
        impactHtml =
          "<span class='impact-chip " + (cAfter === 0 ? "good" : (cAfter < cBefore ? "warn" : "")) + "'>टकराव: " + cBefore + " → " + cAfter + "</span>" +
          (rBefore > 0 || rAfter > 0
            ? ("<span class='impact-chip " + (rAfter === 0 ? "good" : "warn") + "'>शेष: " + rBefore + " → " + rAfter + "</span>")
            : "<span class='impact-chip good'>शेष: 0</span>") +
          "<span class='impact-chip'>कक्ष: " + (uBefore === uAfter ? (uAfter + " (वही)") : (uBefore + " → " + uAfter)) + "</span>";
      } else {
        impactHtml = "<span class='impact-chip good'>तुरंत 1-क्लिक सुधार</span>";
      }

      return "<div class='smart-opt-card" + (isBest ? " best-opt" : "") + (isSel ? " selected" : "") + "' data-solver-select='" + esc(scope) + "' data-solver-idx='" + oi + "'>" +
        "<div class='smart-opt-top'><span class='" + pCls + "'>" + esc(pLabel) + "</span>" +
          (isSel ? "<span style='font-size:11px;font-weight:800;color:var(--blue);'>👁️ प्रीव्यू खुला</span>" : "") +
        "</div>" +
        "<div class='smart-opt-title'>" + esc(opt.title) + "</div>" +
        "<div class='smart-opt-desc'>" + esc(opt.detail) + "</div>" +
        "<div class='smart-impact-row'>" + impactHtml + "</div>" +
        "<div class='smart-opt-actions'>" +
          "<button type='button' class='btn-sec btn-mini' data-solver-select='" + esc(scope) + "' data-solver-idx='" + oi + "'>👁️ सेटअप देखें</button>" +
          "<button type='button' class='btn-ok btn-mini' data-solver-apply='" + esc(scope) + "' data-solver-idx='" + oi + "'>✅ लागू करें</button>" +
        "</div>" +
      "</div>";
    }).join("");

    // Render Live Setup Preview Drawer for the selected priority option
    var drawerHtml = "";
    if (selIdx >= 0 && opts[selIdx]) {
      var selOpt = opts[selIdx];
      var stepsHtml = (selOpt.setupSteps || []).map(function (st) {
        return "<span class='smart-step-tag'>✓ " + esc(st) + "</span>";
      }).join("");

      var roomTableHtml = "";
      var simMapHostId = "smartSimMap_" + scope;
      if (selOpt.alloc && !selOpt.isActionOnly) {
        var cmpHtml =
          "<div class='smart-compare-strip'>" +
            "<div class='smart-cmp-box'><strong>अभी की स्थिति (Before):</strong><br/>" +
              "कक्ष: <strong>" + curAlloc.usedRoomsCount + "</strong> • टकराव: <strong style='color:var(--red);'>" + curAlloc.totalConflicts + "</strong> • शेष: <strong>" + curAlloc.remaining + "</strong>" +
            "</div>" +
            "<div class='smart-cmp-arrow'>➔</div>" +
            "<div class='smart-cmp-box after'><strong>इस विकल्प के बाद (After):</strong><br/>" +
              "कक्ष: <strong>" + selOpt.alloc.usedRoomsCount + "</strong> • टकराव: <strong style='color:" + (selOpt.alloc.totalConflicts === 0 ? "var(--green)" : "var(--amber)") + ";'>" + selOpt.alloc.totalConflicts + "</strong> • शेष: <strong>" + selOpt.alloc.remaining + "</strong>" +
            "</div>" +
          "</div>";
        var rRows = selOpt.alloc.roomsOut.filter(function (rd) { return rd.count > 0; }).map(function (rd) {
          var clsTxt = rd.summaryRows.map(function (sr) {
            return "<strong>Cl-" + esc(sr.cls) + (sr.trade ? ("-" + App.shortTradeTag(sr.trade)) : "") + ":</strong> " + esc(sr.range) + " (" + sr.count + ")";
          }).join(" • ");
          var cBadge = rd.conflicts === 0
            ? "<span class='seat-badge-ok'>✅ 0</span>"
            : ("<span class='seat-badge-err'>⚠️ " + rd.conflicts + "</span>");
          return "<tr><td><strong>" + esc(rd.room.name) + "</strong></td><td>" + rd.count + "/" + rd.maxSeats + "</td><td style='text-align:left;font-size:12px;'>" + clsTxt + "</td><td>" + cBadge + "</td></tr>";
        }).join("");

        roomTableHtml = cmpHtml +
          "<div class='table-wrap' style='margin-top:6px;'><table>" +
            "<thead><tr><th style='width:105px;'>कक्ष</th><th style='width:78px;'>सीट भराव</th><th>नया कक्षा व रोल नं. सेटअप (प्रीव्यू)</th><th style='width:72px;'>टकराव</th></tr></thead>" +
            "<tbody>" + rRows + "</tbody>" +
          "</table></div>" +
          "<div class='bar' style='margin-top:8px;margin-bottom:0;justify-content:space-between;'>" +
            "<button type='button' class='btn-sec btn-mini' data-solver-toggle-map='" + esc(scope) + "'>" +
              (smartSolverShowMap[scope] ? "🗺️ सीट नक्शा प्रीव्यू छिपाएँ" : "🗺️ इस विकल्प का लाइव सीट नक्शा देखें") +
            "</button>" +
            "<button type='button' class='btn-ok' data-solver-apply='" + esc(scope) + "' data-solver-idx='" + selIdx + "'>✅ यही सेटअप लागू करें (1-Click Apply)</button>" +
          "</div>" +
          "<div id='" + simMapHostId + "' style='display:" + (smartSolverShowMap[scope] ? "block" : "none") + ";margin-top:8px;'></div>";
      } else {
        roomTableHtml =
          "<div class='bar' style='margin-top:8px;margin-bottom:0;justify-content:flex-end;'>" +
            "<button type='button' class='btn-ok' data-solver-apply='" + esc(scope) + "' data-solver-idx='" + selIdx + "'>✅ यह सुधार तुरंत लागू करें</button>" +
          "</div>";
      }

      drawerHtml = "<div class='smart-preview-drawer'>" +
        "<div class='smart-preview-head'>" +
          "<div><strong style='color:var(--navy);font-size:13.5px;'>🔍 चयनित विकल्प का लाइव सेटअप प्रीव्यू — " + esc(selOpt.title) + "</strong></div>" +
          "<button type='button' class='btn-sec btn-mini' data-solver-close-drawer='" + esc(scope) + "'>बंद करें ×</button>" +
        "</div>" +
        "<div class='smart-setup-steps'>" + stepsHtml + "</div>" +
        roomTableHtml +
      "</div>";
    }

    box.innerHTML = "<div class='smart-solver-panel'>" +
      "<div class='smart-solver-head'>" +
        "<div class='smart-solver-title'>🧠 स्मार्ट समस्या समाधान सहायक (प्रायोरिटी क्रम में सर्वोत्तम विकल्प) — " + esc(App.formatShortDate(dateVal)) + " • " + esc(shiftName) + "</div>" +
        (hasActiveSmart ? ("<button type='button' class='btn-sec btn-mini' data-solver-clear='" + esc(scope) + "'>↩️ स्मार्ट सेटिंग हटाएँ</button>") : "") +
      "</div>" +
      "<div class='smart-problem-pills'>" + probPills + "</div>" +
      mathHtml +
      "<div style='font-size:12px;color:var(--muted);margin-bottom:7px;'>किसी भी प्रायोरिटी विकल्प पर क्लिक करके उसका पूरा कक्ष-वार नया सेटअप व सीट नक्शा पहले देखें, फिर पसंद आने पर <strong>✅ लागू करें</strong> दबाएँ (गलती लगे तो ऊपर <strong>↩️ Undo</strong> उपलब्ध है):</div>" +
      "<div class='smart-options-grid'>" + cardsHtml + "</div>" +
      drawerHtml +
    "</div>";

    // If user toggled the candidate mini seat-map preview ON, render it right inside the drawer!
    if (selIdx >= 0 && opts[selIdx] && opts[selIdx].alloc && !opts[selIdx].isActionOnly && smartSolverShowMap[scope]) {
      renderLiveSeatMap("smartSimMap_" + scope, opts[selIdx].alloc);
    }
  }


  // =========================================================================
  // [TAB 3 & TAB 7 SMART PRIORITY PROBLEM SOLVERS (v5.2)]
  // =========================================================================
  function renderStudentSmartSolver(builtPools) {
    var box = $("stuSmartSolverBox");
    if (!box) return;
    var problems = [], opts = [];
    var mismatched = [];

    App.state.classes.forEach(function (c) {
      var cn = String(c.cls || "");
      var bgt = c.bgtTotal || ((Number(c.boys) || 0) + (Number(c.girls) || 0));
      var stats = builtPools.statsByCls[cn] || { active: 0, bgtTotal: bgt };
      var diff = stats.active - (stats.bgtTotal || bgt);
      var hasExactCls = App.state.classes.some(function (x) { return String(x.cls) === cn && Array.isArray(x.exactRolls) && x.exactRolls.length > 0; });
      if (!hasExactCls && bgt > 0 && diff !== 0 && !mismatched.some(function (x) { return x.cls === cn; })) {
        mismatched.push({ cls: cn, active: stats.active, bgt: stats.bgtTotal || bgt, diff: diff });
      }
    });

    if (mismatched.length > 0) {
      problems.push("BGT व रोल नंबर संख्या में अंतर: " + mismatched.map(function (m) {
        return "कक्षा " + m.cls + " (BGT " + m.bgt + ", Active " + m.active + ")";
      }).join(", "));

      var previewSyncRows = App.state.classes.map(function (c) {
        var tot = (Number(c.boys) || 0) + (Number(c.girls) || 0);
        var nsoCnt = Object.keys(App.parseNsoSet(c.nso)).length;
        var st = parseInt(c.start, 10) || (parseInt(c.cls, 10) * 100 + 1);
        var newEnd = (tot > 0) ? (st + tot + nsoCnt - 1) : 0;
        return "<tr><td><strong>Cl-" + esc(c.cls) + "-" + esc(c.sec || "A") + "</strong></td><td>" + tot + "</td><td>" + st + " – " + newEnd + "</td><td>" + nsoCnt + "</td></tr>";
      }).join("");

      opts.push({
        id: "STU_SYNC_BGT",
        title: "BGT संख्या के अनुसार सभी Roll End स्वतः मिलाएँ (1-Click Sync)",
        detail: "प्रत्येक कक्षा का Roll End (NSO जोड़कर) उसकी BGT छात्र संख्या से स्वतः मिला देता है।",
        steps: ["BGT बनाम Active अंतर = 0 हो जाएगा", "NSO छात्र सुरक्षित बाहर रहेंगे", "Undo बटन से कभी भी वापस ला सकते हैं"],
        previewHtml: "<div class='table-wrap'><table><thead><tr><th>कक्षा</th><th>BGT छात्र</th><th>नया Roll Range</th><th>NSO</th></tr></thead><tbody>" + previewSyncRows + "</tbody></table></div>",
        action: "SYNC_BGT"
      });
      opts.push({
        id: "STU_AUTO_SERIES",
        title: "नई मानक Roll Series (601, 701, 801...) ऑटो-जनरेट करें",
        detail: "यदि शुरुआती रोल नंबर गड़बड़ हों तो सभी कक्षाओं के लिए साफ़ क्रमवार रोल नंबर बना देता है।",
        steps: ["कक्षा 6 = 601..., कक्षा 7 = 701... क्रम बनेगा", "BGT के कुल छात्रों से सटीक मेल"],
        previewHtml: "<div class='hint' style='color:var(--navy);font-weight:700;'>सभी " + App.state.classes.length + " कक्षाओं की मानक रोल सीरीज़ एक क्लिक में अपडेट होगी।</div>",
        action: "AUTO_ROLL"
      });
    }

    var vocArr = Array.isArray(App.state.vocational) ? App.state.vocational : [];
    if (vocArr.length > 0) {
      var vSync = App.syncVocationalWithRoster();
      if (vSync.unlinked > 0) {
        problems.push("वोकेशनल Format 7A के " + vSync.unlinked + "/" + vSync.total + " छात्र अभी SRNO पर हैं (Roll List से लिंक नहीं)।");
        opts.push({
          id: "STU_LINK_VOC",
          title: "कक्षा 9–12 की Excel रोल लिस्ट अपलोड कर SRNO से रोल लिंक करें",
          detail: "Step 2 में कक्षा-वार शाला दर्पण Excel (.xls/.xlsx) अपलोड होते ही SR-xxxx की जगह असली रोल नंबर स्वतः जुड़ जाएँगे।",
          steps: ["Step 2 थोक अपलोड या तालिका के 📤 बटन से फ़ाइल चुनें", "Format 7A के SRNO स्वतः रोल नंबर से जुड़ेंगे"],
          previewHtml: "<div class='hint' style='color:var(--navy);'>क्लिक करते ही स्क्रीन Step 2 के रोल नंबर अपलोड बॉक्स पर पहुँच जाएगी।</div>",
          action: "FOCUS_ROLL_UPLOAD"
        });
      }
    }

    if (!App.state.roster || !App.state.roster.length) {
      problems.push("व्यक्तिगत रोल लिस्ट (नाम, पिता का नाम, SR नं.) अभी अपलोड नहीं है — अंक सूची व कक्ष उपस्थिति पत्रक में नाम खाली रहेंगे।");
      opts.push({
        id: "STU_UPLOAD_ROSTER",
        title: "शाला दर्पण की कक्षा-वार Excel / CSV रोल लिस्ट अपलोड करें (Step 2)",
        detail: "एक बार रोल लिस्ट अपलोड करते ही अंक सूची, कक्ष उपस्थिति पत्रक (SR नं. सहित) और लाइव कक्ष प्रीव्यू में नाम व पिता का नाम स्वतः दिखने लगेंगे।",
        steps: ["Step 2 में जाकर कक्षा की .xls / .xlsx / .csv फ़ाइल चुनें", "डमी NSO रोल नंबर स्वतः अलग हो जाएँगे"],
        previewHtml: "<div class='hint' style='color:var(--navy);'>क्लिक करते ही Step 2 का रोल नंबर अपलोड विकल्प खुल जाएगा।</div>",
        action: "FOCUS_ROLL_UPLOAD"
      });
    }

    smartSolverStore.stu = { problems: problems, options: opts };
    if (!problems.length || !opts.length) { box.innerHTML = ""; return; }

    var sel = smartSolverSelected.stu;
    if (sel >= opts.length) { sel = -1; smartSolverSelected.stu = -1; }

    var probPills = problems.map(function (p) { return "<span class='smart-prob-pill'>⚠️ " + esc(p) + "</span>"; }).join("");
    var cards = opts.map(function (o, oi) {
      var isSel = (oi === sel);
      var pCls = oi === 0 ? "priority-badge p1" : "priority-badge p2";
      return "<div class='smart-opt-card" + (oi === 0 ? " best-opt" : "") + (isSel ? " selected" : "") + "' data-stu-sol-sel='" + oi + "'>" +
        "<div class='smart-opt-top'><span class='" + pCls + "'>" + (oi === 0 ? "⭐ प्रायोरिटी 1" : ("प्रायोरिटी " + (oi + 1))) + "</span>" +
          (isSel ? "<span style='font-size:11px;font-weight:800;color:var(--blue);'>👁️ विवरण खुला</span>" : "") +
        "</div>" +
        "<div class='smart-opt-title'>" + esc(o.title) + "</div>" +
        "<div class='smart-opt-desc'>" + esc(o.detail) + "</div>" +
        "<div class='smart-opt-actions'>" +
          "<button type='button' class='btn-sec btn-mini' data-stu-sol-sel='" + oi + "'>👁️ सेटअप देखें</button>" +
          "<button type='button' class='btn-ok btn-mini' data-stu-sol-apply='" + oi + "'>✅ लागू करें</button>" +
        "</div></div>";
    }).join("");

    var drawer = "";
    if (sel >= 0 && opts[sel]) {
      var so = opts[sel];
      drawer = "<div class='smart-preview-drawer'>" +
        "<div class='smart-preview-head'><strong style='color:var(--navy);'>🔍 समाधान सेटअप — " + esc(so.title) + "</strong>" +
        "<button type='button' class='btn-sec btn-mini' data-stu-sol-sel='-1'>बंद करें ×</button></div>" +
        "<div class='smart-setup-steps'>" + so.steps.map(function (x) { return "<span class='smart-step-tag'>✓ " + esc(x) + "</span>"; }).join("") + "</div>" +
        so.previewHtml +
        "<div class='bar' style='margin-top:8px;margin-bottom:0;justify-content:flex-end;'>" +
          "<button type='button' class='btn-ok' data-stu-sol-apply='" + sel + "'>✅ यही सुधार लागू करें</button>" +
        "</div></div>";
    }

    box.innerHTML = "<div class='smart-solver-panel'>" +
      "<div class='smart-solver-head'><div class='smart-solver-title'>🧠 छात्र डेटा समस्या समाधान सहायक (प्रायोरिटी क्रम में)</div></div>" +
      "<div class='smart-problem-pills'>" + probPills + "</div>" +
      "<div class='smart-options-grid'>" + cards + "</div>" + drawer + "</div>";
  }

  function renderDutySmartSolver(alloc) {
    var box = $("dutySmartSolverBox");
    if (!box) return;
    var duty = App.generateDutyRoster(alloc);
    var vacantTotal = 0, vacantRooms = [];
    duty.roomAssignments.forEach(function (ra) {
      var miss = ra.invigilators.filter(function (inv) { return String(inv.name || "").indexOf("रिक्त") !== -1; }).length;
      if (miss > 0) { vacantTotal += miss; vacantRooms.push(ra.roomName + " (" + miss + ")"); }
    });

    if (vacantTotal === 0) { box.innerHTML = ""; return; }

    var problems = [
      "वीक्षक कम पड़ रहे हैं: " + vacantRooms.join(", ") + " में कुल " + vacantTotal + " वीक्षक पद रिक्त हैं (" + alloc.shiftName + ")।"
    ];
    var opts = [];

    // Simulate Mode = ONE (1 invigilator per room)
    var curMode = App.state.ui.dutyInvigMode || "AUTO";
    if (curMode !== "ONE") {
      var savedMode = App.state.ui.dutyInvigMode;
      App.state.ui.dutyInvigMode = "ONE";
      var simOne = App.generateDutyRoster(alloc);
      App.state.ui.dutyInvigMode = savedMode;
      var vacOne = 0;
      simOne.roomAssignments.forEach(function (ra) {
        vacOne += ra.invigilators.filter(function (inv) { return String(inv.name || "").indexOf("रिक्त") !== -1; }).length;
      });
      if (vacOne < vacantTotal) {
        var rRows = simOne.roomAssignments.map(function (ra) {
          return "<tr><td><strong>" + esc(ra.roomName) + "</strong></td><td>" + ra.students + "</td><td style='text-align:left;'>" + ra.invigilators.map(function (x) { return esc(x.name); }).join(", ") + "</td></tr>";
        }).join("");
        opts.push({
          id: "DUTY_MODE_ONE",
          title: "सभी कक्षों में 1-1 वीक्षक मोड चुनें (सीमित स्टाफ़ हेतु)",
          detail: "हर सक्रिय कमरे में 1-1 वीक्षक लगाकर रिक्त पद " + vacantTotal + " से घटाकर " + vacOne + " कर देता है।",
          steps: ["प्रति कक्ष वीक्षक नियम: " + curMode + " → ONE (1 प्रति कक्ष)", "रिक्त पद: " + vacantTotal + " → " + vacOne],
          beforeAfter: "रिक्त वीक्षक: " + vacantTotal + " → " + vacOne,
          previewHtml: "<div class='table-wrap'><table><thead><tr><th>कक्ष</th><th>छात्र</th><th>नियुक्त वीक्षक (प्रीव्यू)</th></tr></thead><tbody>" + rRows + "</tbody></table></div>",
          action: "SET_DUTY_ONE"
        });
      }
    }

    if (curMode === "TWO") {
      var savedM2 = App.state.ui.dutyInvigMode;
      App.state.ui.dutyInvigMode = "AUTO";
      var simAuto = App.generateDutyRoster(alloc);
      App.state.ui.dutyInvigMode = savedM2;
      var vacAuto = 0;
      simAuto.roomAssignments.forEach(function (ra) {
        vacAuto += ra.invigilators.filter(function (inv) { return String(inv.name || "").indexOf("रिक्त") !== -1; }).length;
      });
      if (vacAuto < vacantTotal) {
        opts.push({
          id: "DUTY_MODE_AUTO",
          title: "Auto मोड चुनें (सामान्य कक्ष 1, बड़े हॉल में 2 वीक्षक)",
          detail: "छोटे कक्षों में 1 और बड़े हॉल में 2 वीक्षक रखकर रिक्त पद " + vacantTotal + " से " + vacAuto + " करता है।",
          steps: ["वीक्षक नियम: TWO → AUTO", "रिक्त पद: " + vacantTotal + " → " + vacAuto],
          beforeAfter: "रिक्त वीक्षक: " + vacantTotal + " → " + vacAuto,
          previewHtml: "<div class='hint' style='color:var(--navy);font-weight:700;'>सामान्य कमरों में 1 और ≥50 सीट हॉल में 2 वीक्षक लगेंगे।</div>",
          action: "SET_DUTY_AUTO"
        });
      }
    }

    if (App.state.ui.rmDistMode !== "BEST_FIT") {
      opts.push({
        id: "DUTY_BEST_FIT",
        title: "कम कमरे खोलने वाला Best-Fit मोड लागू करें (कम वीक्षक लगेंगे)",
        detail: "बड़े हॉल पहले भरकर कुल सक्रिय कमरे कम करता है जिससे सीमित स्टाफ़ में पूरी ड्यूटी लग सके।",
        steps: ["Tab 5 वितरण: Best-Fit (न्यूनतम कमरे)", "कम कमरे खुलने से कम वीक्षक चाहिएँगे"],
        beforeAfter: "न्यूनतम कक्ष = कम वीक्षक",
        previewHtml: "<div class='hint' style='color:var(--navy);font-weight:700;'>सीटिंग वितरण Best-Fit पर सेट होकर ड्यूटी सूची तुरंत अपडेट होगी।</div>",
        action: "SET_BEST_FIT"
      });
    }

    if (duty.onLeaveList && duty.onLeaveList.length > 0) {
      opts.push({
        id: "DUTY_CHECK_LEAVE",
        title: "अवकाश पर टिक (" + duty.onLeaveList.length + " कार्मिक) की जाँच करें या नया स्टाफ़ जोड़ें",
        detail: "यदि कोई कार्मिक आज उपस्थित हो गया है तो 'आज अवकाश' से टिक हटाएँ या नया कार्मिक जोड़ें।",
        steps: ["अवकाश पर: " + duty.onLeaveList.map(function (l) { return l.name; }).join(", ")],
        beforeAfter: duty.onLeaveList.length + " अवकाश पर",
        previewHtml: "<div class='hint' style='color:var(--navy);'>नीचे स्टाफ़ तालिका से 'आज अवकाश' अनटिक करें या '+ नया कार्मिक जोड़ें' दबाएँ।</div>",
        action: "FOCUS_STAFF"
      });
    }

    smartSolverStore.duty = { problems: problems, options: opts };
    var sel = smartSolverSelected.duty;
    if (sel >= opts.length) { sel = -1; smartSolverSelected.duty = -1; }

    var cards = opts.map(function (o, oi) {
      var isSel = (oi === sel);
      var pCls = oi === 0 ? "priority-badge p1" : "priority-badge p2";
      return "<div class='smart-opt-card" + (oi === 0 ? " best-opt" : "") + (isSel ? " selected" : "") + "' data-duty-sol-sel='" + oi + "'>" +
        "<div class='smart-opt-top'><span class='" + pCls + "'>" + (oi === 0 ? "⭐ प्रायोरिटी 1 (सर्वोत्तम)" : ("प्रायोरिटी " + (oi + 1))) + "</span></div>" +
        "<div class='smart-opt-title'>" + esc(o.title) + "</div>" +
        "<div class='smart-opt-desc'>" + esc(o.detail) + "</div>" +
        "<div class='smart-impact-row'><span class='impact-chip good'>" + esc(o.beforeAfter) + "</span></div>" +
        "<div class='smart-opt-actions'>" +
          "<button type='button' class='btn-sec btn-mini' data-duty-sol-sel='" + oi + "'>👁️ सेटअप देखें</button>" +
          "<button type='button' class='btn-ok btn-mini' data-duty-sol-apply='" + oi + "'>✅ लागू करें</button>" +
        "</div></div>";
    }).join("");

    var drawer = "";
    if (sel >= 0 && opts[sel]) {
      var so = opts[sel];
      drawer = "<div class='smart-preview-drawer'>" +
        "<div class='smart-preview-head'><strong style='color:var(--navy);'>🔍 वीक्षण ड्यूटी समाधान प्रीव्यू — " + esc(so.title) + "</strong>" +
        "<button type='button' class='btn-sec btn-mini' data-duty-sol-sel='-1'>बंद करें ×</button></div>" +
        "<div class='smart-setup-steps'>" + so.steps.map(function (x) { return "<span class='smart-step-tag'>✓ " + esc(x) + "</span>"; }).join("") + "</div>" +
        so.previewHtml +
        "<div class='bar' style='margin-top:8px;margin-bottom:0;justify-content:flex-end;'>" +
          "<button type='button' class='btn-ok' data-duty-sol-apply='" + sel + "'>✅ यही सेटअप लागू करें</button>" +
        "</div></div>";
    }

    box.innerHTML = "<div class='smart-solver-panel'>" +
      "<div class='smart-solver-head'><div class='smart-solver-title'>🧠 वीक्षण ड्यूटी समस्या समाधान सहायक (प्रायोरिटी क्रम में)</div></div>" +
      "<div class='smart-problem-pills'><span class='smart-prob-pill'>⚠️ " + esc(problems[0]) + "</span></div>" +
      "<div class='smart-options-grid'>" + cards + "</div>" + drawer + "</div>";
  }


  function openPatternVisualModal(targetId) {
    patternModalTarget = targetId || "rmDefaultPattern";
    var curPat = App.state.ui.defaultPattern || "VERTICAL_CONT";
    var cards = [
      {
        val: "VERTICAL_CONT",
        title: "1. लाइन-वार अलग कक्षा + पूरा भराव (A | B | A — सबसे उपयुक्त)",
        sub: "बगल में अलग कक्षा बैठेगी और एक कक्षा ख़त्म होते ही उसी लाइन में अगली कक्षा शुरू हो जाएगी (कोई सीट खाली नहीं)।",
        grid: [["901","1101","905","1105"], ["902","1102","906","1106"], ["903","1103","701","1107"], ["904","1104","702","1108"]],
        cls: [["cls-9","cls-11","cls-9","cls-11"], ["cls-9","cls-11","cls-9","cls-11"], ["cls-9","cls-11","cls-7","cls-11"], ["cls-9","cls-11","cls-7","cls-11"]]
      },
      {
        val: "VERTICAL_ALT",
        title: "2. 1 लाइन = 1 ही कक्षा (बची सीट खाली रहेगी)",
        sub: "एक लाइन में केवल एक ही कक्षा बैठेगी; कक्षा ख़त्म होने पर उस लाइन की नीचे की सीटें खाली (—) रहेंगी।",
        grid: [["901","1101","905","1105"], ["902","1102","906","1106"], ["903","1103","—","1107"], ["904","1104","—","—"]],
        cls: [["cls-9","cls-11","cls-9","cls-11"], ["cls-9","cls-11","cls-9","cls-11"], ["cls-9","cls-11","seat-empty","cls-11"], ["cls-9","cls-11","seat-empty","seat-empty"]]
      },
      {
        val: "CHECKERBOARD",
        title: "3. शतरंज क्रम — हर बगल और आगे-पीछे अलग",
        sub: "हर एक सीट छोड़कर अलग कक्षा बैठेगी (चेक बोर्ड जैसा पैटर्न)।",
        grid: [["901","1101","903","1103"], ["1102","902","1104","904"], ["905","1105","907","1107"], ["1106","906","1108","908"]],
        cls: [["cls-9","cls-11","cls-9","cls-11"], ["cls-11","cls-9","cls-11","cls-9"], ["cls-9","cls-11","cls-9","cls-11"], ["cls-11","cls-9","cls-11","cls-9"]]
      },
      {
        val: "SEQUENTIAL",
        title: "4. सीधा क्रम — पहले एक कक्षा पूरी, फिर दूसरी",
        sub: "बिना मिक्स किए एक कक्षा लगातार बैठेगी, उसके बाद दूसरी कक्षा।",
        grid: [["901","905","1101","1105"], ["902","906","1102","1106"], ["903","907","1103","1107"], ["904","908","1104","1108"]],
        cls: [["cls-9","cls-9","cls-11","cls-11"], ["cls-9","cls-9","cls-11","cls-11"], ["cls-9","cls-9","cls-11","cls-11"], ["cls-9","cls-9","cls-11","cls-11"]]
      }
    ];
    $("patternVisualBody").innerHTML = "<div class='pat-visual-grid'>" + cards.map(function (cd) {
      var tbl = "<table class='pat-mini-tbl'>" + cd.grid.map(function (row, ri) {
        return "<tr>" + row.map(function (val, ci) {
          return "<td class='" + cd.cls[ri][ci] + "'>" + val + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</table>";
      return "<div class='pat-vis-card" + (curPat === cd.val ? " active" : "") + "' data-pick-pat='" + cd.val + "'>" +
        "<div class='pat-vis-title'>" + esc(cd.title) + (curPat === cd.val ? " ✅" : "") + "</div>" +
        "<div class='pat-vis-sub'>" + esc(cd.sub) + "</div>" + tbl + "</div>";
    }).join("") + "</div>";
    $("patternVisualModal").style.display = "flex";
  }

  function renderRoomsTab() {
    var preset = App.state.ui.rmPresetMode || "AUTO_SMART";
    if (preset === "STANDARD_MIN" || preset === "TWO_TRACK_ZERO") preset = "AUTO_SMART";
    else if (preset === "EQUAL_BALANCE") preset = "CLEAN_SPLIT";
    else if (preset === "SEQUENTIAL") preset = "CUSTOM";
    if ($("rmPresetMode")) $("rmPresetMode").value = preset;
    if ($("rmPresetExplain")) $("rmPresetExplain").textContent = PRESET_EXPLAINS[preset] || PRESET_EXPLAINS.CUSTOM;

    if ($("rmDefaultPattern")) $("rmDefaultPattern").value = App.state.ui.defaultPattern || "VERTICAL_CONT";
    if ($("rmFlipRooms")) $("rmFlipRooms").value = App.state.ui.flipRooms || "YES";
    if ($("rmAntiAdjacent")) $("rmAntiAdjacent").value = App.state.ui.antiAdjacent || "YES";
    if ($("rmDistMode")) $("rmDistMode").value = App.state.ui.rmDistMode || "BEST_FIT";
    if ($("rmVocMode")) $("rmVocMode").value = App.state.ui.rmVocMode || "NORMAL_TAG";
    if ($("rmAvoidOrphan")) $("rmAvoidOrphan").value = App.state.ui.rmAvoidOrphan || "YES";

    var dates = App.getUniqueExamDates();
    var dSel = $("rmCheckDate");
    dSel.innerHTML = dates.map(function (d) { return "<option value='" + esc(d) + "'>" + esc(App.formatShortDate(d)) + " (" + esc(d) + ")</option>"; }).join("") || "<option value=''>No Dates</option>";
    if (dates.indexOf(App.state.ui.prDate) !== -1) dSel.value = App.state.ui.prDate;
    else if (dates.length) dSel.value = dates[0];
    var activeDate = dSel.value || "";

    var activeShift = App.state.ui.rmCheckShift || "प्रथम पारी";
    if ($("btnRmShift1")) $("btnRmShift1").classList.toggle("active", activeShift === "प्रथम पारी");
    if ($("btnRmShift2")) $("btnRmShift2").classList.toggle("active", activeShift === "द्वितीय पारी");

    var skipMode = App.getSlotSkipMode(activeDate, activeShift);
    if ($("btnRmSkipAuto")) $("btnRmSkipAuto").classList.toggle("active", skipMode === "AUTO");
    if ($("btnRmSkipManual")) $("btnRmSkipManual").classList.toggle("active", skipMode === "MANUAL");

    if ($("rmSeatMapDetails")) {
      var isMob = (window.innerWidth && window.innerWidth <= 768);
      $("rmSeatMapDetails").open = isMob ? Boolean(App.state.ui.rmRoomMapOpenMob) : (App.state.ui.rmRoomMapOpen !== false);
    }
    var isAnnual = String((App.state.profile && App.state.profile.examType) || "").indexOf("वार्षिक") !== -1 &&
                   String((App.state.profile && App.state.profile.examType) || "").indexOf("अर्द्ध") === -1;
    if ($("rmAnnualTimeWrap")) $("rmAnnualTimeWrap").style.display = isAnnual ? "block" : "none";
    if ($("rmAnnualSameTime")) $("rmAnnualSameTime").checked = (App.state.ui.annualSameTimeGroup !== false);
    var ctrlMode = App.state.ui.rmControlMode || "AUTO";
    if ($("btnRmModeAuto")) $("btnRmModeAuto").classList.toggle("active", ctrlMode === "AUTO");
    if ($("btnRmModeManual")) $("btnRmModeManual").classList.toggle("active", ctrlMode === "MANUAL");
    if ($("tab-rooms")) $("tab-rooms").classList.toggle("rm-auto-clean", ctrlMode === "AUTO");
    if ($("rmModeHint")) {
      $("rmModeHint").textContent = (ctrlMode === "AUTO")
        ? "Auto सक्रिय: केवल कमरों की क्षमता व लॉक/अनलॉक रखें — न्यूनतम कक्ष, Auto-Flex और 0-टकराव सॉफ्टवेयर खुद तय करेगा।"
        : "Manual सक्रिय: अब आप किसी कक्ष को बंद (Skip), मैन्युअल कक्षा/संख्या या शतरंज पैटर्न खुद चुन सकते हैं।";
    }

    var pat = App.state.ui.defaultPattern || "VERTICAL_CONT";
    var curAlloc = App.allocateShiftSeating(activeDate, activeShift, pat);
    var shiftClsList = curAlloc.activeClasses && curAlloc.activeClasses.length
      ? curAlloc.activeClasses.slice()
      : App.state.classes.map(function (c) { return String(c.cls); }).filter(function (v, i, a) { return a.indexOf(v) === -1; });

    // Sub-Tab Switch (Capacity Filling vs Room Allocation)
    var rmSub = (App.state.ui && App.state.ui.rmSubTab) || "ALLOCATION";
    if ($("btnRmSubCapacity")) $("btnRmSubCapacity").classList.toggle("active", rmSub === "CAPACITY");
    if ($("btnRmSubAllocation")) $("btnRmSubAllocation").classList.toggle("active", rmSub === "ALLOCATION");
    if ($("rmPaneCapacity")) $("rmPaneCapacity").style.display = (rmSub === "CAPACITY") ? "block" : "none";
    if ($("rmPaneAllocation")) $("rmPaneAllocation").style.display = (rmSub === "ALLOCATION") ? "block" : "none";
    if ($("rmAllocTableDetails")) {
      $("rmAllocTableDetails").open = (ctrlMode === "MANUAL" || skipMode === "MANUAL");
    }

    // 5A: CLEAN ROOM CAPACITY FILLING TABLE (Crisp R x C Grid & Stepper Digits!)
    if ($("roomCapTableBody")) {
      $("roomCapTableBody").innerHTML = App.state.rooms.map(function (rm, idx) {
        var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
        var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
        var cap = rows * cols;
        var maxS = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= cap) ? parseInt(rm.maxSeats, 10) : cap;
        var invC = rm.invigCount || "AUTO";
        var rd = curAlloc.roomsOut[idx];
        var isHallDefault = maxS >= 50 || /hall/i.test(rm.wing || "");
        var isFlexLocked = (rm.flexLock != null) ? Boolean(rm.flexLock) : !isHallDefault;
        var liveFlexTag = (rd && rd.flexAdd > 0) ? (" (+" + rd.flexAdd + ")") : "";
        var flexBtn = "<button class='" + (isFlexLocked ? "btn-outline" : "btn-primary-green") + " btn-mini' type='button' data-rflex='" + idx + "' title='लॉक (फिक्स) या अनलॉक (Auto-Flex)'>" + (isFlexLocked ? "🔒 लॉक" : ("🔓 Flex" + liveFlexTag)) + "</button>";
        var splitBtn = maxS >= 50 ? "<button class='btn-outline btn-mini' type='button' data-rsplit='" + idx + "' title='हॉल को भाग A व B में बाँटें'>✂️A/B</button>" : "";
        var bType = rm.benchType || "SINGLE";
        var flr = rm.floor || "GROUND";

        return "<tr>" +
          "<td style='text-align:center;'><div style='display:flex;gap:3px;justify-content:center;'>" +
            "<button class='btn-outline btn-mini' type='button' data-rmove='" + idx + "' data-rdir='-1'" + (idx === 0 ? " disabled" : "") + ">▲</button>" +
            "<button class='btn-outline btn-mini' type='button' data-rmove='" + idx + "' data-rdir='1'" + (idx === App.state.rooms.length - 1 ? " disabled" : "") + ">▼</button>" +
          "</div></td>" +
          "<td><input type='text' data-ridx='" + idx + "' data-rkey='name' value='" + esc(rm.name) + "' /></td>" +
          "<td>" +
            "<input type='text' data-ridx='" + idx + "' data-rkey='wing' value='" + esc(rm.wing || "Main") + "' style='margin-bottom:4px;' />" +
            "<div style='display:grid;grid-template-columns:1fr 1fr;gap:4px;'>" +
              "<select data-ridx='" + idx + "' data-rkey='floor' style='font-size:11.5px;min-height:28px;padding:2px 4px;'>" +
                "<option value='GROUND'" + (flr === "GROUND" ? " selected" : "") + ">भूतल</option>" +
                "<option value='UPPER'" + (flr === "UPPER" ? " selected" : "") + ">ऊपरी</option>" +
              "</select>" +
              "<select data-ridx='" + idx + "' data-rkey='benchType' style='font-size:11.5px;min-height:28px;padding:2px 4px;'>" +
                "<option value='SINGLE'" + (bType === "SINGLE" ? " selected" : "") + ">1-डेस्क</option>" +
                "<option value='TWO_SEATER'" + (bType === "TWO_SEATER" ? " selected" : "") + ">2-बेंच</option>" +
              "</select>" +
            "</div>" +
          "</td>" +
          "<td style='text-align:center;'><div class='stepper-box'>" +
            "<button class='btn-step' type='button' data-rstep-idx='" + idx + "' data-rstep-delta='-1'>−</button>" +
            "<input type='number' min='1' max='150' data-ridx='" + idx + "' data-rkey='maxSeats' value='" + maxS + "' />" +
            "<button class='btn-step' type='button' data-rstep-idx='" + idx + "' data-rstep-delta='1'>+</button>" +
          "</div></td>" +
          "<td style='text-align:center;'><div class='grid-rc-box'>" +
            "<input type='number' min='1' max='30' data-ridx='" + idx + "' data-rkey='rows' value='" + rows + "' title='Rows' />" +
            "<span style='font-weight:800;color:var(--muted);'>×</span>" +
            "<input type='number' min='1' max='15' data-ridx='" + idx + "' data-rkey='cols' value='" + cols + "' title='Cols' />" +
          "</div></td>" +
          "<td style='text-align:center;'><select data-ridx='" + idx + "' data-rkey='invigCount'>" +
            "<option value='AUTO'" + (invC === "AUTO" ? " selected" : "") + ">Auto</option>" +
            "<option value='1'" + (invC === "1" ? " selected" : "") + ">1</option>" +
            "<option value='2'" + (invC === "2" ? " selected" : "") + ">2</option>" +
          "</select></td>" +
          "<td style='text-align:center;'><div style='display:flex;gap:4px;justify-content:center;flex-wrap:wrap;'>" + flexBtn + splitBtn +
            "<button class='btn-del' type='button' data-rdel='" + idx + "' title='कक्ष हटाएँ'>×</button></div></td>" +
        "</tr>";
      }).join("");
    }

    // 5B: SHIFT ROOM ALLOCATION & SKIP TABLE
    if ($("roomAllocTableBody")) {
      $("roomAllocTableBody").innerHTML = App.state.rooms.map(function (rm, idx) {
        var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
        var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
        var cap = rows * cols;
        var maxS = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= cap) ? parseInt(rm.maxSeats, 10) : cap;
        var slotCfg = App.getRoomSlotConfig(activeDate, activeShift, rm);
        var rd = curAlloc.roomsOut[idx];
        var isManSkipped = slotCfg.skip;
        var isAutoUnused = !isManSkipped && (!rd || rd.count === 0);

        var colArr = Array.isArray(slotCfg.colClasses) ? slotCfg.colClasses.slice() : [];
        while (colArr.length < cols) colArr.push(shiftClsList[colArr.length % Math.max(1, shiftClsList.length)] || "EMPTY");
        colArr = colArr.slice(0, cols);

        var statusCell = "";
        if (skipMode === "AUTO") {
          statusCell = (isAutoUnused
            ? "<div class='status-chip auto-off'>⚪ बंद (ऑटो)</div>"
            : "<div class='status-chip on'>🟢 चालू (" + (rd ? rd.count : 0) + ")</div>") +
            "<label style='margin:3px 0 0;display:inline-flex;align-items:center;gap:3px;font-size:11px;cursor:pointer;color:var(--muted);'>" +
              "<input type='checkbox' data-rskip='" + idx + "' style='width:auto;min-height:auto;cursor:pointer;' /> Skip" +
            "</label>";
        } else {
          statusCell = "<label style='margin:0;display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;cursor:pointer;color:" + (isManSkipped ? "var(--red)" : "var(--green)") + ";'>" +
            "<input type='checkbox' data-rskip='" + idx + "'" + (isManSkipped ? " checked" : "") + " style='width:auto;min-height:auto;cursor:pointer;' /> " +
            (isManSkipped ? "⛔ बंद" : ("✅ चालू (" + (rd ? rd.count : 0) + ")")) +
          "</label>";
        }

        var pairPlaceholder = shiftClsList.slice(0, 2).join(",") || "9,11";
        var configCell = "";
        if (isManSkipped) {
          configCell = "<span style='font-size:12px;color:var(--red);font-weight:700;'>⛔ " + esc(activeShift) + " में मैन्युअल बंद</span>";
        } else if (slotCfg.mode === "AUTO") {
          configCell = "<span style='font-size:12px;color:var(--green);font-weight:700;'>Auto: " +
            (rd && rd.summaryRows && rd.summaryRows.length
              ? rd.summaryRows.map(function (sr) { return "Cl-" + sr.cls + (sr.trade ? ("-" + App.shortTradeTag(sr.trade)) : "") + "(" + sr.count + ")"; }).join(", ")
              : "सक्रिय कक्षाएँ स्वतः") + "</span>";
        } else if (slotCfg.mode === "MANUAL_COUNT") {
          var pcObj = slotCfg.pairCounts || {};
          var sumCnt = 0;
          var addedKeys = Object.keys(pcObj).filter(function (k) { return (parseInt(pcObj[k], 10) || 0) > 0; });
          var chips = addedKeys.map(function (cl) {
            var v = parseInt(pcObj[cl], 10) || 0;
            sumCnt += v;
            return "<span class='man-count-chip'><span>कक्षा " + esc(cl) + ":</span>" +
              "<input type='number' min='1' max='" + maxS + "' data-rslotcnt='" + idx + "' data-cls='" + esc(cl) + "' value='" + v + "' />" +
              "<button type='button' class='btn-chip-del' data-rslotcnt-del='" + idx + "' data-cls='" + esc(cl) + "'>×</button></span>";
          }).join("");
          var availCls = shiftClsList.filter(function (cl) { return addedKeys.indexOf(cl) === -1; });
          var remSeats = Math.max(0, maxS - sumCnt);
          var addRowHtml = availCls.length
            ? ("<div class='man-add-row'>" +
                "<select class='man-add-cls' data-radd-cls='" + idx + "'>" +
                  "<option value=''>कक्षा चुनें ▾</option>" +
                  availCls.map(function (cl) { return "<option value='" + esc(cl) + "'>कक्षा " + esc(cl) + "</option>"; }).join("") +
                "</select>" +
                "<input type='number' class='man-add-num' min='1' max='" + maxS + "' data-radd-num='" + idx + "' placeholder='संख्या" + (remSeats > 0 ? (" (≤" + remSeats + ")") : "") + "' />" +
                "<button type='button' class='btn-primary-green btn-mini' data-radd-btn='" + idx + "'>+ जोड़ें</button>" +
              "</div>")
            : "";
          var sumColor = sumCnt > maxS ? "var(--red)" : (sumCnt > 0 ? "var(--green)" : "var(--muted)");
          configCell = "<div class='man-count-box'>" +
            (chips ? ("<div class='man-count-wrap'>" + chips + "</div>") : "<div style='font-size:11.5px;color:var(--muted);'>नीचे से कक्षा व छात्र संख्या जोड़ें:</div>") +
            addRowHtml +
            "<div style='font-size:11px;font-weight:700;color:" + sumColor + ";'>योग: " + sumCnt + " / " + maxS + "</div></div>";
        } else if (slotCfg.mode === "MANUAL_PAIR") {
          configCell = "<input type='text' data-rslotpair='" + idx + "' value='" + esc(slotCfg.pair || "") + "' placeholder='उदा. " + esc(pairPlaceholder) + "' />";
        } else {
          configCell = "<div class='line-wrap'>" + colArr.map(function (cc, ci) {
            var opts = "<option value='EMPTY'" + (cc === "EMPTY" ? " selected" : "") + ">Blank</option>" +
              shiftClsList.map(function (cl) { return "<option value='" + esc(cl) + "'" + (cc === cl ? " selected" : "") + ">Cl-" + esc(cl) + "</option>"; }).join("");
            return "<div class='line-chip'><span>Col " + (ci + 1) + "</span><select data-rslotcol='" + idx + "' data-ci='" + ci + "'>" + opts + "</select></div>";
          }).join("") + "</div>";
        }

        return "<tr class='" + (isManSkipped ? "row-skipped" : "") + "'>" +
          "<td><strong>" + esc(rm.name) + "</strong>" + (rm.wing ? ("<div style='font-size:11px;color:var(--muted);'>" + esc(rm.wing) + "</div>") : "") + "</td>" +
          "<td style='text-align:center;'>" + statusCell + "</td>" +
          "<td style='text-align:center;'><strong>" + maxS + "</strong><div style='font-size:10.5px;color:var(--muted);'>" + rows + "×" + cols + "</div></td>" +
          "<td><select data-rslotmode='" + idx + "'>" +
            "<option value='AUTO'" + (slotCfg.mode === "AUTO" ? " selected" : "") + ">AUTO</option>" +
            "<option value='MANUAL_COUNT'" + (slotCfg.mode === "MANUAL_COUNT" ? " selected" : "") + ">MANUAL (संख्या)</option>" +
            "<option value='MANUAL_PAIR'" + (slotCfg.mode === "MANUAL_PAIR" ? " selected" : "") + ">MANUAL Pair</option>" +
            "<option value='MANUAL_COLS'" + (slotCfg.mode === "MANUAL_COLS" ? " selected" : "") + ">MANUAL Cols</option>" +
          "</select></td>" +
          "<td>" + configCell + "</td>" +
        "</tr>";
      }).join("");
    }

    renderRoomCalcSummary(curAlloc);
  }

  function renderRoomCalcSummary(preAlloc) {
    var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.getUniqueExamDates()[0] || "";
    var activeShift = App.state.ui.rmCheckShift || "प्रथम पारी";
    var pat = App.state.ui.defaultPattern || "VERTICAL_CONT";

    var s1 = (preAlloc && activeShift === "प्रथम पारी") ? preAlloc : App.allocateShiftSeating(dVal, "प्रथम पारी", pat);
    var s2 = (preAlloc && activeShift === "द्वितीय पारी") ? preAlloc : App.allocateShiftSeating(dVal, "द्वितीय पारी", pat);
    var cur = (activeShift === "द्वितीय पारी") ? s2 : s1;

    var overflow = cur.remaining > 0;
    var hasConf = cur.totalConflicts > 0;
    var boxCls = overflow ? "err-box" : (hasConf ? "warn-box" : "ok-box");

    var autoOpenBtn = (overflow && cur.slotSkipMode === "MANUAL")
      ? (" <button type='button' class='btn-ok btn-mini' data-auto-open-rooms='1' style='margin-left:6px;'>🔓 ऑटो से ज़रूरी कमरे खोलें</button>")
      : "";

    var warnList = [].concat(s1.slotWarnings || [], s2.slotWarnings || []);
    var warnHtml = warnList.length
      ? ("<div class='warn-box' style='margin-top:6px;margin-bottom:10px;'><strong>⚠️ टाइम-टेबल सुरक्षा सूचना:</strong><br/>" + warnList.map(esc).join("<br/>") + "</div>")
      : "";
    var flexHtml = (cur.autoFlexApplied && cur.autoFlexApplied.length)
      ? ("<div class='autoflex-pill'>✨ <strong>Auto-Flex सक्रिय (1–5 छात्र हेतु अतिरिक्त कक्ष " + esc((cur.closedSmallRooms || []).join(", ")) + " बंद):</strong> " + cur.autoFlexApplied.map(esc).join(" • ") + "</div>")
      : "";
    var groundHtml = (cur.groundNotes && cur.groundNotes.length)
      ? ("<div class='ground-note-box'>" + cur.groundNotes.map(esc).join("<br/>") + "</div>")
      : "";

    var confSuggestion = hasConf
      ? (" • ⚠️ <strong>" + cur.totalConflicts + " क्षैतिज टकराव</strong> (नीचे लाल घेरे देखें" + (cur.usedRoomsCount < App.state.rooms.length ? " — 1 कमरा बढ़ाकर कम करें" : "") + ")")
      : " • ✅ <strong>0 टकराव</strong>";

    $("roomCalcSummary").innerHTML =
      "<div class='" + boxCls + "' style='flex-direction:column;gap:5px;'>" +
        "<div><strong>" + esc(App.formatShortDate(dVal)) + " • " + esc(activeShift) + " (" + (cur.slotSkipMode === "MANUAL" ? "मैन्युअल मोड" : "ऑटो मोड") + "):</strong> " +
          "सक्रिय क्षमता <strong>" + cur.activeCap + "</strong> | छात्र <strong>" + cur.totalEligible + "</strong> | बैठे <strong>" + cur.totalSeated + "</strong> | प्रयुक्त कक्ष <strong>" + cur.usedRoomsCount + "</strong>" +
          (overflow ? (" | ⚠️ शेष <strong>" + cur.remaining + "</strong>" + autoOpenBtn) : " | ✅ पूर्ण") +
          confSuggestion +
        "</div>" +
        "<div style='font-size:12px;opacity:0.9;'>" +
          "<strong>प्रथम पारी:</strong> " + s1.totalSeated + "/" + s1.totalEligible + " (" + s1.usedRoomsCount + " कक्ष, " + s1.totalConflicts + " टकराव) &nbsp;|&nbsp; " +
          "<strong>द्वितीय पारी:</strong> " + s2.totalSeated + "/" + s2.totalEligible + " (" + s2.usedRoomsCount + " कक्ष, " + s2.totalConflicts + " टकराव)" +
        "</div>" +
      "</div>" + flexHtml + groundHtml + warnHtml;

    if ($("rmAutoBestBanner")) {
      $("rmAutoBestBanner").innerHTML = "🤖 <strong>ऑटो-बेस्ट सक्रिय (" + esc(App.formatShortDate(dVal)) + " • " + esc(activeShift) + "):</strong> " +
        cur.usedRoomsCount + " कक्ष • " + cur.totalSeated + "/" + cur.totalEligible + " छात्र • " +
        (cur.totalConflicts === 0 ? "✅ 0 टकराव" : ("⚠️ " + cur.totalConflicts + " टकराव")) +
        (cur.usedTwoTrack ? " (2-ट्रैक सम–विषम)" : "") +
        (cur.annualTimeGroupingActive ? " • 📅 समान-समय समूह" : "") +
        ((cur.autoFlexApplied && cur.autoFlexApplied.length) ? " • ✨ Auto-Flex" : "");
    }
    if ((App.state.ui.rmControlMode || "AUTO") === "MANUAL") {
      renderSmartSolverBox("rm", "rmSmartSolverBox", dVal, activeShift, pat, cur);
    } else if ($("rmSmartSolverBox")) {
      $("rmSmartSolverBox").innerHTML = "";
    }
    renderLiveSeatMap("rmLiveSeatMapContainer", cur);
  }

  // =========================================================================
  // [UI 3: TAB 7 STAFF MASTER (1-9 CADRE ORDER) & DUTY ORDER PREVIEW]
  // =========================================================================
  function renderDutyTab() {
    if ($("dutyInvigMode")) $("dutyInvigMode").value = App.state.ui.dutyInvigMode || "AUTO";
    if ($("dutyRotateSeed")) $("dutyRotateSeed").value = App.state.ui.dutyRotateSeed || 0;
    if ($("dutyAvoidSubject")) $("dutyAvoidSubject").checked = Boolean(App.state.ui.dutyAvoidSubject);

    $("staffTableBody").innerHTML = App.state.staff.map(function (st, idx) {
      var exSh = st.exemptShift || "BOTH";
      var isLeave = Boolean(st.onLeave);
      var showShiftSel = (st.tier && st.tier.indexOf("EXEMPT") === 0);
      return "<tr class='" + (isLeave ? "row-on-leave" : "") + "'>" +
        "<td>" + (idx + 1) + "</td>" +
        "<td><div style='display:flex;gap:2px;'>" +
          "<button class='btn-sec btn-mini' type='button' data-smove='" + idx + "' data-sdir='-1' title='ऊपर करें'" + (idx === 0 ? " disabled" : "") + ">▲</button>" +
          "<button class='btn-sec btn-mini' type='button' data-smove='" + idx + "' data-sdir='1' title='नीचे करें'" + (idx === App.state.staff.length - 1 ? " disabled" : "") + ">▼</button>" +
        "</div></td>" +
        "<td><input type='text' data-sidx='" + idx + "' data-skey='name' value='" + esc(st.name) + "' /></td>" +
        "<td><input type='text' data-sidx='" + idx + "' data-skey='post' value='" + esc(st.post) + "' /></td>" +
        "<td><input type='text' data-sidx='" + idx + "' data-skey='subject' value='" + esc(st.subject || "—") + "' /></td>" +
        "<td><select data-sidx='" + idx + "' data-skey='tier'>" +
          "<option value='INVIGILATOR'" + (st.tier === "INVIGILATOR" ? " selected" : "") + ">Tier 2: कक्ष वीक्षक</option>" +
          "<option value='EXEMPT_SUPER'" + (st.tier === "EXEMPT_SUPER" ? " selected" : "") + ">Tier 1: प्रधानाचार्य / केन्द्राधीक्षक (मुक्त)</option>" +
          "<option value='EXEMPT_INCHARGE'" + (st.tier === "EXEMPT_INCHARGE" ? " selected" : "") + ">Tier 1: परीक्षा प्रभारी (मुक्त)</option>" +
          "<option value='EXEMPT_FLYING'" + (st.tier === "EXEMPT_FLYING" ? " selected" : "") + ">Tier 1: उड़नदस्ता / फ्लाइंग (मुक्त)</option>" +
          "<option value='EXEMPT_RELIEVER'" + (st.tier === "EXEMPT_RELIEVER" ? " selected" : "") + ">रिलीवर (कक्ष वीक्षण से मुक्त)</option>" +
          "<option value='CLASS4'" + (st.tier === "CLASS4" ? " selected" : "") + ">Tier 3: चतुर्थ श्रेणी कर्मचारी (मुक्त)</option>" +
        "</select></td>" +
        "<td>" + (showShiftSel
          ? ("<select data-sidx='" + idx + "' data-skey='exemptShift'>" +
              "<option value='BOTH'" + (exSh === "BOTH" ? " selected" : "") + ">दोनों पारियाँ</option>" +
              "<option value='S1'" + (exSh === "S1" ? " selected" : "") + ">केवल प्रथम पारी</option>" +
              "<option value='S2'" + (exSh === "S2" ? " selected" : "") + ">केवल द्वितीय पारी</option>" +
            "</select>")
          : "<span style='font-size:11px;color:var(--muted);'>दोनों पारियाँ</span>") +
        "</td>" +
        "<td style='text-align:center;'><input type='checkbox' data-sleave='" + idx + "'" + (isLeave ? " checked" : "") + " style='width:auto;min-height:auto;cursor:pointer;' title='आज अवकाश पर (ड्यूटी से बाहर)' /></td>" +
        "<td><button class='btn-del' type='button' data-sdel='" + idx + "'>×</button></td>" +
      "</tr>";
    }).join("") || "<tr><td colspan='9' style='text-align:center;color:var(--muted);'>अभी कोई कार्मिक नहीं है—Teacher Data.xls अपलोड करें या नया जोड़ें।</td></tr>";

    var dVal = App.state.ui.prDate || App.getUniqueExamDates()[0] || "";
    var shVal = (App.state.ui.prShift === "द्वितीय पारी") ? "द्वितीय पारी" : "प्रथम पारी";
    var alloc = App.allocateShiftSeating(dVal, shVal, App.state.ui.defaultPattern || "VERTICAL_CONT");
    renderDutySmartSolver(alloc);
    $("dutyLivePreview").innerHTML = buildDutyOrderHtml(alloc, formatDisplayDate(dVal));
  }

  // =========================================================================
  // [UI 4: OFFICIAL A4 PRINT BUILDERS (ALL 13 FORMATS + LOGO + SHIFT OFFICERS)]
  // =========================================================================
  function fillAwardClassSelector() {
    var sel = $("awClassSec");
    if (!sel) return;
    var prev = App.state.ui.awClassSec || sel.value || "";
    var opts = [];

    App.state.classes.forEach(function (c) {
      var sec = String(c.sec || "A").trim() || "A";
      var val = "CLS|" + String(c.cls) + "|" + sec;
      opts.push({ val: val, label: "कक्षा " + c.cls + " — सेक्शन " + sec });
    });

    if (Array.isArray(App.state.vocational) && App.state.vocational.length) {
      if (App.syncVocationalWithRoster) App.syncVocationalWithRoster();
      var seenVoc = {};
      App.state.vocational.forEach(function (v) {
        var k = String(v.cls) + "|" + String(v.trade || "Vocational");
        if (!seenVoc[k]) {
          seenVoc[k] = true;
          opts.push({ val: "VOC|" + k, label: "वोकेशनल: कक्षा " + v.cls + " (" + (v.trade || "Vocational") + ")" });
        }
      });
    }

    sel.innerHTML = "<option value='ALL'>सभी कक्षाएँ (एक साथ क्रमवार)</option>" +
      opts.map(function (o) { return "<option value='" + esc(o.val) + "'>" + esc(o.label) + "</option>"; }).join("");

    if ((prev && opts.some(function (o) { return o.val === prev; })) || prev === "ALL") sel.value = prev;
    else if (opts.length) sel.value = opts[0].val;
    else sel.value = "ALL";
  }

  function fillPrintSelectors() {
    var dates = App.getUniqueExamDates();
    var dSel = $("prDate");
    dSel.innerHTML = dates.map(function (d) { return "<option value='" + esc(d) + "'>" + esc(d) + "</option>"; }).join("") || "<option value=''>No Date</option>";
    dSel.value = dates.indexOf(App.state.ui.prDate) !== -1 ? App.state.ui.prDate : (dates[0] || "");
    App.state.ui.prDate = dSel.value;

    var groups = App.getAutoDateGroups();
    $("prDateGroupPills").innerHTML = groups.map(function (g) {
      return "<button type='button' class='btn-sec btn-mini' data-dgrp-date='" + esc(g.dates[0]) + "' data-dgrp-label='" + esc(g.label) + "'>📅 " + esc(g.label) + (g.dates.length > 1 ? (" (" + g.dates.length + " दिन साथ)") : "") + "</button>";
    }).join("") || "<span class='hint'>कोई दिनांक समूह उपलब्ध नहीं।</span>";

    if ($("prDateLabel")) $("prDateLabel").value = App.state.ui.prDateLabel || "";
    $("prShift").value = App.state.ui.prShift || "प्रथम पारी";
    $("prPattern").value = App.state.ui.prPattern || App.state.ui.defaultPattern || "VERTICAL_CONT";
    $("prFormat").value = App.state.ui.prFormat || "ROOMS_COMBINED";
    $("prRoomPageBreak").value = App.state.ui.prRoomPageBreak || "YES";
    $("prShowClassTag").value = App.state.ui.prShowClassTag || "NO";
    if ($("prLogoMode")) $("prLogoMode").value = App.state.ui.prLogoMode || "BUILTIN";
    if ($("prOutPassMode")) $("prOutPassMode").value = App.state.ui.prOutPassMode || "ROOM";
    if ($("prAttachOutPass")) $("prAttachOutPass").checked = (App.state.ui.prAttachOutPass === "YES");
    if ($("prCompactGrid")) $("prCompactGrid").value = App.state.ui.prCompactGrid || "2x2";
    if ($("stPreset")) $("stPreset").value = App.state.ui.stPreset || "ST24";
    if ($("stShiftMode")) $("stShiftMode").value = App.state.ui.stShiftMode || "BOTH";
    if ($("stColorOn")) $("stColorOn").value = App.state.ui.stColorOn || "YES";
    if ($("stMarginTop")) $("stMarginTop").value = App.state.ui.stMarginTop || 0;
    if ($("stMarginLeft")) $("stMarginLeft").value = App.state.ui.stMarginLeft || 0;
    if ($("stCustomRows")) $("stCustomRows").value = App.state.ui.stCustomRows || 8;
    if ($("stCustomCols")) $("stCustomCols").value = App.state.ui.stCustomCols || 3;

    fillAwardClassSelector();
    if ($("awLayout")) $("awLayout").value = App.state.ui.awLayout || "MARKET_FOLD";
    if ($("awExamType")) $("awExamType").value = App.state.ui.awExamType || "AUTO";
    if ($("awMarksCols")) $("awMarksCols").value = App.state.ui.awMarksCols || "TWO";
    if ($("awSubject")) $("awSubject").value = App.state.ui.awSubject || "";
    if ($("awMaxMarks")) $("awMaxMarks").value = App.state.ui.awMaxMarks || "";
    if ($("awPassMarks")) $("awPassMarks").value = App.state.ui.awPassMarks || "";
    if ($("awShowFather")) $("awShowFather").value = App.state.ui.awShowFather || "YES";
  }

  function formatDisplayDate(isoDate) {
    var custom = String(App.state.ui.prDateLabel || "").trim();
    if (custom) return custom;
    return App.formatShortDate(isoDate);
  }

  var PRINT_DEV_WATERMARK_HTML = "<div class='print-dev-watermark'><span>Developed by Dheeraj Kumar Yadav</span></div>";
  var PRINT_DEV_MICRO_HTML = "<div class='print-dev-micro'>Designed &amp; Developed by Dheeraj Kumar Yadav • MGGS Devalkhas, Dungarpur</div>";

  function renderLogoHeader(innerHtml, small) {
    var logoMarkup = App.getActiveLogoMarkup ? App.getActiveLogoMarkup(small) : "";
    if (!logoMarkup) return PRINT_DEV_WATERMARK_HTML + "<div class='sheet-title-center'>" + innerHtml + "</div>";
    return PRINT_DEV_WATERMARK_HTML + "<div class='sheet-head-with-logo'>" +
      logoMarkup +
      "<div class='sheet-title-center' style='margin-bottom:0;'>" + innerHtml + "</div>" +
    "</div>";
  }

  function renderStampHtml(shiftName) {
    var p = App.state.profile;
    var off = App.getShiftOfficers(shiftName || "प्रथम पारी");
    return "<div class='stamp-footer'>" +
      "<div class='stamp-left'>परीक्षा प्रभारी" + (off.incharge ? ("<br/>" + esc(off.incharge)) : "") + "</div>" +
      "<div class='stamp-mid'>केन्द्राधीक्षक" + (off.superintendent ? ("<br/>" + esc(off.superintendent)) : "") + "</div>" +
      "<div class='stamp-right'>PEEO / PRINCIPAL<br/>" + esc(p.schoolEn || p.schoolHi) + "<br/>" +
      esc([p.block, p.district, p.state].filter(Boolean).join(", ")) +
      (p.nic ? ("<br/>NIC CODE: " + esc(p.nic)) : "") +
      "</div></div>" + PRINT_DEV_MICRO_HTML;
  }

  function renderSeatCellText(cell, tagMode) {
    if (!cell) return "—";
    var trTag = cell.trade ? (" (" + App.shortTradeTag(cell.trade) + ")") : "";
    if (tagMode === "SEC") {
      return esc(cell.roll) + "<span class='seat-sub'>" + esc(cell.cls) + "-" + esc(cell.sec || "A") + esc(trTag) + "</span>";
    }
    if (tagMode === "YES") {
      return esc(cell.roll) + "<span class='seat-sub'>Cl-" + esc(cell.cls) + esc(trTag) + "</span>";
    }
    if (cell.trade) {
      return esc(cell.roll) + "<span class='seat-sub'>" + esc(trTag.trim()) + "</span>";
    }
    return esc(cell.roll);
  }

  // 1. MASTER SHEET
  function buildMasterSheetHtml(alloc, dispDate) {
    var p = App.state.profile, bodyRows = "", grandTotal = 0;
    alloc.roomsOut.forEach(function (rd) {
      if (!rd.summaryRows.length) return;
      grandTotal += rd.count;
      var span = rd.summaryRows.length;
      rd.summaryRows.forEach(function (sr, i) {
        bodyRows += "<tr>" +
          (i === 0 ? ("<td rowspan='" + span + "'><strong>" + esc(rd.room.name) + "</strong>" + (rd.room.wing ? ("<div style='font-size:10px;color:#475569;'>" + esc(rd.room.wing) + "</div>") : "") + "</td>") : "") +
          "<td>" + esc(sr.cls) + "th" + (sr.trade ? (" <small><strong>(" + esc(sr.trade) + ")</strong></small>") : "") + "</td>" +
          "<td><strong>" + esc(sr.range) + "</strong></td>" +
          "<td>" + sr.count + "</td>" +
          (i === 0 ? ("<td rowspan='" + span + "'><strong>" + rd.count + "</strong></td>") : "") +
          "<td>" + esc(sr.nso || "") + "</td></tr>";
      });
    });
    if (!bodyRows) bodyRows = "<tr><td colspan='6'>इस दिनांक व पारी के लिए कोई छात्र आवंटित नहीं है।</td></tr>";

    return "<div class='print-sheet'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>" + esc(p.exam) + " • दिनांक: " + esc(dispDate) + "</div>" +
        "<div class='s-meta'><strong>परीक्षार्थी बैठक व्यवस्था — " + esc(alloc.shiftName) + "</strong>" + (alloc.timing ? (" (" + esc(alloc.timing) + ")") : "") + "</div>"
      ) +
      "<table class='official-table'>" +
        "<thead><tr><th>कक्ष सं.</th><th>कक्षा</th><th>रोल नं. (कहाँ से कहाँ तक)</th><th>योग</th><th>महायोग</th><th>NSO</th></tr></thead>" +
        "<tbody>" + bodyRows + "<tr><th colspan='4' style='text-align:right;'>महायोग :-</th><th>" + grandTotal + "</th><th></th></tr></tbody>" +
      "</table>" + renderStampHtml(alloc.shiftName) + "</div>";
  }

  // 2B. SEPARATE ROOM SHEETS
  function buildRoomSheetsHtml(alloc, dispDate) {
    var p = App.state.profile;
    var pageBreakCls = App.state.ui.prRoomPageBreak === "YES" ? " page-break-room" : "";
    var tagMode = App.state.ui.prShowClassTag || "NO";

    return alloc.roomsOut.filter(function (rd) { return rd.count > 0; }).map(function (rd) {
      var gridRows = "";
      for (var r = 0; r < rd.rows; r++) {
        var tds = "";
        for (var c = 0; c < rd.cols; c++) {
          var cell = rd.matrix[r][c], altCls = (c % 2 === 1) ? " alt-col" : "";
          tds += cell
            ? ("<td class='" + altCls.trim() + "'>" + renderSeatCellText(cell, tagMode) + "</td>")
            : ("<td class='empty-seat" + altCls + "'>—</td>");
        }
        gridRows += "<tr>" + tds + "</tr>";
      }
      var sumRows = rd.summaryRows.map(function (sr) {
        return "<tr><td>" + esc(sr.cls) + "th" + (sr.trade ? (" <small><strong>(" + esc(sr.trade) + ")</strong></small>") : "") + "</td><td><strong>" + esc(sr.range) + "</strong></td><td>" + sr.count + "</td><td>" + esc(sr.nso || "—") + "</td></tr>";
      }).join("");

      return "<div class='print-sheet" + pageBreakCls + "'>" +
        renderLogoHeader(
          "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
          "<div class='s-exam'>" + esc(p.exam) + " • दिनांक: " + esc(dispDate) + "</div>" +
          "<div class='s-meta'>परीक्षार्थी बैठक व्यवस्था — " + esc(alloc.shiftName) + (formatClassWiseTiming(alloc, rd) ? (" (" + esc(formatClassWiseTiming(alloc, rd)) + ")") : "") + "</div>" +
          "<div class='s-room'>" + esc(rd.room.name) + (rd.room.wing ? (" • " + esc(rd.room.wing)) : "") + "</div>"
        ) +
        "<div class='print-front-bar'>▲ ब्लैकबोर्ड / वीक्षक की ओर (FRONT) ▲</div>" +
        "<table class='seat-table'>" +
          "<thead><tr>" + rd.colLabels.map(function (lb, ci) { return "<th>Line " + (ci + 1) + (tagMode !== "NO" ? (" (" + esc(lb) + ")") : "") + "</th>"; }).join("") + "</tr></thead>" +
          "<tbody>" + gridRows + "</tbody>" +
        "</table>" +
        "<table class='official-table' style='margin-top:8px;'>" +
          "<thead><tr><th>कक्षा</th><th>रोल नं.</th><th>छात्र संख्या</th><th>NSO</th></tr></thead>" +
          "<tbody>" + sumRows + "<tr><th colspan='2' style='text-align:right;'>कुल योग</th><th>" + rd.count + "</th><th></th></tr></tbody>" +
        "</table>" + renderStampHtml(alloc.shiftName) + "</div>";
    }).join("") || "<div class='print-sheet'>कोई कक्ष आवंटित नहीं है।</div>";
  }

  // 2. COMBINED DUAL-SHIFT SINGLE-A4 ROOM SHEETS
  function buildCombinedRoomSheetsHtml(alloc1, alloc2, dispDate) {
    var p = App.state.profile;
    var pageBreakCls = App.state.ui.prRoomPageBreak === "YES" ? " page-break-room" : "";
    var tagMode = App.state.ui.prShowClassTag || "NO";
    var logoMarkupSm = App.getActiveLogoMarkup ? App.getActiveLogoMarkup(true) : "";
    var shiftsArr = [alloc1, alloc2];

    function renderHalfShift(al, rIdx) {
      var rd = al.roomsOut[rIdx];
      if (!rd || rd.count === 0) {
        return "<div class='combined-shift-half'>" +
          "<div class='combined-shift-bar'><span>" + esc(al.shiftName) + (al.timing ? (" (" + esc(al.timing) + ")") : "") + "</span><span>आवंटित: 0</span></div>" +
          "<div style='text-align:center;font-size:11.5px;color:#475569;padding:8px 4px;'>इस पारी में इस कक्ष में कोई परीक्षार्थी आवंटित नहीं है।</div>" +
        "</div>";
      }
      var denseCls = rd.rows >= 11 ? " super-dense-grid" : (rd.rows >= 9 ? " dense-grid" : "");
      var rmTimeTxt = formatClassWiseTiming(al, rd);
      var gridRows = "";
      for (var r = 0; r < rd.rows; r++) {
        var tds = "";
        for (var c = 0; c < rd.cols; c++) {
          var cell = rd.matrix[r][c], altCls = (c % 2 === 1) ? " alt-col" : "";
          tds += cell
            ? ("<td class='" + altCls.trim() + "'>" + renderSeatCellText(cell, tagMode) + "</td>")
            : ("<td class='empty-seat" + altCls + "'>—</td>");
        }
        gridRows += "<tr>" + tds + "</tr>";
      }
      var sumRows = rd.summaryRows.map(function (sr) {
        return "<tr><td>" + esc(sr.cls) + "th" + (sr.trade ? (" <small><strong>(" + esc(sr.trade) + ")</strong></small>") : "") + "</td><td><strong>" + esc(sr.range) + "</strong></td><td>" + sr.count + "</td><td>" + esc(sr.nso || "—") + "</td></tr>";
      }).join("");

      return "<div class='combined-shift-half'>" +
        "<div class='combined-shift-bar'>" +
          "<span>" + esc(al.shiftName) + (rmTimeTxt ? (" • " + esc(rmTimeTxt)) : "") + "</span>" +
          "<span>कुल छात्र: " + rd.count + " / " + rd.maxSeats + (rd.singleClassWarn ? " • ⚠️ एकल कक्षा" : "") + "</span>" +
        "</div>" +
        "<div class='print-front-bar'>▲ ब्लैकबोर्ड / वीक्षक की ओर (FRONT) ▲</div>" +
        "<table class='seat-table" + denseCls + "'>" +
          "<thead><tr>" + rd.colLabels.map(function (lb, ci) { return "<th>Line " + (ci + 1) + (tagMode !== "NO" ? (" (" + esc(lb) + ")") : "") + "</th>"; }).join("") + "</tr></thead>" +
          "<tbody>" + gridRows + "</tbody>" +
        "</table>" +
        "<table class='official-table' style='margin-top:3px;'>" +
          "<thead><tr><th>कक्षा</th><th>रोल नं.</th><th>छात्र संख्या</th><th>NSO</th></tr></thead>" +
          "<tbody>" + sumRows + "<tr><th colspan='2' style='text-align:right;'>कुल योग</th><th>" + rd.count + "</th><th></th></tr></tbody>" +
        "</table>" +
      "</div>";
    }

    var sheets = App.state.rooms.map(function (rm, rIdx) {
      var c1 = alloc1.roomsOut[rIdx] ? alloc1.roomsOut[rIdx].count : 0;
      var c2 = alloc2.roomsOut[rIdx] ? alloc2.roomsOut[rIdx].count : 0;
      if (c1 === 0 && c2 === 0) return "";
      return "<div class='print-sheet combined-room-sheet" + pageBreakCls + "'>" + PRINT_DEV_WATERMARK_HTML +
        "<div class='combined-room-header'>" +
          "<div class='cr-left-spacer'></div>" +
          "<div class='cr-center-block'>" +
            logoMarkupSm +
            "<div class='cr-title-stack'>" +
              "<div class='cr-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
              "<div class='cr-meta'>" + esc(p.exam) + " • दिनांक: " + esc(dispDate) + " • प्रथम एवं द्वितीय पारी संयुक्त बैठक व्यवस्था</div>" +
            "</div>" +
          "</div>" +
          "<div class='cr-right-badge'><div class='cr-badge'>" + esc(rm.name) + (rm.wing ? (" • " + esc(rm.wing)) : "") + "</div></div>" +
        "</div>" +
        renderHalfShift(shiftsArr[0], rIdx) +
        renderHalfShift(shiftsArr[1], rIdx) +
        renderStampHtml("प्रथम पारी") +
      "</div>";
    }).join("");

    return sheets || "<div class='print-sheet'>इस दिनांक के लिए कोई कक्ष आवंटित नहीं है।</div>";
  }

  // 3. DOOR SLIPS
  function buildDoorSlipsHtml(allocList, dispDate) {
    var p = App.state.profile;
    var slips = App.state.rooms.map(function (rm, rIdx) {
      var hasAny = allocList.some(function (al) { return al.roomsOut[rIdx] && al.roomsOut[rIdx].count > 0; });
      if (!hasAny) return "";
      var shiftBlocks = allocList.map(function (al) {
        var rd = al.roomsOut[rIdx];
        var lines = rd && rd.summaryRows.length ? rd.summaryRows.map(function (sr) {
          return "• कक्षा " + esc(sr.cls) + (sr.trade ? (" (" + esc(sr.trade) + ")") : "") + ": <strong>" + esc(sr.range) + "</strong> (कुल " + sr.count + ")" + (sr.nso ? (" | NSO: " + esc(sr.nso)) : "");
        }).join("<br/>") : "• इस पारी में कोई परीक्षार्थी नहीं";
        return "<div class='slip-shift-block'><div style='font-weight:800;border-bottom:1px dashed #64748b;padding-bottom:2px;margin-bottom:3px;'>" +
          esc(al.shiftName) + (al.timing ? (" (" + esc(al.timing) + ")") : "") + "</div><div>" + lines + "</div></div>";
      }).join("");
      return "<div class='door-slip'><div class='door-slip-head'><div style='font-size:14px;font-weight:800;'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div style='font-size:11.5px;font-weight:700;'>" + esc(p.exam) + " • दिनांक: " + esc(dispDate) + (p.nic ? (" • NIC: " + esc(p.nic)) : "") + "</div></div>" +
        "<div class='door-slip-room'>" + esc(rm.name) + (rm.wing ? (" (" + esc(rm.wing) + ")") : "") + "</div>" + shiftBlocks + "</div>";
    }).join("");
    return "<div class='slips-grid'>" + (slips || "<div class='print-sheet'>कोई द्वार पर्ची उपलब्ध नहीं।</div>") + "</div>";
  }

  // 4. STATE PEEO ATTENDANCE REPORT
  function buildStateReportHtml(alloc, dispDate) {
    var p = App.state.profile;
    var off = App.getShiftOfficers(alloc.shiftName);
    var clsList = alloc.activeClasses.length ? alloc.activeClasses : App.state.classes.map(function (c) { return String(c.cls); }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var keyPrefix = alloc.date + "|" + alloc.shiftName + "|";
    var presStore = App.state.ui.attendancePresent || {};

    var sumRegB = 0, sumRegG = 0, sumRegT = 0, sumPreB = 0, sumPreG = 0, sumPreT = 0, hasAnyPre = false, sumAbsB = 0, sumAbsG = 0, sumAbsT = 0;

    var rowsHtml = clsList.map(function (cn) {
      var st = alloc.statsByCls[cn] || { boys: 0, girls: 0, total: 0, active: 0 };
      var rB = st.boys, rG = st.girls, rT = (rB + rG) || st.active;
      sumRegB += rB; sumRegG += rG; sumRegT += rT;

      var saved = presStore[keyPrefix + cn] || { b: "", g: "", note: "" };
      var pB = saved.b !== "" ? parseInt(saved.b, 10) : null;
      var pG = saved.g !== "" ? parseInt(saved.g, 10) : null;
      var pT = (pB !== null || pG !== null) ? ((pB || 0) + (pG || 0)) : "";
      var aB = pB !== null ? Math.max(0, rB - pB) : "";
      var aG = pG !== null ? Math.max(0, rG - pG) : "";
      var aT = pT !== "" ? Math.max(0, rT - pT) : "";

      if (pT !== "") {
        hasAnyPre = true;
        sumPreB += (pB || 0); sumPreG += (pG || 0); sumPreT += pT;
        sumAbsB += (aB || 0); sumAbsG += (aG || 0); sumAbsT += aT;
      }

      return "<tr><td>" + esc(p.peeo || p.schoolEn || p.schoolHi) + "</td><td><strong>" + esc(cn) + "</strong></td><td>" + esc(p.schoolEn || p.schoolHi) + "</td>" +
        "<td>" + rB + "</td><td>" + rG + "</td><td><strong>" + rT + "</strong></td>" +
        "<td><input type='number' min='0' max='" + rB + "' data-att-k='" + esc(keyPrefix + cn) + "' data-att-f='b' value='" + esc(saved.b) + "' style='width:52px;min-width:42px;text-align:center;' /></td>" +
        "<td><input type='number' min='0' max='" + rG + "' data-att-k='" + esc(keyPrefix + cn) + "' data-att-f='g' value='" + esc(saved.g) + "' style='width:52px;min-width:42px;text-align:center;' /></td>" +
        "<td><strong>" + pT + "</strong></td><td>" + aB + "</td><td>" + aG + "</td><td><strong>" + aT + "</strong></td>" +
        "<td><input type='text' data-att-k='" + esc(keyPrefix + cn) + "' data-att-f='note' value='" + esc(saved.note || "") + "' style='width:68px;min-width:52px;' /></td></tr>";
    }).join("");

    var subjNames = Object.keys(alloc.subjByCls).map(function (c) { return alloc.subjByCls[c]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ");

    return "<div class='print-sheet'>" +
      renderLogoHeader(
        "<div class='s-school'>कार्यालय पीईईओ/यूसीईईओ " + esc(p.peeo || p.schoolEn || p.schoolHi) + "</div>" +
        "<div class='s-exam'>राज्य स्तरीय समान " + esc(p.exam) + "</div>"
      ) +
      "<div style='display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12.5px;font-weight:700;margin-bottom:8px;'>" +
        "<span>कक्षा : " + esc(clsList.join(", ")) + "</span><span>पारी :- " + esc(alloc.shiftName) + "</span>" +
        "<span>विषय :- " + esc(subjNames || "________________") + "</span><span>दिनांक :- " + esc(dispDate) + "</span></div>" +
      "<div class='table-wrap'><table class='official-table'><thead>" +
        "<tr><th rowspan='2'>पीईईओ/यूसीईईओ / विद्यालय</th><th rowspan='2'>कक्षा</th><th rowspan='2'>परीक्षा केन्द्र</th>" +
        "<th colspan='3'>कुल पंजीकृत विद्यार्थी</th><th colspan='3'>कुल उपस्थित विद्यार्थी</th><th colspan='3'>कुल अनुपस्थित विद्यार्थी</th><th rowspan='2'>विशेष</th></tr>" +
        "<tr><th>छात्र</th><th>छात्रा</th><th>कुल</th><th>छात्र</th><th>छात्रा</th><th>कुल</th><th>छात्र</th><th>छात्रा</th><th>कुल</th></tr>" +
      "</thead><tbody>" + rowsHtml +
        "<tr><th colspan='3' style='text-align:right;'>महायोग :-</th><th>" + sumRegB + "</th><th>" + sumRegG + "</th><th>" + sumRegT + "</th>" +
        "<th>" + (hasAnyPre ? sumPreB : "") + "</th><th>" + (hasAnyPre ? sumPreG : "") + "</th><th>" + (hasAnyPre ? sumPreT : "") + "</th>" +
        "<th>" + (hasAnyPre ? sumAbsB : "") + "</th><th>" + (hasAnyPre ? sumAbsG : "") + "</th><th>" + (hasAnyPre ? sumAbsT : "") + "</th><th></th></tr>" +
      "</tbody></table></div>" +
      "<div class='stamp-footer' style='margin-top:34px;'><div class='stamp-left'>परीक्षा प्रभारी" + (off.incharge ? ("<br/>" + esc(off.incharge)) : "") + "</div>" +
      "<div class='stamp-mid'>केन्द्राधीक्षक" + (off.superintendent ? ("<br/>" + esc(off.superintendent)) : "") + "</div>" +
      "<div class='stamp-right'>" + esc(off.principal) + "<br/>ब्लॉक " + esc(p.block) + ", " + esc(p.district) + ", " + esc(p.state) +
      (p.nic ? ("<br/>NIC CODE: " + esc(p.nic)) : "") + "</div></div>" + PRINT_DEV_MICRO_HTML + "</div>";
  }

  // 5. 3-TIER INVIGILATION DUTY ORDER
  function buildDutyOrderHtml(alloc, dispDate) {
    var p = App.state.profile;
    var off = App.getShiftOfficers(alloc.shiftName);
    var duty = App.generateDutyRoster(alloc);

    var tier1Labels = {
      EXEMPT_SUPER: "प्रधानाचार्य / केन्द्राधीक्षक (वीक्षण मुक्त)",
      EXEMPT_INCHARGE: "परीक्षा प्रभारी (वीक्षण मुक्त)",
      EXEMPT_FLYING: "उड़नदस्ता / फ्लाइंग (वीक्षण मुक्त)"
    };

    var t1Items = [];
    if (off.superintendent) t1Items.push("<strong>" + esc(off.superintendent) + "</strong> (केन्द्राधीक्षक — " + esc(alloc.shiftName) + ")");
    if (off.incharge) t1Items.push("<strong>" + esc(off.incharge) + "</strong> (परीक्षा प्रभारी — " + esc(alloc.shiftName) + ")");
    duty.tier1Exempt.forEach(function (s) {
      var nmLow = String(s.name || "").trim().toLowerCase();
      if (nmLow === off.superintendent.toLowerCase() || nmLow === off.incharge.toLowerCase()) return;
      t1Items.push("<strong>" + esc(s.name) + "</strong> (" + esc(tier1Labels[s.tier] || "प्रशासनिक") + ")");
    });
    var t1Html = t1Items.length ? t1Items.join(" • ") : "—";

    var roomRows = duty.roomAssignments.map(function (ra, i) {
      var invTxt = ra.invigilators.map(function (inv) {
        return "<strong>" + esc(inv.name) + "</strong>" + (inv.post ? (" <small>(" + esc(inv.post) + ")</small>") : "");
      }).join("<br/>");
      return "<tr><td>" + (i + 1) + "</td><td><strong>" + esc(ra.roomName) + "</strong>" + (ra.wing ? ("<div style='font-size:10px;'>" + esc(ra.wing) + "</div>") : "") + "</td>" +
        "<td style='text-align:left;'>" + esc(ra.classesText) + "</td><td>" + ra.students + "</td><td style='text-align:left;'>" + invTxt + "</td><td></td></tr>";
    }).join("") || "<tr><td colspan='6'>इस पारी के लिए कोई सक्रिय कक्ष नहीं है।</td></tr>";

    var relTxt = duty.relievers.length ? duty.relievers.map(function (r) { return esc(r.name) + " (" + esc(r.post) + ")"; }).join(", ") : "—";
    var c4Txt = duty.tier3Class4.length ? duty.tier3Class4.map(function (r) { return esc(r.name) + " (फ़ाइल, घंटी, पेयजल एवं प्रश्न-पत्र सहयोग)"; }).join(", ") : "—";
    var leaveTxt = duty.onLeaveList && duty.onLeaveList.length
      ? ("<div style='margin-top:4px;'><strong>अवकाश पर कार्मिक (ड्यूटी से बाहर):</strong> " + duty.onLeaveList.map(function (l) { return esc(l.name); }).join(", ") + "</div>")
      : "";

    return "<div class='print-sheet'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>कार्यालय आदेश — 3-स्तरीय परीक्षा वीक्षण ड्यूटी (" + esc(p.exam) + ")</div>" +
        "<div class='s-meta'>दिनांक: <strong>" + esc(dispDate) + "</strong> • पारी: <strong>" + esc(alloc.shiftName) + "</strong>" + (alloc.timing ? (" (" + esc(alloc.timing) + ")") : "") + "</div>"
      ) +
      "<div style='border:1px solid #000;padding:6px 8px;margin-bottom:8px;font-size:12px;'>" +
        "<strong>स्तर 1 (प्रशासनिक / वीक्षण मुक्त प्रकोष्ठ):</strong> " + t1Html +
      "</div>" +
      "<table class='official-table'>" +
        "<thead><tr><th style='width:38px;'>क्र.</th><th style='width:95px;'>कक्ष सं.</th><th>आवंटित कक्षा व रोल नं.</th><th style='width:62px;'>छात्र</th><th>नियुक्त कक्ष वीक्षक (स्तर 2)</th><th style='width:88px;'>हस्ताक्षर</th></tr></thead>" +
        "<tbody>" + roomRows + "</tbody>" +
      "</table>" +
      "<div style='border:1px solid #000;padding:6px 8px;margin-top:8px;font-size:12px;'>" +
        "<div><strong>रिलीवर / आरक्षित वीक्षक (वीक्षण मुक्त):</strong> " + relTxt + "</div>" +
        "<div style='margin-top:4px;'><strong>स्तर 3 (चतुर्थ श्रेणी कर्मचारी व्यवस्था):</strong> " + c4Txt + "</div>" +
        leaveTxt +
      "</div>" +
      renderStampHtml(alloc.shiftName) +
    "</div>";
  }

  // 7. VOCATIONAL LIST
  function buildVocationalListHtml(dispDate) {
    var p = App.state.profile;
    var voc = Array.isArray(App.state.vocational) ? App.state.vocational : [];
    if (!voc.length) {
      return "<div class='print-sheet'>अभी कोई Format 7A वोकेशनल डेटा अपलोड नहीं किया गया है। कृपया Tab 3 (Step 2B) में Format 7A.pdf अपलोड करें।</div>";
    }
    App.syncVocationalWithRoster();

    var trades = [], byCls = {}, byClsTrade = {};
    voc.forEach(function (v) {
      if (trades.indexOf(v.trade) === -1) trades.push(v.trade);
      if (!byCls[v.cls]) byCls[v.cls] = { total: 0, trades: {} };
      byCls[v.cls].total++;
      byCls[v.cls].trades[v.trade] = (byCls[v.cls].trades[v.trade] || 0) + 1;
      var k = v.cls + "||" + v.trade;
      if (!byClsTrade[k]) byClsTrade[k] = { cls: v.cls, trade: v.trade, list: [] };
      byClsTrade[k].list.push(v);
    });

    var clsKeys = Object.keys(byCls).sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    var tradeTotals = {};
    trades.forEach(function (t) { tradeTotals[t] = 0; });

    var sumRows = clsKeys.map(function (cn) {
      var tds = trades.map(function (t) {
        var val = byCls[cn].trades[t] || 0;
        tradeTotals[t] += val;
        return "<td>" + val + "</td>";
      }).join("");
      return "<tr><td><strong>" + esc(cn) + "th</strong></td>" + tds + "<td><strong>" + byCls[cn].total + "</strong></td></tr>";
    }).join("");

    var grandTds = trades.map(function (t) { return "<th>" + tradeTotals[t] + "</th>"; }).join("");

    var summarySheet = "<div class='print-sheet'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>वोकेशनल (NSQF) ट्रेड-वार छात्र संख्या एवं प्रश्न-पत्र सारणी — " + esc(p.exam) + "</div>" +
        "<div class='s-meta'>दिनांक: " + esc(dispDate) + " • सत्र: " + esc(p.session) + "</div>"
      ) +
      "<table class='official-table'>" +
        "<thead><tr><th>कक्षा</th>" + trades.map(function (t) { return "<th>" + esc(t) + "</th>"; }).join("") + "<th>कुल वोकेशनल</th></tr></thead>" +
        "<tbody>" + sumRows + "<tr><th>महायोग (कुल पेपर)</th>" + grandTds + "<th>" + voc.length + "</th></tr></tbody>" +
      "</table>" + renderStampHtml("प्रथम पारी") + "</div>";

    var groupKeys = Object.keys(byClsTrade).sort(function (a, b) {
      var A = byClsTrade[a], B = byClsTrade[b];
      return (parseInt(A.cls, 10) - parseInt(B.cls, 10)) || String(A.trade).localeCompare(String(B.trade));
    });

    var detailSheets = groupKeys.map(function (gk) {
      var g = byClsTrade[gk];
      g.list.sort(function (a, b) { return (parseInt(a.roll || a.srno, 10) || 0) - (parseInt(b.roll || b.srno, 10) || 0); });
      var rowsHtml = g.list.map(function (st, idx) {
        return "<tr><td>" + (idx + 1) + "</td><td><strong>" + esc(st.roll || ("SR-" + st.srno)) + "</strong></td><td>" + esc(st.srno) + "</td>" +
          "<td style='text-align:left;'>" + esc(st.name) + "</td><td>" + esc(st.sec) + "</td><td></td></tr>";
      }).join("");
      return "<div class='print-sheet page-break-room'>" +
        renderLogoHeader(
          "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
          "<div class='s-exam'>वोकेशनल ट्रेड-वार परीक्षार्थी सूची — कक्षा " + esc(g.cls) + " (" + esc(g.trade) + ")</div>" +
          "<div class='s-meta'>कुल छात्र: " + g.list.length + " • दिनांक: " + esc(dispDate) + "</div>"
        ) +
        "<table class='official-table'>" +
          "<thead><tr><th style='width:42px;'>क्र.</th><th style='width:95px;'>रोल नं.</th><th style='width:75px;'>SRNO</th><th>विद्यार्थी का नाम</th><th style='width:58px;'>सेक्शन</th><th style='width:105px;'>हस्ताक्षर / अंक</th></tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>" + renderStampHtml("प्रथम पारी") + "</div>";
    }).join("");

    return summarySheet + detailSheets;
  }

  // 8. AWARD LIST (परीक्षा परिणाम अङ्क सूची — MARKET FOLD, 2-IN-1 & FULL A4)
  function getAwardStudentsForTarget(targetVal) {
    var parts = String(targetVal || "").split("|");
    var kind = parts[0], cls = parts[1] || "", sub = parts[2] || "A";
    var roster = Array.isArray(App.state.roster) ? App.state.roster : [];

    if (kind === "VOC") {
      if (App.syncVocationalWithRoster) App.syncVocationalWithRoster();
      var fatherBySr = {}, fatherByName = {};
      roster.forEach(function (r) {
        if (r.srno && r.father) fatherBySr[String(r.srno).trim()] = r.father;
        if (r.name && r.father) fatherByName[String(r.cls) + "|" + String(r.name).toLowerCase().replace(/\s+/g, " ").trim()] = r.father;
      });
      var vocList = (App.state.vocational || []).filter(function (v) {
        return String(v.cls) === cls && String(v.trade || "Vocational") === sub && !v.nso;
      }).map(function (v) {
        var fName = v.father || (v.srno && fatherBySr[String(v.srno).trim()]) ||
                    fatherByName[String(v.cls) + "|" + String(v.name || "").toLowerCase().replace(/\s+/g, " ").trim()] || "";
        var rollStr = (v.roll && String(v.roll).trim()) ? String(v.roll).trim() : (v.srno ? ("SR-" + v.srno) : "");
        return { roll: rollStr, numRoll: parseInt(v.roll || v.srno, 10) || 0, name: v.name || "", father: fName };
      });
      vocList.sort(function (a, b) { return a.numRoll - b.numRoll; });
      return { cls: cls, sec: sub, defaultSubject: sub, list: vocList };
    }

    var clsClean = String(cls || "").replace(/[^\d]/g, "") || String(cls || "").trim();
    var secClean = String(sub || "A").trim().toUpperCase();

    var byRollInCls = {};
    roster.forEach(function (r) {
      var rc = String(r.cls || "").replace(/[^\d]/g, "") || String(r.cls || "").trim();
      if (rc !== clsClean) return;
      var rk = String(r.roll || "").trim();
      var rn = parseInt(rk, 10);
      if (rk) byRollInCls[rk] = r;
      if (!isNaN(rn) && rn > 0) byRollInCls["#" + rn] = r;
    });

    var list = roster.filter(function (r) {
      var rc = String(r.cls || "").replace(/[^\d]/g, "") || String(r.cls || "").trim();
      var rs = String(r.sec || "A").trim().toUpperCase();
      return rc === clsClean && rs === secClean && !r.nso;
    }).map(function (r) {
      return { roll: String(r.roll || "").trim(), numRoll: parseInt(r.roll, 10) || 0, name: r.name || "", father: r.father || "" };
    });

    if (!list.length) {
      var cRow = App.state.classes.find(function (c) {
        var cc = String(c.cls || "").replace(/[^\d]/g, "") || String(c.cls || "").trim();
        return cc === clsClean && String(c.sec || "A").trim().toUpperCase() === secClean;
      });
      if (cRow) {
        var nsoSet = App.parseNsoSet(cRow.nso);
        var rolls = [];
        if (Array.isArray(cRow.exactRolls) && cRow.exactRolls.length) {
          rolls = cRow.exactRolls.filter(function (rk) { return !nsoSet[String(rk)]; });
        } else if (cRow.start > 0 && cRow.end >= cRow.start) {
          for (var rNo = cRow.start; rNo <= cRow.end; rNo++) {
            if (!nsoSet[String(rNo)]) rolls.push(String(rNo));
          }
        }
        list = rolls.map(function (rk) {
          var rn = parseInt(rk, 10) || 0;
          var hit = byRollInCls[String(rk).trim()] || (rn > 0 ? byRollInCls["#" + rn] : null);
          return {
            roll: String(rk),
            numRoll: rn,
            name: hit ? (hit.name || "") : "",
            father: hit ? (hit.father || "") : ""
          };
        });
      }
    }

    list.sort(function (a, b) { return a.numRoll - b.numRoll; });
    return { cls: cls, sec: sub, defaultSubject: "", list: list };
  }

  function renderAwardTableBlock(opts) {
    var p = App.state.profile;
    var isFull = opts.isFull, isFirstPage = opts.isFirstPage;
    var startIdx = opts.startIdx, rowCount = opts.rowCount, list = opts.list;
    var showFather = opts.showFather, twoCols = opts.marksCols === "TWO";

    var headerHtml = "";
    if (isFirstPage) {
      var examTxt = (opts.examType && opts.examType !== "AUTO") ? opts.examType : (p.exam || "................");
      var subDisp = opts.subject ? esc(opts.subject) : "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;";
      var maxDisp = opts.maxMarks ? esc(opts.maxMarks) : "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;";
      var passDisp = opts.passMarks ? esc(opts.passMarks) : "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;";

      headerHtml =
        "<div class='aw-header'>" +
          "<div class='aw-school'>" + esc(p.schoolHi || p.schoolEn || "") + "</div>" +
          "<div class='aw-title'>परीक्षा परिणाम अङ्क सूची</div>" +
        "</div>" +
        "<div class='aw-meta-lines'>" +
          "<div class='aw-meta-row'>" +
            "<span>परीक्षा/जाँच: <span class='aw-dot'>" + esc(examTxt) + "</span></span>" +
            "<span>सत्र: <span class='aw-dot'>" + esc(p.session || "") + "</span></span>" +
          "</div>" +
          "<div class='aw-meta-row'>" +
            "<span>विषय: <span class='aw-dot'>" + subDisp + "</span></span>" +
            "<span>प्रश्न-पत्र: <span class='aw-dot'>&nbsp;</span></span>" +
          "</div>" +
          "<div class='aw-meta-row'>" +
            "<span>कक्षा: <span class='aw-dot'>" + esc(opts.cls) + "</span> वर्ग: <span class='aw-dot'>" + esc(opts.sec) + "</span></span>" +
            "<span>उत्तर पुस्तिका मिलने की दिनाङ्क: <span class='aw-dot'>&nbsp;</span></span>" +
          "</div>" +
          "<div class='aw-meta-row'>" +
            "<span>लौटाने की दिनाङ्क: <span class='aw-dot'>&nbsp;</span></span>" +
            "<span>पूर्णाङ्क: <span class='aw-dot'>" + maxDisp + "</span> उत्तीर्णांक: <span class='aw-dot'>" + passDisp + "</span></span>" +
          "</div>" +
        "</div>";
    }

    var colGroupHtml = "", theadHtml = "";
    if (isFull) {
      if (showFather) {
        colGroupHtml = twoCols
          ? "<colgroup><col style='width:7%'><col style='width:12%'><col style='width:29%'><col style='width:26%'><col style='width:8%'><col style='width:8%'><col style='width:10%'></colgroup>"
          : "<colgroup><col style='width:7%'><col style='width:13%'><col style='width:34%'><col style='width:31%'><col style='width:15%'></colgroup>";
      } else {
        colGroupHtml = twoCols
          ? "<colgroup><col style='width:7%'><col style='width:14%'><col style='width:53%'><col style='width:8%'><col style='width:8%'><col style='width:10%'></colgroup>"
          : "<colgroup><col style='width:7%'><col style='width:15%'><col style='width:63%'><col style='width:15%'></colgroup>";
      }
    } else {
      colGroupHtml = twoCols
        ? "<colgroup><col style='width:9%'><col style='width:14%'><col style='width:49%'><col style='width:9%'><col style='width:9%'><col style='width:10%'></colgroup>"
        : "<colgroup><col style='width:9%'><col style='width:15%'><col style='width:60%'><col style='width:16%'></colgroup>";
    }

    if (twoCols) {
      theadHtml =
        "<thead>" +
          "<tr>" +
            "<th rowspan='2'>क्र.<br/>सं.</th><th rowspan='2'>रोल<br/>नं.</th>" +
            "<th rowspan='2'>" + (isFull ? "छात्र/छात्रा का नाम" : (showFather ? "छात्र/छात्रा का नाम / पिता का नाम" : "छात्र/छात्रा का नाम")) + "</th>" +
            (isFull && showFather ? "<th rowspan='2'>पिता का नाम</th>" : "") +
            "<th colspan='2'>प्राप्ताङ्क</th><th rowspan='2'>योग</th>" +
          "</tr>" +
          "<tr><th style='height:11px;'></th><th></th></tr>" +
        "</thead>";
    } else {
      theadHtml =
        "<thead><tr>" +
          "<th>क्र. सं.</th><th>रोल नं.</th>" +
          "<th>" + (isFull ? "छात्र/छात्रा का नाम" : (showFather ? "छात्र/छात्रा का नाम / पिता का नाम" : "छात्र/छात्रा का नाम")) + "</th>" +
          (isFull && showFather ? "<th>पिता का नाम</th>" : "") +
          "<th>प्राप्ताङ्क</th>" +
        "</tr></thead>";
    }

    var rowsHtml = "";
    for (var i = 0; i < rowCount; i++) {
      var srNo = startIdx + i + 1;
      var st = list[startIdx + i] || null;
      var rollTxt = st ? esc(st.roll) : "";
      var nameCell = "";
      if (st) {
        if (isFull) nameCell = "<span class='aw-stu-nm'>" + esc(st.name) + "</span>";
        else nameCell = "<span class='aw-stu-nm'>" + esc(st.name) + "</span>" +
          (showFather && st.father ? (" <span class='aw-fat-inline'>/ " + esc(st.father) + "</span>") : "");
      }
      var fatherTd = (isFull && showFather) ? ("<td class='aw-name'>" + (st ? esc(st.father) : "") + "</td>") : "";
      var marksTds = twoCols ? "<td></td><td></td><td></td>" : "<td></td>";
      rowsHtml += "<tr><td class='aw-c'>" + srNo + "</td><td class='aw-c'><strong>" + rollTxt + "</strong></td><td class='aw-name'>" + nameCell + "</td>" + fatherTd + marksTds + "</tr>";
    }

    var footerHtml =
      "<div class='aw-footer'>" +
        "<div class='aw-foot-row'><span>प्रविष्ट छात्र सं. .........</span><span>उत्तीर्ण छात्र सं. .........</span><span>अनुत्तीर्ण छात्र सं. .........</span></div>" +
        "<div class='aw-foot-row'><span>परीक्षाफल ........... %</span><span>दिनाङ्क ................</span><span><strong>ह० परीक्षक</strong></span></div>" +
      "</div>";

    return headerHtml + "<table class='aw-table'>" + colGroupHtml + theadHtml + "<tbody>" + rowsHtml + "</tbody></table>" + footerHtml;
  }

  function buildAwardListHtml() {
    var targetSel = App.state.ui.awClassSec || "ALL";
    var layout = App.state.ui.awLayout || "MARKET_FOLD";
    var examType = App.state.ui.awExamType || "AUTO";
    var marksCols = App.state.ui.awMarksCols || "TWO";
    var rawSubj = String(App.state.ui.awSubject || "").trim();
    var maxMarks = String(App.state.ui.awMaxMarks || "").trim();
    var passMarks = String(App.state.ui.awPassMarks || "").trim();
    var showFather = (App.state.ui.awShowFather || "YES") === "YES";

    var subjParts = rawSubj ? rawSubj.split(",").map(function (s) { return s.trim(); }) : [];
    var targets = [];
    if (targetSel === "ALL") {
      App.state.classes.forEach(function (c) {
        targets.push("CLS|" + String(c.cls) + "|" + (String(c.sec || "A").trim() || "A"));
      });
    } else {
      targets.push(targetSel);
    }

    if (!targets.length) return "<div class='print-sheet'>अंक सूची बनाने के लिए पहले Tab 3 में कक्षा व छात्र सूची अपलोड करें।</div>";

    var pagesHtml = "";
    targets.forEach(function (tVal) {
      var data = getAwardStudentsForTarget(tVal);
      var total = data.list.length;
      var subj1 = subjParts[0] || data.defaultSubject || "";
      var subj2 = subjParts[1] || subj1;

      var chunks = [{ start: 0, count: 36, first: true }];
      var cursor = 36;
      while (cursor < total) {
        chunks.push({ start: cursor, count: 42, first: false });
        cursor += 42;
      }

      if (layout === "FULL_A4") {
        chunks.forEach(function (ch) {
          pagesHtml += "<div class='award-a4-page mode-full'>" + renderAwardTableBlock({
            isFull: true, isFirstPage: ch.first, startIdx: ch.start, rowCount: ch.count,
            list: data.list, cls: data.cls, sec: data.sec, subject: subj1,
            examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
          }) + "</div>";
        });
      } else if (layout === "MARKET_FOLD") {
        if (chunks.length === 1) {
          var leftH = renderAwardTableBlock({
            isFull: false, isFirstPage: true, startIdx: 0, rowCount: 36,
            list: data.list, cls: data.cls, sec: data.sec, subject: subj1,
            examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
          });
          var rightH = renderAwardTableBlock({
            isFull: false, isFirstPage: true, startIdx: 0, rowCount: 36,
            list: data.list, cls: data.cls, sec: data.sec, subject: subj2,
            examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
          });
          pagesHtml += "<div class='award-a4-page mode-market'><div class='award-cut-hint'>✂️ बीच की लाइन से काटें (1 A4 = 2 मार्केट साइज अंक सूचियाँ)</div><div class='award-strip-grid'><div class='award-strip left-strip'>" + leftH + "</div><div class='award-strip right-strip'>" + rightH + "</div></div></div>";
        } else {
          for (var ci = 0; ci < chunks.length; ci += 2) {
            var cLeft = chunks[ci], cRight = chunks[ci + 1] || null;
            var lh = renderAwardTableBlock({
              isFull: false, isFirstPage: cLeft.first, startIdx: cLeft.start, rowCount: cLeft.count,
              list: data.list, cls: data.cls, sec: data.sec, subject: subj1,
              examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
            });
            var rh = cRight ? renderAwardTableBlock({
              isFull: false, isFirstPage: cRight.first, startIdx: cRight.start, rowCount: cRight.count,
              list: data.list, cls: data.cls, sec: data.sec, subject: subj1,
              examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
            }) : "";
            pagesHtml += "<div class='award-a4-page mode-market'><div class='award-cut-hint'>📄 बीच की लाइन से आधा मोड़ (Fold) दें — बाएँ क्र.सं. 1–36, दाएँ 37–78</div><div class='award-strip-grid'><div class='award-strip left-strip'>" + lh + "</div><div class='award-strip right-strip'>" + rh + "</div></div></div>";
          }
        }
      } else {
        chunks.forEach(function (ch) {
          var stripA = renderAwardTableBlock({
            isFull: false, isFirstPage: ch.first, startIdx: ch.start, rowCount: ch.count,
            list: data.list, cls: data.cls, sec: data.sec, subject: subj1,
            examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
          });
          var stripB = renderAwardTableBlock({
            isFull: false, isFirstPage: ch.first, startIdx: ch.start, rowCount: ch.count,
            list: data.list, cls: data.cls, sec: data.sec, subject: subj2,
            examType: examType, marksCols: marksCols, maxMarks: maxMarks, passMarks: passMarks, showFather: showFather
          });
          pagesHtml += "<div class='award-a4-page mode-market'><div class='award-cut-hint'>✂️ " + (ch.first ? "आगे (Front 1–36)" : "पीछे (Back 37–78)") + " — आगे-पीछे प्रिंट कर बीच से काटें (1 A4 = 2 सूचियाँ)</div><div class='award-strip-grid'><div class='award-strip left-strip'>" + stripA + "</div><div class='award-strip right-strip'>" + stripB + "</div></div></div>";
        });
      }
    });

    return pagesHtml;
  }

  // 9. COMBINED TIMETABLE + STUDENT COUNT (CLASSES 6-12)
  function buildCombinedTimetableHtml() {
    var p = App.state.profile;
    var dates = App.getUniqueExamDates();
    var clsCols = ["6", "7", "8", "9", "10", "11", "12"];
    var pat = App.state.ui.prPattern || App.state.ui.defaultPattern || "VERTICAL_CONT";
    if (!dates.length) return "<div class='print-sheet'>टाइम-टेबल में कोई दिनांक उपलब्ध नहीं है।</div>";

    var rowsHtml = "";
    dates.forEach(function (d) {
      var shiftsForDay = ["प्रथम पारी", "द्वितीय पारी"].map(function (sh) {
        var meta = App.getShiftMeta(d, sh);
        if (!meta.classes.length) return null;
        var alloc = App.allocateShiftSeating(d, sh, pat);
        var usedRooms = alloc.roomsOut.filter(function (x) { return x.count > 0; }).length;
        return { sh: sh, meta: meta, alloc: alloc, usedRooms: usedRooms };
      }).filter(Boolean);

      shiftsForDay.forEach(function (sd, idx) {
        var tds = clsCols.map(function (cn) {
          var sub = sd.meta.subjByCls[cn];
          if (!sub) return "<td style='color:#94a3b8;'>—</td>";
          var cnt = sd.alloc.statsByCls[cn] ? sd.alloc.statsByCls[cn].active : 0;
          return "<td><strong>" + esc(sub) + "</strong><br/><small>(" + cnt + ")</small></td>";
        }).join("");

        rowsHtml += "<tr>" +
          (idx === 0 ? ("<td rowspan='" + shiftsForDay.length + "'><strong>" + esc(App.formatShortDate(d)) + "</strong></td>") : "") +
          "<td><strong>" + esc(sd.sh) + "</strong>" + (sd.meta.timing ? ("<br/><small>" + esc(sd.meta.timing) + "</small>") : "") + "</td>" +
          tds +
          "<td><strong>" + sd.alloc.totalEligible + "</strong></td>" +
          "<td><strong>" + sd.usedRooms + "</strong></td>" +
        "</tr>";
      });
    });

    return "<div class='print-sheet allow-break landscape-sheet'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>संयुक्त परीक्षा समय-सारणी एवं कक्षा-वार परीक्षार्थी संख्या (कक्षा 6 से 12)</div>" +
        "<div class='s-meta'>" + esc(p.exam) + " • सत्र: " + esc(p.session) + " • (कोष्ठक में सक्रिय परीक्षार्थी संख्या — NSO स्वतः बाहर)</div>"
      ) +
      "<div class='table-wrap'><table class='official-table compact-tt-table'>" +
        "<thead><tr><th>दिनांक</th><th>पारी व समय</th><th>कक्षा 6</th><th>कक्षा 7</th><th>कक्षा 8</th><th>कक्षा 9</th><th>कक्षा 10</th><th>कक्षा 11</th><th>कक्षा 12</th><th>कुल छात्र</th><th>कक्ष</th></tr></thead>" +
        "<tbody>" + rowsHtml + "</tbody>" +
      "</table></div>" + renderStampHtml("प्रथम पारी") + "</div>";
  }

  // 10. ROOM-WISE QUESTION PAPER DISTRIBUTION CHECKLIST
  function buildPaperChecklistHtml(alloc, dispDate) {
    var p = App.state.profile;
    var rowsHtml = "", totalsBySubj = {};

    alloc.roomsOut.forEach(function (rd) {
      if (!rd.summaryRows.length) return;
      var span = rd.summaryRows.length;
      rd.summaryRows.forEach(function (sr, i) {
        var subjName = sr.trade ? ("Vocational: " + sr.trade) : ((alloc.subjByCls && alloc.subjByCls[sr.cls]) || "—");
        var key = "कक्षा " + sr.cls + " — " + subjName;
        totalsBySubj[key] = (totalsBySubj[key] || 0) + sr.count;
        rowsHtml += "<tr>" +
          (i === 0 ? ("<td rowspan='" + span + "'><strong>" + esc(rd.room.name) + "</strong>" + (rd.room.wing ? ("<div style='font-size:10px;'>" + esc(rd.room.wing) + "</div>") : "") + "</td>") : "") +
          "<td><strong>" + esc(sr.cls) + "th</strong></td>" +
          "<td style='text-align:left;'>" + esc(subjName) + "</td>" +
          "<td>" + esc(sr.range) + "</td>" +
          "<td><strong>" + sr.count + "</strong></td>" +
          "<td></td>" +
          (i === 0 ? ("<td rowspan='" + span + "'></td><td rowspan='" + span + "'></td>") : "") +
        "</tr>";
      });
    });

    if (!rowsHtml) rowsHtml = "<tr><td colspan='8'>इस पारी के लिए कोई कक्ष सक्रिय नहीं है।</td></tr>";

    var totalPills = Object.keys(totalsBySubj).map(function (k) {
      return "<span style='display:inline-block;border:1px solid #000;padding:2px 7px;margin:2px;font-size:11.5px;'><strong>" + esc(k) + ":</strong> " + totalsBySubj[k] + "</span>";
    }).join("");

    return "<div class='print-sheet allow-break'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>कक्ष-वार प्रश्न-पत्र वितरण चेकलिस्ट — " + esc(p.exam) + "</div>" +
        "<div class='s-meta'>दिनांक: <strong>" + esc(dispDate) + "</strong> • पारी: <strong>" + esc(alloc.shiftName) + "</strong>" + (alloc.timing ? (" (" + esc(alloc.timing) + ")") : "") + "</div>"
      ) +
      "<table class='official-table'>" +
        "<thead><tr><th>कक्ष सं.</th><th>कक्षा</th><th>विषय / वोकेशनल ट्रेड</th><th>रोल नं. सीमा</th><th>आवश्यक पेपर</th><th>अतिरिक्त (Buffer)</th><th>वितरणकर्ता ह.</th><th>वीक्षक प्राप्ति ह.</th></tr></thead>" +
        "<tbody>" + rowsHtml + "</tbody>" +
      "</table>" +
      (totalPills ? ("<div style='margin-top:8px;font-size:12px;'><strong>कुल प्रश्न-पत्र आवश्यकता (महायोग " + alloc.totalSeated + "):</strong><br/>" + totalPills + "</div>") : "") +
      renderStampHtml(alloc.shiftName) + "</div>";
  }

  // 11. ROOM-WISE STUDENT ATTENDANCE & SIGNATURE SHEET (SR No., Roll, Class/Subject, Name, Father, Sign)
  function buildOutPassSheetHtml(opts) {
    var p = App.state.profile;
    var isBlank = Boolean(opts && opts.blankMaster);
    var dispDate = isBlank ? "______ / ______ / 20____" : esc(opts.dispDate || "");
    var shiftTxt = isBlank ? "__________________" : esc(opts.shiftName || "");
    var roomTxt = isBlank ? "____________" : esc(opts.roomName || "");
    var rowsCount = 22;
    var trs = "";
    for (var i = 1; i <= rowsCount; i++) {
      trs += "<tr><td>" + i + "</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>";
    }
    return "<div class='print-sheet page-break-room'>" +
      renderLogoHeader(
        "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
        "<div class='s-exam'>परीक्षा कक्ष बाहर आवागमन रजिस्टर (पानी / शौचालय / आउट-पास लॉग)</div>" +
        "<div class='s-meta'>" + esc(p.exam) + " • दिनांक: <strong>" + dispDate + "</strong> • पारी: <strong>" + shiftTxt + "</strong> • कक्ष सं.: <strong>" + roomTxt + "</strong></div>",
        true
      ) +
      "<div class='outpass-rule'>निर्देश: एक समय में केवल एक ही परीक्षार्थी को बाहर जाने की अनुमति दें। जाने व लौटने का सटीक समय अवश्य दर्ज करें।</div>" +
      "<table class='official-table outpass-table'>" +
        "<thead><tr>" +
          "<th style='width:34px;'>क्र.सं.</th>" +
          "<th style='width:68px;'>रोल नं.</th>" +
          "<th style='width:48px;'>कक्षा</th>" +
          "<th>परीक्षार्थी का नाम (संक्षेप)</th>" +
          "<th style='width:105px;'>कारण (पानी / शौचालय)</th>" +
          "<th style='width:66px;'>जाने का समय</th>" +
          "<th style='width:66px;'>लौटने का समय</th>" +
          "<th style='width:52px;'>कुल मिनट</th>" +
          "<th style='width:86px;'>वीक्षक हस्ताक्षर</th>" +
        "</tr></thead>" +
        "<tbody>" + trs + "</tbody>" +
      "</table>" +
      "<div class='stamp-footer' style='margin-top:14px;'>" +
        "<div>कक्ष वीक्षक का नाम व हस्ताक्षर: _________________________</div>" +
        "<div class='stamp-right'>दिनांक: " + dispDate + (p.nic ? (" • NIC: " + esc(p.nic)) : "") + "</div>" +
      "</div>" +
    "</div>";
  }

  function buildOutPassLogHtml(allocs, dispDate) {
    var mode = App.state.ui.prOutPassMode || "ROOM";
    if (mode === "BLANK") {
      return buildOutPassSheetHtml({ blankMaster: true });
    }
    var out = "";
    allocs.forEach(function (al) {
      al.roomsOut.forEach(function (rd) {
        if (rd.count > 0) {
          out += buildOutPassSheetHtml({
            blankMaster: false,
            dispDate: dispDate,
            shiftName: al.shiftName,
            roomName: rd.room.name + (rd.room.wing ? (" (" + rd.room.wing + ")") : "")
          });
        }
      });
    });
    return out || buildOutPassSheetHtml({ blankMaster: true });
  }

  function buildRoomAttendanceHtml(alloc, dispDate) {
    var p = App.state.profile;
    var pageBreakCls = App.state.ui.prRoomPageBreak === "YES" ? " page-break-room" : "";
    var attachOutPass = (App.state.ui.prAttachOutPass === "YES");

    // Fallback roster lookup to ensure SR No., Name & Father Name always link
    var rMap = {};
    (App.state.roster || []).forEach(function (r) {
      var cc = String(r.cls || "").replace(/[^\d]/g, "") || String(r.cls || "").trim();
      var rk = String(r.roll || "").trim();
      var rn = parseInt(rk, 10);
      if (rk) rMap[cc + "|" + rk] = r;
      if (!isNaN(rn) && rn > 0) rMap[cc + "|#" + rn] = r;
    });

    var sheets = alloc.roomsOut.filter(function (rd) { return rd.count > 0; }).map(function (rd) {
      var list = [];
      for (var c = 0; c < rd.cols; c++) {
        for (var r = 0; r < rd.rows; r++) {
          var st = rd.matrix[r][c];
          if (st) list.push({ seat: "L" + (c + 1) + "-R" + (r + 1), st: st });
        }
      }
      var trs = list.map(function (item, idx) {
        var st = item.st;
        var cc = String(st.cls || "").replace(/[^\d]/g, "") || String(st.cls || "").trim();
        var rn = parseInt(st.roll, 10) || 0;
        var fb = rMap[cc + "|" + String(st.roll || "").trim()] || (rn > 0 ? rMap[cc + "|#" + rn] : null);
        var srnoVal = st.srno || (fb ? (fb.srno || "") : "");
        var nameVal = st.name || (fb ? (fb.name || "") : "");
        var fatherVal = st.father || (fb ? (fb.father || "") : "");
        var subjName = st.trade ? ("Voc: " + App.shortTradeTag(st.trade)) : ((alloc.subjByCls && alloc.subjByCls[st.cls]) || "—");
        var clsSubDisp = st.cls + "th — " + subjName;

        return "<tr>" +
          "<td>" + (idx + 1) + "</td>" +
          "<td>" + esc(srnoVal) + "</td>" +
          "<td><strong>" + esc(st.roll) + "</strong></td>" +
          "<td style='text-align:left;font-size:10.5px;'>" + esc(clsSubDisp) + "</td>" +
          "<td style='text-align:left;'><strong>" + esc(nameVal) + "</strong></td>" +
          "<td style='text-align:left;'>" + esc(fatherVal) + "</td>" +
          "<td></td>" +
        "</tr>";
      }).join("");

      var rmTiming = formatClassWiseTiming(alloc, rd);
      var attSheet = "<div class='print-sheet allow-break" + pageBreakCls + "'>" +
        renderLogoHeader(
          "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
          "<div class='s-exam'>कक्ष-वार परीक्षार्थी उपस्थिति एवं हस्ताक्षर पत्रक (" + esc(p.exam) + ")</div>" +
          "<div class='s-meta'>दिनांक: <strong>" + esc(dispDate) + "</strong> • पारी: <strong>" + esc(alloc.shiftName) + "</strong>" +
            (rmTiming ? (" (" + esc(rmTiming) + ")") : "") + " • कक्ष: <strong>" + esc(rd.room.name) + "</strong> (कुल: " + rd.count + ")</div>",
          true
        ) +
        "<table class='official-table att-sheet-table'>" +
          "<thead><tr>" +
            "<th style='width:34px;'>क्र.सं.</th>" +
            "<th style='width:58px;'>SR नं.</th>" +
            "<th style='width:62px;'>रोल नं.</th>" +
            "<th style='width:125px;'>कक्षा / विषय</th>" +
            "<th>विद्यार्थी का नाम</th>" +
            "<th>पिता का नाम</th>" +
            "<th style='width:108px;'>परीक्षार्थी हस्ताक्षर</th>" +
          "</tr></thead>" +
          "<tbody>" + trs + "</tbody>" +
        "</table>" +
        "<div style='display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:9px;font-size:11.5px;font-weight:700;'>" +
          "<span>कुल आवंटित: " + rd.count + "</span><span>उपस्थित: ________</span><span>अनुपस्थित: ________</span><span>अनुपस्थित रोल नं.: ______________________</span>" +
        "</div>" +
        renderStampHtml(alloc.shiftName) +
      "</div>";

      if (attachOutPass) {
        attSheet += buildOutPassSheetHtml({
          blankMaster: false,
          dispDate: dispDate,
          shiftName: alloc.shiftName,
          roomName: rd.room.name + (rd.room.wing ? (" (" + rd.room.wing + ")") : "")
        });
      }
      return attSheet;
    }).join("");

    return sheets || "<div class='print-sheet'>इस पारी के लिए कोई कक्ष आवंटित नहीं है।</div>";
  }

  // 12. ANSWER-SHEET BUNDLE SLIP (उत्तर-पुस्तिका बंडल पर्ची)
  function buildBundleSlipsHtml(alloc, dispDate) {
    var p = App.state.profile;
    var off = App.getShiftOfficers(alloc.shiftName);
    var slips = "";

    alloc.roomsOut.forEach(function (rd) {
      if (!rd.summaryRows.length) return;
      rd.summaryRows.forEach(function (sr) {
        var subjName = sr.trade ? ("Vocational: " + sr.trade) : ((alloc.subjByCls && alloc.subjByCls[sr.cls]) || "________________");
        slips += "<div class='bundle-slip'>" +
          "<div class='bundle-slip-head'>" +
            "<div style='font-size:13.5px;font-weight:800;'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
            "<div style='font-size:12px;font-weight:800;text-decoration:underline;'>उत्तर-पुस्तिका बंडल पर्ची (Bundle Slip)</div>" +
            "<div style='font-size:11px;'>" + esc(p.exam) + (p.nic ? (" • NIC: " + esc(p.nic)) : "") + "</div>" +
          "</div>" +
          "<table class='bundle-kv'>" +
            "<tr><td><strong>दिनांक:</strong> " + esc(dispDate) + "</td><td><strong>पारी:</strong> " + esc(alloc.shiftName) + "</td></tr>" +
            "<tr><td><strong>कक्ष सं.:</strong> " + esc(rd.room.name) + "</td><td><strong>कक्षा:</strong> " + esc(sr.cls) + "th" + (sr.trade ? (" (" + esc(sr.trade) + ")") : "") + "</td></tr>" +
            "<tr><td colspan='2'><strong>विषय:</strong> " + esc(subjName) + "</td></tr>" +
            "<tr><td colspan='2'><strong>रोल नं. सीमा:</strong> " + esc(sr.range) + "</td></tr>" +
            "<tr><td><strong>पंजीकृत:</strong> " + sr.count + " &nbsp;|&nbsp; <strong>NSO:</strong> " + esc(sr.nso || "0") + "</td><td><strong>उपस्थित (कॉपी):</strong> ______ &nbsp;|&nbsp; <strong>अनुप.:</strong> ______</td></tr>" +
            "<tr><td colspan='2' style='height:30px;vertical-align:top;'><strong>अनुपस्थित रोल नं.:</strong> </td></tr>" +
          "</table>" +
          "<div class='bundle-sign-row'>" +
            "<span>ह० कक्ष वीक्षक</span>" +
            "<span>ह० परीक्षा प्रभारी" + (off.incharge ? (" (" + esc(off.incharge) + ")") : "") + "</span>" +
          "</div>" +
        "</div>";
      });
    });

    return "<div class='slips-grid'>" + (slips || "<div class='print-sheet'>कोई बंडल पर्ची उपलब्ध नहीं है।</div>") + "</div>";
  }


  // 13. v6.0 COMPACT ALL-ROOMS SEATING SHEET (1-2 PAGES, A4 LANDSCAPE, ALL ROLL NUMBERS)
  function buildCompactAllRoomsHtml(alloc, dispDate) {
    var p = App.state.profile;
    var gridMode = (App.state.ui && App.state.ui.prCompactGrid) || "2x2";
    var perPage = (gridMode === "3x2") ? 6 : 4;
    var activeRooms = alloc.roomsOut.filter(function (rd) { return rd.count > 0; });
    if (!activeRooms.length) return "<div class='print-sheet'>इस पारी में कोई कक्ष आवंटित नहीं है।</div>";

    var pages = "";
    for (var i = 0; i < activeRooms.length; i += perPage) {
      var chunk = activeRooms.slice(i, i + perPage);
      var pageNo = Math.floor(i / perPage) + 1;
      var totalPages = Math.ceil(activeRooms.length / perPage);

      var boxes = chunk.map(function (rd) {
        var isTwoSeater = (rd.benchType === "TWO_SEATER");
        var trs = "";
        for (var r0 = 0; r0 < rd.rows; r0++) {
          var tds = "";
          for (var c0 = 0; c0 < rd.cols; c0++) {
            var st = rd.matrix[r0][c0];
            var isConf = Boolean(rd.conflictCells && rd.conflictCells[r0 + "," + c0]);
            var aisleCls = (isTwoSeater && c0 % 2 === 1 && c0 < rd.cols - 1) ? " aisle-right" : "";
            tds += "<td class='" + (isConf ? "c-conf" : "") + aisleCls + "'>" + (st ? esc(st.roll) : "—") + "</td>";
          }
          trs += "<tr>" + tds + "</tr>";
        }
        var footTxt = rd.summaryRows.map(function (sr) {
          return sr.cls + "th: " + sr.range + " (" + sr.count + ")";
        }).join(" | ");
        return "<div class='compact-room-box'>" +
          "<div class='compact-room-hdr'><span>" + esc(rd.room.name) + " (" + rd.count + "/" + rd.maxSeats + ")</span>" +
          "<span>" + (rd.conflicts > 0 ? ("⚠️ " + rd.conflicts + " टकराव") : "✅ 0 टकराव") + "</span></div>" +
          "<table class='compact-mini-tbl'><tbody>" + trs + "</tbody></table>" +
          "<div class='compact-room-foot'>" + esc(footTxt) + "</div>" +
        "</div>";
      }).join("");

      var compLogoSm = App.getActiveLogoMarkup ? App.getActiveLogoMarkup(true) : "";
      pages += "<div class='compact-all-page'>" + PRINT_DEV_WATERMARK_HTML +
        "<div class='compact-all-header'>" +
          "<div class='ca-school-row'>" +
            compLogoSm +
            "<div class='ca-title-stack'>" +
              "<div class='ca-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
              "<div class='ca-meta'>" + esc(p.exam) + " • कॉम्पैक्ट ऑल-रूम्स सीटिंग शीट (" + esc(alloc.shiftName) + ") • दिनांक: " + esc(dispDate) + " • कुल " + alloc.totalSeated + " छात्र • " + alloc.usedRoomsCount + " कक्ष • पेज " + pageNo + "/" + totalPages + "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
        "<div class='compact-rooms-grid g-" + gridMode + "'>" + boxes + "</div>" + PRINT_DEV_MICRO_HTML +
      "</div>";
    }
    return pages;
  }

  // 14. v6.0 DESK ROLL-NUMBER STICKERS (ST-24 / ST-16 / ST-12 / A4 FULL CUT / CUSTOM)
  function buildDeskStickersHtml(alloc1, alloc2, dispDate) {
    var ui = App.state.ui || {};
    var preset = ui.stPreset || "ST24";
    var shiftMode = ui.stShiftMode || "BOTH";
    var colorOn = (ui.stColorOn || "YES") === "YES";
    var mTop = parseFloat(ui.stMarginTop) || 0;
    var mLeft = parseFloat(ui.stMarginLeft) || 0;

    var rowsPerPg = 8, colsPerPg = 3, isCut = false;
    if (preset === "ST16") { rowsPerPg = 8; colsPerPg = 2; }
    else if (preset === "ST12") { rowsPerPg = 6; colsPerPg = 2; }
    else if (preset === "A4_CUT_24") { rowsPerPg = 8; colsPerPg = 3; isCut = true; }
    else if (preset === "CUSTOM") {
      rowsPerPg = Math.max(2, Math.min(14, parseInt(ui.stCustomRows, 10) || 8));
      colsPerPg = Math.max(1, Math.min(5, parseInt(ui.stCustomCols, 10) || 3));
    }

    var stickers = [];
    App.state.rooms.forEach(function (rm, rIdx) {
      var rd1 = alloc1 && alloc1.roomsOut[rIdx];
      var rd2 = (shiftMode === "BOTH" && alloc2) ? alloc2.roomsOut[rIdx] : null;
      var maxR = Math.max(rd1 ? rd1.rows : 0, rd2 ? rd2.rows : 0);
      var maxC = Math.max(rd1 ? rd1.cols : 0, rd2 ? rd2.cols : 0);
      if ((!rd1 || !rd1.count) && (!rd2 || !rd2.count)) return;

      for (var c = 0; c < maxC; c++) {
        for (var r0 = 0; r0 < maxR; r0++) {
          var s1 = (rd1 && rd1.matrix[r0] && rd1.matrix[r0][c]) ? rd1.matrix[r0][c] : null;
          var s2 = (rd2 && rd2.matrix[r0] && rd2.matrix[r0][c]) ? rd2.matrix[r0][c] : null;
          if (!s1 && !s2) continue;
          stickers.push({ room: rm.name, pos: "L" + (c + 1) + "-R" + (r0 + 1), s1: s1, s2: s2 });
        }
      }
    });

    if (!stickers.length) return "<div class='print-sheet'>स्टिकर बनाने के लिए इस पारी में कोई छात्र आवंटित नहीं है।</div>";

    var perPg = rowsPerPg * colsPerPg;
    var pages = "";
    var padStyle = "padding-top:" + Math.max(0, 5 + mTop) + "mm;padding-left:" + Math.max(0, 5 + mLeft) + "mm;";
    for (var i = 0; i < stickers.length; i += perPg) {
      var chunk = stickers.slice(i, i + perPg);
      var cells = chunk.map(function (st) {
        if (shiftMode === "SINGLE") {
          var one = st.s1 || st.s2;
          var clsCss = colorOn ? (" " + getClassColorCls(one.cls)) : "";
          return "<div class='desk-sticker" + clsCss + "'>" +
            "<div class='st-top-meta'><span>" + esc(st.room) + "</span><span>" + esc(st.pos) + "</span></div>" +
            "<div class='st-roll-giant'>" + esc(one.roll) + "</div>" +
            "<div class='st-cls-strip'>कक्षा " + esc(one.cls) + (one.trade ? (" (" + App.shortTradeTag(one.trade) + ")") : "") + " • " + esc(dispDate) + "</div>" +
          "</div>";
        }
        var c1Cls = (colorOn && st.s1) ? (" " + getClassColorCls(st.s1.cls)) : "";
        var c2Cls = (colorOn && st.s2) ? (" " + getClassColorCls(st.s2.cls)) : "";
        return "<div class='desk-sticker'>" +
          "<div class='st-top-meta'><span>" + esc(st.room) + "</span><span>" + esc(st.pos) + "</span></div>" +
          "<div class='st-dual-row s1" + c1Cls + "'><span class='st-dual-lbl'>☀️ प्रथम" + (st.s1 ? (" (Cl-" + esc(st.s1.cls) + ")") : "") + "</span><span>" + (st.s1 ? esc(st.s1.roll) : "—") + "</span></div>" +
          "<div class='st-dual-row s2" + c2Cls + "'><span class='st-dual-lbl'>🌤️ द्वितीय" + (st.s2 ? (" (Cl-" + esc(st.s2.cls) + ")") : "") + "</span><span>" + (st.s2 ? esc(st.s2.roll) : "—") + "</span></div>" +
        "</div>";
      }).join("");

      pages += "<div class='sticker-a4-page' style='" + padStyle + "'>" +
        "<div class='sticker-grid" + (isCut ? " cut-mode" : "") + "' style='grid-template-columns:repeat(" + colsPerPg + ", minmax(0, 1fr));'>" +
        cells + "</div></div>";
    }
    return pages;
  }

  function copyTextToClipboard(txt, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        App.showToast(okMsg || "✅ कॉपी हो गया! अब WhatsApp में पेस्ट करें।");
      }).catch(function () {
        prompt("नीचे से पूरा टेक्स्ट कॉपी करें:", txt);
      });
    } else {
      prompt("नीचे से पूरा टेक्स्ट कॉपी करें:", txt);
    }
  }

  function copyWhatsappSeatingSummary() {
    var dVal = ($("prDate") && $("prDate").value) || App.state.ui.prDate || "";
    var shVal = ($("prShift") && $("prShift").value) || "प्रथम पारी";
    var pat = ($("prPattern") && $("prPattern").value) || App.state.ui.defaultPattern || "VERTICAL_CONT";
    var shifts = (shVal === "BOTH") ? ["प्रथम पारी", "द्वितीय पारी"] : [shVal];
    var p = App.state.profile;
    var lines = ["*" + (p.schoolHi || p.schoolEn) + "*", "*" + p.exam + " — बैठक व्यवस्था*", "📅 दिनांक: " + formatDisplayDate(dVal), ""];
    shifts.forEach(function (sh) {
      var al = App.allocateShiftSeating(dVal, sh, pat);
      lines.push("*" + sh + "* (कुल छात्र: " + al.totalSeated + ", कक्ष: " + al.usedRoomsCount + ")");
      al.roomsOut.forEach(function (rd) {
        if (!rd.count) return;
        var sum = rd.summaryRows.map(function (sr) { return "Cl-" + sr.cls + ": " + sr.range + " (" + sr.count + ")"; }).join(", ");
        lines.push("• *" + rd.room.name + "* (" + rd.count + "): " + sum);
      });
      lines.push("");
    });
    copyTextToClipboard(lines.join("\n"), "📲 सीटिंग सारांश कॉपी हो गया — अब WhatsApp ग्रुप में पेस्ट करें!");
  }

  function copyWhatsappDutySummary() {
    var dVal = App.state.ui.prDate || App.getUniqueExamDates()[0] || "";
    var shVal = (App.state.ui.prShift === "द्वितीय पारी") ? "द्वितीय पारी" : "प्रथम पारी";
    var al = App.allocateShiftSeating(dVal, shVal, App.state.ui.defaultPattern || "VERTICAL_CONT");
    var duty = App.generateDutyRoster(al);
    var p = App.state.profile;
    var lines = ["*" + (p.schoolHi || p.schoolEn) + "*", "*वीक्षण ड्यूटी आदेश (" + p.exam + ")*", "📅 दिनांक: " + formatDisplayDate(dVal) + " • " + shVal, ""];
    duty.roomAssignments.forEach(function (ra, i) {
      lines.push((i + 1) + ". *" + ra.roomName + "* (" + ra.students + " छात्र): " + ra.invigilators.map(function (x) { return x.name; }).join(", "));
    });
    if (duty.relievers.length) {
      lines.push("", "*रिलीवर:* " + duty.relievers.map(function (x) { return x.name; }).join(", "));
    }
    copyTextToClipboard(lines.join("\n"), "📲 वीक्षण ड्यूटी आदेश कॉपी हो गया — अब WhatsApp ग्रुप में पेस्ट करें!");
  }

  function renderPrintOutput() {
    var dVal = $("prDate").value, shVal = $("prShift").value, pat = $("prPattern").value, fmt = $("prFormat").value;
    App.state.ui.prDate = dVal; if ($("prDateLabel")) App.state.ui.prDateLabel = $("prDateLabel").value;
    App.state.ui.prShift = shVal; App.state.ui.prPattern = pat; App.state.ui.prFormat = fmt;
    App.state.ui.prRoomPageBreak = $("prRoomPageBreak").value; App.state.ui.prShowClassTag = $("prShowClassTag").value;
    if ($("prLogoMode")) App.state.ui.prLogoMode = $("prLogoMode").value;
    if ($("prOutPassMode")) App.state.ui.prOutPassMode = $("prOutPassMode").value;
    if ($("prAttachOutPass")) App.state.ui.prAttachOutPass = $("prAttachOutPass").checked ? "YES" : "NO";
    var prPillsAll = document.querySelectorAll(".ps-tab-pill[data-v66-fmt], .pr-main-pill[data-v66-fmt], .v66-pr-pill[data-v66-fmt]");
    for (var pi = 0; pi < prPillsAll.length; pi++) {
      prPillsAll[pi].classList.toggle("active", prPillsAll[pi].getAttribute("data-v66-fmt") === fmt);
    }
    App.saveState(false);

    if ($("prCompactGrid")) App.state.ui.prCompactGrid = $("prCompactGrid").value;
    if ($("stPreset")) App.state.ui.stPreset = $("stPreset").value;
    if ($("stShiftMode")) App.state.ui.stShiftMode = $("stShiftMode").value;
    if ($("stColorOn")) App.state.ui.stColorOn = $("stColorOn").value;
    if ($("stMarginTop")) App.state.ui.stMarginTop = parseFloat($("stMarginTop").value) || 0;
    if ($("stMarginLeft")) App.state.ui.stMarginLeft = parseFloat($("stMarginLeft").value) || 0;
    if ($("stCustomRows")) App.state.ui.stCustomRows = parseInt($("stCustomRows").value, 10) || 8;
    if ($("stCustomCols")) App.state.ui.stCustomCols = parseInt($("stCustomCols").value, 10) || 3;

    var isAward = (fmt === "AWARD_LIST");
    var isRoomAtt = (fmt === "ROOM_ATTENDANCE");
    var isOutPass = (fmt === "OUTPASS_LOG");
    var isCompactAll = (fmt === "COMPACT_ALL_ROOMS");
    var isStickers = (fmt === "DESK_STICKERS");
    if ($("awardListControls")) $("awardListControls").style.display = isAward ? "flex" : "none";
    if ($("roomAttControls")) $("roomAttControls").style.display = isRoomAtt ? "flex" : "none";
    if ($("outPassControls")) $("outPassControls").style.display = isOutPass ? "flex" : "none";
    if ($("compactAllControls")) $("compactAllControls").style.display = isCompactAll ? "flex" : "none";
    if ($("deskStickerControls")) $("deskStickerControls").style.display = isStickers ? "flex" : "none";
    if ($("stCustomBox")) $("stCustomBox").style.display = (isStickers && App.state.ui.stPreset === "CUSTOM") ? "block" : "none";

    if (isAward) {
      if ($("awClassSec") && !$("awClassSec").options.length) fillAwardClassSelector();
      App.state.ui.awClassSec = $("awClassSec") ? $("awClassSec").value : "ALL";
      App.state.ui.awLayout = $("awLayout") ? $("awLayout").value : "MARKET_FOLD";
      App.state.ui.awExamType = $("awExamType") ? $("awExamType").value : "AUTO";
      App.state.ui.awMarksCols = $("awMarksCols") ? $("awMarksCols").value : "TWO";
      App.state.ui.awSubject = $("awSubject") ? $("awSubject").value : "";
      App.state.ui.awMaxMarks = $("awMaxMarks") ? $("awMaxMarks").value : "";
      App.state.ui.awPassMarks = $("awPassMarks") ? $("awPassMarks").value : "";
      App.state.ui.awShowFather = $("awShowFather") ? $("awShowFather").value : "YES";
      App.saveState(false);
      var rosterWarn = (!App.state.roster || !App.state.roster.length)
        ? "<div style='color:var(--amber);font-weight:700;margin-top:4px;'>⚠️ ध्यान दें: अभी Tab 3 (Step 2) में Excel रोल लिस्ट अपलोड नहीं है, इसलिए केवल रोल नं. छपेंगे। नाम व पिता का नाम स्वतः भरने के लिए कक्षा-वार Excel रोल लिस्ट अपलोड करें।</div>"
        : "";
      $("prSummaryBar").innerHTML = "<div>📋 <strong>परीक्षा परिणाम अङ्क सूची मोड सक्रिय</strong> — क्र.सं., रोल नं., नाम व पिता का नाम (NSO स्वतः बाहर, S.R. No. नहीं)।" + rosterWarn + "</div>";
      if ($("prSmartSolverBox")) $("prSmartSolverBox").innerHTML = "";
      $("printOutputArea").innerHTML = buildAwardListHtml();
      return;
    }

    if (fmt === "COMBINED_TT") {
      $("prSummaryBar").innerHTML = "<div>📅 <strong>संयुक्त समय-सारणी एवं परीक्षार्थी संख्या (कक्षा 6–12)</strong> — चौड़े <strong>A4 Landscape</strong> लेआउट में प्रिंट रेडी।</div>";
      if ($("prSmartSolverBox")) $("prSmartSolverBox").innerHTML = "";
      $("printOutputArea").innerHTML = buildCombinedTimetableHtml();
      return;
    }

    var effectiveBoth = (shVal === "BOTH" || fmt === "ROOMS_COMBINED" || fmt === "SLIPS" || (fmt === "DESK_STICKERS" && App.state.ui.stShiftMode === "BOTH"));
    var shifts = effectiveBoth ? ["प्रथम पारी", "द्वितीय पारी"] : [shVal];
    var allocs = shifts.map(function (sh) { return App.allocateShiftSeating(dVal, sh, pat); });
    var dispDate = formatDisplayDate(dVal);

    var rosterNoteAtt = (isRoomAtt && (!App.state.roster || !App.state.roster.length))
      ? "<div style='color:var(--amber);font-weight:700;margin-top:3px;'>ℹ️ नाम, पिता का नाम व SR नं. स्वतः प्रिंट करने हेतु Tab 3 (Step 2) में शाला दर्पण की Excel रोल लिस्ट अपलोड करें (अभी हाथ से लिखने योग्य खाली कॉलम छपेंगे)।</div>"
      : "";

    $("prSummaryBar").innerHTML = allocs.map(function (al) {
      var tradeKeys = al.vocTradeTotals ? Object.keys(al.vocTradeTotals) : [];
      var tradeInfo = tradeKeys.length ? (" | <strong>ट्रेड पेपर:</strong> " + tradeKeys.map(function (tk) { return esc(tk) + "(" + al.vocTradeTotals[tk] + ")"; }).join(", ")) : "";
      var unlWarn = al.vocUnlinkedCount > 0 ? (" | <span style='color:var(--amber);'>ℹ️ " + al.vocUnlinkedCount + " छात्र SRNO पर</span>") : "";
      var confBadge = al.totalConflicts > 0
        ? (" | <span style='color:var(--red);font-weight:700;'>⚠️ " + al.totalConflicts + " टकराव</span>")
        : " | <span style='color:var(--green);font-weight:700;'>✅ 0 टकराव</span>";
      var warnNote = (al.slotWarnings && al.slotWarnings.length)
        ? ("<div style='color:var(--amber);font-size:12px;margin-top:3px;'>⚠️ " + al.slotWarnings.map(esc).join(" | ") + "</div>")
        : "";
      return "<div><strong>" + esc(al.shiftName) + ":</strong> कक्षाएँ [" + esc(al.activeClasses.join(", ") || "—") + "] | कुल " + al.totalEligible + " | बैठे " + al.totalSeated +
        (al.remaining > 0 ? (" | <span style='color:var(--red);'>⚠️ शेष " + al.remaining + "</span>") : " | ✅ पूर्ण") + confBadge + tradeInfo + unlWarn + warnNote + "</div>";
    }).join("") + rosterNoteAtt;

    // Smart Priority Problem Solver in Tab 6 (shows automatically if any shift has overflow/conflicts)
    var probAlloc = allocs.find(function (al) { return al.remaining > 0 || al.totalConflicts > 0 || (al.slotWarnings && al.slotWarnings.length > 0); }) || allocs[0];
    renderSmartSolverBox("pr", "prSmartSolverBox", dVal, probAlloc.shiftName, pat, probAlloc);

    // Update Tab 6 toggleable Live Room Preview if open
    var prMapPanel = $("prSeatMapPanel");
    if (prMapPanel && prMapPanel.style.display !== "none") {
      renderLiveSeatMap("prLiveSeatMapContainer", allocs[0]);
    }

    var outHtml = "";
    if (fmt === "MASTER") outHtml = allocs.map(function (al) { return buildMasterSheetHtml(al, dispDate); }).join("");
    else if (fmt === "ROOMS_COMBINED") outHtml = buildCombinedRoomSheetsHtml(allocs[0], allocs[1], dispDate);
    else if (fmt === "ROOMS") outHtml = allocs.map(function (al) { return buildRoomSheetsHtml(al, dispDate); }).join("");
    else if (fmt === "SLIPS") outHtml = buildDoorSlipsHtml(allocs, dispDate);
    else if (fmt === "STATE_REPORT") outHtml = allocs.map(function (al) { return buildStateReportHtml(al, dispDate); }).join("");
    else if (fmt === "DUTY_ORDER") outHtml = allocs.map(function (al) { return buildDutyOrderHtml(al, dispDate); }).join("");
    else if (fmt === "VOC_LIST") outHtml = buildVocationalListHtml(dispDate);
    else if (fmt === "PAPER_CHECKLIST") outHtml = allocs.map(function (al) { return buildPaperChecklistHtml(al, dispDate); }).join("");
    else if (fmt === "ROOM_ATTENDANCE") outHtml = allocs.map(function (al) { return buildRoomAttendanceHtml(al, dispDate); }).join("");
    else if (fmt === "OUTPASS_LOG") outHtml = buildOutPassLogHtml(allocs, dispDate);
    else if (fmt === "BUNDLE_SLIP") outHtml = allocs.map(function (al) { return buildBundleSlipsHtml(al, dispDate); }).join("");
    else if (fmt === "COMPACT_ALL_ROOMS") outHtml = allocs.map(function (al) { return buildCompactAllRoomsHtml(al, dispDate); }).join("");
    else if (fmt === "DESK_STICKERS") outHtml = buildDeskStickersHtml(allocs[0], allocs[1] || null, dispDate);
    else {
      var mastersHtml = allocs.map(function (al) { return buildMasterSheetHtml(al, dispDate); }).join("");
      var roomsHtml = allocs.length === 2
        ? buildCombinedRoomSheetsHtml(allocs[0], allocs[1], dispDate)
        : buildRoomSheetsHtml(allocs[0], dispDate);
      outHtml = mastersHtml + roomsHtml;
    }

    $("printOutputArea").innerHTML = outHtml;
  }

  function collectInlineCss() {
    var cssText = "";
    try {
      for (var i = 0; i < document.styleSheets.length; i++) {
        var rules = document.styleSheets[i].cssRules;
        if (rules) {
          for (var j = 0; j < rules.length; j++) cssText += rules[j].cssText + "\n";
        }
      }
    } catch (e) {}
    return cssText;
  }

  function buildStandalonePrintDoc(autoPrint) {
    var inputs = $("printOutputArea").querySelectorAll("input");
    for (var i = 0; i < inputs.length; i++) inputs[i].setAttribute("value", inputs[i].value);
    var body = $("printOutputArea").innerHTML;
    var cssText = collectInlineCss();
    var styleBlock = cssText
      ? ("<style>" + cssText + "</style>")
      : ("<link rel='stylesheet' href='style.css' />");

    return "<!DOCTYPE html><html lang='hi'><head><meta charset='UTF-8'/><meta name='viewport' content='width=device-width,initial-scale=1.0'/>" +
      "<title>A4 Print — Exam Seating & Award List</title>" + styleBlock +
      "<style>body{background:#fff!important;padding:12px!important;}.print-bar{position:sticky;top:0;background:#0f294a;color:#fff;padding:10px;border-radius:8px;margin-bottom:12px;display:flex;gap:8px;justify-content:center;align-items:center;}@media print{.print-bar{display:none!important;}" + ((App.state.ui.prFormat === "COMBINED_TT" || App.state.ui.prFormat === "COMPACT_ALL_ROOMS") ? "@page{size:A4 landscape;margin:7mm;}" : "") + "}</style></head><body>" +
      "<div class='print-bar'><button onclick='window.print()' style='background:#15803d;color:#fff;padding:9px 18px;font-size:14px;border:none;border-radius:6px;cursor:pointer;font-weight:700;'>🖨️ Print / Save PDF (A4)</button>" +
      "<button onclick='window.close()' style='background:#e2e8f0;color:#0f172a;padding:9px 14px;font-size:13px;border:none;border-radius:6px;cursor:pointer;font-weight:700;'>बंद करें</button></div>" +
      body + (autoPrint ? "<script>window.onload=function(){setTimeout(function(){try{window.print();}catch(e){}},350);};<\/script>" : "") + "</body></html>";
  }

  function safePrintDocument(forceNewWindow) {
    if (App.state.ui.activeTab !== "print") App.switchTab("print");
    else renderPrintOutput();

    var inIframe = false;
    try { inIframe = window.self !== window.top; } catch (e) { inIframe = true; }

    if (forceNewWindow || inIframe) {
      App.showToast("नई साफ़ A4 प्रिंट विंडो खुल रही है...");
      var htmlDoc = buildStandalonePrintDoc(true);
      var win = window.open("", "_blank");
      if (win && win.document) {
        win.document.open(); win.document.write(htmlDoc); win.document.close();
        return;
      }
      App.showToast("पॉपअप ब्लॉक है — प्रिंट-रेडी A4 HTML डाउनलोड हो रही है।");
      App.downloadFile(htmlDoc, "Exam_Seating_A4_Print.html", "text/html;charset=utf-8");
      return;
    }

    App.showToast("A4 प्रिंट डायलॉग खुल रहा है...");
    setTimeout(function () {
      try { window.print(); } catch (err) { safePrintDocument(true); }
    }, 120);
  }

  // =========================================================================
  // [UI 5: MASTER RENDERER, HELPERS, SAFE EVENT WIRING & BOOT]
  // =========================================================================
  App.renderAll = function () {
    renderHeaderAndDash();
    renderProfileTab();
    renderStudentsTab();
    renderTimetableTab();
    renderRoomsTab();
    fillPrintSelectors();
    if (App.state.ui.activeTab === "print") renderPrintOutput();
    if (App.state.ui.activeTab === "duty") renderDutyTab();
    if (App.updateUndoButton) App.updateUndoButton();
  };

  function startNewBlankSchool() {
    if (!confirm("नया विद्यालय (Blank Setup) शुरू करें? वर्तमान स्कूल नाम व छात्र संख्या साफ़ होकर खाली हो जाएँगे ताकि आप सीधे अपनी BGT.pdf अपलोड कर सकें।")) return;
    if (App.pushUndoSnapshot) App.pushUndoSnapshot("नया विद्यालय शुरू करने से पूर्व");
    App.state = App.createBlankSchoolState();
    App.saveState(false);
    App.renderAll();
    App.switchTab("students");
    App.showToast("नया विद्यालय तैयार है — अब अपनी BGT.pdf अपलोड करें!");
  }

  function handleCustomLogoUpload(ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var maxDim = 160;
          var w = img.width || maxDim, h = img.height || maxDim;
          var ratio = Math.min(maxDim / w, maxDim / h, 1);
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * ratio));
          canvas.height = Math.max(1, Math.round(h * ratio));
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          App.state.profile.logoDataUrl = canvas.toDataURL("image/png");
          App.state.ui.prLogoMode = "CUSTOM";
          App.saveState(false);
          App.renderAll();
          App.showToast("✅ विद्यालय लोगो सुरक्षित रूप से अपलोड हो गया!");
        } catch (err) {
          App.state.profile.logoDataUrl = String(rd.result || "");
          App.state.ui.prLogoMode = "CUSTOM";
          App.saveState(false);
          App.renderAll();
          App.showToast("✅ विद्यालय लोगो लोड हो गया!");
        }
      };
      img.src = String(rd.result || "");
    };
    rd.readAsDataURL(file);
    ev.target.value = "";
  }

  function downloadTimetableCsvTemplate() {
    var csv = "\uFEFF" +
      "दिनांक,पारी,समय,कक्षा 6,कक्षा 7,कक्षा 8,कक्षा 9,कक्षा 10,कक्षा 11,कक्षा 12\n" +
      "25.11.2026,प्रथम पारी,प्रातः 09:30 से 12:45,,अंग्रेजी,,अंग्रेजी,,अंग्रेजी अनिवार्य,\n" +
      "25.11.2026,द्वितीय पारी,दोप. 01:15 से 04:30,हिन्दी,,अंग्रेजी,,अंग्रेजी,,अंग्रेजी अनिवार्य\n" +
      "26.11.2026,प्रथम पारी,प्रातः 09:30 से 12:45,,हिन्दी,,हिन्दी,,हिन्दी अनिवार्य,\n" +
      "26.11.2026,द्वितीय पारी,दोप. 01:15 से 04:30,अंग्रेजी,,हिन्दी,,हिन्दी,,हिन्दी अनिवार्य\n";
    App.downloadFile(csv, "Exam_Timetable_Template_6to12.csv", "text/csv;charset=utf-8");
    App.showToast("खाली टाइम-टेबल CSV टेम्पलेट डाउनलोड हो गया!");
  }

  function shareOnWhatsapp() {
    var link = (window.location && /^https?:/i.test(window.location.href)) ? window.location.href : "";
    var txt = "📚 *Exam Seating Pro (V10.2) — निःशुल्क Automated परीक्षा प्रणाली (राजस्थान राजकीय विद्यालय)*\n" +
      "_अब सीटिंग प्लान, उपस्थिति पत्रक और वीक्षण ड्यूटी मैन्युअल नहीं — 100% Automation से 2 मिनट में!_\n\n" +
      "⚡ *3 सरल चरण (कैसे काम करता है):*\n" +
      "1️⃣ *Upload:* शाला दर्पण की फ़ाइलें डालें (कक्षा 1–5 और NSO छात्र अपने-आप अलग हो जाएँगे)।\n" +
      "2️⃣ *Auto-Engine:* सॉफ्टवेयर खुद न्यूनतम कक्ष, 0-टकराव सीटिंग और 1–9 कैडर वीक्षण ड्यूटी तैयार कर देगा।\n" +
      "3️⃣ *1-Click Print & Share:* 14 प्रकार के A4 प्रपत्र (दोनों पारी कक्ष चार्ट, मास्टर सारणी, Award List, Attendance, ड्यूटी आदेश) और HD WhatsApp PNG तुरंत तैयार।\n\n" +
      "📂 *केवल ये फ़ाइलें चाहिए (Shala Darpan से):*\n" +
      "• कक्षा 6–12 Roll Number List (.xls / .xlsx / .csv)\n" +
      "• BGT Report (.pdf / .csv)\n" +
      "• Teacher Data .xls (Reports Tab से)\n" +
      "• Form 7A (केवल Vocational विद्यालयों हेतु — वैकल्पिक)\n\n" +
      "🔒 *100% Offline & Safe* (विद्यालय का डेटा केवल आपके फ़ोन/लैपटॉप में सुरक्षित रहता है)।\n" +
      (link ? ("🔗 *वेब ऐप लिंक:* " + link + "\n") : "") +
      "📝 *सुझाव फ़ॉर्म:* https://forms.gle/e7DYhqVxmD4nfCt1A\n" +
      "— _धीरज कुमार यादव (व्याख्याता रसायन विज्ञान, म.गाँ.रा.वि. देवल खास, डूंगरपुर)_";
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  }

  function bindEvents() {
    on("mainTabBar", "click", function (e) {
      var btn = e.target.closest ? e.target.closest(".tab-btn") : e.target;
      if (btn && btn.getAttribute("data-tab")) App.switchTab(btn.getAttribute("data-tab"));
    });

    document.addEventListener("click", function (e) {
      var gotoBtn = e.target.closest ? e.target.closest("[data-goto]") : null;
      if (gotoBtn) App.switchTab(gotoBtn.getAttribute("data-goto"));
      if (e.target.classList && e.target.classList.contains("save-trigger")) App.saveState(true);

      var qRoom = e.target.closest ? e.target.closest("[data-quick-room]") : null;
      if (qRoom) {
        var p = qRoom.getAttribute("data-quick-room").split(",").map(Number);
        var n = App.state.rooms.length + 1;
        App.state.rooms.push({ name: "Room No. " + String(n).padStart(2, "0"), wing: p[2] >= 50 ? "Hall" : "Main", rows: p[0], cols: p[1], maxSeats: p[2], mode: "AUTO", pair: "9,11", colClasses: [], invigCount: "AUTO" });
        App.saveState(false); App.renderAll(); App.showToast("नया कक्ष (" + p[2] + " सीट) जोड़ा गया!");
      }

      var grpBtn = e.target.closest ? e.target.closest("[data-dgrp-date]") : null;
      if (grpBtn) {
        $("prDate").value = grpBtn.getAttribute("data-dgrp-date");
        App.state.ui.prDateLabel = grpBtn.getAttribute("data-dgrp-label") || ""; if ($("prDateLabel")) $("prDateLabel").value = App.state.ui.prDateLabel;
        renderPrintOutput();
        App.showToast("संयुक्त दिनांक समूह लागू हो गया!");
      }
    });


    // v6.3 Quick Start Hub, Advanced Menu & Voice Events
    on("btnQsUploadBgt", "click", function () { if ($("qsSmartStudentInput")) $("qsSmartStudentInput").click(); });
    on("qsSmartStudentInput", "change", App.Parsers.handleSmartStudentUpload);
    on("btnQsUploadTt", "click", function () { if ($("qsSmartTtInput")) $("qsSmartTtInput").click(); });
    on("qsSmartTtInput", "change", App.Parsers.handleSmartTimetableUpload);
    on("btnQsUploadRooms", "click", function () { if ($("qsSmartRoomInput")) $("qsSmartRoomInput").click(); });
    on("qsSmartRoomInput", "change", App.Parsers.handleSmartRoomUpload);

    on("qsPlanShift", "change", function () {
      if ($("qsPlanPreviewDrawer") && $("qsPlanPreviewDrawer").style.display !== "none") {
        openQuickStartPlanPreview(qsPreviewPlanKey);
      }
    });
    on("btnQsClosePreview", "click", function () { if ($("qsPlanPreviewDrawer")) $("qsPlanPreviewDrawer").style.display = "none"; });
    on("btnQsPreviewVoice", "click", function () {
      if ($("qsVoiceInput")) { $("qsVoiceInput").scrollIntoView && $("qsVoiceInput").scrollIntoView({ behavior: "smooth", block: "center" }); $("qsVoiceInput").focus(); }
    });
    on("btnQsPreviewPrint", "click", function () {
      var dVal = ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || "";
      if (dVal) App.state.ui.prDate = dVal;
      App.applyRoomPresetMode(qsPreviewPlanKey);
      App.state.ui.prFormat = "ROOMS_COMBINED";
      App.saveState(false); App.renderAll(); App.switchTab("print");
    });

    on("btnQsVoiceMic", "click", startVoiceRecognition);
    on("btnQsVoiceRun", "click", function () { executeSmartCommand($("qsVoiceInput") ? $("qsVoiceInput").value : ""); });
    on("qsVoiceInput", "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); executeSmartCommand(this.value); } });

    on("btnAdvMenuToggle", "click", function (e) {
      e.stopPropagation();
      var pop = $("advMenuPop");
      if (pop) pop.style.display = (pop.style.display === "none") ? "flex" : "none";
    });
    on("btnMenuToggleSidebar", "click", function () {
      document.body.classList.toggle("simple-home-mode");
      if ($("advMenuPop")) $("advMenuPop").style.display = "none";
    });
    on("btnMenuBackup", "click", function () { if ($("btnTopBackupJson")) $("btnTopBackupJson").click(); if ($("advMenuPop")) $("advMenuPop").style.display = "none"; });
    on("btnMenuRestore", "click", function () { if ($("btnTopRestoreJson")) $("btnTopRestoreJson").click(); if ($("advMenuPop")) $("advMenuPop").style.display = "none"; });
    on("btnMenuDemo", "click", function () { if ($("btnTopDemo")) $("btnTopDemo").click(); if ($("advMenuPop")) $("advMenuPop").style.display = "none"; });

    document.addEventListener("click", function (e) {
      var pop = $("advMenuPop"), wrap = $("advMenuWrap");
      if (pop && pop.style.display !== "none" && wrap && !wrap.contains(e.target)) {
        pop.style.display = "none";
      }
      var pvBtn = e.target.closest ? e.target.closest("[data-qs-preview-plan]") : null;
      if (pvBtn) {
        openQuickStartPlanPreview(pvBtn.getAttribute("data-qs-preview-plan"));
        return;
      }
      var cmdChip = e.target.closest ? e.target.closest("[data-qs-cmd]") : null;
      if (cmdChip) {
        var cTxt = cmdChip.getAttribute("data-qs-cmd");
        if ($("qsVoiceInput")) $("qsVoiceInput").value = cTxt;
        executeSmartCommand(cTxt);
        return;
      }
    });
    on("qsPlanDate", "change", function () {
      App.state.ui.prDate = this.value;
      renderQuickStartPlans();
    });
    on("btnQsGeneratePlans", "click", function () {
      renderQuickStartPlans();
      var sec = $("qsPlansSection");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "nearest" });
      App.showToast("✨ आपके डेटा के अनुसार 3 बेस्ट सीटिंग प्लान तैयार हैं!");
    });
    document.addEventListener("click", function (e) {
      var planBtn = e.target.closest ? e.target.closest("[data-qs-apply-plan]") : null;
      if (planBtn) {
        var pKey = planBtn.getAttribute("data-qs-apply-plan");
        var dVal = ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || "";
        if (dVal) App.state.ui.prDate = dVal;
        App.applyRoomPresetMode(pKey);
        App.state.ui.prFormat = "ROOMS_COMBINED";
        App.saveState(false);
        App.renderAll();
        App.switchTab("print");
        App.showToast("✅ प्लान लागू हो गया — प्रिंट के लिए तैयार!");
        return;
      }
      var prChip = e.target.closest ? e.target.closest("[data-qs-print]") : null;
      if (prChip) {
        var fmt = prChip.getAttribute("data-qs-print");
        var dVal2 = ($("qsPlanDate") && $("qsPlanDate").value) || App.state.ui.prDate || "";
        if (dVal2) App.state.ui.prDate = dVal2;
        App.state.ui.prFormat = fmt;
        App.saveState(false);
        App.switchTab("print");
        return;
      }
    });

    // Sticky Bottom Dock & WhatsApp Share
    on("btnDockSave", "click", function () { App.saveState(true); });
    on("btnDockSeating", "click", function () { App.switchTab("print"); App.showToast("सीटिंग प्लान तैयार है!"); });
    on("btnDockPrint", "click", function () { safePrintDocument(false); });
    on("btnShareWhatsapp", "click", shareOnWhatsapp);

    // Header Tools
    on("btnTopUndo", "click", App.undoLastAction);
    on("btnTopSave", "click", function () { App.saveState(true); });
    on("btnTopNewSchool", "click", startNewBlankSchool);
    on("btnStartBlankSchool", "click", startNewBlankSchool);
    on("btnTopBackupJson", "click", function () {
      App.downloadFile(JSON.stringify(App.state, null, 2), "exam-seating-modular-backup.json", "application/json");
      App.showToast("JSON बैकअप डाउनलोड हुआ!");
    });
    on("btnTopRestoreJson", "click", function () { $("topJsonInput").click(); });
    on("topJsonInput", "change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var parsed = JSON.parse(String(rd.result || "{}"));
          if (!confirm("📋 JSON बैकअप रिस्टोर करें?\nफ़ाइल: " + f.name + "\n(गलती होने पर ऊपर '↩️ Undo' से वापस ला सकते हैं)")) return;
          if (App.pushUndoSnapshot) App.pushUndoSnapshot("JSON Restore से पूर्व");
          App.state = App.mergeState(parsed);
          var hasStaleOv = (App.state.ui && (
            (App.state.ui.slotAdvBySlot && Object.keys(App.state.ui.slotAdvBySlot).length > 0) ||
            (App.state.ui.roomConfigBySlot && Object.keys(App.state.ui.roomConfigBySlot).length > 0) ||
            (App.state.ui.skippedRoomsByDate && Object.keys(App.state.ui.skippedRoomsByDate).length > 0)
          ));
          if (hasStaleOv && confirm("बैकअप में पुरानी तारीख़-वार मैन्युअल सेटिंग्स (जैसे Checkerboard/Skip) मिली हैं। क्या उन्हें साफ़ करके AUTO मोड पर चलाएँ?")) {
            if (App.masterResetSeatingOverrides) App.masterResetSeatingOverrides(true);
          }
          App.saveState(false); App.renderAll(); App.showToast("बैकअप सफलतापूर्वक Restore हो गया!");
        } catch (err) { alert("Not Valid File! कृपया मान्य JSON बैकअप फ़ाइल चुनें।"); }
      };
      rd.readAsText(f); ev.target.value = "";
    });
    on("btnTopDemo", "click", function () {
      if (!confirm("क्या आप काल्पनिक डेमो डेटा (आदर्श नगर विद्यालय) लोड करना चाहते हैं?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("डेमो डेटा लोड से पूर्व");
      App.safeStorageRemove(App.STORAGE_KEY);
      App.state = App.deepClone(App.DEFAULT_STATE);
      App.renderAll(); App.showToast("डेमो डेटा लोड हो गया।");
    });

    // Tab 2: Profile, Exam Type, Shift Officers & Logo
    [
      ["pSchoolHi", "schoolHi"], ["pSchoolEn", "schoolEn"], ["pExam", "exam"], ["pSession", "session"],
      ["pBlock", "block"], ["pDistrict", "district"], ["pState", "state"], ["pPeeo", "peeo"],
      ["pNic", "nic"], ["pUdise", "udise"], ["pDdo", "ddo"], ["pBoardCode", "boardCode"],
      ["pPrincipal", "principal"], ["pSuper", "superintendent"], ["pSuper2", "superintendent2"],
      ["pIncharge", "incharge"], ["pIncharge2", "incharge2"], ["pCustomSubjects", "customSubjects"]
    ].forEach(function (pair) {
      on(pair[0], "input", function () {
        App.state.profile[pair[1]] = this.value;
        if (pair[1] === "session" && App.state.profile.examType && App.state.profile.examType !== "अन्य") {
          App.state.profile.exam = App.state.profile.examType + " " + this.value;
          if ($("pExam")) $("pExam").value = App.state.profile.exam;
        }
        App.saveState(false); renderHeaderAndDash();
        if (pair[1] === "customSubjects") renderTimetableTab();
      });
    });

    on("pExamType", "change", function () {
      App.state.profile.examType = this.value;
      if (this.value !== "अन्य") {
        App.state.profile.exam = this.value + (App.state.profile.session ? (" " + App.state.profile.session) : "");
        if ($("pExam")) $("pExam").value = App.state.profile.exam;
      }
      App.saveState(false); renderHeaderAndDash();
    });

    on("pLogoFile", "change", handleCustomLogoUpload);
    on("btnClearCustomLogo", "click", function () {
      App.state.profile.logoDataUrl = "";
      if (App.state.ui.prLogoMode === "CUSTOM") App.state.ui.prLogoMode = "BUILTIN";
      App.saveState(false); App.renderAll(); App.showToast("कस्टम लोगो हटाया गया — इन-बिल्ट प्रतीक सक्रिय है।");
    });

    on("pStreamPreset", "change", function () {
      App.state.profile.streamPreset = this.value;
      if (this.value !== "CUSTOM" && App.STREAM_PRESETS[this.value]) App.state.profile.selectedSubjects = App.STREAM_PRESETS[this.value].slice();
      App.saveState(false); renderProfileTab(); renderTimetableTab(); renderHeaderAndDash();
    });
    on("streamSubjectChips", "change", function (e) {
      if (e.target && e.target.getAttribute("data-sub")) {
        var checkedSubs = [];
        var boxes = $("streamSubjectChips").querySelectorAll("input[type='checkbox']");
        for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) checkedSubs.push(boxes[i].getAttribute("data-sub"));
        App.state.profile.streamPreset = "CUSTOM";
        App.state.profile.selectedSubjects = checkedSubs;
        $("pStreamPreset").value = "CUSTOM";
        App.saveState(false); renderTimetableTab(); renderHeaderAndDash();
      }
    });

    on("btnAddVocTrade", "click", function () {
      var val = ($("pNewVocTrade") ? $("pNewVocTrade").value : "").trim();
      if (!val) { App.showToast("कृपया नई वोकेशनल ट्रेड का नाम लिखें।"); return; }
      if (!Array.isArray(App.state.profile.customVocTrades)) App.state.profile.customVocTrades = [];
      if (!Array.isArray(App.state.profile.vocationalTrades)) App.state.profile.vocationalTrades = [];
      if (App.getAllVocationalTrades().indexOf(val) === -1) App.state.profile.customVocTrades.push(val);
      if (App.state.profile.vocationalTrades.indexOf(val) === -1) App.state.profile.vocationalTrades.push(val);
      $("pNewVocTrade").value = "";
      App.saveState(false); renderProfileTab(); renderTimetableTab();
      App.showToast("नई ट्रेड '" + val + "' जोड़ दी गई!");
    });

    on("vocTradeChips", "change", function (e) {
      if (e.target && e.target.getAttribute("data-voctrade")) {
        var checkedT = [];
        var boxes = $("vocTradeChips").querySelectorAll("input[type='checkbox']");
        for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) checkedT.push(boxes[i].getAttribute("data-voctrade"));
        App.state.profile.vocationalTrades = checkedT;
        App.saveState(false); renderTimetableTab(); renderHeaderAndDash();
      }
    });

    // Tab 3: Students & BGT
    on("voc7aFileInput", "change", App.Parsers.handleFormat7AUpload);
    on("btnClearVoc7a", "click", function () {
      if (!confirm("अपलोड किया गया Format 7A वोकेशनल डेटा साफ़ करें?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("Format 7A साफ़ करने से पूर्व");
      App.state.vocational = [];
      App.saveState(false); App.renderAll(); App.showToast("Format 7A डेटा साफ़ हो गया।");
    });
    on("bgtFileInput", "change", App.Parsers.handleBgtUpload);
    on("nsoDummyFilterOn", "change", function () { App.state.ui.nsoDummyFilterOn = this.value; App.saveState(false); });
    on("nsoDummyMax", "change", function () { App.state.ui.nsoDummyMax = Math.max(0, parseInt(this.value, 10) || 0); App.saveState(false); });
    on("sdStudentFile", "change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      App.Parsers.processStudentUploadFile(f, $("sdTargetClass").value, $("sdTargetSection").value);
      ev.target.value = "";
    });
    on("rowFileInput", "change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f || inlineUploadTargetIndex < 0) return;
      var row = App.state.classes[inlineUploadTargetIndex];
      inlineUploadTargetIndex = -1;
      if (row) App.Parsers.processStudentUploadFile(f, String(row.cls), String(row.sec || "A"));
      ev.target.value = "";
    });

    on("btnAddClassRow", "click", function () {
      var last = App.state.classes[App.state.classes.length - 1];
      var nextCls = last ? String(Math.min(12, (parseInt(last.cls, 10) || 6) + 1)) : "6";
      var st = parseInt(nextCls, 10) * 100 + 1;
      App.state.classes.push({ cls: nextCls, sec: "A", boys: 20, girls: 20, bgtTotal: 40, start: st, end: st + 39, nso: "", exactRolls: null });
      App.saveState(false); App.renderAll();
    });
    on("btnAddSectionRow", "click", function () {
      var c = prompt("किस कक्षा का नया सेक्शन जोड़ें? (जैसे 9 या 10):", "9");
      if (!c) return;
      c = c.trim();
      var same = App.state.classes.filter(function (x) { return String(x.cls) === c; });
      var sec = ["A", "B", "C", "D", "E"][same.length] || String(same.length + 1);
      var lastEnd = same.length ? (parseInt(same[same.length - 1].end, 10) || (parseInt(c, 10) * 100)) : (parseInt(c, 10) * 100);
      App.state.classes.push({ cls: c, sec: sec, boys: 15, girls: 15, bgtTotal: 30, start: lastEnd + 1, end: lastEnd + 30, nso: "", exactRolls: null });
      App.saveState(false); App.renderAll();
    });
    on("btnAutoRollAll", "click", function () {
      var nextByCls = {};
      App.state.classes.forEach(function (c) {
        var cn = String(c.cls).trim();
        var tot = Math.max(0, (Number(c.boys) || 0) + (Number(c.girls) || 0));
        var st = nextByCls[cn] || ((parseInt(cn, 10) || 6) * 100 + 1);
        c.start = tot > 0 ? st : 0; c.end = tot > 0 ? (st + tot - 1) : 0; c.exactRolls = null;
        nextByCls[cn] = st + tot;
      });
      App.saveState(false); App.renderAll(); App.showToast("रोल नंबर सीरीज़ ऑटो-जनरेट हो गई!");
    });
    on("btnSyncRollFromBgt", "click", function () {
      App.state.classes.forEach(function (c) {
        var tot = (Number(c.boys) || 0) + (Number(c.girls) || 0);
        var nsoCnt = Object.keys(App.parseNsoSet(c.nso)).length;
        if (c.start > 0 && tot > 0) { c.end = c.start + tot + nsoCnt - 1; c.exactRolls = null; }
      });
      App.saveState(false); App.renderAll(); App.showToast("BGT संख्या के अनुसार Roll End अपडेट हो गए!");
    });
    on("classTableBody", "change", function (e) {
      var idx = e.target.getAttribute("data-cidx"), key = e.target.getAttribute("data-ckey");
      if (idx === null || !key) return;
      var row = App.state.classes[Number(idx)];
      if (!row) return;
      if (key === "boys" || key === "girls" || key === "start" || key === "end") {
        row[key] = Math.max(0, parseInt(e.target.value, 10) || 0);
        if (key === "boys" || key === "girls") row.bgtTotal = (row.boys || 0) + (row.girls || 0);
        if (key === "start" || key === "end") row.exactRolls = null;
        if (key === "boys" || key === "girls" || key === "start") {
          var tot = (row.boys || 0) + (row.girls || 0);
          if (row.start > 0 && tot > 0 && !row.exactRolls) row.end = row.start + tot - 1;
        }
      } else { row[key] = e.target.value; }
      App.saveState(false); App.renderAll();
    });
    on("classTableBody", "click", function (e) {
      var upIdx = e.target.getAttribute("data-cupload");
      if (upIdx !== null) { inlineUploadTargetIndex = Number(upIdx); $("rowFileInput").click(); return; }
      var delIdx = e.target.getAttribute("data-cdel");
      if (delIdx !== null) { App.state.classes.splice(Number(delIdx), 1); App.saveState(false); App.renderAll(); }
    });

    on("rosterSearch", "input", renderRosterTable);
    on("btnClearRoster", "click", function () {
      if (!confirm("अपलोड की गई व्यक्तिगत छात्र सूची हटाएँ?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("रोस्टर साफ़ करने से पूर्व");
      App.state.roster = []; App.saveState(false); renderRosterTable();
    });
    on("rosterTableBody", "change", function (e) {
      var cwsnIdx = e.target.getAttribute("data-rcwsn");
      if (cwsnIdx !== null && App.state.roster[Number(cwsnIdx)]) {
        App.state.roster[Number(cwsnIdx)].cwsn = Boolean(e.target.checked);
        App.saveState(false); App.renderAll();
        App.showToast("♿ दिव्यांग भूतल प्राथमिकता अपडेट हो गई!");
        return;
      }
      var rIdx = e.target.getAttribute("data-rnso");
      if (rIdx === null) return;
      var st = App.state.roster[Number(rIdx)];
      if (!st) return;
      st.nso = e.target.checked;
      var clsRow = App.state.classes.find(function (c) { return String(c.cls) === String(st.cls) && String(c.sec || "A") === String(st.sec || "A"); });
      if (clsRow) {
        var same = App.state.roster.filter(function (x) { return x.cls === st.cls && x.sec === st.sec; });
        clsRow.nso = same.filter(function (x) { return x.nso; }).map(function (x) { return x.roll; }).join(", ");
        clsRow.exactRolls = same.filter(function (x) { return !x.nso; }).map(function (x) { return x.roll; });
      }
      App.saveState(false); App.renderAll();
    });

    // Tab 4: Timetable
    on("btnDownloadTtTemplate", "click", downloadTimetableCsvTemplate);
    on("btnTtGroup68", "click", function () { App.state.ui.ttGroup = "6-8"; renderTimetableTab(); });
    on("btnTtGroup912", "click", function () { App.state.ui.ttGroup = "9-12"; renderTimetableTab(); });
    on("btnTtGroupAll", "click", function () { App.state.ui.ttGroup = "ALL"; renderTimetableTab(); });
    on("btnTtModeUpload", "click", function () {
      var wasUpload = (App.state.ui.ttMode === "UPLOAD");
      App.state.ui.ttMode = "UPLOAD";
      renderTimetableTab();
      if (wasUpload && $("ttFileInput")) $("ttFileInput").click();
    });
    on("btnTtTriggerUpload", "click", function () { if ($("ttFileInput")) $("ttFileInput").click(); });
    on("btnTtCameraPhoto", "click", function () { if ($("ttCameraInput")) $("ttCameraInput").click(); });
    on("ttCameraInput", "change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var imgUrl = URL.createObjectURL(f);
      if ($("ttPreviewPane")) {
        $("ttPreviewPane").style.display = "block";
        $("ttPreviewPane").innerHTML = "<div style='font-size:12px;font-weight:700;color:var(--green);'>📷 कैमरे से ली गई टाइम-टेबल फ़ोटो (ज़ूम करके नीचे मैन्युअल या AI पेस्ट से भरें):</div><img src='" + imgUrl + "' alt='Timetable Photo' />";
      }
      if ($("ttUploadStatus")) $("ttUploadStatus").textContent = "✅ फ़ोटो लोड हो गई! देखकर नीचे Option 2 से भरें या AI प्रॉम्प्ट से 10 सेकंड में बदलें।";
      ev.target.value = "";
    });
    on("btnCopyTtAiPrompt", "click", function () {
      var aiPrompt = "इस परीक्षा टाइम-टेबल की फ़ोटो को पढ़कर बिल्कुल इस CSV फॉर्मेट में लिख दो (पहली लाइन यही रहे, कोई अतिरिक्त व्याख्या मत लिखना):\nदिनांक,पारी,समय,कक्षा 6,कक्षा 7,कक्षा 8,कक्षा 9,कक्षा 10,कक्षा 11,कक्षा 12\nनियम: दिनांक DD.MM.YYYY में हो, पारी केवल 'प्रथम पारी' या 'द्वितीय पारी' लिखो, और जिस कक्षा का पेपर न हो उसे खाली छोड़ दो।";
      copyTextToClipboard(aiPrompt, "📋 AI प्रॉम्प्ट कॉपी हो गया! अब फ़ोटो के साथ Gemini/ChatGPT में पेस्ट करें।");
    });
    on("btnApplyTtAiPaste", "click", function () {
      var raw = ($("ttAiPasteBox") ? $("ttAiPasteBox").value : "").trim();
      if (!raw) { App.showToast("कृपया पहले बॉक्स में टाइम-टेबल टेक्स्ट पेस्ट करें।"); return; }
      var rows = App.Parsers.extractRowsFromAnyText(raw);
      if (rows.length < 2) { App.showToast("⚠️ मान्य CSV/तालिका पंक्तियाँ नहीं मिलीं।"); return; }
      var hdr = rows[0], dCol = -1, sCol = -1, tCol = -1, clsCols = [];
      for (var c = 0; c < hdr.length; c++) {
        var h = String(hdr[c] || "").trim();
        if (h.indexOf("दिनांक") !== -1 || /date/i.test(h)) dCol = c;
        if (h.indexOf("पारी") !== -1 || /shift/i.test(h)) sCol = c;
        if (h.indexOf("समय") !== -1 || /time/i.test(h)) tCol = c;
        var cm = h.match(/(?:कक्षा|class)\s*(12|11|10|9|8|7|6)\b/i);
        if (cm) clsCols.push({ col: c, cls: cm[1] });
      }
      var extracted = [], noiseRe = /^(—|-|--|अवकाश|अंतराल|nil|none)$/i;
      if (dCol !== -1 && clsCols.length > 0) {
        for (var i = 1; i < rows.length; i++) {
          var row = rows[i];
          var dVal = App.Parsers.normalizeDate(row[dCol]);
          var shVal = sCol !== -1 ? String(row[sCol] || "").trim() : "प्रथम पारी";
          var tmVal = tCol !== -1 ? String(row[tCol] || "").trim() : "";
          if (!dVal || /अवकाश|अंतराल/.test(shVal)) continue;
          clsCols.forEach(function (cc) {
            var sub = String(row[cc.col] || "").trim();
            if (!sub || noiseRe.test(sub)) return;
            extracted.push({ date: dVal, shift: shVal.indexOf("द्वितीय") !== -1 || shVal.indexOf("2") !== -1 ? "द्वितीय पारी" : "प्रथम पारी", time: tmVal, cls: cc.cls, subject: sub });
          });
        }
      }
      if (!extracted.length) { App.showToast("⚠️ पेस्ट किए टेक्स्ट से वैध तारीख़ व कक्षा नहीं निकली।"); return; }
      if (!confirm("📋 पेस्ट सारांश: " + extracted.length + " प्रविष्टियाँ मिली हैं। क्या टाइम-टेबल अपडेट करें?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("AI पेस्ट टाइम-टेबल से पूर्व");
      var mode = $("ttReplaceMode") ? $("ttReplaceMode").value : "REPLACE_SCOPE";
      var scope = $("ttFileScope") ? $("ttFileScope").value : "ALL";
      if (mode === "REPLACE_SCOPE") {
        if (scope === "6-8") App.state.timetable = App.state.timetable.filter(function (x) { return ["6", "7", "8"].indexOf(String(x.cls)) === -1; });
        else if (scope === "9-12") App.state.timetable = App.state.timetable.filter(function (x) { return ["9", "10", "11", "12"].indexOf(String(x.cls)) === -1; });
        else App.state.timetable = [];
      }
      extracted.forEach(function (it) { App.state.timetable.push(it); });
      App.sortTimetableData(); App.saveState(false); App.renderAll();
      $("ttAiPasteBox").value = "";
      App.showToast("✅ " + extracted.length + " टाइम-टेबल प्रविष्टियाँ 100% सटीक जुड़ गईं!");
    });
    on("btnTtModeManual", "click", function () { App.state.ui.ttMode = "MANUAL"; renderTimetableTab(); });
    on("ttFileInput", "change", App.Parsers.handleTimetableFile);
    on("mTtClass", "change", function () {
      var cn = parseInt(this.value, 10), sh = $("mTtShift").value;
      $("mTtTime").value = cn <= 8
        ? (sh === "प्रथम पारी" ? "प्रातः 10:00 से 12:30" : "दोप. 01:15 से 03:45")
        : (sh === "प्रथम पारी" ? "प्रातः 09:30 से 12:45" : "अपराह्न 01:15 से 04:30");
    });
    on("mTtShift", "change", function () { $("mTtClass").dispatchEvent(new Event("change")); });
    on("mTtVocPreset", "change", function () { if (this.value) $("mTtSubject").value = this.value; });
    on("btnAddManualTt", "click", function () {
      var d = $("mTtDate").value, sh = $("mTtShift").value, cl = $("mTtClass").value, tm = $("mTtTime").value.trim(), sub = $("mTtSubject").value.trim();
      if (!d || !sub) { App.showToast("कृपया दिनांक और विषय भरें।"); return; }
      App.state.timetable.push({ date: d, shift: sh, time: tm, cls: cl, subject: sub });
      $("mTtSubject").value = ""; App.sortTimetableData(); App.saveState(false); App.renderAll(); App.showToast("टाइम-टेबल प्रविष्टि जोड़ी गई!");
    });
    on("btnAddBlankTt", "click", function () {
      var last = App.state.timetable[App.state.timetable.length - 1], defCls = App.state.ui.ttGroup === "9-12" ? "9" : "6";
      App.state.timetable.push({ date: last ? last.date : "2026-11-25", shift: "प्रथम पारी", time: defCls === "6" ? "प्रातः 10:00 से 12:30" : "प्रातः 09:30 से 12:45", cls: defCls, subject: "" });
      App.saveState(false); App.renderAll();
    });
    on("btnSortTt", "click", function () { App.sortTimetableData(); App.saveState(false); App.renderAll(); App.showToast("टाइम-टेबल क्रमबद्ध हो गया!"); });
    on("btnClearTtScope", "click", function () {
      if (!confirm("क्या आप वर्तमान वर्ग का टाइम-टेबल साफ़ करना चाहते हैं?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("टाइम-टेबल साफ़ करने से पूर्व");
      var grp = App.state.ui.ttGroup;
      if (grp === "6-8") App.state.timetable = App.state.timetable.filter(function (x) { return ["6", "7", "8"].indexOf(String(x.cls)) === -1; });
      else if (grp === "9-12") App.state.timetable = App.state.timetable.filter(function (x) { return ["9", "10", "11", "12"].indexOf(String(x.cls)) === -1; });
      else App.state.timetable = [];
      App.saveState(false); App.renderAll();
    });
    on("ttTableBody", "change", function (e) {
      var idx = e.target.getAttribute("data-tidx"), key = e.target.getAttribute("data-tkey");
      if (idx !== null && key && App.state.timetable[Number(idx)]) {
        App.state.timetable[Number(idx)][key] = e.target.value; App.saveState(false); App.renderAll();
      }
    });
    on("ttTableBody", "click", function (e) {
      var dIdx = e.target.getAttribute("data-tdel");
      if (dIdx !== null) { App.state.timetable.splice(Number(dIdx), 1); App.saveState(false); App.renderAll(); }
    });

    // Tab 5: Simple Quick Setup, Shift Switch, Auto/Manual Skip, Order, Hall Split & Live Preview
    on("rmPresetMode", "change", function () {
      App.applyRoomPresetMode(this.value);
      if (this.value === "CUSTOM" && $("rmAdvancedDetails")) $("rmAdvancedDetails").open = true;
      App.saveState(false);
      renderRoomsTab();
    });

    on("rmCheckDate", "change", function () {
      App.state.ui.prDate = this.value;
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmShift1", "click", function () {
      App.state.ui.rmCheckShift = "प्रथम पारी";
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmShift2", "click", function () {
      App.state.ui.rmCheckShift = "द्वितीय पारी";
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmSkipAuto", "click", function () {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      App.setSlotSkipMode(dVal, shVal, "AUTO");
      App.saveState(false);
      renderRoomsTab();
      App.showToast("🤖 ऑटो मोड सक्रिय — सॉफ्टवेयर खुद ज़रूरी कमरे चुनेगा!");
    });
    on("btnRmSkipManual", "click", function () {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      App.setSlotSkipMode(dVal, shVal, "MANUAL");
      App.saveState(false);
      renderRoomsTab();
      App.showToast("✋ मैन्युअल मोड सक्रिय — अब नीचे टिक करके कमरे बंद/चालू करें।");
    });
    on("btnRmResetAuto", "click", function () {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      App.resetSlotConfigToAuto(dVal, shVal);
      App.saveState(false);
      renderRoomsTab();
      App.showToast("↩️ " + shVal + " वापस ऑटो मोड पर आ गई!");
    });
    on("btnRmMasterReset", "click", function () {
      if (!confirm("🧹 Master Reset करें?\n\nसभी तारीख़ों व पारियों के पुराने मैन्युअल ओवरराइड (जैसे 25-11-26 का Checkerboard/Manual Lock व Room Skip) साफ़ होकर AUTO मोड लागू हो जाएगा।\n\n(स्कूल प्रोफ़ाइल, छात्र, टाइम-टेबल, कक्ष व स्टाफ़ 100% सुरक्षित रहेंगे।)")) return;
      if (App.masterResetSeatingOverrides) App.masterResetSeatingOverrides(true);
      App.saveState(false);
      App.renderAll();
      App.showToast("🧹 Master Reset पूर्ण — सभी पारियाँ AUTO क्रम में आ गईं!");
    });
    on("btnRmCopyGroup", "click", function () {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      var cnt = App.copySlotConfigToGroup(dVal, shVal);
      if (cnt > 0) {
        App.saveState(false);
        App.showToast("📋 यही सेटिंग इस समूह की " + cnt + " अन्य तारीख़ों पर भी लागू हो गई!");
      } else {
        App.showToast("इस तारीख़ के समान कोई दूसरी तारीख़ टाइम-टेबल में नहीं है।");
      }
    });

    on("rmSeatMapDetails", "toggle", function () {
      if (window.innerWidth && window.innerWidth <= 768) App.state.ui.rmRoomMapOpenMob = Boolean(this.open);
      else App.state.ui.rmRoomMapOpen = Boolean(this.open);
      App.saveState(false);
    });
    on("rmAnnualSameTime", "change", function () {
      App.state.ui.annualSameTimeGroup = Boolean(this.checked);
      App.saveState(false); renderRoomsTab();
    });
    on("dashRollSearch", "input", renderDashRollFinder);
    on("dashRollDate", "change", renderDashRollFinder);
    on("btnRmPatternVisual", "click", function () { openPatternVisualModal("rmDefaultPattern"); });
    on("btnPrPatternVisual", "click", function () { openPatternVisualModal("prPattern"); });
    on("btnClosePatternVisual", "click", function () { if ($("patternVisualModal")) $("patternVisualModal").style.display = "none"; });
    on("patternVisualModal", "click", function (e) { if (e.target === this) this.style.display = "none"; });
    on("btnPrCopyWa", "click", copyWhatsappSeatingSummary);
    on("btnDutyCopyWa", "click", copyWhatsappDutySummary);

    function markCustomPresetAndRefresh() {
      App.state.ui.rmPresetMode = "CUSTOM";
      if ($("rmPresetMode")) $("rmPresetMode").value = "CUSTOM";
      if ($("rmPresetExplain")) $("rmPresetExplain").textContent = PRESET_EXPLAINS.CUSTOM;
      App.saveState(false);
      renderRoomsTab();
    }

    on("rmDefaultPattern", "change", function () { App.state.ui.defaultPattern = this.value; App.state.ui.prPattern = this.value; markCustomPresetAndRefresh(); });
    on("rmFlipRooms", "change", function () { App.state.ui.flipRooms = this.value; markCustomPresetAndRefresh(); });
    on("rmAntiAdjacent", "change", function () { App.state.ui.antiAdjacent = this.value; markCustomPresetAndRefresh(); });
    on("rmDistMode", "change", function () { App.state.ui.rmDistMode = this.value; markCustomPresetAndRefresh(); });
    on("rmVocMode", "change", function () { App.state.ui.rmVocMode = this.value; App.saveState(false); renderRoomsTab(); });
    on("rmAvoidOrphan", "change", function () { App.state.ui.rmAvoidOrphan = this.value; markCustomPresetAndRefresh(); });

    on("btnAllRoomsAuto", "click", function () {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      App.state.rooms.forEach(function (r) {
        r.mode = "AUTO";
        if (dVal) App.setRoomSlotConfig(dVal, shVal, r.name, { mode: "AUTO" });
      });
      App.saveState(false); App.renderAll(); App.showToast("सभी कक्ष AUTO मोड में सेट हो गए!");
    });
    on("btnAutoGridAll", "click", function () {
      App.state.rooms.forEach(function (r) {
        var g = App.suggestAutoGrid(r.maxSeats || (r.rows * r.cols));
        r.rows = g.rows; r.cols = g.cols;
      });
      App.saveState(false); App.renderAll(); App.showToast("सभी कक्षों के लिए Auto-Grid संतुलित हो गई!");
    });
    on("btnOneClickGenerate", "click", function () {
      if ($("rmCheckDate") && $("rmCheckDate").value) App.state.ui.prDate = $("rmCheckDate").value;
      App.state.ui.prPattern = App.state.ui.defaultPattern || "VERTICAL_CONT";
      App.saveState(false); App.switchTab("print"); App.showToast("⚡ पूरा सीटिंग प्लान तैयार है — प्रिंट चुनें!");
    });

    on("roomCalcSummary", "click", function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute("data-auto-open-rooms")) {
        var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
        var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
        App.resetSlotConfigToAuto(dVal, shVal);
        App.saveState(false);
        renderRoomsTab();
        App.showToast("🔓 ऑटो मोड से ज़रूरी कमरे खोल दिए गए!");
      }
    });

    function handleRoomTableChange(e) {
      var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";

      var skipIdx = e.target.getAttribute("data-rskip");
      if (skipIdx !== null) {
        var rmObj = App.state.rooms[Number(skipIdx)];
        if (rmObj && dVal) {
          App.toggleRoomSkipForDate(dVal, rmObj.name, e.target.checked, shVal);
          App.saveState(false); renderRoomsTab();
        }
        return;
      }

      var sModeIdx = e.target.getAttribute("data-rslotmode");
      if (sModeIdx !== null) {
        var rmM = App.state.rooms[Number(sModeIdx)];
        if (rmM && dVal) {
          App.setRoomSlotConfig(dVal, shVal, rmM.name, { mode: e.target.value });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }

      var sCntIdx = e.target.getAttribute("data-rslotcnt"), sClsKey = e.target.getAttribute("data-cls");
      if (sCntIdx !== null && sClsKey) {
        var rmCnt = App.state.rooms[Number(sCntIdx)];
        if (rmCnt && dVal) {
          var cfgC = App.getRoomSlotConfig(dVal, shVal, rmCnt);
          var pcMap = Object.assign({}, cfgC.pairCounts || {});
          var numV = Math.max(0, parseInt(e.target.value, 10) || 0);
          if (numV > 0) pcMap[sClsKey] = numV; else delete pcMap[sClsKey];
          App.setRoomSlotConfig(dVal, shVal, rmCnt.name, { mode: "MANUAL_COUNT", pairCounts: pcMap });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }
      var sPairIdx = e.target.getAttribute("data-rslotpair");
      if (sPairIdx !== null) {
        var rmP = App.state.rooms[Number(sPairIdx)];
        if (rmP && dVal) {
          App.setRoomSlotConfig(dVal, shVal, rmP.name, { mode: "MANUAL_PAIR", pair: e.target.value });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }

      var sColIdx = e.target.getAttribute("data-rslotcol"), ci = e.target.getAttribute("data-ci");
      if (sColIdx !== null && ci !== null) {
        var rmC = App.state.rooms[Number(sColIdx)];
        if (rmC && dVal) {
          var cfg = App.getRoomSlotConfig(dVal, shVal, rmC);
          var colsCount = Math.max(1, parseInt(rmC.cols, 10) || 5);
          var arr = Array.isArray(cfg.colClasses) ? cfg.colClasses.slice() : [];
          while (arr.length < colsCount) arr.push("EMPTY");
          arr[Number(ci)] = e.target.value;
          App.setRoomSlotConfig(dVal, shVal, rmC.name, { mode: "MANUAL_COLS", colClasses: arr });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }

      var rIdx = e.target.getAttribute("data-ridx"), rKey = e.target.getAttribute("data-rkey");
      if (rIdx !== null && rKey) {
        var rm = App.state.rooms[Number(rIdx)];
        if (rKey === "maxSeats") {
          rm.maxSeats = Math.max(1, Math.min(150, parseInt(e.target.value, 10) || 1));
          var autoG = App.suggestAutoGrid(rm.maxSeats);
          rm.rows = autoG.rows; rm.cols = autoG.cols;
        } else if (rKey === "rows" || rKey === "cols") {
          rm[rKey] = Math.max(1, parseInt(e.target.value, 10) || 1);
          rm.maxSeats = rm.rows * rm.cols;
        } else { rm[rKey] = e.target.value; }
        App.saveState(false); App.renderAll(); return;
      }
    }
    on("roomCapTableBody", "change", handleRoomTableChange);
    on("roomAllocTableBody", "change", handleRoomTableChange);

    function handleRoomTableClick(e) {
      var addBtnIdx = e.target.getAttribute("data-radd-btn");
      if (addBtnIdx !== null) {
        var dValA = ($("rmCheckDate") && $("rmCheckDate").value) || "";
        var shValA = App.state.ui.rmCheckShift || "प्रथम पारी";
        var rmA = App.state.rooms[Number(addBtnIdx)];
        if (rmA && dValA) {
          var rowEl = e.target.closest ? e.target.closest(".man-add-row") : e.target.parentNode;
          var clsSel = rowEl ? rowEl.querySelector("[data-radd-cls]") : null;
          var numInp = rowEl ? rowEl.querySelector("[data-radd-num]") : null;
          var selCls = clsSel ? clsSel.value : "";
          var selNum = numInp ? (parseInt(numInp.value, 10) || 0) : 0;
          if (!selCls) { App.showToast("⚠️ कृपया पहले ड्रॉपडाउन से कक्षा चुनें।"); return; }
          if (selNum <= 0) { App.showToast("⚠️ कृपया उस कक्षा के छात्रों की संख्या (1 या अधिक) लिखें।"); if (numInp) numInp.focus(); return; }
          var cfgA = App.getRoomSlotConfig(dValA, shValA, rmA);
          var pcA = Object.assign({}, cfgA.pairCounts || {});
          pcA[selCls] = selNum;
          App.setRoomSlotConfig(dValA, shValA, rmA.name, { mode: "MANUAL_COUNT", pairCounts: pcA });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }
      var delClsIdx = e.target.getAttribute("data-rslotcnt-del");
      if (delClsIdx !== null) {
        var dValD = ($("rmCheckDate") && $("rmCheckDate").value) || "";
        var shValD = App.state.ui.rmCheckShift || "प्रथम पारी";
        var rmD = App.state.rooms[Number(delClsIdx)];
        var clsToDel = e.target.getAttribute("data-cls");
        if (rmD && dValD && clsToDel) {
          var cfgD = App.getRoomSlotConfig(dValD, shValD, rmD);
          var pcD = Object.assign({}, cfgD.pairCounts || {});
          delete pcD[clsToDel];
          App.setRoomSlotConfig(dValD, shValD, rmD.name, { mode: "MANUAL_COUNT", pairCounts: pcD });
          App.saveState(false); renderRoomsTab();
        }
        return;
      }
      var mvIdx = e.target.getAttribute("data-rmove");
      if (mvIdx !== null) {
        var i = Number(mvIdx), dir = parseInt(e.target.getAttribute("data-rdir"), 10) || 0;
        var ni = i + dir;
        if (ni >= 0 && ni < App.state.rooms.length) {
          var tmp = App.state.rooms[i];
          App.state.rooms[i] = App.state.rooms[ni];
          App.state.rooms[ni] = tmp;
          App.saveState(false); renderRoomsTab();
        }
        return;
      }

      var flIdx = e.target.getAttribute("data-rflex");
      if (flIdx !== null) {
        var rmFl = App.state.rooms[Number(flIdx)];
        if (rmFl) {
          var hallDef = (parseInt(rmFl.maxSeats, 10) || 0) >= 50 || /hall/i.test(rmFl.wing || "");
          var curLocked = (rmFl.flexLock != null) ? Boolean(rmFl.flexLock) : !hallDef;
          rmFl.flexLock = !curLocked;
          if (!rmFl.flexLock && (rmFl.flexMaxAdd == null || rmFl.flexMaxAdd <= 0)) {
            rmFl.flexMaxAdd = hallDef ? 5 : 2;
          }
          App.saveState(false);
          renderRoomsTab();
          App.showToast(rmFl.name + (rmFl.flexLock ? " 🔒 लॉक (फिक्स क्षमता)" : " 🔓 अनलॉक (Auto-Flex सक्रिय)"));
        }
        return;
      }
      var spIdx = e.target.getAttribute("data-rsplit");
      if (spIdx !== null) {
        var idx = Number(spIdx);
        var rmSp = App.state.rooms[idx];
        if (rmSp) {
          var cap = parseInt(rmSp.maxSeats, 10) || (rmSp.rows * rmSp.cols) || 60;
          var capA = Math.ceil(cap / 2), capB = Math.floor(cap / 2);
          if (!confirm("✂️ '" + rmSp.name + "' (" + cap + " सीट) को दो अलग भागों — भाग A (" + capA + ") और भाग B (" + capB + ") में बाँटें?\n(जरूरत पर ऊपर '↩️ Undo' से वापस जोड़ सकते हैं)")) return;
          if (App.pushUndoSnapshot) App.pushUndoSnapshot(rmSp.name + " को A/B बाँटने से पूर्व");
          var gA = App.suggestAutoGrid(capA), gB = App.suggestAutoGrid(capB);
          var baseNm = String(rmSp.name || "Hall").replace(/\s*\(भाग\s*[AB]\)\s*$/i, "").trim();
          var partA = Object.assign(App.deepClone(rmSp), { name: baseNm + " (भाग A)", maxSeats: capA, rows: gA.rows, cols: gA.cols, invigCount: "1" });
          var partB = Object.assign(App.deepClone(rmSp), { name: baseNm + " (भाग B)", maxSeats: capB, rows: gB.rows, cols: gB.cols, invigCount: "1" });
          App.state.rooms.splice(idx, 1, partA, partB);
          App.saveState(false); App.renderAll();
          App.showToast("✂️ हॉल 2 भागों (" + capA + " + " + capB + " सीट) में बँट गया!");
        }
        return;
      }

      var stepIdx = e.target.getAttribute("data-rstep-idx");
      if (stepIdx !== null) {
        var delta = parseInt(e.target.getAttribute("data-rstep-delta"), 10) || 0;
        var rm = App.state.rooms[Number(stepIdx)];
        if (rm) {
          var curCap = parseInt(rm.maxSeats, 10) || (rm.rows * rm.cols) || 35;
          rm.maxSeats = Math.max(1, Math.min(150, curCap + delta));
          var ag = App.suggestAutoGrid(rm.maxSeats);
          rm.rows = ag.rows; rm.cols = ag.cols;
          App.saveState(false); renderRoomsTab();
        }
        return;
      }
      var dIdx = e.target.getAttribute("data-rdel");
      if (dIdx !== null) {
        if (App.pushUndoSnapshot) App.pushUndoSnapshot("कक्ष हटाने से पूर्व");
        App.state.rooms.splice(Number(dIdx), 1); App.saveState(false); App.renderAll();
      }
    }
    on("roomCapTableBody", "click", handleRoomTableClick);
    on("roomAllocTableBody", "click", handleRoomTableClick);

    // Live Room Preview & Smart Priority Problem-Solver Delegated Handlers
    document.addEventListener("click", function (e) {
      var openSolBtn = e.target.closest ? e.target.closest("[data-open-solver]") : null;
      if (openSolBtn) {
        var sc0 = openSolBtn.getAttribute("data-open-solver") || "rm";
        smartSolverSelected[sc0] = 0;
        var st0 = smartSolverStore[sc0];
        if (st0) renderSmartSolverBox(sc0, st0.boxId, st0.dateVal, st0.shiftName, st0.pat, st0.analysis.current);
        var boxEl = $(sc0 === "pr" ? "prSmartSolverBox" : "rmSmartSolverBox");
        if (boxEl && boxEl.scrollIntoView) boxEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      var applySolBtn = e.target.closest ? e.target.closest("[data-solver-apply]") : null;
      if (applySolBtn) {
        var scA = applySolBtn.getAttribute("data-solver-apply");
        var idxA = Number(applySolBtn.getAttribute("data-solver-idx"));
        var stA = smartSolverStore[scA];
        if (stA && stA.analysis && stA.analysis.options && stA.analysis.options[idxA]) {
          var chosenOpt = stA.analysis.options[idxA];
          if (App.applySmartSolution(stA.dateVal, stA.shiftName, chosenOpt)) {
            smartSolverShowMap[scA] = false;
            App.saveState(false);
            App.renderAll();
            App.showToast("✅ समाधान लागू हुआ: " + chosenOpt.title + " (वापस लाने हेतु ↩️ Undo दबाएँ)");
          }
        }
        return;
      }
      var selSolBtn = e.target.closest ? e.target.closest("[data-solver-select]") : null;
      if (selSolBtn) {
        var scS = selSolBtn.getAttribute("data-solver-select");
        var idxS = Number(selSolBtn.getAttribute("data-solver-idx"));
        smartSolverSelected[scS] = idxS;
        var stS = smartSolverStore[scS];
        if (stS) renderSmartSolverBox(scS, stS.boxId, stS.dateVal, stS.shiftName, stS.pat, stS.analysis.current);
        return;
      }
      var closeDrBtn = e.target.closest ? e.target.closest("[data-solver-close-drawer]") : null;
      if (closeDrBtn) {
        var scC = closeDrBtn.getAttribute("data-solver-close-drawer");
        smartSolverSelected[scC] = -1;
        smartSolverShowMap[scC] = false;
        var stC = smartSolverStore[scC];
        if (stC) renderSmartSolverBox(scC, stC.boxId, stC.dateVal, stC.shiftName, stC.pat, stC.analysis.current);
        return;
      }
      var mapTogBtn = e.target.closest ? e.target.closest("[data-solver-toggle-map]") : null;
      if (mapTogBtn) {
        var scM = mapTogBtn.getAttribute("data-solver-toggle-map");
        smartSolverShowMap[scM] = !smartSolverShowMap[scM];
        var stM = smartSolverStore[scM];
        if (stM) renderSmartSolverBox(scM, stM.boxId, stM.dateVal, stM.shiftName, stM.pat, stM.analysis.current);
        return;
      }
      var stuSel = e.target.closest ? e.target.closest("[data-stu-sol-sel]") : null;
      if (stuSel) {
        smartSolverSelected.stu = Number(stuSel.getAttribute("data-stu-sol-sel"));
        renderStudentsTab();
        return;
      }
      var stuApp = e.target.closest ? e.target.closest("[data-stu-sol-apply]") : null;
      if (stuApp) {
        var sIdx = Number(stuApp.getAttribute("data-stu-sol-apply"));
        var sOpt = smartSolverStore.stu && smartSolverStore.stu.options && smartSolverStore.stu.options[sIdx];
        if (sOpt) {
          if (sOpt.action === "SYNC_BGT") {
            if (App.pushUndoSnapshot) App.pushUndoSnapshot("BGT से Roll Sync से पूर्व");
            $("btnSyncRollFromBgt") && $("btnSyncRollFromBgt").click();
          } else if (sOpt.action === "AUTO_ROLL") {
            if (App.pushUndoSnapshot) App.pushUndoSnapshot("Auto Roll Series से पूर्व");
            $("btnAutoRollAll") && $("btnAutoRollAll").click();
          } else if (sOpt.action === "FOCUS_ROLL_UPLOAD") {
            var upEl = $("sdStudentFile");
            if (upEl) { upEl.scrollIntoView && upEl.scrollIntoView({ behavior: "smooth", block: "center" }); upEl.focus(); }
            App.showToast("Step 2 में अपनी कक्षा-वार Excel/CSV रोल फ़ाइल चुनें।");
          }
        }
        return;
      }
      var dutySel = e.target.closest ? e.target.closest("[data-duty-sol-sel]") : null;
      if (dutySel) {
        smartSolverSelected.duty = Number(dutySel.getAttribute("data-duty-sol-sel"));
        renderDutyTab();
        return;
      }
      var dutyApp = e.target.closest ? e.target.closest("[data-duty-sol-apply]") : null;
      if (dutyApp) {
        var dIdx = Number(dutyApp.getAttribute("data-duty-sol-apply"));
        var dOpt = smartSolverStore.duty && smartSolverStore.duty.options && smartSolverStore.duty.options[dIdx];
        if (dOpt) {
          if (App.pushUndoSnapshot) App.pushUndoSnapshot("वीक्षण ड्यूटी समाधान से पूर्व");
          if (dOpt.action === "SET_DUTY_ONE") {
            App.state.ui.dutyInvigMode = "ONE";
            App.saveState(false); renderDutyTab(); App.showToast("✅ सभी कक्षों में 1-1 वीक्षक सेट हो गया!");
          } else if (dOpt.action === "SET_DUTY_AUTO") {
            App.state.ui.dutyInvigMode = "AUTO";
            App.saveState(false); renderDutyTab(); App.showToast("✅ Auto वीक्षक मोड लागू हो गया!");
          } else if (dOpt.action === "SET_BEST_FIT") {
            App.state.ui.rmDistMode = "BEST_FIT";
            App.saveState(false); App.renderAll(); App.showToast("✅ Best-Fit (कम कमरे) लागू होकर ड्यूटी अपडेट हुई!");
          } else if (dOpt.action === "FOCUS_STAFF") {
            var stTbl = $("staffTableBody");
            if (stTbl && stTbl.scrollIntoView) stTbl.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
        return;
      }
            var clrSolBtn = e.target.closest ? e.target.closest("[data-solver-clear]") : null;
      if (clrSolBtn) {
        var scR = clrSolBtn.getAttribute("data-solver-clear");
        var stR = smartSolverStore[scR];
        if (stR) {
          if (App.pushUndoSnapshot) App.pushUndoSnapshot("स्मार्ट सेटिंग हटाने से पूर्व");
          App.setSlotAdvConfig(stR.dateVal, stR.shiftName, null);
          App.saveState(false);
          App.renderAll();
          App.showToast("↩️ इस पारी की स्मार्ट सेटिंग हटाकर सामान्य पर ला दी गई।");
        }
        return;
      }
      var fBtn = e.target.closest ? e.target.closest("[data-map-filter]") : null;
      if (fBtn) {
        seatMapFilter = fBtn.getAttribute("data-map-filter") || "ALL";
        var hId = fBtn.getAttribute("data-map-host");
        if (hId && seatMapStore[hId]) renderLiveSeatMap(hId, seatMapStore[hId]);
        return;
      }
      var zBtn = e.target.closest ? e.target.closest("[data-zoom-host]") : null;
      if (zBtn) {
        openRoomZoomModal(zBtn.getAttribute("data-zoom-host"), Number(zBtn.getAttribute("data-zoom-ri")));
        return;
      }
      var sCell = e.target.closest ? e.target.closest(".seat-cell[data-seat-host]") : null;
      if (sCell) {
        var sh = sCell.getAttribute("data-seat-host");
        var infoHtml = buildSeatInfoHtml(seatMapStore[sh], Number(sCell.getAttribute("data-seat-ri")), Number(sCell.getAttribute("data-seat-r")), Number(sCell.getAttribute("data-seat-c")));
        if ($("seatTapText") && $("seatTapInspector") && infoHtml) {
          $("seatTapText").innerHTML = infoHtml;
          $("seatTapInspector").style.display = "flex";
        }
      }
    });

    document.addEventListener("mouseover", function (e) {
      var sCell = e.target.closest ? e.target.closest(".seat-cell[data-seat-host]") : null;
      var tip = $("seatHoverTooltip");
      if (!tip) return;
      if (!sCell) { tip.style.display = "none"; return; }
      var sh = sCell.getAttribute("data-seat-host");
      var html = buildSeatInfoHtml(seatMapStore[sh], Number(sCell.getAttribute("data-seat-ri")), Number(sCell.getAttribute("data-seat-r")), Number(sCell.getAttribute("data-seat-c")));
      if (html) { tip.innerHTML = html; tip.style.display = "block"; }
    });

    document.addEventListener("mousemove", function (e) {
      var tip = $("seatHoverTooltip");
      if (!tip || tip.style.display === "none") return;
      var left = Math.min(window.innerWidth - 285, e.clientX + 14);
      var top = Math.min(window.innerHeight - 130, e.clientY + 14);
      tip.style.left = Math.max(8, left) + "px";
      tip.style.top = Math.max(8, top) + "px";
    });

    on("btnCloseSeatTap", "click", function () { if ($("seatTapInspector")) $("seatTapInspector").style.display = "none"; });
    on("btnCloseSeatZoom", "click", function () { if ($("seatZoomModal")) $("seatZoomModal").style.display = "none"; zoomSwapState = null; });

    // Delegated handlers for v6.0 X-Ray jump, Visual Pattern pick & Safe Zoom Swap
    document.addEventListener("click", function (e) {
      var xRow = e.target.closest ? e.target.closest("[data-xray-date]") : null;
      if (xRow) {
        App.state.ui.prDate = xRow.getAttribute("data-xray-date");
        App.state.ui.rmCheckShift = xRow.getAttribute("data-xray-shift");
        App.saveState(false);
        App.switchTab("rooms");
        return;
      }
      var pCard = e.target.closest ? e.target.closest("[data-pick-pat]") : null;
      if (pCard) {
        var pv = pCard.getAttribute("data-pick-pat");
        App.state.ui.defaultPattern = pv;
        App.state.ui.prPattern = pv;
        if ($("rmDefaultPattern")) $("rmDefaultPattern").value = pv;
        if ($("prPattern")) $("prPattern").value = pv;
        if ($("patternVisualModal")) $("patternVisualModal").style.display = "none";
        App.saveState(false);
        App.renderAll();
        App.showToast("✅ सीटिंग पैटर्न अपडेट हो गया!");
        return;
      }
      if (zoomSwapState) {
        if (e.target && e.target.id === "btnZoomSaveSwap") {
          var zsS = zoomSwapState;
          if (App.pushUndoSnapshot) App.pushUndoSnapshot(zsS.rd.room.name + " लाइन/सीट बदलाव से पूर्व");
          App.setRoomSwapData(zsS.alloc.date, zsS.alloc.shiftName, zsS.rd.room.name, { sig: zsS.rd.matrixSig, ops: zsS.ops.slice() });
          App.saveState(false);
          if ($("seatZoomModal")) $("seatZoomModal").style.display = "none";
          zoomSwapState = null;
          App.renderAll();
          App.showToast("✅ कक्ष के अंदर का नया क्रम सुरक्षित लॉक हो गया!");
          return;
        }
        if (e.target && e.target.id === "btnZoomResetSwap") {
          var zsR = zoomSwapState;
          App.setRoomSwapData(zsR.alloc.date, zsR.alloc.shiftName, zsR.rd.room.name, null);
          App.saveState(false);
          if ($("seatZoomModal")) $("seatZoomModal").style.display = "none";
          zoomSwapState = null;
          App.renderAll();
          App.showToast("↩️ यह कक्ष वापस ऑटो क्रम पर आ गया!");
          return;
        }
        var zCol = e.target.closest ? e.target.closest("th[data-zcol]") : null;
        if (zCol) {
          var ci = Number(zCol.getAttribute("data-zcol"));
          if (zoomSwapState.selType === "COL" && zoomSwapState.selC !== ci) {
            var c1 = zoomSwapState.selC, c2 = ci;
            var resC = App.applyRoomSwapsToMatrix(zoomSwapState.matrix, zoomSwapState.colLabels, zoomSwapState.rd.rows, zoomSwapState.rd.cols, { ops: [{ type: "COL", c1: c1, c2: c2 }] });
            zoomSwapState.matrix = resC.matrix; zoomSwapState.colLabels = resC.colLabels;
            zoomSwapState.ops.push({ type: "COL", c1: c1, c2: c2 });
            zoomSwapState.selType = null; zoomSwapState.selC = -1;
          } else {
            zoomSwapState.selType = "COL"; zoomSwapState.selC = ci; zoomSwapState.selR = -1;
          }
          renderZoomModalBody();
          return;
        }
        var zCell = e.target.closest ? e.target.closest("td[data-zr]") : null;
        if (zCell) {
          var rr = Number(zCell.getAttribute("data-zr")), cc = Number(zCell.getAttribute("data-zc"));
          if (zoomSwapState.selType === "SEAT" && (zoomSwapState.selR !== rr || zoomSwapState.selC !== cc)) {
            var opS = { type: "SEAT", r1: zoomSwapState.selR, c1: zoomSwapState.selC, r2: rr, c2: cc };
            var resS = App.applyRoomSwapsToMatrix(zoomSwapState.matrix, zoomSwapState.colLabels, zoomSwapState.rd.rows, zoomSwapState.rd.cols, { ops: [opS] });
            zoomSwapState.matrix = resS.matrix; zoomSwapState.colLabels = resS.colLabels;
            zoomSwapState.ops.push(opS);
            zoomSwapState.selType = null; zoomSwapState.selR = -1; zoomSwapState.selC = -1;
          } else {
            zoomSwapState.selType = "SEAT"; zoomSwapState.selR = rr; zoomSwapState.selC = cc;
          }
          renderZoomModalBody();
          return;
        }
      }
    });

    // Desktop HTML5 Drag & Drop support inside Zoom Modal
    var dragPayload = null;
    document.addEventListener("dragstart", function (e) {
      if (!zoomSwapState) return;
      var zCol = e.target.closest ? e.target.closest("th[data-zcol]") : null;
      if (zCol) { dragPayload = { type: "COL", c: Number(zCol.getAttribute("data-zcol")) }; return; }
      var zCell = e.target.closest ? e.target.closest("td[data-zr]") : null;
      if (zCell) { dragPayload = { type: "SEAT", r: Number(zCell.getAttribute("data-zr")), c: Number(zCell.getAttribute("data-zc")) }; }
    });
    document.addEventListener("dragover", function (e) {
      if (!zoomSwapState || !dragPayload) return;
      if (e.target.closest && (e.target.closest("th[data-zcol]") || e.target.closest("td[data-zr]"))) e.preventDefault();
    });
    document.addEventListener("drop", function (e) {
      if (!zoomSwapState || !dragPayload) return;
      var zCol = e.target.closest ? e.target.closest("th[data-zcol]") : null;
      if (zCol && dragPayload.type === "COL") {
        e.preventDefault();
        var c2 = Number(zCol.getAttribute("data-zcol"));
        if (dragPayload.c !== c2) {
          var op1 = { type: "COL", c1: dragPayload.c, c2: c2 };
          var res1 = App.applyRoomSwapsToMatrix(zoomSwapState.matrix, zoomSwapState.colLabels, zoomSwapState.rd.rows, zoomSwapState.rd.cols, { ops: [op1] });
          zoomSwapState.matrix = res1.matrix; zoomSwapState.colLabels = res1.colLabels;
          zoomSwapState.ops.push(op1);
          renderZoomModalBody();
        }
        dragPayload = null; return;
      }
      var zCell = e.target.closest ? e.target.closest("td[data-zr]") : null;
      if (zCell && dragPayload.type === "SEAT") {
        e.preventDefault();
        var r2 = Number(zCell.getAttribute("data-zr")), c2s = Number(zCell.getAttribute("data-zc"));
        if (dragPayload.r !== r2 || dragPayload.c !== c2s) {
          var op2 = { type: "SEAT", r1: dragPayload.r, c1: dragPayload.c, r2: r2, c2: c2s };
          var res2 = App.applyRoomSwapsToMatrix(zoomSwapState.matrix, zoomSwapState.colLabels, zoomSwapState.rd.rows, zoomSwapState.rd.cols, { ops: [op2] });
          zoomSwapState.matrix = res2.matrix; zoomSwapState.colLabels = res2.colLabels;
          zoomSwapState.ops.push(op2);
          renderZoomModalBody();
        }
        dragPayload = null;
      }
    });
    on("seatZoomModal", "click", function (e) { if (e.target === this) this.style.display = "none"; });

    // Tab 6: Print Center, Live Room Preview Toggle, Out-Pass & Award List
    on("prDate", "change", function () { App.state.ui.prDateLabel = ""; });
    ["prDate", "prDateLabel", "prShift", "prPattern", "prFormat", "prRoomPageBreak", "prShowClassTag", "prLogoMode",
     "prOutPassMode", "prAttachOutPass",
     "awClassSec", "awLayout", "awExamType", "awMarksCols", "awShowFather", "prCompactGrid", "stPreset", "stShiftMode", "stColorOn", "stMarginTop", "stMarginLeft", "stCustomRows", "stCustomCols"].forEach(function (id) {
      on(id, "change", renderPrintOutput);
      if (id === "prDateLabel") on(id, "input", renderPrintOutput);
    });
    ["awSubject", "awMaxMarks", "awPassMarks"].forEach(function (id) {
      on(id, "input", renderPrintOutput);
    });

    on("btnPrToggleSeatMap", "click", function () {
      var panel = $("prSeatMapPanel");
      if (!panel) return;
      var opening = (panel.style.display === "none");
      panel.style.display = opening ? "block" : "none";
      if (opening) {
        var dVal = ($("prDate") && $("prDate").value) || App.state.ui.prDate || "";
        var shVal = ($("prShift") && $("prShift").value) || "प्रथम पारी";
        var effectiveSh = (shVal === "द्वितीय पारी") ? "द्वितीय पारी" : "प्रथम पारी";
        var pat = ($("prPattern") && $("prPattern").value) || App.state.ui.defaultPattern || "VERTICAL_CONT";
        renderLiveSeatMap("prLiveSeatMapContainer", App.allocateShiftSeating(dVal, effectiveSh, pat));
      }
    });
    on("btnPrCloseSeatMap", "click", function () {
      if ($("prSeatMapPanel")) $("prSeatMapPanel").style.display = "none";
    });

    on("btnDoPrint", "click", function () { safePrintDocument(false); });
    on("btnOpenPrintWindow", "click", function () { safePrintDocument(true); });
    on("btnDownloadPrintHtml", "click", function () {
      App.downloadFile(buildStandalonePrintDoc(false), "Exam_Seating_A4_Print.html", "text/html;charset=utf-8");
      App.showToast("प्रिंट-रेडी A4 HTML डाउनलोड हो गई!");
    });
    on("printOutputArea", "input", function (e) {
      var attK = e.target.getAttribute("data-att-k"), attF = e.target.getAttribute("data-att-f");
      if (!attK || !attF) return;
      if (!App.state.ui.attendancePresent) App.state.ui.attendancePresent = {};
      if (!App.state.ui.attendancePresent[attK]) App.state.ui.attendancePresent[attK] = { b: "", g: "", note: "" };
      App.state.ui.attendancePresent[attK][attF] = e.target.value;
      App.saveState(false);
      if (attF === "b" || attF === "g") {
        var fk = attK, ff = attF;
        renderPrintOutput();
        var el = $("printOutputArea").querySelector("[data-att-k='" + fk + "'][data-att-f='" + ff + "']");
        if (el) { el.focus(); el.setSelectionRange && el.setSelectionRange(el.value.length, el.value.length); }
      }
    });

    // Tab 7: Staff & Invigilation Duty
    on("staffFileInput", "change", App.Parsers.handleStaffUpload);
    on("dutyInvigMode", "change", function () { App.state.ui.dutyInvigMode = this.value; App.saveState(false); renderDutyTab(); });
    on("dutyAvoidSubject", "change", function () { App.state.ui.dutyAvoidSubject = Boolean(this.checked); App.saveState(false); renderDutyTab(); });
    on("dutyRotateSeed", "change", function () { App.state.ui.dutyRotateSeed = Math.max(0, parseInt(this.value, 10) || 0); App.saveState(false); renderDutyTab(); });
    on("btnDutyRotateNext", "click", function () {
      App.state.ui.dutyRotateSeed = (parseInt(App.state.ui.dutyRotateSeed, 10) || 0) + 1;
      App.saveState(false); renderDutyTab(); App.showToast("वीक्षण कक्ष रोटेट हो गए!");
    });
    on("btnSortStaffCadre", "click", function () {
      App.sortStaffByCadre();
      App.saveState(false); renderDutyTab();
      App.showToast("✅ स्टाफ़ सूची 1–9 आधिकारिक कैडर क्रम में व्यवस्थित हो गई!");
    });
    on("btnAddStaffRow", "click", function () {
      App.state.staff.push({ name: "नया कार्मिक", post: "अध्यापक लेवल-2", subject: "—", tier: "INVIGILATOR", exemptShift: "BOTH", onLeave: false });
      App.saveState(false); renderDutyTab();
    });
    on("btnClearStaff", "click", function () {
      if (!confirm("पूरी स्टाफ़ सूची साफ़ करें?")) return;
      if (App.pushUndoSnapshot) App.pushUndoSnapshot("स्टाफ़ सूची साफ़ करने से पूर्व");
      App.state.staff = []; App.saveState(false); renderDutyTab();
    });
    on("staffTableBody", "change", function (e) {
      var leaveIdx = e.target.getAttribute("data-sleave");
      if (leaveIdx !== null && App.state.staff[Number(leaveIdx)]) {
        App.state.staff[Number(leaveIdx)].onLeave = Boolean(e.target.checked);
        App.saveState(false); renderDutyTab(); return;
      }
      var idx = e.target.getAttribute("data-sidx"), key = e.target.getAttribute("data-skey");
      if (idx !== null && key && App.state.staff[Number(idx)]) {
        App.state.staff[Number(idx)][key] = e.target.value;
        App.saveState(false); renderDutyTab();
      }
    });
    on("staffTableBody", "click", function (e) {
      var mvIdx = e.target.getAttribute("data-smove");
      if (mvIdx !== null) {
        var i = Number(mvIdx), dir = parseInt(e.target.getAttribute("data-sdir"), 10) || 0;
        var ni = i + dir;
        if (ni >= 0 && ni < App.state.staff.length) {
          var tmp = App.state.staff[i];
          App.state.staff[i] = App.state.staff[ni];
          App.state.staff[ni] = tmp;
          App.saveState(false); renderDutyTab();
        }
        return;
      }
      var dIdx = e.target.getAttribute("data-sdel");
      if (dIdx !== null) { App.state.staff.splice(Number(dIdx), 1); App.saveState(false); renderDutyTab(); }
    });

    // v9.0 Clean SaaS Controls: Sidebar Collapse, Sub-Tabs, Compact Print, 1-Click Dual+Master, Master Reset & Language Toggle
    function toggleSidebarPanel() {
      document.body.classList.toggle("sidebar-collapsed");
    }
    on("btnTopFullscreen", "click", function () {
      try {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        } else {
          document.exitFullscreen && document.exitFullscreen();
        }
      } catch (err) {}
    });
    document.addEventListener("click", function (ev) {
      var grpBtn = ev.target.closest ? ev.target.closest("[data-sb-toggle]") : null;
      if (grpBtn) {
        var grp = grpBtn.closest(".sb-group");
        if (grp) {
          var isCol = grp.classList.toggle("collapsed");
          grpBtn.setAttribute("aria-expanded", isCol ? "false" : "true");
        }
      }
    });
    on("btnSbCollapse", "click", toggleSidebarPanel);
    on("btnToggleSidebarRail", "click", toggleSidebarPanel);

    on("btnDashOpenRoomCap", "click", function () {
      App.state.ui.rmSubTab = "CAPACITY";
      App.saveState(false);
      App.switchTab("rooms");
    });
    on("btnRmSubCapacity", "click", function () {
      App.state.ui.rmSubTab = "CAPACITY";
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmSubAllocation", "click", function () {
      App.state.ui.rmSubTab = "ALLOCATION";
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmSubGoAlloc", "click", function () {
      App.state.ui.rmSubTab = "ALLOCATION";
      App.saveState(false);
      renderRoomsTab();
    });
    on("btnRmAutoRefresh", "click", function () {
      renderRoomsTab();
      App.showToast("⚡ ऑटो सीटिंग प्लान रीफ़्रेश हो गया!");
    });
    function openCompactAllRoomsPrint() {
      if ($("rmCheckDate") && $("rmCheckDate").value) App.state.ui.prDate = $("rmCheckDate").value;
      App.state.ui.prShift = App.state.ui.rmCheckShift || "प्रथम पारी";
      App.state.ui.prFormat = "COMPACT_ALL_ROOMS";
      App.saveState(false);
      App.switchTab("print");
      App.showToast("🗺️ कॉम्पैक्ट ऑल-रूम्स सीटिंग शीट प्रिंट हेतु तैयार!");
    }
    on("btnRmCompactPrint", "click", openCompactAllRoomsPrint);
    on("btnRmCompactPrint2", "click", openCompactAllRoomsPrint);

    on("btnPrOneClickDualMaster", "click", function () {
      App.state.ui.prShift = "BOTH";
      App.state.ui.prFormat = "ALL_BUNDLE";
      if ($("prShift")) $("prShift").value = "BOTH";
      if ($("prFormat")) $("prFormat").value = "ALL_BUNDLE";
      App.saveState(false);
      renderPrintOutput();
      safePrintDocument(false);
    });

    on("btnSbMasterReset", "click", function () {
      var clearAll = confirm("🧹 Master Reset विकल्प:\n\n• OK दबाएँ: प्री-फ़िल्ड/डेमो स्कूल व छात्र डेटा और पुराने स्लॉट ओवरराइड पूरी तरह साफ़ करें (सभी सीटिंग नियम 100% सुरक्षित रहेंगे)।\n• Cancel दबाएँ: केवल पुराने मैन्युअल ओवरराइड (Checkerboard/Skip) साफ़ करें और वर्तमान स्कूल/छात्र डेटा सुरक्षित रखें।");
      if (clearAll) {
        if (App.masterResetPreFilledData) App.masterResetPreFilledData();
        App.saveState(false);
        App.renderAll();
        App.switchTab("instructions");
        App.showToast("🧹 Master Reset पूर्ण — प्री-फ़िल्ड डेटा साफ़, सभी नियम सुरक्षित!");
      } else {
        if (App.masterResetSeatingOverrides) App.masterResetSeatingOverrides(true);
        App.saveState(false);
        App.renderAll();
        App.showToast("🧹 सभी पुराने स्लॉट ओवरराइड साफ़ होकर AUTO मोड लागू हो गया!");
      }
    });

    // Close Global Roll Search Popover on outside click
    document.addEventListener("click", function (ev) {
      var pop = $("dashRollResults");
      var wrap = document.querySelector(".topbar-search-wrap");
      if (pop && pop.style.display !== "none" && wrap && !wrap.contains(ev.target)) {
        pop.style.display = "none";
      }
    });

    // Bilingual UI Switcher (HI <-> EN — UI Buttons, Tabs & Instructions ONLY; Print Sheets Untouched!)
    on("btnLangToggle", "click", function () {
      App.state.ui.uiLang = (App.state.ui.uiLang === "EN") ? "HI" : "EN";
      App.saveState(false);
      applyUiLanguage(true);
    });
    on("btnMobLangToggle", "click", function () {
      App.state.ui.uiLang = (App.state.ui.uiLang === "EN") ? "HI" : "EN";
      App.saveState(false);
      applyUiLanguage(true);
    });

    on("btnPrintDutyOrder", "click", function () {
      App.state.ui.prFormat = "DUTY_ORDER";
      App.saveState(false);
      App.switchTab("print");
      safePrintDocument(false);
    });
  }


  var UI_I18N = {
    HI: {
      appTitle: "Exam Seating Pro",
      mobSub: "100% ऑफ़लाइन • कक्षा 6–12",
      navMenuLbl: "मुख्य मेनू",
      navGrpSetup: "विद्यालय सेटअप",
      navGrpOps: "परीक्षा संचालन",
      tabDash: "डैशबोर्ड",
      tabProfile: "विद्यालय प्रोफ़ाइल",
      tabStudents: "नामांकन एवं BGT",
      tabTimetable: "परीक्षा समय-सारणी",
      tabRooms: "कक्ष एवं बैठक व्यवस्था",
      tabPrint: "प्रिंट एवं प्रपत्र केंद्र",
      tabDuty: "कार्मिक एवं वीक्षण ड्यूटी",
      mTabDash: "होम",
      mTabProfile: "प्रोफ़ाइल",
      mTabStudents: "छात्र",
      mTabTimetable: "समय",
      mTabRooms: "कक्ष",
      mTabPrint: "प्रिंट",
      mTabDuty: "ड्यूटी",
      privOffline: "100% ऑफ़लाइन • सुरक्षित",
      btnBackup: "💾 बैकअप",
      btnRestore: "📥 रीस्टोर",
      btnMasterReset: "🧹 Master Reset",
      btnDemo: "🧪 Demo",
      btnSave: "💾 Save",
      btnSaveShort: "💾 सेव",
      btnGoPrint: "🖨️ प्रिंट केंद्र",
      btnNewSchool: "🆕 नया विद्यालय (Blank)",
      dashHeading: "डैशबोर्ड (Dashboard)",
      dashSub: "विद्यालय की परीक्षा बैठक व्यवस्था, उपस्थिति एवं वीक्षण ड्यूटी का सरल 3-चरण केंद्र",
      dashStepsTitle: "शुरुआत के केवल 3 सरल चरण (1 → 2 → 3)",
      dashStepsBadge: "क्रमवार सेटअप",
      step1Title: "प्रोफ़ाइल अपडेट (Profile Update)",
      step1Meta: "विद्यालय का नाम, NIC/UDISE, परीक्षा प्रकार, लोगो व संकाय सेट करें",
      step2Title: "छात्र डेटा (Student Data)",
      step2Meta: "कक्षा 6–12 रोल लिस्ट (.xls/.xlsx/.csv), BGT व वैकल्पिक Form 7A अपलोड करें",
      step3Title: "कक्ष क्षमता (Room Capacity)",
      step3Meta: "कमरों के नाम, अधिकतम सीट क्षमता और लॉक/अनलॉक (Flex) एक बार सेट करें",
      btnOpenProfile: "प्रोफ़ाइल अपडेट करें →",
      btnUploadFiles: "📤 फ़ाइल अपलोड",
      btnOpenTable: "तालिका खोलें →",
      btnUploadRoomFile: "📤 फ़ाइल अपलोड",
      btnOpenRooms: "कक्ष क्षमता सेट करें →",
      reqDocsTitle: "📌 आवश्यक दस्तावेज़ — शाला दर्पण से (Required Documents from Shala Darpan)",
      reqDoc1: "Class 6 to 12th Roll Number List (.xls / .xlsx / .csv)",
      reqDoc2: "BGT Report (Class-wise Boys–Girls–Total .pdf / .csv)",
      reqDoc3: "Form 7A (for Vocational Students — Optional)",
      reqDoc4: "Report & Tab (Shala Darpan) से Teacher की .xls File",
      xraySummary: "📊 पूरी परीक्षा का 1-स्क्रीन एक्स-रे एवं सिस्टम स्थिति देखें",
      profHeading: "विद्यालय प्रोफ़ाइल, परीक्षा प्रकार एवं अधिकारी विवरण",
      ttHeading: "परीक्षा समय-सारणी (कक्षा 6–8 एवं 9–12)",
      printHeading: "प्रिंट एवं प्रपत्र केंद्र (A4 Print Center)",
      dutyHeading: "कार्मिक मास्टर (1–9 कैडर क्रम) एवं 3-स्तरीय वीक्षण ड्यूटी",
      searchPh: "रोल नं. (जैसे 1045) या छात्र का नाम खोजें...",
      guideProfile: "💡 <strong>त्वरित निर्देश:</strong> विद्यालय नाम व NIC कोड सभी प्रिंट प्रपत्रों पर स्वतः छपते हैं। दोनों पारियों में एक ही अधिकारी होने पर द्वितीय पारी खाली छोड़ दें।",
      guideStudents: "💡 <strong>त्वरित निर्देश:</strong> जिन छात्रों को रोल नंबर आवंटित (Excel/CSV अपलोड) हैं, उन्हें ही Active Student माना जाता है। कक्षा 1–5 स्वतः बाहर रहती है; BGT कक्षा-वार कुल संदर्भ हेतु है।",
      guideTimetable: "💡 <strong>त्वरित निर्देश:</strong> CSV टेम्पलेट डाउनलोड कर Excel में भरकर अपलोड करना सबसे सटीक है। वार्षिक परीक्षा में बिना पेपर वाली कक्षाएँ स्वतः बाहर रहेंगी।",
      guideRooms: "💡 <strong>त्वरित निर्देश:</strong> पहले <strong>कक्ष क्षमता सेटअप</strong> में कमरों की सीटें व ग्रिड (R×C) सेट करें, फिर <strong>बैठक आवंटन एवं प्रीव्यू</strong> में दिनांक-वार सीटिंग व कॉम्पैक्ट ब्लूप्रिंट देखें।",
      guidePrint: "💡 <strong>त्वरित निर्देश:</strong> नीचे 5 मुख्य प्रपत्र सीधे 1 क्लिक में उपलब्ध हैं। <strong>⚡ 1-Click संयुक्त प्रिंट</strong> से दोनों पारी कक्ष चार्ट व मास्टर सारणी एक साथ प्रिंट होंगे।",
      guideDuty: "💡 <strong>त्वरित निर्देश:</strong> शाला दर्पण की Teacher .xls अपलोड करते ही स्टाफ़ 1–9 कैडर क्रम में लग जाता है (आधार/मोबाइल स्वतः बाहर)। अवकाश टिक करने पर ड्यूटी स्वतः समायोजित होती है।"
    },
    EN: {
      appTitle: "Exam Seating Pro",
      mobSub: "100% Offline • Classes 6–12",
      navMenuLbl: "MAIN MENU",
      navGrpSetup: "SCHOOL SETUP",
      navGrpOps: "EXAM OPERATIONS",
      tabDash: "Dashboard",
      tabProfile: "School Profile",
      tabStudents: "Enrollment & BGT",
      tabTimetable: "Exam Timetable",
      tabRooms: "Rooms & Seating",
      tabPrint: "Print Center",
      tabDuty: "Staff & Duty",
      mTabDash: "Home",
      mTabProfile: "Profile",
      mTabStudents: "Students",
      mTabTimetable: "Schedule",
      mTabRooms: "Rooms",
      mTabPrint: "Print",
      mTabDuty: "Duty",
      privOffline: "100% Offline • Secure",
      btnBackup: "💾 Backup",
      btnRestore: "📥 Restore",
      btnMasterReset: "🧹 Master Reset",
      btnDemo: "🧪 Demo",
      btnSave: "💾 Save",
      btnSaveShort: "💾 Save",
      btnGoPrint: "🖨️ Print Center",
      btnNewSchool: "🆕 New School (Blank)",
      dashHeading: "Dashboard",
      dashSub: "Clean 3-step command center for school exam seating, attendance, and invigilation duty",
      dashStepsTitle: "Quick 3-Step Setup Sequence (1 → 2 → 3)",
      dashStepsBadge: "Step-by-Step",
      step1Title: "Profile Update",
      step1Meta: "Set school name, NIC/UDISE, exam type, logo, and 11th–12th streams",
      step2Title: "Student Data",
      step2Meta: "Upload Class 6–12 Roll Lists (.xls/.xlsx/.csv), BGT Report & optional Form 7A",
      step3Title: "Room Capacity",
      step3Meta: "Configure room names, max seats, R×C grid, and Auto-Flex lock once",
      btnOpenProfile: "Update Profile →",
      btnUploadFiles: "📤 Upload Files",
      btnOpenTable: "Open Table →",
      btnUploadRoomFile: "📤 Upload File",
      btnOpenRooms: "Set Room Capacity →",
      reqDocsTitle: "📌 Required Documents from Shala Darpan",
      reqDoc1: "Class 6 to 12th Roll Number List (.xls / .xlsx / .csv)",
      reqDoc2: "BGT Report (Class-wise Boys–Girls–Total .pdf / .csv)",
      reqDoc3: "Form 7A (for Vocational Students — Optional)",
      reqDoc4: "Teacher / Staff .xls File from Shala Darpan (Reports Tab)",
      xraySummary: "📊 View All-Dates Exam Health X-Ray & System Status",
      profHeading: "School Profile, Exam Type & Officers",
      ttHeading: "Exam Timetable (Classes 6–8 & 9–12)",
      printHeading: "Print & Reports Center (A4 Print Ready)",
      dutyHeading: "Staff Master (1–9 Cadre Order) & 3-Tier Duty",
      searchPh: "Search roll no. (e.g. 1045) or student name...",
      guideProfile: "💡 <strong>Quick Guide:</strong> School name and NIC code auto-print on all official forms. Leave 2nd shift officer blank if same as 1st shift.",
      guideStudents: "💡 <strong>Quick Guide:</strong> Only students with allotted roll numbers (uploaded Excel/CSV) are counted as Active. Classes 1–5 are auto-excluded; BGT is class-level reference.",
      guideTimetable: "💡 <strong>Quick Guide:</strong> Download the blank CSV template, fill in Excel, and upload for 100% accuracy. Classes with no exam are automatically skipped.",
      guideRooms: "💡 <strong>Quick Guide:</strong> First fill capacities & grids (R×C) in <strong>Room Capacity</strong>, then switch to <strong>Room Allocation</strong> for date-wise seating & compact blueprint.",
      guidePrint: "💡 <strong>Quick Guide:</strong> Choose any of the 5 primary reports below, or use <strong>⚡ 1-Click Print</strong> to print Dual-Shift Room Charts + Master Sheet together. (Print sheet language remains unchanged.)",
      guideDuty: "💡 <strong>Quick Guide:</strong> Uploading Shala Darpan Teacher .xls auto-sorts staff into 1–9 cadre order (Aadhaar/Mobile stripped). Mark Leave to auto-adjust duty."
    }
  };

  function applyUiLanguage(notify) {
    var lang = (App.state && App.state.ui && App.state.ui.uiLang === "EN") ? "EN" : "HI";
    var dict = UI_I18N[lang] || UI_I18N.HI;
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-i18n");
      if (dict[key] != null) {
        if (dict[key].indexOf("<") !== -1) nodes[i].innerHTML = dict[key];
        else nodes[i].textContent = dict[key];
      }
    }
    var phNodes = document.querySelectorAll("[data-i18n-ph]");
    for (var j = 0; j < phNodes.length; j++) {
      var pk = phNodes[j].getAttribute("data-i18n-ph");
      if (dict[pk] != null) phNodes[j].setAttribute("placeholder", dict[pk]);
    }
    var lblTxt = (lang === "EN") ? "हिन्दी" : "EN";
    if ($("btnLangToggle")) {
      var sp = $("btnLangToggle").querySelector("span");
      if (sp) sp.textContent = lblTxt; else $("btnLangToggle").textContent = lblTxt;
    }
    if ($("btnMobLangToggle")) $("btnMobLangToggle").textContent = lblTxt;
    if (notify) {
      App.showToast(lang === "EN" ? "UI switched to English (A4 Print formats remain unchanged)" : "इंटरफ़ेस हिन्दी में सेट (प्रिंट प्रपत्र यथावत)");
    }
  }


  // =========================================================================
  // [V10 SMART FEATURES: NIGHT MODE, ARCHIVES, EXAM DAY LIVE, FIT-TO-PAGE & WA PNG]
  // =========================================================================
  var V10_THEME_KEY = "exam_seating_v10_theme";
  var V10_ARCHIVE_KEY = "exam_seating_v10_archives";

  function applyV10Theme(mode, notify) {
    var isDark = (mode === "dark");
    document.body.classList.toggle("dark-mode", isDark);
    App.safeStorageSet(V10_THEME_KEY, isDark ? "dark" : "light");
    if ($("btnThemeToggle")) $("btnThemeToggle").textContent = isDark ? "☀️" : "🌙";
    if ($("btnMobThemeToggle")) $("btnMobThemeToggle").textContent = isDark ? "☀️" : "🌙";
    if (notify) App.showToast(isDark ? "🌙 Warm Night Mode सक्रिय (प्रिंट हमेशा सफ़ेद A4 पर रहेगा)" : "☀️ Pearl Ivory (Day Mode) सक्रिय");
  }

  function loadArchivesObj() {
    try {
      var raw = App.safeStorageGet(V10_ARCHIVE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.items && parsed.activeId) return parsed;
      }
    } catch (e) {}
    var defId = "exam_default";
    var lbl = (App.state.profile && App.state.profile.exam) || "अर्द्धवार्षिक परीक्षा 2026-27";
    return { activeId: defId, items: [{ id: defId, label: lbl, state: App.deepClone(App.state) }] };
  }

  function saveArchivesObj(arc) {
    App.safeStorageSet(V10_ARCHIVE_KEY, JSON.stringify(arc));
  }

  function renderExamArchiveSwitcher() {
    var sel = $("sbExamArchiveSel");
    if (!sel) return;
    var arc = loadArchivesObj();
    sel.innerHTML = arc.items.map(function (it) {
      return "<option value='" + esc(it.id) + "'" + (it.id === arc.activeId ? " selected" : "") + ">" + esc(it.label) + "</option>";
    }).join("");
  }

  function renderExamDayTab() {
    var dSel = $("edDateSel"), shSel = $("edShiftSel"), grid = $("edRoomsGrid");
    if (!dSel || !grid) return;
    var dates = App.getUniqueExamDates();
    var curD = dSel.value || App.state.ui.prDate || dates[0] || "";
    dSel.innerHTML = dates.map(function (d) { return "<option value='" + esc(d) + "'>" + esc(App.formatShortDate(d)) + "</option>"; }).join("") || "<option value=''>No Dates</option>";
    if (dates.indexOf(curD) !== -1) dSel.value = curD;
    else if (dates.length) dSel.value = dates[0];

    var dVal = dSel.value || "";
    var shVal = (shSel && shSel.value) || "प्रथम पारी";
    var alloc = App.allocateShiftSeating(dVal, shVal, App.state.ui.defaultPattern || "VERTICAL_CONT");
    var duty = App.generateDutyRoster(alloc);
    var infraMap = (App.state.ui && App.state.ui.roomInfraStatus) || {};

    if ($("edRelieverCount")) $("edRelieverCount").textContent = "रिलीवर उपलब्ध: " + duty.relievers.length;

    if (!duty.roomAssignments.length) {
      grid.innerHTML = "<div class='hint'>इस दिनांक व पारी में कोई सक्रिय कक्ष नहीं है।</div>";
      return;
    }

    grid.innerHTML = duty.roomAssignments.map(function (ra) {
      var hasIssue = Boolean(infraMap[ra.roomName]);
      var invHtml = ra.invigilators.map(function (inv) {
        var isVac = String(inv.name || "").indexOf("रिक्त") !== -1;
        return "<div style='display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:3px;'>" +
          "<span><strong>" + esc(inv.name) + "</strong>" + (inv.post ? (" <small style='color:var(--muted);'>(" + esc(inv.post) + ")</small>") : "") + "</span>" +
          (!isVac ? ("<button type='button' class='btn-warn-outline btn-mini' data-ed-swap-inv='" + esc(inv.name) + "' title='अवकाश पर भेजकर रिलीवर तैनात करें'>⚡ रिलीवर</button>") : "") +
        "</div>";
      }).join("");

      return "<div class='ed-room-card" + (hasIssue ? " infra-issue" : "") + "'>" +
        "<div class='ed-room-top'>" +
          "<strong>" + esc(ra.roomName) + " <small style='color:var(--muted);'>(" + ra.students + " छात्र)</small></strong>" +
          "<span class='status-chip " + (hasIssue ? "man-off" : "on") + "'>" + (hasIssue ? "⚠️ लाइट/पंखा समस्या" : "✅ कक्ष सामान्य") + "</span>" +
        "</div>" +
        "<div style='font-size:11.6px;color:var(--muted);'>" + esc(ra.classesText) + "</div>" +
        "<div class='ed-invig-box'><div style='font-size:10.5px;font-weight:700;color:var(--muted);'>नियुक्त कक्ष वीक्षक:</div>" + invHtml + "</div>" +
        "<div class='ed-actions'>" +
          "<button type='button' class='btn-outline btn-mini' data-ed-infra='" + esc(ra.roomName) + "'>" + (hasIssue ? "✅ समस्या हल हुई" : "💡 लाइट/पंखा समस्या") + "</button>" +
        "</div>" +
      "</div>";
    }).join("");
  }

  function renderExamDayRollSearch() {
    var box = $("edRollResults"), qEl = $("edRollSearch");
    if (!box || !qEl) return;
    var q = qEl.value.trim();
    if (!q) { box.innerHTML = ""; return; }
    var dVal = ($("edDateSel") && $("edDateSel").value) || App.state.ui.prDate || "";
    var hits = App.findStudentSeat ? App.findStudentSeat(q, dVal, "") : [];
    if (!hits.length) {
      box.innerHTML = "<div class='hint' style='color:var(--red);font-weight:700;'>कोई छात्र नहीं मिला।</div>";
      return;
    }
    box.innerHTML = hits.map(function (h) {
      return "<div class='finder-hit-card'><div><strong>रोल नं. " + esc(h.roll) + "</strong> (कक्षा " + esc(h.cls) + "-" + esc(h.sec) + ")" +
        (h.name ? (" — <strong>" + esc(h.name) + "</strong>") : "") + " • " + esc(h.shift) + "</div>" +
        "<div class='finder-room-pill'>" + esc(h.roomName) + " • Line " + h.line + ", Row " + h.row + "</div></div>";
    }).join("");
  }

  function bindV10Features() {
    // 1. Warm Night Mode
    var savedTheme = App.safeStorageGet(V10_THEME_KEY) || "light";
    applyV10Theme(savedTheme, false);
    on("btnThemeToggle", "click", function () {
      applyV10Theme(document.body.classList.contains("dark-mode") ? "light" : "dark", true);
    });
    on("btnMobThemeToggle", "click", function () {
      applyV10Theme(document.body.classList.contains("dark-mode") ? "light" : "dark", true);
    });

    // 2. Sidebar Settings Popover
    on("btnSbSettingsToggle", "click", function (e) {
      e.stopPropagation();
      if ($("sbSettingsPop")) $("sbSettingsPop").classList.toggle("open");
    });
    document.addEventListener("click", function (e) {
      var pop = $("sbSettingsPop"), btn = $("btnSbSettingsToggle");
      if (pop && pop.classList.contains("open") && !pop.contains(e.target) && (!btn || !btn.contains(e.target))) {
        pop.classList.remove("open");
      }
    });

    // 3. Multi-Exam Archive Switcher
    renderExamArchiveSwitcher();
    on("sbExamArchiveSel", "change", function () {
      var targetId = this.value;
      var arc = loadArchivesObj();
      var curItem = arc.items.find(function (x) { return x.id === arc.activeId; });
      if (curItem) curItem.state = App.deepClone(App.state);
      var nextItem = arc.items.find(function (x) { return x.id === targetId; });
      if (nextItem && nextItem.state) {
        arc.activeId = targetId;
        saveArchivesObj(arc);
        App.state = App.mergeState(nextItem.state);
        App.saveState(false);
        App.renderAll();
        renderExamArchiveSwitcher();
        App.showToast("🗂️ परीक्षा स्विच हुई: " + nextItem.label);
      }
    });
    on("btnNewExamArchive", "click", function () {
      var nm = prompt("नई परीक्षा का नाम लिखें (वर्तमान छात्र, कक्ष व स्टाफ़ स्वतः कॉपी हो जाएँगे):", "वार्षिक परीक्षा 2026-27");
      if (!nm || !nm.trim()) return;
      var arc = loadArchivesObj();
      var curItem = arc.items.find(function (x) { return x.id === arc.activeId; });
      if (curItem) curItem.state = App.deepClone(App.state);
      var cloned = App.deepClone(App.state);
      cloned.profile.exam = nm.trim();
      cloned.ui.attendancePresent = {};
      cloned.ui.slotAdvBySlot = {};
      cloned.ui.roomConfigBySlot = {};
      cloned.ui.skippedRoomsByDate = {};
      var newId = "exam_" + Date.now();
      arc.items.push({ id: newId, label: nm.trim(), state: cloned });
      arc.activeId = newId;
      saveArchivesObj(arc);
      App.state = App.mergeState(cloned);
      App.saveState(false);
      App.renderAll();
      renderExamArchiveSwitcher();
      App.showToast("✅ नई परीक्षा '" + nm.trim() + "' बन गई (छात्र व कक्ष कॉपी हो गए)!");
    });

    // 4. Print Studio Zoom & Fit-to-Page Font Density
    on("btnPsZoom85", "click", function () {
      if ($("prPreviewStage")) $("prPreviewStage").classList.add("ps-zoom-85");
      this.classList.add("active");
      if ($("btnPsZoom100")) $("btnPsZoom100").classList.remove("active");
    });
    on("btnPsZoom100", "click", function () {
      if ($("prPreviewStage")) $("prPreviewStage").classList.remove("ps-zoom-85");
      this.classList.add("active");
      if ($("btnPsZoom85")) $("btnPsZoom85").classList.remove("active");
    });
    document.addEventListener("click", function (e) {
      var dBtn = e.target.closest ? e.target.closest("[data-pr-density]") : null;
      if (dBtn) {
        var dens = dBtn.getAttribute("data-pr-density");
        var out = $("printOutputArea");
        if (out) {
          out.classList.remove("pr-density-compact", "pr-density-large");
          if (dens === "compact") out.classList.add("pr-density-compact");
          if (dens === "large") out.classList.add("pr-density-large");
        }
        var allD = document.querySelectorAll("[data-pr-density]");
        for (var i = 0; i < allD.length; i++) allD[i].classList.toggle("active", allD[i] === dBtn);
        App.showToast("🎛️ प्रिंट फ़ॉन्ट डेंसिटी: " + dens.toUpperCase());
      }
    });

    // 5. 1-Click WhatsApp HD PNG Export (Opens V10.2 Visual Preview + Direct Share Modal)
    on("btnExportWaPng", "click", openWaPngPreviewModal);

    // 6. Exam Day Live Control Events
    on("edDateSel", "change", renderExamDayTab);
    on("edShiftSel", "change", renderExamDayTab);
    on("edRollSearch", "input", renderExamDayRollSearch);
    document.addEventListener("click", function (e) {
      var swBtn = e.target.closest ? e.target.closest("[data-ed-swap-inv]") : null;
      if (swBtn) {
        var nm = swBtn.getAttribute("data-ed-swap-inv");
        var stObj = App.state.staff.find(function (s) { return s.name === nm; });
        if (stObj && confirm("⚡ '" + nm + "' को आज अवकाश पर चिह्नित कर उनकी जगह तुरंत रिलीवर तैनात करें?")) {
          if (App.pushUndoSnapshot) App.pushUndoSnapshot("रिलीवर स्वैप से पूर्व");
          stObj.onLeave = true;
          App.saveState(false);
          renderExamDayTab();
          App.showToast("✅ " + nm + " को अवकाश पर कर नया रिलीवर तैनात कर दिया गया!");
        }
        return;
      }
      var infBtn = e.target.closest ? e.target.closest("[data-ed-infra]") : null;
      if (infBtn) {
        var rn = infBtn.getAttribute("data-ed-infra");
        if (!App.state.ui.roomInfraStatus) App.state.ui.roomInfraStatus = {};
        App.state.ui.roomInfraStatus[rn] = !App.state.ui.roomInfraStatus[rn];
        App.saveState(false);
        renderExamDayTab();
      }
    });
  }


  // =========================================================================
  // [V10.1 INNOVATIONS: TOP/BOTTOM/FLOATING PRINT, EXAM TIMER & SHORTCUTS]
  // =========================================================================
  var edTimerInterval = null;
  var edTimerRemSec = 195 * 60;
  var edTimerWarned = false;

  function formatTimerClock(sec) {
    var s = Math.max(0, sec);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function updateEdTimerUI() {
    var disp = $("edTimerDisplay"), st = $("edTimerStatus");
    if (disp) {
      disp.textContent = formatTimerClock(edTimerRemSec);
      disp.classList.toggle("warn", edTimerRemSec > 0 && edTimerRemSec <= 900);
      disp.classList.toggle("done", edTimerRemSec <= 0);
    }
    if (st) {
      if (edTimerRemSec <= 0) st.textContent = "🔔 समय समाप्त! उत्तर-पुस्तिकाएँ एकत्रित करें।";
      else if (edTimerRemSec <= 900) st.textContent = "⚠️ अंतिम 15 मिनट शेष — चेतावनी घंटी बजाएँ!";
      else st.textContent = edTimerInterval ? "🟢 परीक्षा सत्र चल रहा है..." : "तैयार — 15 मिनट शेष रहने पर स्वतः चेतावनी सूचना";
    }
  }

  function bindV101Features() {
    // 1. Top, Bottom & Floating Print / WA PNG Buttons
    ["btnTopDirectPrint", "btnBottomDirectPrint", "btnFloatPrint"].forEach(function (id) {
      on(id, "click", function () { safePrintDocument(false); });
    });
    ["btnTopDirectWaPng", "btnBottomDirectWaPng", "btnFloatWaPng"].forEach(function (id) {
      on(id, "click", function () { if ($("btnExportWaPng")) $("btnExportWaPng").click(); });
    });
    ["btnScrollTopPrint", "btnFloatTop"].forEach(function (id) {
      on(id, "click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    });

    // 2. Floating Quick-Print Pill on Scroll inside Print Studio
    window.addEventListener("scroll", function () {
      var pill = $("psFloatingPill");
      if (!pill) return;
      var inPrint = (App.state && App.state.ui && App.state.ui.activeTab === "print");
      pill.classList.toggle("show", inPrint && window.scrollY > 360);
    });

    // 3. Live Exam Bell & Countdown Timer
    on("edTimerPreset", "change", function () {
      clearInterval(edTimerInterval); edTimerInterval = null;
      edTimerRemSec = (parseInt(this.value, 10) || 195) * 60;
      edTimerWarned = false;
      if ($("btnEdTimerStart")) $("btnEdTimerStart").textContent = "▶ शुरू करें";
      updateEdTimerUI();
    });
    on("btnEdTimerStart", "click", function () {
      if (edTimerInterval) {
        clearInterval(edTimerInterval); edTimerInterval = null;
        this.textContent = "▶ जारी रखें";
        updateEdTimerUI();
        return;
      }
      this.textContent = "⏸ रोकें";
      edTimerInterval = setInterval(function () {
        if (edTimerRemSec > 0) {
          edTimerRemSec--;
          if (edTimerRemSec === 900 && !edTimerWarned) {
            edTimerWarned = true;
            App.showToast("🔔 अंतिम 15 मिनट शेष! चेतावनी घंटी बजाएँ।");
          }
          if (edTimerRemSec === 0) {
            clearInterval(edTimerInterval); edTimerInterval = null;
            if ($("btnEdTimerStart")) $("btnEdTimerStart").textContent = "▶ शुरू करें";
            App.showToast("🔔 परीक्षा समय समाप्त!");
          }
          updateEdTimerUI();
        }
      }, 1000);
      updateEdTimerUI();
    });
    on("btnEdTimerReset", "click", function () {
      clearInterval(edTimerInterval); edTimerInterval = null;
      var mins = ($("edTimerPreset") ? parseInt($("edTimerPreset").value, 10) : 195) || 195;
      edTimerRemSec = mins * 60; edTimerWarned = false;
      if ($("btnEdTimerStart")) $("btnEdTimerStart").textContent = "▶ शुरू करें";
      updateEdTimerUI();
    });

    // 4. Laptop Keyboard Shortcuts (Ctrl+S Save, / Roll Search)
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key || "").toLowerCase() === "s") {
        e.preventDefault();
        App.saveState(true);
      } else if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || "")) {
        e.preventDefault();
        if ($("dashRollSearch")) $("dashRollSearch").focus();
      }
    });
  }


  // =========================================================================
  // [V10.2: ZERO-CLUTTER VISUAL DASHBOARD, ADAPTIVE PRINT BAR & WA PNG MODAL]
  // =========================================================================
  var waPngLastDataUrl = "";
  var waPngLastBlob = null;
  var waPngLastFilename = "Exam_Seating_HD.png";
  var v102UserToggledSetup = false;

  function renderV102DashboardVisuals() {
    var built = App.buildActiveStudentPools();
    var p = App.state.profile || {};
    var totActive = 0, totNso = 0;
    Object.keys(built.statsByCls).forEach(function (k) {
      totActive += built.statsByCls[k].active;
      totNso += built.statsByCls[k].nsoCount;
    });

    var xRows = App.getAllDatesHealthSummary ? App.getAllDatesHealthSummary() : [];
    var peakRooms = 0, firstConflictRow = null, firstOverflowRow = null;
    xRows.forEach(function (xr) {
      if (xr.rooms > peakRooms) peakRooms = xr.rooms;
      if (xr.remaining > 0 && !firstOverflowRow) firstOverflowRow = xr;
      if (xr.conflicts > 0 && !firstConflictRow) firstConflictRow = xr;
    });

    // 1. Enhance Staff KPI Card with Live Staff vs Rooms Balance Meter
    var invigCount = (App.state.staff || []).filter(function (s) { return !s.onLeave && s.tier === "INVIGILATOR"; }).length;
    var kpiCards = document.querySelectorAll("#dashOverviewStats .stat-card");
    if (kpiCards && kpiCards[2]) {
      var spare = invigCount - peakRooms;
      var pctStaff = peakRooms > 0 ? Math.min(100, Math.round((invigCount / peakRooms) * 100)) : 100;
      var meterHtml = peakRooms > 0
        ? ("<div class='kpi-mini-bar'><div class='kpi-mini-fill " + (spare < 0 ? "amber" : "") + "' style='width:" + pctStaff + "%'></div></div>" +
           "<div style='font-size:11px;font-weight:700;margin-top:3px;color:" + (spare < 0 ? "var(--amber)" : "var(--primary)") + ";'>" +
           (spare >= 0 ? ("✅ " + peakRooms + " कक्ष / " + invigCount + " वीक्षक (" + spare + " रिलीवर)") : ("⚠️ " + Math.abs(spare) + " वीक्षक कम — 1-1 मोड चुनें")) +
           "</div>")
        : "";
      var existingM = kpiCards[2].querySelector(".v102-staff-gauge");
      if (existingM) existingM.remove();
      if (meterHtml) {
        var divM = document.createElement("div");
        divM.className = "v102-staff-gauge";
        divM.innerHTML = meterHtml;
        kpiCards[2].appendChild(divM);
      }
    }

    // 2. Smart Next-Action Autopilot Pill in Hero Banner
    var nextBtn = $("btnDashSmartNext");
    if (nextBtn) {
      nextBtn.classList.remove("warn");
      if (totActive === 0) {
        nextBtn.textContent = "📤 अगला कदम: छात्र रोल लिस्ट अपलोड करें →";
        nextBtn.classList.add("warn");
        nextBtn.setAttribute("data-smart-target", "students");
      } else if (!xRows.length) {
        nextBtn.textContent = "📅 अगला कदम: परीक्षा समय-सारणी भरें →";
        nextBtn.classList.add("warn");
        nextBtn.setAttribute("data-smart-target", "timetable");
      } else if (firstOverflowRow) {
        nextBtn.textContent = "⚠️ " + firstOverflowRow.shortDate + " में सीट कम (" + firstOverflowRow.remaining + ") → ठीक करें";
        nextBtn.classList.add("warn");
        nextBtn.setAttribute("data-smart-target", "rooms:" + firstOverflowRow.date + "|" + firstOverflowRow.shift);
      } else if (firstConflictRow) {
        nextBtn.textContent = "⚠️ " + firstConflictRow.shortDate + " में " + firstConflictRow.conflicts + " टकराव → सुधारें";
        nextBtn.classList.add("warn");
        nextBtn.setAttribute("data-smart-target", "rooms:" + firstConflictRow.date + "|" + firstConflictRow.shift);
      } else {
        nextBtn.textContent = "✅ परीक्षा 100% तैयार → प्रिंट स्टूडियो खोलें";
        nextBtn.setAttribute("data-smart-target", "print");
      }
    }

    // 3. Smart Auto-Collapse 3-Step Setup Card once core data is loaded
    var setupDet = $("dashSetupDetails"), setupBadge = $("dashSetupSummaryBadge");
    var isSetupComplete = Boolean((p.schoolHi || p.schoolEn) && totActive > 0 && App.state.rooms.length > 0);
    if (setupBadge) {
      setupBadge.textContent = isSetupComplete ? "✅ सेटअप पूर्ण" : "क्रमवार सेटअप";
    }
    if (setupDet && !v102UserToggledSetup) {
      setupDet.open = !isSetupComplete;
    }

    // 4. Pure Offline SVG Room Capacity Donut Ring
    var donutHost = $("dashRoomDonutHost"), roomSub = $("dashRoomChartSub");
    if (donutHost) {
      var dVal = App.state.ui.prDate || App.getUniqueExamDates()[0] || "";
      var shVal = App.state.ui.rmCheckShift || "प्रथम पारी";
      var al = dVal ? App.allocateShiftSeating(dVal, shVal, App.state.ui.defaultPattern || "VERTICAL_CONT") : null;
      var totalCap = (al && al.activeCap) || App.state.rooms.reduce(function (a, r) { return a + (parseInt(r.maxSeats, 10) || 35); }, 0) || 1;
      var seated = al ? al.totalSeated : 0;
      var flexUsed = al ? (al.totalFlexSeatsUsed || 0) : 0;
      var buffer = Math.max(0, totalCap - seated);
      var pct = Math.min(100, Math.round((seated / Math.max(1, totalCap)) * 100));
      var r = 42, circ = 2 * Math.PI * r;
      var usedDash = (pct / 100) * circ;
      var flexDash = Math.min(circ - usedDash, (flexUsed / Math.max(1, totalCap)) * circ);

      if (roomSub) roomSub.textContent = dVal ? (App.formatShortDate(dVal) + " • " + (shVal === "प्रथम पारी" ? "प्रथम" : "द्वितीय")) : "कुल क्षमता";
      donutHost.innerHTML =
        "<svg width='112' height='112' viewBox='0 0 112 112' aria-label='Room Capacity Donut'>" +
          "<circle cx='56' cy='56' r='" + r + "' fill='none' stroke='var(--soft-2)' stroke-width='12'/>" +
          "<circle cx='56' cy='56' r='" + r + "' fill='none' stroke='#059669' stroke-width='12' stroke-dasharray='" + usedDash.toFixed(1) + " " + circ.toFixed(1) + "' stroke-linecap='round' transform='rotate(-90 56 56)'/>" +
          (flexDash > 0 ? ("<circle cx='56' cy='56' r='" + r + "' fill='none' stroke='#D97706' stroke-width='12' stroke-dasharray='" + flexDash.toFixed(1) + " " + circ.toFixed(1) + "' stroke-dashoffset='-" + usedDash.toFixed(1) + "' transform='rotate(-90 56 56)'/>") : "") +
          "<text x='56' y='54' text-anchor='middle' font-size='20' font-weight='800' fill='var(--ink)'>" + pct + "%</text>" +
          "<text x='56' y='70' text-anchor='middle' font-size='10' font-weight='700' fill='var(--muted)'>उपयोग</text>" +
        "</svg>" +
        "<div class='v102-donut-legend'>" +
          "<div class='v102-leg-row'><span><i class='v102-leg-dot' style='background:#059669;'></i>आवंटित सीटें</span><strong>" + seated + "</strong></div>" +
          "<div class='v102-leg-row'><span><i class='v102-leg-dot' style='background:var(--line-strong);'></i>खाली बफ़र</span><strong>" + buffer + "</strong></div>" +
          "<div class='v102-leg-row'><span><i class='v102-leg-dot' style='background:#D97706;'></i>Auto-Flex</span><strong>+" + flexUsed + "</strong></div>" +
          "<div style='font-size:11px;color:var(--muted);border-top:1px solid var(--line);padding-top:4px;'>प्रयुक्त कक्ष: <strong>" + (al ? al.usedRoomsCount : 0) + " / " + App.state.rooms.length + "</strong></div>" +
        "</div>";
    }

    // 5. Pure Offline Class 6-12 Strength Bar Diagram
    var barHost = $("dashClassBarHost"), barTip = $("dashClassBarTip");
    if (barHost) {
      var clsList = ["6", "7", "8", "9", "10", "11", "12"];
      var maxVal = 10;
      clsList.forEach(function (cn) {
        var st = built.statsByCls[cn] || { active: 0, nsoCount: 0 };
        if ((st.active + st.nsoCount) > maxVal) maxVal = st.active + st.nsoCount;
      });
      barHost.innerHTML = clsList.map(function (cn) {
        var st = built.statsByCls[cn] || { active: 0, nsoCount: 0, boys: 0, girls: 0 };
        var actH = Math.round((st.active / maxVal) * 72);
        var nsoH = Math.round((st.nsoCount / maxVal) * 72);
        return "<div class='v102-bar-col' data-bar-cls='" + cn + "' data-bar-act='" + st.active + "' data-bar-nso='" + st.nsoCount + "' data-bar-b='" + (st.boys || 0) + "' data-bar-g='" + (st.girls || 0) + "'>" +
          "<div class='v102-bar-val'>" + st.active + "</div>" +
          "<div class='v102-bar-track'>" +
            (nsoH > 0 ? ("<div class='v102-bar-nso' style='height:" + Math.max(3, nsoH) + "px;'></div>") : "") +
            "<div class='v102-bar-act' style='height:" + Math.max(st.active > 0 ? 4 : 0, actH) + "px;'></div>" +
          "</div>" +
          "<div class='v102-bar-lbl'>Cl-" + cn + "</div>" +
        "</div>";
      }).join("");
      if (barTip) barTip.textContent = "कुल Active: " + totActive + " • NSO अलग: " + totNso + " (विवरण हेतु किसी कक्षा पर टैप करें)";
    }

    // 6. 1-Line Traffic-Light Health X-Ray Strip
    var strip = $("dashHealthPillStrip");
    if (strip) {
      if (!xRows.length) {
        strip.innerHTML = "<span class='hint'>टाइम-टेबल जोड़ते ही यहाँ सभी तिथियों की स्थिति दिखेगी।</span>";
      } else {
        strip.innerHTML = xRows.map(function (xr) {
          var cls = xr.remaining > 0 ? "err" : ((xr.conflicts > 0 || xr.flexCount > 0) ? "warn" : "ok");
          var icon = xr.remaining > 0 ? "🔴" : ((xr.conflicts > 0 || xr.flexCount > 0) ? "🟡" : "🟢");
          var shShort = xr.shift === "प्रथम पारी" ? "I" : "II";
          var note = xr.remaining > 0 ? ("शेष " + xr.remaining) : (xr.conflicts > 0 ? (xr.conflicts + " टकराव") : (xr.rooms + " कक्ष"));
          return "<button type='button' class='v102-hpill " + cls + "' data-xray-date='" + esc(xr.date) + "' data-xray-shift='" + esc(xr.shift) + "' title='टैप कर इस पारी की सीटिंग खोलें'>" +
            "<span>" + icon + "</span><span>" + esc(xr.shortDate.slice(0, 5)) + " (" + shShort + ")</span><span style='opacity:0.85;font-weight:600;'>• " + esc(note) + "</span>" +
          "</button>";
        }).join("");
      }
    }
  }

  function openWaPngPreviewModal() {
    var target = $("printOutputArea") && ($("printOutputArea").querySelector(".print-sheet, .compact-all-page, .award-a4-page, .sticker-a4-page") || $("printOutputArea"));
    if (!target) { App.showToast("प्रिंट प्रीव्यू उपलब्ध नहीं है।"); return; }
    if (!window.html2canvas) {
      App.showToast("⚠️ HD PNG के लिए हल्का इंटरनेट चाहिए (ऑफ़लाइन में '🖨️ प्रिंट / PDF' उपयोग करें)।");
      return;
    }
    App.showToast("📲 WhatsApp HD इमेज तैयार हो रही है...");
    window.html2canvas(target, { scale: 2, backgroundColor: "#ffffff", useCORS: true }).then(function (canvas) {
      waPngLastFilename = "Exam_Seating_HD_" + (App.state.ui.prDate || "Sheet") + ".png";
      waPngLastDataUrl = canvas.toDataURL("image/png");
      if ($("waPngPreviewImg")) $("waPngPreviewImg").src = waPngLastDataUrl;
      if ($("waPngSaveNote")) $("waPngSaveNote").style.display = "none";
      if (canvas.toBlob) {
        canvas.toBlob(function (b) { waPngLastBlob = b; }, "image/png");
      }
      if ($("waPngModal")) $("waPngModal").style.display = "flex";
    }).catch(function () {
      App.showToast("⚠️ PNG बनाने में त्रुटि आई — कृपया '🖨️ प्रिंट / PDF' उपयोग करें।");
    });
  }

  function bindV102Features() {
    // 1. Dashboard Smart Next-Action Pill
    on("btnDashSmartNext", "click", function () {
      var tgt = this.getAttribute("data-smart-target") || "print";
      if (tgt.indexOf("rooms:") === 0) {
        var parts = tgt.slice(6).split("|");
        if (parts[0]) App.state.ui.prDate = parts[0];
        if (parts[1]) App.state.ui.rmCheckShift = parts[1];
        App.saveState(false);
        App.switchTab("rooms");
      } else {
        App.switchTab(tgt);
      }
    });

    // 2. Dashboard Setup Auto-Collapse User Override Tracking
    on("dashSetupDetails", "toggle", function () { v102UserToggledSetup = true; });
    on("btnDashShareApp", "click", shareOnWhatsapp);

    // 3. Mobile Dashboard Chart Switcher (Room Donut vs Class Bar)
    document.addEventListener("click", function (e) {
      var cBtn = e.target.closest ? e.target.closest("[data-dash-chart]") : null;
      if (cBtn) {
        var mode = cBtn.getAttribute("data-dash-chart");
        if ($("btnDashChartRoom")) $("btnDashChartRoom").classList.toggle("active", mode === "room");
        if ($("btnDashChartClass")) $("btnDashChartClass").classList.toggle("active", mode === "class");
        if ($("dashRoomChartCard")) $("dashRoomChartCard").classList.toggle("active-mob", mode === "room");
        if ($("dashClassChartCard")) $("dashClassChartCard").classList.toggle("active-mob", mode === "class");
        return;
      }
      var bCol = e.target.closest ? e.target.closest(".v102-bar-col[data-bar-cls]") : null;
      if (bCol) {
        var allC = document.querySelectorAll(".v102-bar-col");
        for (var i = 0; i < allC.length; i++) allC[i].classList.remove("active");
        bCol.classList.add("active");
        var tip = $("dashClassBarTip");
        if (tip) {
          tip.innerHTML = "<strong>कक्षा " + esc(bCol.getAttribute("data-bar-cls")) + ":</strong> Active <strong>" +
            esc(bCol.getAttribute("data-bar-act")) + "</strong> (छात्र " + esc(bCol.getAttribute("data-bar-b")) +
            " / छात्रा " + esc(bCol.getAttribute("data-bar-g")) + ") • NSO अलग: <strong>" +
            esc(bCol.getAttribute("data-bar-nso")) + "</strong>";
        }
      }
    });

    // 4. Adaptive Print Studio: Page Settings Popover + Mobile Sticky Bar + Direct Edit Seating Link
    function togglePsSettings(forceState) {
      var pop = $("psSettingsPop");
      if (!pop) return;
      if (typeof forceState === "boolean") pop.classList.toggle("open", forceState);
      else pop.classList.toggle("open");
    }
    on("btnPsSettingsToggle", "click", function (e) { e.stopPropagation(); togglePsSettings(); });
    on("btnMobPsSettings", "click", function (e) { e.stopPropagation(); togglePsSettings(); });
    on("btnPsSettingsClose", "click", function () { togglePsSettings(false); });
    document.addEventListener("click", function (e) {
      var pop = $("psSettingsPop"), wrap = $("psSettingsWrap"), mobBtn = $("btnMobPsSettings");
      if (pop && pop.classList.contains("open") && !pop.contains(e.target) &&
          (!wrap || !wrap.contains(e.target)) && (!mobBtn || !mobBtn.contains(e.target))) {
        pop.classList.remove("open");
      }
    });

    on("btnMobPsPrint", "click", function () { safePrintDocument(false); });
    on("btnMobPsWaPng", "click", openWaPngPreviewModal);
    on("btnPrEditSeating", "click", function () {
      var dVal = ($("prDate") && $("prDate").value) || App.state.ui.prDate || "";
      var shVal = ($("prShift") && $("prShift").value) || "प्रथम पारी";
      if (dVal) App.state.ui.prDate = dVal;
      App.state.ui.rmCheckShift = (shVal === "द्वितीय पारी") ? "द्वितीय पारी" : "प्रथम पारी";
      App.state.ui.rmSubTab = "ALLOCATION";
      App.saveState(false);
      App.switchTab("rooms");
      App.showToast("✏️ इसी दिनांक व पारी की सीटिंग खुल गई है!");
    });

    // 5. WhatsApp HD PNG Preview Modal Actions (Web Share API + Explicit Downloads Info)
    on("btnCloseWaPngModal", "click", function () { if ($("waPngModal")) $("waPngModal").style.display = "none"; });
    on("waPngModal", "click", function (e) { if (e.target === this) this.style.display = "none"; });
    on("btnWaPngNativeShare", "click", function () {
      if (navigator.share && waPngLastBlob) {
        try {
          var fObj = new File([waPngLastBlob], waPngLastFilename, { type: "image/png" });
          if (!navigator.canShare || navigator.canShare({ files: [fObj] })) {
            navigator.share({ files: [fObj], title: "Exam Seating Chart", text: "परीक्षा बैठक व्यवस्था चार्ट (A4 HD)" })
              .then(function () { App.showToast("✅ WhatsApp पर शेयर किया गया!"); })
              .catch(function () {});
            return;
          }
        } catch (err) {}
      }
      if ($("waPngSaveNote")) {
        $("waPngSaveNote").style.display = "block";
        $("waPngSaveNote").innerHTML = "ℹ️ इस ब्राउज़र में सीधा Share सपोर्ट नहीं है — कृपया <strong>⬇️ फ़ोन में डाउनलोड करें</strong> दबाएँ या नीचे इमेज पर 2 सेकंड दबाकर Share चुनें।";
      }
    });
    on("btnWaPngDownload", "click", function () {
      if (!waPngLastDataUrl) return;
      var a = document.createElement("a");
      a.href = waPngLastDataUrl;
      a.download = waPngLastFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if ($("waPngSaveNote")) {
        $("waPngSaveNote").style.display = "block";
        $("waPngSaveNote").innerHTML = "✅ फ़ाइल <strong>" + esc(waPngLastFilename) + "</strong> सेव हो गई है!<br/>📂 लोकेशन: फ़ोन के <strong>Files → Downloads</strong> फ़ोल्डर में देखें।";
      }
      App.showToast("✅ PNG फ़ाइल Downloads फ़ोल्डर में सेव हो गई!");
    });
  }


  // =========================================================================
  // [V10.3: 1-TAP DIRECT A4 PDF EXPORT, LIQUID GLASS MORE POPOVER & MOB FIT]
  // =========================================================================
  function exportDirectA4Pdf() {
    var area = $("printOutputArea");
    if (!area) { App.showToast("प्रिंट प्रीव्यू उपलब्ध नहीं है।"); return; }
    var sheets = area.querySelectorAll(".print-sheet, .compact-all-page, .award-a4-page, .sticker-a4-page");
    var targets = sheets.length ? Array.prototype.slice.call(sheets) : [area];

    if (!window.html2canvas || !(window.jspdf && window.jspdf.jsPDF)) {
      App.showToast("⚠️ सीधा PDF बनाने के लिए हल्का इंटरनेट चाहिए — ऑफ़लाइन में 🖨️ प्रिंट या Chrome में खोलकर Save as PDF करें।");
      safePrintDocument(true);
      return;
    }

    var isLand = (App.state.ui.prFormat === "COMBINED_TT" || App.state.ui.prFormat === "COMPACT_ALL_ROOMS");
    App.showToast("📥 A4 PDF तैयार हो रही है (" + targets.length + " पेज)...");

    var jsPDFCtor = window.jspdf.jsPDF;
    var pdf = new jsPDFCtor({ orientation: isLand ? "landscape" : "portrait", unit: "mm", format: "a4" });
    var pw = pdf.internal.pageSize.getWidth();
    var ph = pdf.internal.pageSize.getHeight();
    var margin = 6;
    var idx = 0;

    function renderNextPage() {
      if (idx >= targets.length) {
        var fname = "Exam_Seating_A4_" + (App.state.ui.prDate || "Sheet") + ".pdf";
        try {
          var pdfBlob = pdf.output("blob");
          if (navigator.share && pdfBlob) {
            var pdfFile = new File([pdfBlob], fname, { type: "application/pdf" });
            if (!navigator.canShare || navigator.canShare({ files: [pdfFile] })) {
              navigator.share({ files: [pdfFile], title: "Exam Seating A4 PDF" })
                .then(function () { App.showToast("✅ PDF सीधे शेयर / सेव हो गई!"); })
                .catch(function () {
                  pdf.save(fname);
                  App.showToast("✅ " + fname + " फ़ोन के Files → Downloads में सेव हो गई!");
                });
              return;
            }
          }
        } catch (err) {}
        pdf.save(fname);
        App.showToast("✅ " + fname + " फ़ोन के Files → Downloads में सेव हो गई!");
        return;
      }
      var el = targets[idx];
      window.html2canvas(el, { scale: 1.8, backgroundColor: "#ffffff", useCORS: true }).then(function (canvas) {
        if (idx > 0) pdf.addPage();
        var imgData = canvas.toDataURL("image/jpeg", 0.92);
        var maxW = pw - margin * 2;
        var maxH = ph - margin * 2;
        var ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
        var drawW = canvas.width * ratio;
        var drawH = canvas.height * ratio;
        var x = (pw - drawW) / 2;
        pdf.addImage(imgData, "JPEG", x, margin, drawW, drawH);
        idx++;
        renderNextPage();
      }).catch(function () {
        App.showToast("⚠️ PDF बनाने में त्रुटि आई — कृपया 🖨️ प्रिंट / नई विंडो उपयोग करें।");
      });
    }
    renderNextPage();
  }

  function bindV103Features() {
    // 1. Direct A4 PDF Export (Desktop + Mobile)
    on("btnExportDirectPdf", "click", exportDirectA4Pdf);
    on("btnMobPsDirectPdf", "click", exportDirectA4Pdf);

    // 2. iOS Liquid Glass "More" Popover
    on("btnMobGlassMore", "click", function (e) {
      e.stopPropagation();
      var pop = $("mobGlassMorePop");
      if (!pop) return;
      var openNow = pop.classList.toggle("open");
      this.setAttribute("aria-expanded", openNow ? "true" : "false");
    });
    document.addEventListener("click", function (e) {
      var pop = $("mobGlassMorePop"), btn = $("btnMobGlassMore");
      if (pop && pop.classList.contains("open") && !pop.contains(e.target) && (!btn || !btn.contains(e.target))) {
        pop.classList.remove("open");
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
      if (e.target.closest && e.target.closest(".glass-more-item")) {
        if (pop) pop.classList.remove("open");
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
    });

    // 3. Mobile A4 Preview Smart Fit-to-Screen Toggle (Default ON on mobile!)
    var stage = $("prPreviewStage");
    if (stage && window.innerWidth && window.innerWidth <= 900) {
      stage.classList.add("mob-fit-a4");
    }
    on("btnMobPsFitToggle", "click", function () {
      var st = $("prPreviewStage");
      if (!st) return;
      var isFit = st.classList.toggle("mob-fit-a4");
      App.showToast(isFit ? "🔍 A4 स्मार्ट फ़िट-टू-स्क्रीन सक्रिय" : "🔎 100% फ़ुल ज़ूम व्यू सक्रिय");
    });
  }

  function boot() {
    try {
      bindEvents();
      bindV10Features();
      bindV101Features();
      bindV102Features();
      bindV103Features();

  // v6.6 Auto-Hide Left Sidebar Toggle & 3-Main-View Print Center
  document.addEventListener("click", function (e) {
    var mAuto = e.target.closest ? e.target.closest("#btnRmModeAuto") : null;
    if (mAuto) {
      App.state.ui.rmControlMode = "AUTO";
      App.state.ui.rmPresetMode = "AUTO_SMART";
      App.state.ui.defaultPattern = "VERTICAL_CONT";
      App.state.ui.prPattern = "VERTICAL_CONT";
      var dvA = ($("rmCheckDate") && $("rmCheckDate").value) || App.state.ui.prDate || "";
      var shA = App.state.ui.rmCheckShift || "प्रथम पारी";
      if (dvA) App.resetSlotConfigToAuto(dvA, shA);
      if ($("rmAdvancedDetails")) $("rmAdvancedDetails").open = false;
      App.saveState(false);
      App.renderAll();
      App.showToast("🤖 Auto Mode सक्रिय — सॉफ्टवेयर ने सर्वोत्तम सीटिंग स्वतः चुन ली!");
      return;
    }
    var mMan = e.target.closest ? e.target.closest("#btnRmModeManual") : null;
    if (mMan) {
      App.state.ui.rmControlMode = "MANUAL";
      if ($("rmAdvancedDetails")) $("rmAdvancedDetails").open = true;
      App.saveState(false);
      renderRoomsTab();
      App.showToast("✋ Manual Mode सक्रिय — अब आप कक्ष व पैटर्न स्वयं बदल सकते हैं।");
      return;
    }

    var prPill = e.target.closest ? e.target.closest("[data-v66-fmt]") : null;
    if (prPill) {
      var fmt = prPill.getAttribute("data-v66-fmt");
      var sel = $("prFormat");
      if (sel) sel.value = fmt;
      App.state.ui.prFormat = fmt;
      var allPills = document.querySelectorAll(".ps-tab-pill[data-v66-fmt], .pr-main-pill[data-v66-fmt], .v66-pr-pill[data-v66-fmt]");
      for (var i = 0; i < allPills.length; i++) {
        allPills[i].classList.toggle("active", allPills[i].getAttribute("data-v66-fmt") === fmt);
      }
      renderPrintOutput();
      return;
    }
    var moreBtn = e.target.closest ? e.target.closest("#btnV66MorePrints") : null;
    if (moreBtn) {
      var panel = $("v66MorePrintPanel");
      if (panel) panel.style.display = (panel.style.display === "none") ? "grid" : "none";
      return;
    }
  });

      App.renderAll();
      applyUiLanguage(false);
      App.switchTab(App.state.ui.activeTab || "instructions");
      runSystemHealthCheck();
      setTimeout(runSystemHealthCheck, 1200);
    } catch (err) {
      console.error("Boot error, recovering cleanly:", err);
      App.state = App.deepClone(App.DEFAULT_STATE);
      try { bindEvents(); App.renderAll(); App.switchTab("instructions"); } catch (e2) {}
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})(window.ExamApp = window.ExamApp || {});
