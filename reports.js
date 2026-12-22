(function (App) {
  "use strict";

  var $ = App.$;
  var on = App.on;
  var esc = App.esc;
  var inlineUploadTargetIndex = -1;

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
        "✅ 5-फ़ाइल मॉड्यूलर जाँच (v4.0): <strong>" + tabs + "/7 टैब्स सक्रिय</strong> | " +
        "Save स्टोरेज: <strong>" + (storageOk ? "सक्रिय" : "सीमित") + "</strong> | " +
        "Print इंजन: <strong>13 A4 प्रपत्र Ready" + (inIframe ? " (Iframe Popup)" : "") + "</strong> | " +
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
    $("hdrSub").textContent = [p.exam, p.block ? ("ब्लॉक: " + p.block) : "", p.district ? ("जिला: " + p.district) : "", p.nic ? ("NIC: " + p.nic) : ""].filter(Boolean).join(" • ") || "स्टेट-लेवल यूनिवर्सल मॉड्यूलर परीक्षा प्रणाली (v4.0)";

    var built = App.buildActiveStudentPools();
    var totActive = 0, totNso = 0;
    Object.keys(built.statsByCls).forEach(function (k) { totActive += built.statsByCls[k].active; totNso += built.statsByCls[k].nsoCount; });
    var cap = App.state.rooms.reduce(function (acc, r) {
      var g = (parseInt(r.rows, 10) || 7) * (parseInt(r.cols, 10) || 5);
      return acc + ((parseInt(r.maxSeats, 10) > 0 && parseInt(r.maxSeats, 10) <= g) ? parseInt(r.maxSeats, 10) : g);
    }, 0);

    $("dashOverviewStats").innerHTML =
      "<div class='stat-card'><b>" + totActive + "</b><span>सक्रिय परीक्षार्थी (कक्षा 6–12)</span></div>" +
      "<div class='stat-card'><b>" + totNso + "</b><span>NSO छात्र (स्वतः अलग)</span></div>" +
      "<div class='stat-card'><b>" + App.state.rooms.length + " (" + cap + " सीटें)</b><span>कुल कक्ष क्षमता (प्रति पारी)</span></div>" +
      "<div class='stat-card'><b>" + App.state.staff.length + "</b><span>पंजीकृत स्टाफ़ (वीक्षण)</span></div>";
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

    // Logo preview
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
            ? "<div class='match-ok'>✅ BGT Match" + (isMultiSec ? " (Cl-" + esc(c.cls) + ")" : "") + "</div>"
            : "<div class='match-diff'>अंतर: " + (compareAct - compareBgt) + (isMultiSec ? " (Cl)" : "") + "</div>")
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
      "<div class='stat-card'><b>" + (totB + totG) + "</b><span>BGT पंजीकृत (छात्र " + totB + " / छात्रा " + totG + ")</span></div>" +
      "<div class='stat-card'><b>" + totA + "</b><span>Active परीक्षार्थी</span></div>" +
      "<div class='stat-card'><b>" + totN + "</b><span>NSO / डमी अलग</span></div>" +
      "<div class='stat-card'><b>" + App.state.classes.length + "</b><span>कुल कक्षा/सेक्शन</span></div>";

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
        "<td><label style='margin:0;display:inline-flex;align-items:center;gap:4px;cursor:pointer;'><input type='checkbox' data-rnso='" + realIdx + "'" + (s.nso ? " checked" : "") + " style='width:auto;min-height:auto;' /> NSO</label></td></tr>";
    }).join("") || "<tr><td colspan='7' style='text-align:center;color:var(--muted);'>अभी कोई व्यक्तिगत छात्र फ़ाइल अपलोड नहीं की गई है।</td></tr>";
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
    $("btnTtGroup68").className = grp === "6-8" ? "mode-active" : "mode-idle";
    $("btnTtGroup912").className = grp === "9-12" ? "mode-active" : "mode-idle";
    $("btnTtGroupAll").className = grp === "ALL" ? "mode-active" : "mode-idle";
    $("btnTtModeUpload").className = mode === "UPLOAD" ? "mode-active" : "mode-idle";
    $("btnTtModeManual").className = mode === "MANUAL" ? "mode-active" : "mode-idle";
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

  function renderRoomsTab() {
    $("rmDefaultPattern").value = App.state.ui.defaultPattern || "VERTICAL_CONT";
    $("rmFlipRooms").value = App.state.ui.flipRooms || "YES";
    $("rmAntiAdjacent").value = App.state.ui.antiAdjacent || "YES";
    if ($("rmDistMode")) $("rmDistMode").value = App.state.ui.rmDistMode || "SEQUENTIAL_FILL";
    if ($("rmVocMode")) $("rmVocMode").value = App.state.ui.rmVocMode || "NORMAL_TAG";
    if ($("rmAvoidOrphan")) $("rmAvoidOrphan").value = App.state.ui.rmAvoidOrphan || "YES";

    var dates = App.getUniqueExamDates();
    var dSel = $("rmCheckDate");
    dSel.innerHTML = dates.map(function (d) { return "<option value='" + esc(d) + "'>" + esc(d) + "</option>"; }).join("") || "<option value=''>No Dates</option>";
    if (dates.indexOf(App.state.ui.prDate) !== -1) dSel.value = App.state.ui.prDate;
    else if (dates.length) dSel.value = dates[0];
    var activeDate = dSel.value || "";

    var allCls = [];
    App.state.classes.forEach(function (c) { if (allCls.indexOf(String(c.cls)) === -1) allCls.push(String(c.cls)); });

    $("roomTableBody").innerHTML = App.state.rooms.map(function (rm, idx) {
      var rows = Math.max(1, parseInt(rm.rows, 10) || 7);
      var cols = Math.max(1, parseInt(rm.cols, 10) || 5);
      var cap = rows * cols;
      var maxS = (parseInt(rm.maxSeats, 10) > 0 && parseInt(rm.maxSeats, 10) <= cap) ? parseInt(rm.maxSeats, 10) : cap;
      var isSkipped = App.isRoomSkippedForDate(activeDate, rm.name);
      var invC = rm.invigCount || "AUTO";

      if (!Array.isArray(rm.colClasses)) rm.colClasses = [];
      while (rm.colClasses.length < cols) rm.colClasses.push(allCls[rm.colClasses.length % Math.max(1, allCls.length)] || "6");
      rm.colClasses = rm.colClasses.slice(0, cols);

      var configCell = "";
      if (isSkipped) {
        configCell = "<span style='font-size:12px;color:var(--red);font-weight:700;'>⛔ " + esc(App.formatShortDate(activeDate)) + " हेतु बंद (Skipped)</span>";
      } else if (rm.mode === "AUTO") {
        configCell = "<span style='font-size:12px;color:var(--green);font-weight:700;'>Auto: टाइम-टेबल व स्मार्ट संतुलन</span>";
      } else if (rm.mode === "MANUAL_PAIR") {
        configCell = "<input type='text' data-ridx='" + idx + "' data-rkey='pair' value='" + esc(rm.pair || "9,11") + "' placeholder='9,11 या 7,9,11' />";
      } else {
        configCell = "<div class='line-wrap'>" + rm.colClasses.map(function (cc, ci) {
          var opts = "<option value='EMPTY'" + (cc === "EMPTY" ? " selected" : "") + ">Blank</option>" +
            allCls.map(function (cl) { return "<option value='" + esc(cl) + "'" + (cc === cl ? " selected" : "") + ">Cl-" + esc(cl) + "</option>"; }).join("");
          return "<div class='line-chip'><span>Col " + (ci + 1) + "</span><select data-rcol='" + idx + "' data-ci='" + ci + "'>" + opts + "</select></div>";
        }).join("") + "</div>";
      }

      return "<tr class='" + (isSkipped ? "row-skipped" : "") + "'>" +
        "<td style='text-align:center;'><input type='checkbox' data-rskip='" + idx + "'" + (isSkipped ? " checked" : "") + " style='width:auto;min-height:auto;cursor:pointer;' title='इस तारीख़ के लिए इस कक्ष को बंद करें' /></td>" +
        "<td><input type='text' data-ridx='" + idx + "' data-rkey='name' value='" + esc(rm.name) + "' /></td>" +
        "<td><input type='text' data-ridx='" + idx + "' data-rkey='wing' value='" + esc(rm.wing || "Main") + "' /></td>" +
        "<td><div class='stepper-box'>" +
          "<button class='btn-step' type='button' data-rstep-idx='" + idx + "' data-rstep-delta='-1'>−</button>" +
          "<input type='number' min='1' max='150' data-ridx='" + idx + "' data-rkey='maxSeats' value='" + maxS + "' />" +
          "<button class='btn-step' type='button' data-rstep-idx='" + idx + "' data-rstep-delta='1'>+</button>" +
        "</div></td>" +
        "<td><input type='number' min='1' max='30' data-ridx='" + idx + "' data-rkey='rows' value='" + rows + "' /></td>" +
        "<td><input type='number' min='1' max='15' data-ridx='" + idx + "' data-rkey='cols' value='" + cols + "' /></td>" +
        "<td><select data-ridx='" + idx + "' data-rkey='invigCount' title='इस कक्ष में वीक्षक संख्या'>" +
          "<option value='AUTO'" + (invC === "AUTO" ? " selected" : "") + ">Auto</option>" +
          "<option value='1'" + (invC === "1" ? " selected" : "") + ">1</option>" +
          "<option value='2'" + (invC === "2" ? " selected" : "") + ">2</option>" +
        "</select></td>" +
        "<td><select data-ridx='" + idx + "' data-rkey='mode'>" +
          "<option value='AUTO'" + (rm.mode === "AUTO" ? " selected" : "") + ">AUTO</option>" +
          "<option value='MANUAL_PAIR'" + (rm.mode === "MANUAL_PAIR" ? " selected" : "") + ">MANUAL Pair</option>" +
          "<option value='MANUAL_COLS'" + (rm.mode === "MANUAL_COLS" ? " selected" : "") + ">MANUAL Cols</option>" +
        "</select></td>" +
        "<td>" + configCell + "</td>" +
        "<td><button class='btn-del' type='button' data-rdel='" + idx + "'>×</button></td>" +
        "</tr>";
    }).join("");

    renderRoomCalcSummary();
  }

  function renderRoomCalcSummary() {
    var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || App.getUniqueExamDates()[0] || "";
    var activeCap = 0, skippedCount = 0;
    App.state.rooms.forEach(function (r) {
      if (App.isRoomSkippedForDate(dVal, r.name)) { skippedCount++; return; }
      var g = (parseInt(r.rows, 10) || 7) * (parseInt(r.cols, 10) || 5);
      activeCap += ((parseInt(r.maxSeats, 10) > 0 && parseInt(r.maxSeats, 10) <= g) ? parseInt(r.maxSeats, 10) : g);
    });

    var s1 = App.allocateShiftSeating(dVal, "प्रथम पारी", App.state.ui.defaultPattern || "VERTICAL_CONT");
    var s2 = App.allocateShiftSeating(dVal, "द्वितीय पारी", App.state.ui.defaultPattern || "VERTICAL_CONT");
    var used1 = s1.roomsOut.filter(function (x) { return x.count > 0; }).length;
    var used2 = s2.roomsOut.filter(function (x) { return x.count > 0; }).length;
    var overflow = s1.remaining > 0 || s2.remaining > 0;

    $("roomCalcSummary").innerHTML =
      "<div class='" + (overflow ? "err-box" : "info-box") + "'>" +
        "<div><strong>सक्रिय क्षमता (" + esc(dVal) + "):</strong> " + activeCap + " सीटें (" + (App.state.rooms.length - skippedCount) + " कक्ष सक्रिय" + (skippedCount ? (", " + skippedCount + " बंद") : "") + ")</div>" +
        "<div><strong>प्रथम पारी:</strong> " + s1.totalEligible + " छात्र | बैठे: " + s1.totalSeated + " | प्रयुक्त कक्ष: " + used1 + (s1.remaining ? (" | ⚠️ शेष: " + s1.remaining) : " | ✅ पूर्ण") + "</div>" +
        "<div><strong>द्वितीय पारी:</strong> " + s2.totalEligible + " छात्र | बैठे: " + s2.totalSeated + " | प्रयुक्त कक्ष: " + used2 + (s2.remaining ? (" | ⚠️ शेष: " + s2.remaining) : " | ✅ पूर्ण") + "</div>" +
      "</div>";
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

    $("prDateLabel").value = App.state.ui.prDateLabel || "";
    $("prShift").value = App.state.ui.prShift || "प्रथम पारी";
    $("prPattern").value = App.state.ui.prPattern || App.state.ui.defaultPattern || "VERTICAL_CONT";
    $("prFormat").value = App.state.ui.prFormat || "ROOMS_COMBINED";
    $("prRoomPageBreak").value = App.state.ui.prRoomPageBreak || "YES";
    $("prShowClassTag").value = App.state.ui.prShowClassTag || "NO";
    if ($("prLogoMode")) $("prLogoMode").value = App.state.ui.prLogoMode || "BUILTIN";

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

  function renderLogoHeader(innerHtml, small) {
    var logoSrc = App.getActiveLogoSrc();
    if (!logoSrc) return "<div class='sheet-title-center'>" + innerHtml + "</div>";
    return "<div class='sheet-head-with-logo'>" +
      "<img class='" + (small ? "print-logo-sm" : "print-logo-img") + "' src='" + logoSrc + "' alt='Logo' />" +
      "<div class='sheet-title-center' style='margin-bottom:0;'>" + innerHtml + "</div>" +
    "</div>";
  }

  function renderStampHtml(shiftName) {
    var p = App.state.profile;
    var off = App.getShiftOfficers(shiftName || "प्रथम पारी");
    return "<div class='stamp-footer'>" +
      "<div>परीक्षा प्रभारी" + (off.incharge ? ("<br/>" + esc(off.incharge)) : "") + "</div>" +
      (off.superintendent ? ("<div style='text-align:center;'>केन्द्राधीक्षक<br/>" + esc(off.superintendent) + "</div>") : "") +
      "<div class='stamp-right'>PEEO / PRINCIPAL<br/>" + esc(p.schoolEn || p.schoolHi) + "<br/>" +
      esc([p.block, p.district, p.state].filter(Boolean).join(", ")) +
      (p.nic ? ("<br/>NIC CODE: " + esc(p.nic)) : "") +
      "</div></div>";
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
          "<div class='s-meta'>परीक्षार्थी बैठक व्यवस्था — " + esc(alloc.shiftName) + (alloc.timing ? (" (" + esc(alloc.timing) + ")") : "") + "</div>" +
          "<div class='s-room'>" + esc(rd.room.name) + (rd.room.wing ? (" • " + esc(rd.room.wing)) : "") + "</div>"
        ) +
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
    var logoSrc = App.getActiveLogoSrc();
    var shiftsArr = [alloc1, alloc2];

    function renderHalfShift(al, rIdx) {
      var rd = al.roomsOut[rIdx];
      if (!rd || rd.count === 0) {
        return "<div class='combined-shift-half'>" +
          "<div class='combined-shift-bar'><span>" + esc(al.shiftName) + (al.timing ? (" (" + esc(al.timing) + ")") : "") + "</span><span>आवंटित: 0</span></div>" +
          "<div style='text-align:center;font-size:11.5px;color:#475569;padding:8px 4px;'>इस पारी में इस कक्ष में कोई परीक्षार्थी आवंटित नहीं है।</div>" +
        "</div>";
      }
      var denseCls = rd.rows >= 9 ? " dense-grid" : "";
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
          "<span>" + esc(al.shiftName) + (al.timing ? (" • " + esc(al.timing)) : "") + "</span>" +
          "<span>कुल छात्र: " + rd.count + " / " + rd.maxSeats + (rd.singleClassWarn ? " • ⚠️ एकल कक्षा" : "") + "</span>" +
        "</div>" +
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
      return "<div class='print-sheet combined-room-sheet" + pageBreakCls + "'>" +
        "<div class='combined-room-header'>" +
          "<div style='display:flex;align-items:center;gap:8px;'>" +
            (logoSrc ? ("<img class='print-logo-sm' src='" + logoSrc + "' alt='Logo' />") : "") +
            "<div>" +
              "<div class='cr-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
              "<div class='cr-meta'>" + esc(p.exam) + " • दिनांक: " + esc(dispDate) + " • प्रथम एवं द्वितीय पारी संयुक्त बैठक व्यवस्था</div>" +
            "</div>" +
          "</div>" +
          "<div class='cr-badge'>" + esc(rm.name) + (rm.wing ? (" • " + esc(rm.wing)) : "") + "</div>" +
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
      "<div class='stamp-footer' style='margin-top:34px;'><div>परीक्षा प्रभारी" + (off.incharge ? ("<br/>" + esc(off.incharge)) : "") + "</div>" +
      "<div>केन्द्राधीक्षक" + (off.superintendent ? ("<br/>" + esc(off.superintendent)) : "") + "</div>" +
      "<div style='text-align:center;'>" + esc(off.principal) + "<br/>ब्लॉक " + esc(p.block) + ", " + esc(p.district) + ", " + esc(p.state) +
      (p.nic ? ("<br/>NIC CODE: " + esc(p.nic)) : "") + "</div></div></div>";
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

    var list = roster.filter(function (r) {
      return String(r.cls) === cls && String(r.sec || "A") === sub && !r.nso;
    }).map(function (r) {
      return { roll: String(r.roll || ""), numRoll: parseInt(r.roll, 10) || 0, name: r.name || "", father: r.father || "" };
    });

    if (!list.length) {
      var cRow = App.state.classes.find(function (c) { return String(c.cls) === cls && String(c.sec || "A") === sub; });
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
        list = rolls.map(function (rk) { return { roll: String(rk), numRoll: parseInt(rk, 10) || 0, name: "", father: "" }; });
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

    return "<div class='print-sheet allow-break'>" +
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

  // 11. ROOM-WISE STUDENT ATTENDANCE & SIGNATURE SHEET
  function buildRoomAttendanceHtml(alloc, dispDate) {
    var p = App.state.profile;
    var pageBreakCls = App.state.ui.prRoomPageBreak === "YES" ? " page-break-room" : "";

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
        var clsDisp = st.cls + (st.sec ? ("-" + st.sec) : "") + (st.trade ? (" (" + App.shortTradeTag(st.trade) + ")") : "");
        return "<tr>" +
          "<td>" + (idx + 1) + "</td>" +
          "<td>" + esc(item.seat) + "</td>" +
          "<td><strong>" + esc(st.roll) + "</strong></td>" +
          "<td>" + esc(clsDisp) + "</td>" +
          "<td style='text-align:left;'>" + esc(st.name || "") + "</td>" +
          "<td></td><td></td>" +
        "</tr>";
      }).join("");

      return "<div class='print-sheet allow-break" + pageBreakCls + "'>" +
        renderLogoHeader(
          "<div class='s-school'>" + esc(p.schoolHi || p.schoolEn) + "</div>" +
          "<div class='s-exam'>कक्ष-वार परीक्षार्थी उपस्थिति एवं हस्ताक्षर पत्रक (" + esc(p.exam) + ")</div>" +
          "<div class='s-meta'>दिनांक: <strong>" + esc(dispDate) + "</strong> • पारी: <strong>" + esc(alloc.shiftName) + "</strong> • कक्ष: <strong>" + esc(rd.room.name) + "</strong> (कुल: " + rd.count + ")</div>",
          true
        ) +
        "<table class='official-table compact-tt-table'>" +
          "<thead><tr><th style='width:34px;'>क्र.</th><th style='width:54px;'>सीट</th><th style='width:72px;'>रोल नं.</th><th style='width:78px;'>कक्षा/ट्रेड</th><th>विद्यार्थी का नाम</th><th style='width:95px;'>उत्तर-पुस्तिका क्र.</th><th style='width:110px;'>परीक्षार्थी हस्ताक्षर</th></tr></thead>" +
          "<tbody>" + trs + "</tbody>" +
        "</table>" +
        "<div style='display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px;font-size:11.5px;font-weight:700;'>" +
          "<span>पंजीकृत: " + rd.count + "</span><span>उपस्थित: ________</span><span>अनुपस्थित: ________</span><span>अनुपस्थित रोल नं.: _____________________</span><span>ह० कक्ष वीक्षक: _______________</span>" +
        "</div>" +
      "</div>";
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

  function renderPrintOutput() {
    var dVal = $("prDate").value, shVal = $("prShift").value, pat = $("prPattern").value, fmt = $("prFormat").value;
    App.state.ui.prDate = dVal; App.state.ui.prDateLabel = $("prDateLabel").value;
    App.state.ui.prShift = shVal; App.state.ui.prPattern = pat; App.state.ui.prFormat = fmt;
    App.state.ui.prRoomPageBreak = $("prRoomPageBreak").value; App.state.ui.prShowClassTag = $("prShowClassTag").value;
    if ($("prLogoMode")) App.state.ui.prLogoMode = $("prLogoMode").value;
    App.saveState(false);

    var isAward = (fmt === "AWARD_LIST");
    if ($("awardListControls")) $("awardListControls").style.display = isAward ? "flex" : "none";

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
      $("prSummaryBar").innerHTML = "<div>📋 <strong>परीक्षा परिणाम अङ्क सूची मोड सक्रिय</strong> — NSO छात्र स्वतः बाहर हैं। 2-इन-1 कटिंग में आगे-पीछे (Duplex) प्रिंट करने पर पीछे के दोनों भाग (37–78) अपने-आप सही मेल खाएँगे।</div>";
      $("printOutputArea").innerHTML = buildAwardListHtml();
      return;
    }

    if (fmt === "COMBINED_TT") {
      $("prSummaryBar").innerHTML = "<div>📅 <strong>संयुक्त समय-सारणी एवं परीक्षार्थी संख्या (कक्षा 6–12)</strong> — सभी परीक्षा तिथियों व दोनों पारियों का एकीकृत सारांश।</div>";
      $("printOutputArea").innerHTML = buildCombinedTimetableHtml();
      return;
    }

    var effectiveBoth = (shVal === "BOTH" || fmt === "ROOMS_COMBINED" || fmt === "SLIPS");
    var shifts = effectiveBoth ? ["प्रथम पारी", "द्वितीय पारी"] : [shVal];
    var allocs = shifts.map(function (sh) { return App.allocateShiftSeating(dVal, sh, pat); });
    var dispDate = formatDisplayDate(dVal);

    $("prSummaryBar").innerHTML = allocs.map(function (al) {
      var tradeKeys = al.vocTradeTotals ? Object.keys(al.vocTradeTotals) : [];
      var tradeInfo = tradeKeys.length ? (" | <strong>ट्रेड पेपर:</strong> " + tradeKeys.map(function (tk) { return esc(tk) + "(" + al.vocTradeTotals[tk] + ")"; }).join(", ")) : "";
      var unlWarn = al.vocUnlinkedCount > 0 ? (" | <span style='color:var(--amber);'>ℹ️ " + al.vocUnlinkedCount + " छात्र SRNO पर (Roll .xls अपलोड करें)</span>") : "";
      return "<div><strong>" + esc(al.shiftName) + ":</strong> कक्षाएँ [" + esc(al.activeClasses.join(", ") || "—") + "] | कुल " + al.totalEligible + " | बैठे " + al.totalSeated +
        (al.remaining > 0 ? (" | <span style='color:var(--red);'>⚠️ शेष " + al.remaining + "</span>") : " | ✅ पूर्ण") + tradeInfo + unlWarn + "</div>";
    }).join("");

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
    else if (fmt === "BUNDLE_SLIP") outHtml = allocs.map(function (al) { return buildBundleSlipsHtml(al, dispDate); }).join("");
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
      "<style>body{background:#fff!important;padding:12px!important;}.print-bar{position:sticky;top:0;background:#0f294a;color:#fff;padding:10px;border-radius:8px;margin-bottom:12px;display:flex;gap:8px;justify-content:center;align-items:center;}@media print{.print-bar{display:none!important;}}</style></head><body>" +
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
    var txt = "📚 *राजस्थान राजकीय विद्यालय परीक्षा बैठक व्यवस्था, अंक सूची एवं वीक्षण ड्यूटी सिस्टम (निःशुल्क)*\n" +
      "✅ शाला दर्पण BGT.pdf, Roll List व Format 7A का सीधा सपोर्ट\n" +
      "✅ 1 A4 पर दोनों पारियों का कक्ष चार्ट, मार्केट साइज/A4 अंक सूची, बंडल पर्ची, प्रश्न-पत्र चेकलिस्ट व कैडर-वार वीक्षण ड्यूटी आदेश\n" +
      "✅ 100% सुरक्षित व ऑफलाइन\n" +
      (link ? ("\n🔗 लिंक: " + link + "\n") : "") +
      "\n— धीरज कुमार यादव (व्याख्याता रसायन विज्ञान, म.गा.रा.वि. देवल खास, डूंगरपुर)";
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
        $("prDateLabel").value = grpBtn.getAttribute("data-dgrp-label");
        renderPrintOutput();
        App.showToast("संयुक्त दिनांक समूह लागू हो गया!");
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
    on("btnTtModeUpload", "click", function () { App.state.ui.ttMode = "UPLOAD"; renderTimetableTab(); });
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

    // Tab 5: Rooms, Date-wise Skip, Stepper & Smart Modes
    on("rmCheckDate", "change", function () { App.state.ui.prDate = this.value; renderRoomsTab(); });
    on("rmDefaultPattern", "change", function () { App.state.ui.defaultPattern = this.value; App.state.ui.prPattern = this.value; App.saveState(false); renderRoomCalcSummary(); });
    on("rmFlipRooms", "change", function () { App.state.ui.flipRooms = this.value; App.saveState(false); renderRoomCalcSummary(); });
    on("rmAntiAdjacent", "change", function () { App.state.ui.antiAdjacent = this.value; App.saveState(false); renderRoomCalcSummary(); });
    on("rmDistMode", "change", function () { App.state.ui.rmDistMode = this.value; App.saveState(false); renderRoomCalcSummary(); });
    on("rmVocMode", "change", function () { App.state.ui.rmVocMode = this.value; App.saveState(false); renderRoomCalcSummary(); });
    on("rmAvoidOrphan", "change", function () { App.state.ui.rmAvoidOrphan = this.value; App.saveState(false); renderRoomCalcSummary(); });

    on("btnAllRoomsAuto", "click", function () { App.state.rooms.forEach(function (r) { r.mode = "AUTO"; }); App.saveState(false); App.renderAll(); App.showToast("सभी कक्ष AUTO मोड में सेट हो गए!"); });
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
    on("roomTableBody", "change", function (e) {
      var skipIdx = e.target.getAttribute("data-rskip");
      if (skipIdx !== null) {
        var dVal = ($("rmCheckDate") && $("rmCheckDate").value) || "";
        var rmObj = App.state.rooms[Number(skipIdx)];
        if (rmObj && dVal) {
          App.toggleRoomSkipForDate(dVal, rmObj.name, e.target.checked);
          App.saveState(false); renderRoomsTab();
        }
        return;
      }
      var rIdx = e.target.getAttribute("data-ridx"), rKey = e.target.getAttribute("data-rkey");
      if (rIdx !== null && rKey) {
        var rm = App.state.rooms[Number(rIdx)];
        if (rKey === "maxSeats") {
          rm.maxSeats = Math.max(1, parseInt(e.target.value, 10) || 1);
          var autoG = App.suggestAutoGrid(rm.maxSeats);
          rm.rows = autoG.rows; rm.cols = autoG.cols;
        } else if (rKey === "rows" || rKey === "cols") {
          rm[rKey] = Math.max(1, parseInt(e.target.value, 10) || 1);
          rm.maxSeats = rm.rows * rm.cols;
        } else { rm[rKey] = e.target.value; }
        App.saveState(false); App.renderAll(); return;
      }
      var colRoom = e.target.getAttribute("data-rcol"), colIdx = e.target.getAttribute("data-ci");
      if (colRoom !== null && colIdx !== null) {
        App.state.rooms[Number(colRoom)].colClasses[Number(colIdx)] = e.target.value;
        App.saveState(false); renderRoomCalcSummary();
      }
    });
    on("roomTableBody", "click", function (e) {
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
      if (dIdx !== null) { App.state.rooms.splice(Number(dIdx), 1); App.saveState(false); App.renderAll(); }
    });

    // Tab 6: Print Center & Award List
    ["prDate", "prDateLabel", "prShift", "prPattern", "prFormat", "prRoomPageBreak", "prShowClassTag", "prLogoMode",
     "awClassSec", "awLayout", "awExamType", "awMarksCols", "awShowFather"].forEach(function (id) {
      on(id, "change", renderPrintOutput);
      if (id === "prDateLabel") on(id, "input", renderPrintOutput);
    });
    ["awSubject", "awMaxMarks", "awPassMarks"].forEach(function (id) {
      on(id, "input", renderPrintOutput);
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
    on("btnPrintDutyOrder", "click", function () {
      App.state.ui.prFormat = "DUTY_ORDER";
      App.saveState(false);
      App.switchTab("print");
      safePrintDocument(false);
    });
  }

  function boot() {
    try {
      bindEvents();
      App.renderAll();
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
