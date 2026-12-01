// RearrangeArtboards.jsx  v2
// Renumbers artboards by their VISUAL order (rows top to bottom, left to right)
// and snaps them back into a tidy grid, moving the artwork with them.
// Optional naming: keep names / add page-number suffix / rename all.
// Hotkey: Alt+Shift+R via RearrangeArtboards.ahk
#target illustrator

(function () {
    if (app.documents.length === 0) { alert("Open a document first."); return; }

    var doc = app.activeDocument;
    var abs = doc.artboards;
    var n = abs.length;
    if (n < 2) { alert("There's only one artboard - nothing to rearrange."); return; }

    // Large Canvas documents (artboards over 5.77 m) store every size at 1/10;
    // SF is 10 there and 1 in normal documents, so sizes below are divided by it.
    var SF = 1;
    try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
    var PT_PER_MM = 72 / 25.4 / SF;   // mm -> this document's units
    var PREF_FILE = new File(Folder.userData + "/RearrangeArtboards_prefs.txt");
    var PAIRS = { "[]": 1, "()": 1, "{}": 1, "<>": 1 };

    var oldCoord = app.coordinateSystem;
    app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
    try {
        main();
    } catch (e) {
        alert("Something went wrong:\n" + e + (e.line ? "\n(line " + e.line + ")" : ""));
    }
    app.coordinateSystem = oldCoord;

    // ------------------------------------------------------------------
    function main() {
        // 1. Read every artboard
        var boards = [];
        for (var i = 0; i < n; i++) {
            var ab = abs[i];
            var r = ab.artboardRect;
            var left = Math.min(r[0], r[2]), right = Math.max(r[0], r[2]);
            var top = Math.max(r[1], r[3]), bottom = Math.min(r[1], r[3]);
            boards.push({
                idx: i, name: ab.name,
                left: left, top: top, right: right, bottom: bottom,
                w: right - left, h: top - bottom,
                cx: (left + right) / 2, cy: (top + bottom) / 2,
                rulerOrigin: safeGet(ab, "rulerOrigin"),
                showCenter: safeGet(ab, "showCenter"),
                showCrossHairs: safeGet(ab, "showCrossHairs"),
                showSafeAreas: safeGet(ab, "showSafeAreas"),
                rulerPAR: safeGet(ab, "rulerPAR")
            });
        }

        // 2. Group into visual rows (top to bottom)
        var byHeight = boards.slice(0).sort(function (a, b) { return b.cy - a.cy; });
        var rows = [];
        for (var k = 0; k < byHeight.length; k++) {
            var b = byHeight[k];
            var cur = rows.length ? rows[rows.length - 1] : null;
            if (cur && sameRow(cur.ref, b)) {
                cur.items.push(b);
            } else {
                rows.push({ ref: b, items: [b] });
            }
        }
        // ...then left to right inside each row
        var order = [];
        for (var ri = 0; ri < rows.length; ri++) {
            rows[ri].items.sort(function (a, b) { return (a.cx - b.cx) || (b.cy - a.cy); });
            for (var j = 0; j < rows[ri].items.length; j++) order.push(rows[ri].items[j]);
        }

        // 3. Defaults (remembered per document; new documents use the last settings)
        var docKey;
        try { docKey = doc.fullName.fsName; } catch (e1) { docKey = "unsaved:" + doc.name; }
        var prefs = loadPrefs();
        var saved = prefs[docKey];
        var last = prefs["__last__"];
        var src = saved || last || {};

        // column count = the longest row currently on the canvas
        var defCols = 1;
        for (var rc = 0; rc < rows.length; rc++) defCols = Math.max(defCols, rows[rc].items.length);
        // Remembered gaps are kept in real points, so they mean the same in every document
        var defGap = saved ? saved.gap / SF : detectGap(rows);
        if (defGap === null) defGap = last ? last.gap / SF : 10 * PT_PER_MM;
        var defMove = src.move !== undefined ? src.move : true;
        var defMode = src.mode || "keep";
        var defSep = src.sep !== undefined ? src.sep : "_";
        var defStyle = src.style || "num";
        var defStartOn = !!src.startOn;
        var defStartVal = src.startVal || "1";
        var defBase = src.base !== undefined ? src.base : "Page";

        // What the script added last time in THIS document (so it can swap, not stack)
        var record = (saved && saved.appOn) ? { sep: saved.appSep, style: saved.appStyle } : null;

        // 4. Dialog
        var w = new Window("dialog", "Rearrange Artboards");
        w.orientation = "column";
        w.alignChildren = "fill";
        w.margins = 16;
        w.spacing = 10;

        w.add("statictext", undefined, n + " artboards found in " + rows.length + " row(s).");

        // --- Layout panel
        var pL = w.add("panel", undefined, "Layout");
        pL.alignChildren = "left";
        pL.margins = [12, 16, 12, 12];

        var g1 = pL.add("group");
        var l1 = g1.add("statictext", undefined, "Columns:");
        l1.preferredSize.width = 100;
        var colsIn = g1.add("edittext", undefined, String(defCols));
        colsIn.characters = 6;

        var g2 = pL.add("group");
        var l2 = g2.add("statictext", undefined, "Spacing (mm):");
        l2.preferredSize.width = 100;
        var gapIn = g2.add("edittext", undefined, String(round(defGap / PT_PER_MM, 2)));
        gapIn.characters = 6;

        var moveCb = pL.add("checkbox", undefined, "Move artwork with artboards");
        moveCb.value = defMove;

        // --- Names panel
        var pN = w.add("panel", undefined, "Artboard names");
        pN.alignChildren = "left";
        pN.margins = [12, 16, 12, 12];

        var rKeep = pN.add("radiobutton", undefined, "Keep names as they are");
        var rSuffix = pN.add("radiobutton", undefined, "Keep names, add page number at the end");
        var rRename = pN.add("radiobutton", undefined, "Rename all:");
        rKeep.value = defMode === "keep";
        rSuffix.value = defMode === "suffix";
        rRename.value = defMode === "rename";

        var gName = pN.add("group");
        var lName = gName.add("statictext", undefined, "Name:");
        lName.preferredSize.width = 100;
        var nameIn = gName.add("edittext", undefined, defBase);
        nameIn.characters = 18;

        var gSep = pN.add("group");
        var lSep = gSep.add("statictext", undefined, "Separator:");
        lSep.preferredSize.width = 100;
        var sepIn = gSep.add("edittext", undefined, defSep);
        sepIn.characters = 4;
        var sepHint = pN.add("statictext", undefined, "Empty = space.  [] or () wraps the number: Cover [01]");

        var gStyle = pN.add("group");
        var lStyle = gStyle.add("statictext", undefined, "Suffix:");
        lStyle.preferredSize.width = 100;
        var styleDd = gStyle.add("dropdownlist", undefined, ["Numbers (01, 02, 03...)", "Letters (A, B, C...)"]);
        styleDd.selection = defStyle === "let" ? 1 : 0;

        var gStart = pN.add("group");
        var startCb = gStart.add("checkbox", undefined, "Start at:");
        startCb.preferredSize.width = 100;
        startCb.value = defStartOn;
        var startIn = gStart.add("edittext", undefined, defStartVal);
        startIn.characters = 4;

        var preview = pN.add("statictext", undefined, "", { multiline: true });
        preview.preferredSize = [340, 34];

        var bg = w.add("group");
        bg.alignment = "right";
        bg.add("button", undefined, "Cancel", { name: "cancel" });
        bg.add("button", undefined, "Rearrange", { name: "ok" });

        function currentMode() { return rSuffix.value ? "suffix" : (rRename.value ? "rename" : "keep"); }
        function currentStyle() { return styleDd.selection && styleDd.selection.index === 1 ? "let" : "num"; }

        function refresh() {
            var m = currentMode();
            var naming = m !== "keep";
            gName.enabled = m === "rename";
            gSep.enabled = naming; sepHint.enabled = naming;
            gStyle.enabled = naming; gStart.enabled = naming;
            startIn.enabled = naming && startCb.value;

            if (!naming) { preview.text = "Names stay as they are."; return; }
            var res = buildNames(m, sepIn.text, currentStyle(), startCb.value ? startIn.text : "1", nameIn.text);
            if (res.error) { preview.text = res.error; return; }
            var show = [];
            for (var p = 0; p < Math.min(3, res.names.length); p++) show.push(res.names[p]);
            preview.text = "Preview: " + show.join(",  ") + (res.names.length > 3 ? ",  ..." : "");
        }

        rKeep.onClick = rSuffix.onClick = rRename.onClick = refresh;
        startCb.onClick = refresh;
        styleDd.onChange = refresh;
        nameIn.onChanging = sepIn.onChanging = startIn.onChanging = refresh;
        refresh();

        // Builds the final names in the new visual order (or reports a problem)
        function buildNames(mode, sep, style, startText, base) {
            var startVal = parseStart(startText, style);
            if (startVal === null) {
                return { error: style === "let" ? "Start at: use a letter (A-ZZ) or a number." : "Start at: use a whole number." };
            }
            if (style === "let" && startVal + n - 1 > 702) {
                return { error: "Letters only go up to ZZ - start earlier or use numbers." };
            }
            var info = sepInfo(sep);
            var digits = Math.max(2, String(startVal + n - 1).length);

            // decide whether old page numbers should be stripped first
            var stripWith = null;
            if (mode === "suffix") {
                if (record) {
                    stripWith = record;
                } else if (allMatch(sep, style)) {
                    stripWith = { sep: sep, style: style };
                }
            }

            var names = [];
            for (var q = 0; q < n; q++) {
                var v = startVal + q;
                var token = style === "let" ? toLetters(v) : pad(v, digits);
                var b;
                if (mode === "rename") b = base;
                else b = stripWith ? stripName(order[q].name, stripWith.sep, stripWith.style) : order[q].name;
                names.push(formatName(b, token, info));
            }
            return { names: names };
        }

        colsIn.active = true;
        if (w.show() !== 1) return;

        // 5. Read the answers
        var cols = parseInt(colsIn.text, 10);
        var gapMm = parseFloat(String(gapIn.text).replace(",", "."));
        if (isNaN(cols) || cols < 1) { alert("Columns must be a whole number, 1 or more."); return; }
        if (isNaN(gapMm) || gapMm < 0) { alert("Spacing must be a number, 0 or more."); return; }
        var gap = gapMm * PT_PER_MM;
        var moveArt = moveCb.value;
        var mode = currentMode();
        var style = currentStyle();

        var newNames = null;
        if (mode !== "keep") {
            var res = buildNames(mode, sepIn.text, style, startCb.value ? startIn.text : "1", nameIn.text);
            if (res.error) { alert(res.error); return; }
            newNames = res.names;
        }

        var p = {
            cols: cols, gap: gap * SF, move: moveArt, mode: mode,
            sep: sepIn.text, style: style, startOn: startCb.value, startVal: startIn.text,
            base: nameIn.text,
            appOn: saved ? saved.appOn : false,
            appSep: saved ? saved.appSep : "", appStyle: saved ? saved.appStyle : ""
        };
        if (mode !== "keep") { p.appOn = true; p.appSep = sepIn.text; p.appStyle = style; }
        prefs[docKey] = p;
        prefs["__last__"] = { cols: cols, gap: gap * SF, move: moveArt, mode: mode, sep: p.sep, style: style,
                              startOn: p.startOn, startVal: p.startVal, base: p.base, appOn: false };
        savePrefs(prefs);

        if (cols > n) cols = n;

        // 6. Build the new grid (handles mixed sizes:
        //    each column = widest page in it, each row = tallest page in it)
        var colW = [], rowH = [];
        var anchorL = boards[0].left, anchorT = boards[0].top;
        for (var q = 0; q < n; q++) {
            var bb = order[q];
            var c = q % cols, rr = Math.floor(q / cols);
            colW[c] = Math.max(colW[c] || 0, bb.w);
            rowH[rr] = Math.max(rowH[rr] || 0, bb.h);
            if (bb.left < anchorL) anchorL = bb.left;
            if (bb.top > anchorT) anchorT = bb.top;
        }
        var colX = [anchorL];
        for (c = 1; c < colW.length; c++) colX[c] = colX[c - 1] + colW[c - 1] + gap;
        var rowY = [anchorT];
        for (rr = 1; rr < rowH.length; rr++) rowY[rr] = rowY[rr - 1] - rowH[rr - 1] - gap;

        // 7. Centre the whole grid on Illustrator's canvas
        var gridW = colX[colX.length - 1] + colW[colW.length - 1] - anchorL;
        var gridH = anchorT - (rowY[rowY.length - 1] - rowH[rowH.length - 1]);
        var activeOld = abs.getActiveArtboardIndex();
        var shift = null;
        var canvas = findCanvas(boards[0].cx, boards[0].cy);
        if (canvas) {
            var ccx = (canvas.left + canvas.right) / 2, ccy = (canvas.top + canvas.bottom) / 2;
            var newL = Math.round(ccx - gridW / 2), newT = Math.round(ccy + gridH / 2);
            if (fitsOnCanvas(newL, newT, gridW, gridH)) shift = { x: anchorL - newL, y: newT - anchorT };
        }
        if (!shift) shift = findFit(anchorL, anchorT, gridW, gridH); // fallback: just keep it on the canvas
        try { abs.setActiveArtboardIndex(activeOld); } catch (eAct) {}
        if (!shift) {
            alert("The new grid (" + Math.round(gridW / PT_PER_MM) + " x " + Math.round(gridH / PT_PER_MM) +
                  " mm) doesn't fit on Illustrator's canvas.\nTry fewer columns or less spacing. Nothing was changed.");
            return;
        }

        for (q = 0; q < n; q++) {
            bb = order[q];
            bb.newLeft = round(colX[q % cols] - shift.x, 3);
            bb.newTop = round(rowY[Math.floor(q / cols)] + shift.y, 3);
            bb.dx = bb.newLeft - bb.left;
            bb.dy = bb.newTop - bb.top;
        }

        // 8. Put the artboards in their new place AND new list order
        //    (artboards first, so a failure here leaves the artwork untouched)
        var orderChanged = false;
        for (q = 0; q < n; q++) if (order[q].idx !== q) { orderChanged = true; break; }

        if (!orderChanged) {
            var oldRects = [];
            for (q = 0; q < n; q++) oldRects.push(abs[q].artboardRect);
            try {
                for (q = 0; q < n; q++) abs[q].artboardRect = newRect(order[q]);
            } catch (eSet) {
                for (q = 0; q < n; q++) { try { abs[q].artboardRect = oldRects[q]; } catch (eR) {} }
                throw new Error("Couldn't move the artboards - nothing was changed.\n" + eSet);
            }
        } else {
            // Illustrator can't reorder the list directly, so: add fresh artboards
            // in the right order, then delete the originals.
            try {
                for (q = 0; q < n; q++) {
                    var nab = abs.add(newRect(order[q]));
                    copyProps(order[q], nab);
                }
            } catch (eAdd) {
                while (abs.length > n) abs[abs.length - 1].remove();
                throw new Error("Couldn't create the new artboards - the grid may not fit on the canvas. Try fewer columns or less spacing.\n" + eAdd);
            }
            for (q = 0; q < n; q++) abs[0].remove();
            for (q = 0; q < n; q++) {
                if (order[q].idx === activeOld) {
                    try { abs.setActiveArtboardIndex(q); } catch (eA) {}
                }
            }
        }

        // 9. Names
        for (q = 0; q < n; q++) {
            try { abs[q].name = newNames ? newNames[q] : order[q].name; } catch (eN) {}
        }

        // 10. Move the artwork (only after the artboards succeeded)
        var failed = 0;
        if (moveArt) failed = moveArtwork(boards);

        app.redraw();
        if (failed > 0) {
            alert("Done, but " + failed + " object(s) couldn't be moved and stayed where they were.");
        }
    }

    // ------------------------------------------------------------------
    // Naming helpers
    function sepInfo(sep) {
        if (PAIRS[sep]) return { wrap: true, open: sep.charAt(0), close: sep.charAt(1) };
        return { wrap: false, s: sep === "" ? " " : sep };
    }

    function formatName(base, token, info) {
        var t = info.wrap ? info.open + token + info.close : token;
        if (base === "") return t;
        return info.wrap ? base + " " + t : base + info.s + t;
    }

    function suffixRegex(sep, style) {
        var info = sepInfo(sep);
        var tok = style === "let" ? "[A-Z]{1,2}" : "\\d+";
        if (info.wrap) return new RegExp("\\s?" + esc(info.open) + tok + esc(info.close) + "$");
        return new RegExp(esc(info.s) + tok + "$");
    }

    function stripName(name, sep, style) {
        return String(name).replace(suffixRegex(sep, style), "");
    }

    function allMatch(sep, style) {
        var re = suffixRegex(sep, style);
        for (var i = 0; i < n; i++) if (!re.test(abs[i].name)) return false;
        return true;
    }

    function parseStart(text, style) {
        var t = String(text).replace(/^\s+|\s+$/g, "").toUpperCase();
        if (/^\d+$/.test(t)) {
            var v = parseInt(t, 10);
            if (style === "let" && v < 1) return null;
            return v;
        }
        if (style === "let" && /^[A-Z]{1,2}$/.test(t)) return fromLetters(t);
        return null;
    }

    function toLetters(v) {
        var s = "";
        while (v > 0) {
            var m = (v - 1) % 26;
            s = String.fromCharCode(65 + m) + s;
            v = Math.floor((v - 1) / 26);
        }
        return s;
    }

    function fromLetters(s) {
        var v = 0;
        for (var i = 0; i < s.length; i++) v = v * 26 + (s.charCodeAt(i) - 64);
        return v;
    }

    function pad(v, digits) {
        var s = String(v);
        while (s.length < digits) s = "0" + s;
        return s;
    }

    function esc(s) {
        return String(s).replace(/[.*+?^${}()|\[\]\\\/\-]/g, "\\$&");
    }

    // ------------------------------------------------------------------
    // Canvas-fit helpers
    function fitsOnCanvas(l, t, w, h) {
        // Illustrator refuses artboards outside its canvas, so test with a
        // temporary artboard the size of the whole grid, then delete it.
        try {
            var tmp = abs.add([l, t, l + w, t - h]);
            tmp.remove();
            return true;
        } catch (e) {
            return false;
        }
    }

    // Finds the canvas edges by testing tiny temporary artboards (binary search),
    // starting from a point known to be on the canvas (an artboard's centre).
    function findCanvas(px, py) {
        var FAR = 400000, S = 2; // FAR is well beyond even the "large canvas"
        function edge(okFn, inside, outside) {
            if (!okFn(inside) || okFn(outside)) return null;
            for (var i = 0; i < 40 && Math.abs(outside - inside) > 0.5; i++) {
                var mid = (inside + outside) / 2;
                if (okFn(mid)) inside = mid; else outside = mid;
            }
            return inside;
        }
        var right = edge(function (x) { return fitsOnCanvas(x - S, py + S / 2, S, S); }, px + S, px + FAR);
        var left = edge(function (x) { return fitsOnCanvas(x, py + S / 2, S, S); }, px - S, px - FAR);
        var top = edge(function (y) { return fitsOnCanvas(px - S / 2, y, S, S); }, py + S, py + FAR);
        var bottom = edge(function (y) { return fitsOnCanvas(px - S / 2, y + S, S, S); }, py - S, py - FAR);
        if (right === null || left === null || top === null || bottom === null) return null;
        return { left: left, right: right, top: top, bottom: bottom };
    }

    function findFit(l, t, w, h) {
        if (fitsOnCanvas(l, t, w, h)) return { x: 0, y: 0 };
        // try sliding left and/or up in small steps, smallest move first
        var step = Math.max(w, h) / 16;
        var tries = [];
        for (var i = 0; i <= 17; i++) {
            for (var j = 0; j <= 17; j++) {
                if (i === 0 && j === 0) continue;
                tries.push({ x: i * step, y: j * step, d: i * i + j * j });
            }
        }
        tries.sort(function (a, b) { return a.d - b.d; });
        for (var k = 0; k < tries.length; k++) {
            if (fitsOnCanvas(l - tries[k].x, t + tries[k].y, w, h)) return tries[k];
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Layout helpers
    function sameRow(ref, b) {
        // same row if either one's centre sits inside the other's height
        return (b.cy <= ref.top && b.cy >= ref.bottom) ||
               (ref.cy <= b.top && ref.cy >= b.bottom);
    }

    function detectGap(rows) {
        var gaps = [], i, k;
        for (i = 0; i < rows.length; i++) {
            var it = rows[i].items.slice(0).sort(function (a, b) { return a.cx - b.cx; });
            for (k = 1; k < it.length; k++) {
                var g = it[k].left - it[k - 1].right;
                if (g > 0.5) gaps.push(g);
            }
        }
        for (i = 1; i < rows.length; i++) {
            var lowestAbove = Infinity, highestBelow = -Infinity;
            for (k = 0; k < rows[i - 1].items.length; k++) lowestAbove = Math.min(lowestAbove, rows[i - 1].items[k].bottom);
            for (k = 0; k < rows[i].items.length; k++) highestBelow = Math.max(highestBelow, rows[i].items[k].top);
            var vg = lowestAbove - highestBelow;
            if (vg > 0.5) gaps.push(vg);
        }
        if (!gaps.length) return null;
        gaps.sort(function (a, b) { return a - b; });
        return gaps[Math.floor(gaps.length / 2)];
    }

    function moveArtwork(boards) {
        // unlock + show every layer for now (remember how they were)
        var layerStates = [];
        prepLayers(doc.layers, layerStates);

        var items = [];
        collectItems(doc.layers, items);

        // decide where everything belongs BEFORE moving anything
        var jobs = [], i;
        for (i = 0; i < items.length; i++) {
            var vb;
            try { vb = items[i].visibleBounds; } catch (e) { continue; }
            var b = findBoard(vb, boards);
            if (b && (b.dx !== 0 || b.dy !== 0)) jobs.push({ item: items[i], b: b });
        }

        var failed = 0;
        for (i = 0; i < jobs.length; i++) {
            var it = jobs[i].item, wasLocked = false, wasHidden = false;
            try { wasLocked = it.locked; wasHidden = it.hidden; } catch (e2) {}
            try {
                if (wasLocked) it.locked = false;
                if (wasHidden) it.hidden = false;
                it.translate(jobs[i].b.dx, jobs[i].b.dy, true, true, true, true);
            } catch (e3) { failed++; }
            try {
                if (wasHidden) it.hidden = true;
                if (wasLocked) it.locked = true;
            } catch (e4) {}
        }

        // put layers back the way they were
        for (i = layerStates.length - 1; i >= 0; i--) {
            var s = layerStates[i];
            try { s.layer.locked = s.locked; } catch (e5) {}
            try { s.layer.visible = s.visible; } catch (e6) {}
        }
        return failed;
    }

    function prepLayers(layers, states) {
        for (var i = 0; i < layers.length; i++) {
            var L = layers[i];
            states.push({ layer: L, locked: L.locked, visible: L.visible });
            try { L.visible = true; } catch (e) {}
            try { L.locked = false; } catch (e2) {}
            prepLayers(L.layers, states);
        }
    }

    function collectItems(layers, out) {
        for (var i = 0; i < layers.length; i++) {
            var L = layers[i];
            var p = L.pageItems;
            for (var j = 0; j < p.length; j++) out.push(p[j]);
            collectItems(L.layers, out);
        }
    }

    function findBoard(vb, boards) {
        // vb = [left, top, right, bottom]; the object belongs to the artboard
        // its centre is on (prefer one that holds it completely, then the nearest)
        var cx = (vb[0] + vb[2]) / 2, cy = (vb[1] + vb[3]) / 2;
        var best = null, bestScore = Infinity, tol = 0.5;
        for (var i = 0; i < boards.length; i++) {
            var b = boards[i];
            if (cx < b.left || cx > b.right || cy < b.bottom || cy > b.top) continue;
            var whole = vb[0] >= b.left - tol && vb[2] <= b.right + tol &&
                        vb[1] <= b.top + tol && vb[3] >= b.bottom - tol;
            var d = Math.sqrt(Math.pow(cx - b.cx, 2) + Math.pow(cy - b.cy, 2));
            var score = (whole ? 0 : 1e9) + d;
            if (score < bestScore) { bestScore = score; best = b; }
        }
        return best;
    }

    function newRect(b) {
        return [b.newLeft, b.newTop, b.newLeft + b.w, b.newTop - b.h];
    }

    function copyProps(src, ab) {
        var props = ["rulerOrigin", "showCenter", "showCrossHairs", "showSafeAreas", "rulerPAR"];
        for (var i = 0; i < props.length; i++) {
            if (src[props[i]] !== undefined) {
                try { ab[props[i]] = src[props[i]]; } catch (e) {}
            }
        }
    }

    function safeGet(obj, prop) {
        try { return obj[prop]; } catch (e) { return undefined; }
    }

    function round(v, d) {
        var m = Math.pow(10, d);
        return Math.round(v * m) / m;
    }

    // ------------------------------------------------------------------
    // Settings file: one line per document, key=value pairs (URL-encoded)
    function loadPrefs() {
        var map = {};
        if (!PREF_FILE.exists) return map;
        PREF_FILE.encoding = "UTF-8";
        if (!PREF_FILE.open("r")) return map;
        while (!PREF_FILE.eof) {
            var parts = PREF_FILE.readln().split("\t");
            if (parts.length < 2) continue;
            var key = parts[0];
            if (parts[1].indexOf("=") < 0) {
                // old v1 format: key, cols, gap, move
                if (parts.length >= 4) {
                    map[key] = { cols: parseInt(parts[1], 10), gap: parseFloat(parts[2]), move: parts[3] === "1" };
                }
                continue;
            }
            var o = {};
            for (var i = 1; i < parts.length; i++) {
                var eq = parts[i].indexOf("=");
                if (eq < 0) continue;
                o[parts[i].substring(0, eq)] = decodeURIComponent(parts[i].substring(eq + 1));
            }
            map[key] = {
                cols: parseInt(o.cols, 10),
                gap: parseFloat(o.gap),
                move: o.move === "1",
                mode: o.mode,
                sep: o.sep,
                style: o.style,
                startOn: o.startOn === "1",
                startVal: o.startVal,
                base: o.base,
                appOn: o.appOn === "1",
                appSep: o.appSep || "",
                appStyle: o.appStyle || "num"
            };
        }
        PREF_FILE.close();
        return map;
    }

    function savePrefs(map) {
        PREF_FILE.encoding = "UTF-8";
        if (!PREF_FILE.open("w")) return;
        var fields = ["cols", "gap", "move", "mode", "sep", "style", "startOn", "startVal", "base", "appOn", "appSep", "appStyle"];
        for (var k in map) {
            if (!map.hasOwnProperty(k)) continue;
            var v = map[k], line = k;
            for (var i = 0; i < fields.length; i++) {
                var f = fields[i], val = v[f];
                if (val === undefined || val === null) continue;
                if (val === true) val = "1";
                if (val === false) val = "0";
                line += "\t" + f + "=" + encodeURIComponent(String(val));
            }
            PREF_FILE.writeln(line);
        }
        PREF_FILE.close();
    }
})();
