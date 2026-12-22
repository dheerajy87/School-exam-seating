(function (App) {
  "use strict";

  App.Parsers = {};

  function ensurePdfWorker() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
  }

  App.Parsers.parseDelimited = function (text) {
    var clean = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!clean) return [];
    var firstLine = clean.split(/\r?\n/)[0] || "";
    var sep = firstLine.indexOf("\t") !== -1 ? "\t" : (firstLine.indexOf(";") !== -1 && firstLine.indexOf(",") === -1 ? ";" : ",");
    var rows = [], cur = "", row = [], inQuotes = false;
    for (var i = 0; i < clean.length; i++) {
      var ch = clean[i];
      if (ch === '"') {
        if (inQuotes && clean[i + 1] === '"') { cur += '"'; i++; }
        else { inQuotes = !inQuotes; }
      } else if (ch === sep && !inQuotes) {
        row.push(cur.trim()); cur = "";
      } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
        if (ch === "\r" && clean[i + 1] === "\n") i++;
        row.push(cur.trim());
        if (row.some(function (c) { return c !== ""; })) rows.push(row);
        row = []; cur = "";
      } else { cur += ch; }
    }
    if (cur !== "" || row.length > 0) {
      row.push(cur.trim());
      if (row.some(function (c) { return c !== ""; })) rows.push(row);
    }
    return rows;
  };

  // Extracts both plain text AND <input type="text" value="601"> used in Shala Darpan .xls exports
  App.Parsers.parseHtmlTables = function (htmlText) {
    var doc = new DOMParser().parseFromString(htmlText, "text/html");
    var tables = doc.querySelectorAll("table");
    var bestRows = [];
    for (var t = 0; t < tables.length; t++) {
      var trs = tables[t].querySelectorAll("tr"), rows = [];
      for (var r = 0; r < trs.length; r++) {
        var cells = trs[r].querySelectorAll("th, td"), vals = [];
        for (var c = 0; c < cells.length; c++) {
          var cellTxt = (cells[c].textContent || "").replace(/\s+/g, " ").trim();
          var visInp = cells[c].querySelector("input:not([type='hidden'])");
          if (!cellTxt && visInp) {
            cellTxt = String(visInp.getAttribute("value") || visInp.value || "").trim();
          }
          vals.push(cellTxt);
        }
        if (vals.some(function (v) { return v !== ""; })) rows.push(vals);
      }
      if (rows.length > bestRows.length) bestRows = rows;
    }
    return bestRows;
  };

  App.Parsers.extractRowsFromAnyText = function (rawText) {
    if (!rawText || rawText.indexOf("\0") !== -1) return [];
    if (/<table[\s>]/i.test(rawText) && /<tr[\s>]/i.test(rawText)) return App.Parsers.parseHtmlTables(rawText);
    return App.Parsers.parseDelimited(rawText);
  };

  App.Parsers.extractPdfLines = function (arrayBuffer) {
    ensurePdfWorker();
    if (!window.pdfjsLib) {
      return Promise.reject(new Error("PDF रीडर लोड नहीं हो सका (इंटरनेट जाँचें)"));
    }
    return window.pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise.then(function (pdf) {
      var pagePromises = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        (function (pageNo) {
          pagePromises.push(pdf.getPage(pageNo).then(function (page) {
            return page.getTextContent().then(function (tc) {
              var byY = {};
              tc.items.forEach(function (it) {
                var str = String(it.str || "").trim();
                if (!str) return;
                var y = Math.round((it.transform && it.transform[5] ? it.transform[5] : 0) / 3) * 3;
                var x = it.transform && it.transform[4] ? it.transform[4] : 0;
                if (!byY[y]) byY[y] = [];
                byY[y].push({ x: x, str: str });
              });
              var ys = Object.keys(byY).map(Number).sort(function (a, b) { return b - a; });
              return ys.map(function (y) {
                byY[y].sort(function (a, b) { return a.x - b.x; });
                return byY[y].map(function (o) { return o.str; }).join(" ");
              });
            });
          }));
        })(p);
      }
      return Promise.all(pagePromises).then(function (pagesLines) {
        var all = [];
        pagesLines.forEach(function (pl) { all = all.concat(pl); });
        return all;
      });
    });
  };

  App.Parsers.readUniversalFileRows = function (file) {
    var fname = String(file.name || "").toLowerCase();
    return new Promise(function (resolve, reject) {
      if (/\.pdf$/i.test(fname)) {
        var pr = new FileReader();
        pr.onerror = function () { reject(new Error("PDF फाइल पढ़ी नहीं जा सकी।")); };
        pr.onload = function () {
          App.Parsers.extractPdfLines(pr.result).then(function (lines) {
            resolve({ kind: "pdf", lines: lines, rows: lines.map(function (l) { return l.split(/\s{2,}|\t+/); }) });
          }).catch(reject);
        };
        pr.readAsArrayBuffer(file);
        return;
      }
      if (/\.xlsx$/i.test(fname)) {
        if (!window.XLSX) { reject(new Error(".xlsx पढ़ने के लिए इंटरनेट चाहिए या फाइल को .csv में सेव करें।")); return; }
        var xr = new FileReader();
        xr.onerror = function () { reject(new Error("Excel फाइल पढ़ी नहीं जा सकी।")); };
        xr.onload = function () {
          try {
            var wb = window.XLSX.read(new Uint8Array(xr.result), { type: "array" });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
            resolve({ kind: "xlsx", rows: rows, lines: rows.map(function (r) { return r.join(" "); }) });
          } catch (err) { reject(err); }
        };
        xr.readAsArrayBuffer(file);
        return;
      }
      var tr = new FileReader();
      tr.onerror = function () { reject(new Error("फाइल पढ़ी नहीं जा सकी।")); };
      tr.onload = function () {
        var txt = String(tr.result || "");
        if (txt.indexOf("\0") === -1) {
          var rows = App.Parsers.extractRowsFromAnyText(txt);
          if (rows.length >= 2) {
            resolve({ kind: "text", rows: rows, lines: rows.map(function (r) { return r.join(" "); }) });
            return;
          }
        }
        if (window.XLSX && /\.xls$/i.test(fname)) {
          var br = new FileReader();
          br.onload = function () {
            try {
              var wb = window.XLSX.read(new Uint8Array(br.result), { type: "array" });
              var ws = wb.Sheets[wb.SheetNames[0]];
              var r2 = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
              resolve({ kind: "xls", rows: r2, lines: r2.map(function (r) { return r.join(" "); }) });
            } catch (e2) { reject(new Error("मान्य फ़ाइल नहीं है।")); }
          };
          br.readAsArrayBuffer(file);
        } else {
          reject(new Error("फ़ाइल में मान्य तालिका नहीं मिली।"));
        }
      };
      tr.readAsText(file);
    });
  };

  App.Parsers.detectClassNumber = function (str) {
    var s = String(str || "").toUpperCase().trim();
    var map = { "VI": "6", "VII": "7", "VIII": "8", "IX": "9", "X": "10", "XI": "11", "XII": "12" };
    if (map[s]) return map[s];
    var m = s.match(/\b(12|11|10|9|8|7|6|5|4|3|2|1)\b/);
    if (m) return m[1];
    var m2 = s.match(/(12|11|10|9|8|7|6)(?:TH|ST|ND|RD)?/i);
    return m2 ? m2[1] : "";
  };

  App.Parsers.normalizeDate = function (raw) {
    var cleaned = String(raw || "").replace(/\(.*?\)/g, "").trim();
    var m = cleaned.match(/^(\d{1,2})[\.\-\/](\d{1,2})[\.\-\/](\d{4})$/);
    if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    var iso = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return iso ? cleaned : "";
  };

  function findCol(hLow, keys, excludeKeys) {
    for (var k = 0; k < keys.length; k++) {
      for (var i = 0; i < hLow.length; i++) {
        if (hLow[i].trim() === keys[k]) return i;
      }
    }
    for (var k2 = 0; k2 < keys.length; k2++) {
      for (var j = 0; j < hLow.length; j++) {
        if (hLow[j].indexOf(keys[k2]) !== -1) {
          var excluded = excludeKeys && excludeKeys.some(function (ex) { return hLow[j].indexOf(ex) !== -1; });
          if (!excluded) return j;
        }
      }
    }
    return -1;
  }

  // 1. BGT.pdf / Excel Parser (With Upload Safety Shield: Confirm + Undo Snapshot)
  App.Parsers.handleBgtUpload = function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var msgEl = App.$("bgtUploadMsg");
    msgEl.textContent = "BGT फ़ाइल पढ़ी जा रही है...";

    App.Parsers.readUniversalFileRows(file).then(function (res) {
      var fullText = res.lines.join("\n");
      var metaUpdated = [];
      var mSchool = fullText.match(/([A-Z][A-Z0-9\s\.\-&]{5,})\s*\((\d{5,7})\)/);
      var mUdise = fullText.match(/\((\d{11})\)/);
      var mDist = fullText.match(/District\s*([A-Za-z ]+?)\s*Block\s*([A-Za-z ]+?)\s*(?:Village|\n|$)/i);
      var mSess = fullText.match(/Session\s*[:\-]?\s*(\d{4}-\d{2,4})/i);

      var parsedClasses = {};
      res.lines.forEach(function (line) {
        var cleaned = String(line || "")
          .replace(/(^|\s)[A-Za-z](?=\d)/g, "$1")
          .replace(/(\d)[A-Za-z](?=\s|$)/g, "$1");
        var nums = (cleaned.match(/\d+/g) || []).map(Number);
        if (nums.length >= 20) {
          var sr = nums[0], cls = nums[1];
          if (sr >= 1 && sr <= 20 && cls >= 6 && cls <= 12) {
            var b, g, t;
            if (nums.length >= 23) { b = nums[17]; g = nums[18]; t = nums[19]; }
            else { b = nums[nums.length - 3]; g = nums[nums.length - 2]; t = nums[nums.length - 1]; }
            if (b + g === t) parsedClasses[String(cls)] = { boys: b, girls: g, total: t };
          }
        } else if (nums.length >= 4 && nums.length <= 6) {
          var cSimple = nums[0];
          if (cSimple >= 6 && cSimple <= 12 && nums[1] + nums[2] === nums[3]) {
            parsedClasses[String(cSimple)] = { boys: nums[1], girls: nums[2], total: nums[3] };
          }
        }
      });

      var foundKeys = Object.keys(parsedClasses).sort(function (a, b) { return Number(a) - Number(b); });
      if (!foundKeys.length) {
        msgEl.textContent = "⚠️ BGT तालिका से कक्षा 6–12 का डेटा नहीं मिला। कृपया शाला दर्पण की डिजिटल BGT.pdf या CSV चुनें।";
        App.showToast("BGT डेटा नहीं निकल सका।");
        ev.target.value = "";
        return;
      }

      var grandTotal = 0;
      var clsBreakdown = foundKeys.map(function (ck) {
        grandTotal += parsedClasses[ck].total;
        return "कक्षा " + ck + ": " + parsedClasses[ck].total;
      }).join(", ");

      var confirmMsg = "📋 BGT अपलोड सारांश:\n" +
        (mSchool ? ("विद्यालय: " + mSchool[1].trim() + " (NIC: " + mSchool[2].trim() + ")\n") : "") +
        "कक्षा 6–12 कुल छात्र: " + grandTotal + "\n(" + clsBreakdown + ")\n" +
        "नोट: कक्षा 1–5 को स्वतः छोड़ा गया है।\n\nक्या यह डेटा लागू करें? (गलती होने पर ऊपर '↩️ Undo' उपलब्ध रहेगा)";

      if (!confirm(confirmMsg)) {
        msgEl.textContent = "BGT अपलोड रद्द किया गया।";
        ev.target.value = "";
        return;
      }

      if (App.pushUndoSnapshot) App.pushUndoSnapshot("BGT अपलोड से पूर्व");

      if (mSchool) {
        App.state.profile.schoolEn = mSchool[1].trim();
        if (!App.state.profile.schoolHi) App.state.profile.schoolHi = mSchool[1].trim();
        if (!App.state.profile.peeo) App.state.profile.peeo = mSchool[1].trim();
        App.state.profile.nic = mSchool[2].trim();
        metaUpdated.push("NIC: " + App.state.profile.nic);
      }
      if (mUdise) { App.state.profile.udise = mUdise[1]; metaUpdated.push("UDISE: " + mUdise[1]); }
      if (mDist) {
        App.state.profile.district = mDist[1].trim();
        App.state.profile.block = mDist[2].trim();
      }
      if (mSess) App.state.profile.session = mSess[1].trim();

      foundKeys.forEach(function (ck) {
        var info = parsedClasses[ck];
        var sameRows = App.state.classes.filter(function (c) { return String(c.cls) === ck; });
        if (sameRows.length === 1) {
          sameRows[0].boys = info.boys;
          sameRows[0].girls = info.girls;
          sameRows[0].bgtTotal = info.total;
          if (!sameRows[0].end && sameRows[0].start > 0 && info.total > 0) {
            sameRows[0].end = sameRows[0].start + info.total - 1;
          }
        } else if (sameRows.length > 1) {
          sameRows[0].bgtTotal = info.total;
        } else {
          var st = parseInt(ck, 10) * 100 + 1;
          App.state.classes.push({
            cls: ck, sec: "A", boys: info.boys, girls: info.girls, bgtTotal: info.total,
            start: st, end: st + Math.max(0, info.total - 1), nso: "", exactRolls: null
          });
        }
      });

      App.state.classes.sort(function (a, b) { return (parseInt(a.cls, 10) - parseInt(b.cls, 10)) || String(a.sec).localeCompare(String(b.sec)); });
      if (App.syncVocationalWithRoster) App.syncVocationalWithRoster();
      App.saveState(false);
      App.renderAll();
      msgEl.textContent = "✅ BGT लोड: कक्षा " + foundKeys.join(", ") + " • कुल " + grandTotal + " छात्र" + (metaUpdated.length ? (" (" + metaUpdated.join(", ") + ")") : "") + "।";
      App.showToast("BGT से " + grandTotal + " छात्रों (6–12) का डेटा भर गया!");
      ev.target.value = "";
    }).catch(function (err) {
      msgEl.textContent = "⚠️ " + (err && err.message ? err.message : "BGT फ़ाइल पढ़ी नहीं जा सकी।");
      App.showToast("BGT पढ़ने में समस्या आई।");
      ev.target.value = "";
    });
  };

  // 2. Smart NSO Dummy Series Detector (001, 02, 101 inside 601/621 series)
  App.Parsers.isDummyNsoRoll = function (rollStr, mainClusterMedian) {
    if (App.state.ui.nsoDummyFilterOn === "NO") return false;
    var s = String(rollStr || "").trim();
    if (!s) return false;
    if (/^0\d+/.test(s)) return true;
    var n = parseInt(s, 10);
    if (isNaN(n)) return false;
    var dummyMax = Math.max(0, parseInt(App.state.ui.nsoDummyMax, 10) || 200);
    if (mainClusterMedian >= 400 && n <= dummyMax) return true;
    if (mainClusterMedian >= 500 && n < mainClusterMedian - 250) return true;
    return false;
  };

  // 3. Student Roll Uploader (Shala Darpan .xls / .xlsx / .csv / .pdf)
  App.Parsers.processStudentUploadFile = function (file, forcedClass, forcedSec) {
    var statusEl = App.$("sdUploadMsg");
    statusEl.textContent = "रोल नंबर फ़ाइल पढ़ी जा रही है...";

    App.Parsers.readUniversalFileRows(file).then(function (res) {
      var rows = res.rows || [];
      if (rows.length < 2) {
        alert("Not Valid File! कृपया मान्य Excel (.xls/.xlsx), CSV या डिजिटल PDF फ़ाइल चुनें।");
        statusEl.textContent = "";
        return;
      }

      var hdrIdx = -1, hLow = [];
      for (var r = 0; r < Math.min(rows.length, 8); r++) {
        var cand = rows[r].map(function (x) { return String(x || "").toLowerCase(); });
        if (cand.some(function (x) { return x.indexOf("name") !== -1 || x.indexOf("नाम") !== -1 || x.indexOf("srno") !== -1 || x.indexOf("roll") !== -1; })) {
          hdrIdx = r; hLow = cand; break;
        }
      }
      if (hdrIdx === -1) { hdrIdx = 0; hLow = rows[0].map(function (x) { return String(x || "").toLowerCase(); }); }

      var cSrno = findCol(hLow, ["srno", "sr no", "s.r.no", "admission no"], ["sr.no"]);
      var cName = findCol(hLow, ["student name", "name", "विद्यार्थी का नाम", "विद्यार्थी", "नाम"], ["father", "guardian", "mother", "पिता", "माता"]);
      var cFather = findCol(hLow, ["father", "guardian", "पिता"]);
      var cGender = findCol(hLow, ["gender", "sex", "लिंग"]);
      var cClass = findCol(hLow, ["class", "कक्षा"]);
      var cRoll = findCol(hLow, ["school exam roll", "roll no", "roll", "रोल"]);
      var cStatus = findCol(hLow, ["status", "remark", "nso", "स्थिति"]);

      var fileDetectedCls = App.Parsers.detectClassNumber(file.name);
      var defaultCls = (forcedClass && forcedClass !== "AUTO") ? forcedClass : (fileDetectedCls || "6");
      var targetSec = (forcedSec || "A").trim() || "A";
      var grouped = {}, skippedLower = 0;

      if (cName === -1 && res.kind === "pdf") {
        var pdfRolls = [];
        res.lines.forEach(function (ln) {
          var ms = ln.match(/\b\d{2,6}\b/g) || [];
          ms.forEach(function (tok) {
            var n = parseInt(tok, 10);
            if (n >= 1 && n <= 99999 && pdfRolls.indexOf(tok) === -1) pdfRolls.push(tok);
          });
        });
        if (pdfRolls.length) {
          grouped[defaultCls] = pdfRolls.map(function (rk, idx) {
            return { cls: defaultCls, sec: targetSec, srno: "", roll: rk, name: "Student " + (idx + 1), father: "", gender: "Male", nso: false };
          });
        }
      } else {
        if (cName === -1 && cRoll === -1) {
          alert("Not Valid File! फ़ाइल में Name या Roll No. कॉलम नहीं मिला।");
          statusEl.textContent = "";
          return;
        }
        for (var i = hdrIdx + 1; i < rows.length; i++) {
          var row = rows[i];
          var nm = cName !== -1 ? String(row[cName] || "").trim() : "";
          var rollRaw = cRoll !== -1 ? String(row[cRoll] || "").replace(/[^\dA-Za-z-]/g, "").trim() : "";
          if (!nm && !rollRaw) continue;
          var clsVal = cClass !== -1 ? App.Parsers.detectClassNumber(row[cClass]) : defaultCls;
          var clsNum = parseInt(clsVal, 10);
          if (clsNum >= 1 && clsNum <= 5) { skippedLower++; continue; }
          if (isNaN(clsNum) || clsNum < 6 || clsNum > 12) clsVal = defaultCls;

          var gRaw = cGender !== -1 ? String(row[cGender] || "").toLowerCase() : "";
          var gender = (gRaw.indexOf("fem") !== -1 || gRaw === "f" || gRaw.indexOf("girl") !== -1 || gRaw.indexOf("छात्रा") !== -1) ? "Female" : "Male";
          var stRaw = cStatus !== -1 ? String(row[cStatus] || "").toLowerCase() : "";
          var isNso = /nso|non.?sitting|absent|drop|tc/.test(stRaw);

          if (!grouped[clsVal]) grouped[clsVal] = [];
          var srnoRaw = cSrno !== -1 ? String(row[cSrno] || "").replace(/[^\d]/g, "").trim() : "";
          grouped[clsVal].push({
            cls: clsVal, sec: targetSec, srno: srnoRaw, roll: rollRaw, name: nm || ("Student " + (grouped[clsVal].length + 1)),
            father: cFather !== -1 ? String(row[cFather] || "").trim() : "", gender: gender, nso: isNso
          });
        }
      }

      var classKeys = Object.keys(grouped);
      if (!classKeys.length) {
        alert("Not Valid File! कक्षा 6–12 का कोई छात्र डेटा नहीं मिला।");
        statusEl.textContent = "";
        return;
      }

      var previewTotal = 0;
      classKeys.forEach(function (ck) { previewTotal += grouped[ck].length; });

      var cMsg = "📋 छात्र रोल सूची अपलोड सारांश:\n" +
        "फ़ाइल: " + file.name + "\n" +
        "कक्षा: " + classKeys.join(", ") + " | सेक्शन: " + targetSec + "\n" +
        "कुल पढ़े गए छात्र: " + previewTotal +
        (skippedLower ? ("\n(कक्षा 1–5 के " + skippedLower + " छात्र स्वतः छोड़े गए)") : "") +
        "\n\nक्या यह सूची अपडेट करें? (गलती होने पर ऊपर '↩️ Undo' से वापस ला सकते हैं)";

      if (!confirm(cMsg)) {
        statusEl.textContent = "रोल सूची अपलोड रद्द किया गया।";
        return;
      }

      if (App.pushUndoSnapshot) App.pushUndoSnapshot("रोल सूची (" + classKeys.join(",") + "-" + targetSec + ") से पूर्व");

      var totalLoaded = 0, totalAutoNso = 0;

      classKeys.forEach(function (ck) {
        var list = grouped[ck];
        var clsNum = parseInt(ck, 10) || 6;
        var hasAnyRoll = list.some(function (x) { return x.roll !== ""; });
        var startNo = clsNum * 100 + 1;

        var rawNums = list.map(function (x) { return parseInt(x.roll, 10); }).filter(function (n) { return !isNaN(n) && n > 0; }).sort(function (a, b) { return a - b; });
        var medianRoll = rawNums.length ? rawNums[Math.floor(rawNums.length / 2)] : startNo;

        var boys = 0, girls = 0, activeRolls = [], nsoRolls = [];
        list.forEach(function (st, idx) {
          if (!hasAnyRoll || !st.roll) st.roll = String(startNo + idx);
          if (!st.nso && App.Parsers.isDummyNsoRoll(st.roll, medianRoll)) {
            st.nso = true;
            totalAutoNso++;
          }
          if (st.nso) { nsoRolls.push(st.roll); }
          else {
            activeRolls.push(st.roll);
            if (st.gender === "Female") girls++; else boys++;
          }
        });

        App.state.roster = App.state.roster.filter(function (x) { return !(x.cls === ck && x.sec === targetSec); });
        list.forEach(function (st) { App.state.roster.push(st); totalLoaded++; });

        activeRolls.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
        var actNums = activeRolls.map(function (r) { return parseInt(r, 10); }).filter(function (n) { return !isNaN(n); });
        var minAct = actNums.length ? actNums[0] : startNo;
        var maxAct = actNums.length ? actNums[actNums.length - 1] : (startNo + activeRolls.length - 1);

        var existing = App.state.classes.find(function (c) { return String(c.cls) === ck && String(c.sec || "A") === targetSec; });
        if (existing) {
          if (!existing.bgtTotal) { existing.boys = boys; existing.girls = girls; }
          existing.start = minAct;
          existing.end = maxAct;
          existing.nso = nsoRolls.join(", ");
          existing.exactRolls = activeRolls.slice();
        } else {
          App.state.classes.push({
            cls: ck, sec: targetSec, boys: boys, girls: girls, bgtTotal: null,
            start: minAct, end: maxAct, nso: nsoRolls.join(", "), exactRolls: activeRolls.slice()
          });
        }
      });

      App.state.classes.sort(function (a, b) { return (parseInt(a.cls, 10) - parseInt(b.cls, 10)) || String(a.sec).localeCompare(String(b.sec)); });
      if (App.syncVocationalWithRoster) App.syncVocationalWithRoster();
      App.saveState(false);
      App.renderAll();
      statusEl.textContent = "✅ " + totalLoaded + " छात्र (कक्षा " + classKeys.join(", ") + " • सेक्शन " + targetSec + ") अपलोड हुए" +
        (totalAutoNso ? (" • " + totalAutoNso + " डमी NSO रोल ऑटो-अलग") : "") +
        (skippedLower ? (" • कक्षा 1–5 के " + skippedLower + " छोड़े गए") : "") + "।";
      App.showToast(totalLoaded + " छात्र लोड हुए!");
    }).catch(function (err) {
      alert("Not Valid File! " + (err && err.message ? err.message : "फ़ाइल पढ़ी नहीं जा सकी।"));
      statusEl.textContent = "";
    });
  };

  // 4. Timetable File Uploader (With Confirm + Undo Snapshot)
  App.Parsers.handleTimetableFile = function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var fname = String(file.name || "").toLowerCase();
    var statusEl = App.$("ttUploadStatus");
    var prevEl = App.$("ttPreviewPane");
    prevEl.style.display = "none"; prevEl.innerHTML = "";

    if (/\.(png|jpg|jpeg|webp)$/i.test(fname)) {
      var imgUrl = URL.createObjectURL(file);
      prevEl.style.display = "block";
      prevEl.innerHTML = "<div style='font-size:12px;font-weight:700;'>Image Preview (देखकर Option 2 से मैन्युअल फ़ीड करें):</div><img src='" + imgUrl + "' alt='Timetable' />";
      statusEl.textContent = "इमेज लोड हो गई। Option 2 (मैन्युअल फ़ीड) या CSV टेम्पलेट से तारीख़ व विषय भरें।";
      ev.target.value = "";
      return;
    }

    if (/\.pdf$/i.test(fname)) {
      var pdfUrl = URL.createObjectURL(file);
      prevEl.style.display = "block";
      prevEl.innerHTML = "<div style='font-size:12px;font-weight:700;'>PDF Preview:</div><iframe src='" + pdfUrl + "'></iframe>";
    }

    App.Parsers.readUniversalFileRows(file).then(function (res) {
      var rows = res.rows || [];
      var hdrIdx = -1, dCol = -1, sCol = -1, tCol = -1, clsCols = [];
      for (var r = 0; r < Math.min(rows.length, 8); r++) {
        var hdr = rows[r];
        dCol = -1; sCol = -1; tCol = -1; clsCols = [];
        for (var c = 0; c < hdr.length; c++) {
          var h = String(hdr[c] || "").trim();
          if (h.indexOf("दिनांक") !== -1 || /date/i.test(h)) dCol = c;
          if (h.indexOf("पारी") !== -1 || /shift/i.test(h)) sCol = c;
          if (h.indexOf("समय") !== -1 || /time/i.test(h)) tCol = c;
          var cm = h.match(/(?:कक्षा|class)\s*(12|11|10|9|8|7|6)\b/i);
          if (cm) clsCols.push({ col: c, cls: cm[1] });
        }
        if (dCol !== -1 && clsCols.length > 0) { hdrIdx = r; break; }
      }

      var extracted = [];
      var noiseRe = /^(—|-|--|अवकाश|अंतराल|इस पारी में कोई परीक्षा नहीं होगी|nil|none)$/i;

      if (hdrIdx !== -1) {
        for (var i = hdrIdx + 1; i < rows.length; i++) {
          var row = rows[i];
          var dVal = App.Parsers.normalizeDate(row[dCol]);
          var shVal = sCol !== -1 ? String(row[sCol] || "").trim() : "प्रथम पारी";
          var tmVal = tCol !== -1 ? String(row[tCol] || "").trim() : "";
          if (!dVal || /अवकाश|अंतराल/.test(shVal)) continue;
          clsCols.forEach(function (cc) {
            var sub = String(row[cc.col] || "").trim();
            if (!sub || noiseRe.test(sub)) return;
            extracted.push({
              date: dVal,
              shift: shVal.indexOf("द्वितीय") !== -1 || shVal.indexOf("2") !== -1 ? "द्वितीय पारी" : "प्रथम पारी",
              time: tmVal, cls: cc.cls, subject: sub
            });
          });
        }
      } else {
        for (var j = 1; j < rows.length; j++) {
          var r2 = rows[j];
          if (r2.length < 4) continue;
          var d2 = App.Parsers.normalizeDate(r2[0]);
          var c2 = App.Parsers.detectClassNumber(r2[3] || r2[2]);
          if (!d2 || !c2) continue;
          var sub2 = String(r2[4] || r2[3] || "").trim();
          if (!sub2 || noiseRe.test(sub2)) continue;
          extracted.push({
            date: d2,
            shift: String(r2[1] || "").indexOf("द्वितीय") !== -1 ? "द्वितीय पारी" : "प्रथम पारी",
            time: String(r2[2] || "").trim(), cls: c2, subject: sub2
          });
        }
      }

      if (!extracted.length) {
        statusEl.textContent = /\.pdf$/i.test(fname)
          ? "PDF में टूटे हिंदी फ़ॉन्ट/स्कैन के कारण सीधा तालिका डेटा नहीं मिला — ऊपर 'खाली CSV टेम्पलेट डाउनलोड करें' या Option 2 (मैन्युअल फ़ीड) उपयोग करें।"
          : "⚠️ इस फ़ाइल में वैध टाइम-टेबल पंक्तियाँ नहीं मिलीं।";
        ev.target.value = "";
        return;
      }

      var scope = App.$("ttFileScope").value;
      var mode = App.$("ttReplaceMode").value;
      var ttConfirm = "📋 टाइम-टेबल अपलोड सारांश:\n" +
        "कुल मिली प्रविष्टियाँ: " + extracted.length + "\n" +
        "वर्ग (Scope): " + scope + " | मोड: " + (mode === "REPLACE_SCOPE" ? "इस वर्ग को बदलें" : "मौजूदा में जोड़ें") + "\n\nक्या इसे लागू करें?";

      if (!confirm(ttConfirm)) {
        statusEl.textContent = "टाइम-टेबल अपलोड रद्द किया गया।";
        ev.target.value = "";
        return;
      }

      if (App.pushUndoSnapshot) App.pushUndoSnapshot("टाइम-टेबल अपलोड से पूर्व");

      if (mode === "REPLACE_SCOPE") {
        if (scope === "6-8") App.state.timetable = App.state.timetable.filter(function (x) { return ["6", "7", "8"].indexOf(String(x.cls)) === -1; });
        else if (scope === "9-12") App.state.timetable = App.state.timetable.filter(function (x) { return ["9", "10", "11", "12"].indexOf(String(x.cls)) === -1; });
        else App.state.timetable = [];
      }
      extracted.forEach(function (it) { App.state.timetable.push(it); });
      App.sortTimetableData();
      App.saveState(false);
      App.renderAll();
      statusEl.textContent = "✅ " + extracted.length + " टाइम-टेबल प्रविष्टियाँ लोड हो गईं!";
      App.showToast(extracted.length + " टाइम-टेबल प्रविष्टियाँ जुड़ीं!");
      ev.target.value = "";
    }).catch(function (err) {
      statusEl.textContent = "⚠️ " + (err && err.message ? err.message : "फ़ाइल पढ़ी नहीं जा सकी—मैन्युअल फ़ीड उपयोग करें।");
      ev.target.value = "";
    });
  };

  // 5. Shala Darpan Staff Uploader (Privacy-First + Official 1-9 Cadre Auto-Sort + Confirm/Undo)
  App.Parsers.handleStaffUpload = function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var msgEl = App.$("staffUploadMsg");
    msgEl.textContent = "स्टाफ़ फ़ाइल पढ़ी जा रही है...";

    App.Parsers.readUniversalFileRows(file).then(function (res) {
      var rows = res.rows || [];
      if (rows.length < 2) {
        alert("Not Valid File! कृपया शाला दर्पण की Teacher Data .xls / .xlsx / .csv फ़ाइल चुनें।");
        ev.target.value = "";
        return;
      }

      var hdrIdx = 0, hLow = [];
      for (var r = 0; r < Math.min(rows.length, 6); r++) {
        var cand = rows[r].map(function (x) { return String(x || "").toLowerCase(); });
        if (cand.some(function (x) { return x.indexOf("name") !== -1 || x.indexOf("नाम") !== -1 || x.indexOf("post") !== -1; })) {
          hdrIdx = r; hLow = cand; break;
        }
      }
      if (!hLow.length) hLow = rows[0].map(function (x) { return String(x || "").toLowerCase(); });

      var cName = findCol(hLow, ["name", "teacher name", "staff name", "नाम"], ["father", "पिता"]);
      var cPost = findCol(hLow, ["post", "designation", "पद"]);
      var cSubj = findCol(hLow, ["subject", "विषय"]);

      if (cName === -1) {
        alert("Not Valid File! स्टाफ़ फ़ाइल में Name कॉलम नहीं मिला।");
        ev.target.value = "";
        return;
      }

      var parsedStaff = [];
      for (var i = hdrIdx + 1; i < rows.length; i++) {
        var row = rows[i];
        var nm = String(row[cName] || "").trim();
        if (!nm) continue;
        var post = cPost !== -1 ? String(row[cPost] || "").replace(/\u00a0/g, " ").trim() : "";
        var subj = cSubj !== -1 ? String(row[cSubj] || "").replace(/^---+$/, "—").trim() : "—";
        var pLow = post.toLowerCase();
        var tier = "INVIGILATOR";
        if (/class[\s\-]*iv|class[\s\-]*4|peon|चतुर्थ|mts|fourth/i.test(pLow)) {
          tier = "CLASS4";
          post = "चतुर्थ श्रेणी कर्मचारी";
        } else if (/principal|प्रधानाचार्य|headmaster|\bhm\b/i.test(pLow) && !/vice|उप/i.test(pLow)) {
          tier = "EXEMPT_SUPER";
        }
        parsedStaff.push({
          name: nm,
          post: post || "अध्यापक",
          subject: subj || "—",
          tier: tier,
          exemptShift: "BOTH",
          onLeave: false
        });
      }

      if (!parsedStaff.length) {
        alert("फ़ाइल से कोई कार्मिक नाम नहीं निकला।");
        ev.target.value = "";
        return;
      }

      if (!confirm("📋 स्टाफ़ अपलोड सारांश:\nकुल " + parsedStaff.length + " कार्मिक मिले हैं।\n(आधार/पैन/मोबाइल स्वतः छोड़े गए हैं और सूची 1–9 आधिकारिक कैडर क्रम में लगेगी।)\n\nक्या वर्तमान स्टाफ़ सूची अपडेट करें?")) {
        msgEl.textContent = "स्टाफ़ अपलोड रद्द किया गया।";
        ev.target.value = "";
        return;
      }

      if (App.pushUndoSnapshot) App.pushUndoSnapshot("स्टाफ़ अपलोड से पूर्व");

      App.state.staff = parsedStaff;
      if (App.sortStaffByCadre) App.sortStaffByCadre();
      App.saveState(false);
      App.renderAll();
      msgEl.textContent = "✅ " + parsedStaff.length + " कार्मिक सुरक्षित रूप से लोड होकर आधिकारिक कैडर क्रम (1–9) में सेट हो गए।";
      App.showToast(parsedStaff.length + " कार्मिक कैडर क्रम में लोड हुए!");
      ev.target.value = "";
    }).catch(function (err) {
      msgEl.textContent = "⚠️ " + (err && err.message ? err.message : "स्टाफ़ फ़ाइल पढ़ी नहीं जा सकी।");
      ev.target.value = "";
    });
  };

  // 6. Shala Darpan Vocational Format 7A Parser (Enhanced watermark/truncated trade cleanup + Confirm/Undo)
  function cleanLineForFormat7A(raw) {
    var s = String(raw || "");
    var mPos = s.search(/\d[a-zA-Z]?\/\d/);
    if (mPos !== -1) {
      var cut = Math.max(0, mPos - 3);
      var head = s.slice(0, cut);
      var tail = s.slice(cut);
      tail = tail.replace(/(\d)[a-zA-Z](?=[\d/])/g, "$1").replace(/(\d)[a-zA-Z](?=[\d/])/g, "$1");
      tail = tail.replace(/(^|[\s/])[a-zA-Z](?=\d)/g, "$1 ");
      tail = tail.replace(/\b(9|10|11|12)\s*[a-z]([A-E])\b/g, "$1 $2");
      s = head + tail;
    }
    return s;
  }

  function cleanTradeRawText(str) {
    return String(str || "")
      .replace(/shala\s*darpan|rajasthan|govt|department/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  App.Parsers.handleFormat7AUpload = function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var msgEl = App.$("voc7aUploadMsg");
    msgEl.textContent = "Format 7A फ़ाइल पढ़ी जा रही है (सभी पेज)...";

    App.Parsers.readUniversalFileRows(file).then(function (res) {
      var fullText = res.lines.join("\n");
      var mSchool = fullText.match(/([A-Z][A-Z0-9\s\.\-&]{5,})\s*\((\d{5,7})\)/);
      var mUdise = fullText.match(/\((\d{11})\)/);

      var records = [];

      if (res.kind === "pdf") {
        var lines = res.lines || [];
        var anchors = [];
        for (var i = 0; i < lines.length; i++) {
          var cleaned = cleanLineForFormat7A(lines[i]);
          var m = cleaned.match(/^\s*(?:[a-zA-Z]\s+)?(\d{1,4})\s+(\d{2,6})\s+(.+?)\s+(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})\s+(9|10|11|12)\s+([A-E])\b(.*)$/);
          if (m) anchors.push({ idx: i, m: m });
        }
        for (var a = 0; a < anchors.length; a++) {
          var idx = anchors[a].idx, mm = anchors[a].m;
          var nm = String(mm[3] || "").replace(/\s+/g, " ").replace(/^(?:[a-z]\s+)+/, "").trim();
          var tail = cleanTradeRawText(mm[7] || "");
          var trade = App.normalizeVocationalTrade(tail);
          if (!trade) {
            var prevIdx = a > 0 ? anchors[a - 1].idx : -1;
            var nextIdx = a + 1 < anchors.length ? anchors[a + 1].idx : lines.length;
            var above = cleanTradeRawText(lines.slice(Math.max(prevIdx + 1, idx - 2), idx).join(" "));
            var below = cleanTradeRawText(lines.slice(idx + 1, Math.min(nextIdx, idx + 3)).join(" "));
            trade = App.normalizeVocationalTrade(above + " " + tail + " " + below);
          }
          if (!trade) trade = tail.replace(/[^A-Za-z0-9&\s\-]/g, "").trim() || "Vocational";
          records.push({
            srno: String(mm[2] || "").trim(),
            name: nm,
            dob: String(mm[4] || "").trim(),
            cls: String(mm[5] || "").trim(),
            sec: String(mm[6] || "A").trim(),
            trade: trade,
            roll: "",
            gender: "",
            father: "",
            nso: false
          });
        }
      } else {
        var rows = res.rows || [];
        var hdrIdx = 0, hLow = [];
        for (var r = 0; r < Math.min(rows.length, 8); r++) {
          var cand = rows[r].map(function (x) { return String(x || "").toLowerCase(); });
          if (cand.some(function (x) { return x.indexOf("vocational") !== -1 || x.indexOf("trade") !== -1 || x.indexOf("srno") !== -1; })) {
            hdrIdx = r; hLow = cand; break;
          }
        }
        var cSrno = findCol(hLow, ["srno", "sr no", "s.r.no"], ["sr.no"]);
        var cName = findCol(hLow, ["student name", "name", "नाम"], ["father"]);
        var cDob = findCol(hLow, ["dob", "birth"]);
        var cCls = findCol(hLow, ["class", "कक्षा"]);
        var cSec = findCol(hLow, ["section", "sec", "सेक्शन"]);
        var cVoc = findCol(hLow, ["vocational", "trade", "ट्रेड"]);

        for (var k = hdrIdx + 1; k < rows.length; k++) {
          var row = rows[k];
          var nm2 = cName !== -1 ? String(row[cName] || "").trim() : "";
          var trRaw = cVoc !== -1 ? cleanTradeRawText(row[cVoc] || "") : "";
          var cl2 = cCls !== -1 ? App.Parsers.detectClassNumber(row[cCls]) : "";
          if (!nm2 || !cl2) continue;
          var normTr = App.normalizeVocationalTrade(trRaw) || trRaw;
          if (!normTr) continue;
          records.push({
            srno: cSrno !== -1 ? String(row[cSrno] || "").replace(/[^\d]/g, "").trim() : "",
            name: nm2,
            dob: cDob !== -1 ? String(row[cDob] || "").trim() : "",
            cls: cl2,
            sec: cSec !== -1 ? (String(row[cSec] || "A").trim() || "A") : "A",
            trade: normTr,
            roll: "",
            gender: "",
            father: "",
            nso: false
          });
        }
      }

      if (!records.length) {
        msgEl.textContent = "⚠️ Format 7A से कोई वोकेशनल छात्र नहीं मिला। कृपया शाला दर्पण की डिजिटल Format 7A PDF या Excel चुनें।";
        App.showToast("Format 7A डेटा नहीं निकल सका।");
        ev.target.value = "";
        return;
      }

      var foundTrades = [];
      records.forEach(function (rec) {
        if (rec.trade && foundTrades.indexOf(rec.trade) === -1) foundTrades.push(rec.trade);
      });

      if (!confirm("📋 Format 7A वोकेशनल सारांश:\nकुल वोकेशनल छात्र: " + records.length + "\nपता चले ट्रेड: " + foundTrades.join(", ") + "\n\nक्या यह डेटा लागू करें?")) {
        msgEl.textContent = "Format 7A अपलोड रद्द किया गया।";
        ev.target.value = "";
        return;
      }

      if (App.pushUndoSnapshot) App.pushUndoSnapshot("Format 7A अपलोड से पूर्व");

      if (mSchool) {
        if (!App.state.profile.schoolEn) App.state.profile.schoolEn = mSchool[1].trim();
        if (!App.state.profile.schoolHi) App.state.profile.schoolHi = mSchool[1].trim();
        if (!App.state.profile.nic) App.state.profile.nic = mSchool[2].trim();
      }
      if (mUdise && !App.state.profile.udise) App.state.profile.udise = mUdise[1];

      App.state.vocational = records;
      App.state.profile.vocationalTrades = foundTrades.slice();
      // Add any unrecognized trade cleanly to customVocTrades so it shows in Tab 2
      foundTrades.forEach(function (tr) {
        if (App.ALL_VOCATIONAL_TRADES.indexOf(tr) === -1 && App.state.profile.customVocTrades.indexOf(tr) === -1) {
          App.state.profile.customVocTrades.push(tr);
        }
      });

      var syncRes = App.syncVocationalWithRoster();
      App.saveState(false);
      App.renderAll();

      msgEl.textContent = "✅ Format 7A लोड: " + records.length + " छात्र (" + foundTrades.join(", ") + ") • SRNO से रोल लिंक: " + syncRes.linked + "/" + syncRes.total + "।";
      App.showToast("Format 7A से " + records.length + " वोकेशनल छात्र लोड हुए!");
      ev.target.value = "";
    }).catch(function (err) {
      msgEl.textContent = "⚠️ " + (err && err.message ? err.message : "Format 7A फ़ाइल पढ़ी नहीं जा सकी।");
      App.showToast("Format 7A पढ़ने में समस्या आई।");
      ev.target.value = "";
    });
  };

})(window.ExamApp = window.ExamApp || {});
