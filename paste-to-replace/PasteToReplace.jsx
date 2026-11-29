/*
    PASTE TO REPLACE  for Adobe Illustrator                                  v1.2
    ------------------------------------------------------------------------------
    Figma's Ctrl+Shift+R, with options.

    How to use:   copy something (Ctrl+C)  ->  select the object(s) to replace  ->  run.

    Two ways to run it:
      dialog  - shows the options window, saves your choices, then replaces.
                (File > Scripts, or Ctrl+Alt+Shift+R through the AutoHotkey file)
      silent  - replaces immediately with the last saved choices.
                (Ctrl+Shift+R through the AutoHotkey file)
      If nothing has been saved yet, the silent run shows the window once.

    The new object lands on the old object's layer, in the old object's stacking
    position, and the old object is deleted. Several objects on the clipboard are
    treated as one unit.

    Settings are saved to   %AppData%\PasteToReplace\settings.txt
*/

(function () {

    // ---- which mode? (the AutoHotkey file sets PTR_MODE before running this file) ----
    var mode = (typeof PTR_MODE === "string") ? PTR_MODE : "dialog";
    if (typeof PTR_MODE !== "undefined") { try { PTR_MODE = undefined; } catch (e0) {} }

    var TITLE = "Paste to Replace";

    var DEFAULTS = {
        scale:         "none",    // none | stretch | fitW | fitWProp | fitH | fitHProp | contain | cover
        anchorH:       "center",  // left | center | right
        anchorV:       "middle",  // top | middle | bottom
        multi:         "each",    // each | group
        visibleBounds: true,      // measure with strokes & effects included
        scaleStrokes:  true       // scale stroke weights along with the object
    };

    // The scaling tiles. Each picture is drawn on a 96 x 64 grid:
    // figs = list of [pasted rect, old-object frame, matched edges (T/B/L/R)]; rects are [x, y, w, h].
    var SCALE_TILES = [
        { id: "none",     lines: ["Don't scale"],
          desc: "keeps its original size; only the position changes.",
          figs: [[[37, 21, 22, 22], [20, 14, 56, 36], ""]] },
        { id: "stretch",  lines: ["Stretch"],
          desc: "fills the old object exactly; proportions can distort.",
          figs: [[[20, 14, 56, 36], [20, 14, 56, 36], "TBLR"]] },
        { id: "contain",  lines: ["Fit inside"],
          desc: "as big as it can get while staying inside; proportions kept.",
          figs: [[[15, 19, 26, 26], [8, 19, 40, 26], "TB"], [[64, 20, 24, 24], [64, 14, 24, 36], "LR"]] },
        { id: "cover",    lines: ["Fill"],
          desc: "covers the old object completely; proportions kept, may stick out.",
          figs: [[[8, 12, 40, 40], [8, 19, 40, 26], "LR"], [[58, 14, 36, 36], [64, 14, 24, 36], "TB"]] },
        { id: "fitW",     lines: ["Fit width"],
          desc: "matches the width; the height stays as it is.",
          figs: [[[20, 21, 56, 22], [20, 14, 56, 36], "LR"]] },
        { id: "fitWProp", lines: ["Fit width,", "proportional"],
          desc: "matches the width and scales the height along with it.",
          figs: [[[20, 4, 56, 56], [20, 14, 56, 36], "LR"]] },
        { id: "fitH",     lines: ["Fit height"],
          desc: "matches the height; the width stays as it is.",
          figs: [[[37, 14, 22, 36], [20, 14, 56, 36], "TB"]] },
        { id: "fitHProp", lines: ["Fit height,", "proportional"],
          desc: "matches the height and scales the width along with it.",
          figs: [[[30, 14, 36, 36], [20, 14, 56, 36], "TB"]] }
    ];

    // The "R" on the pasted square, as three straight-edged shapes on a 22 x 22 square.
    var R_PIECES = [
        [[5, 3], [8.5, 3], [8.5, 19], [5, 19]],
        [[8.5, 3], [13.5, 3], [16.5, 6], [16.5, 8.5], [13.5, 11.5], [8.5, 11.5],
         [8.5, 8.8], [12.5, 8.8], [13.6, 7.7], [13.6, 6.8], [12.5, 5.7], [8.5, 5.7]],
        [[10.8, 11.5], [14.2, 11.5], [17.5, 19], [14.1, 19]]
    ];

    var COLORS = {
        tileBg:   hexColor("3a3a3a"), tileBgOn: hexColor("263a52"),
        border:   hexColor("4a4a4a"), borderOn: hexColor("378ef0"),
        ink:      hexColor("d4d4d4"), inkOn:    hexColor("ffffff"),
        shape:    hexColor("e6e6e6"), letter:   hexColor("2a2a2a"),
        frame:    hexColor("9a9a9a"), edge:     hexColor("f29423"),
        legendInk: hexColor("c8c8c8")
    };

    var TILE_W = 140, TILE_H = 146, PIC_SCALE = 1.25;

    var ANCHORS = [
        [["left", "top"],    "Top left"],    [["center", "top"],    "Top"],    [["right", "top"],    "Top right"],
        [["left", "middle"], "Left"],        [["center", "middle"], "Center"], [["right", "middle"], "Right"],
        [["left", "bottom"], "Bottom left"], [["center", "bottom"], "Bottom"], [["right", "bottom"], "Bottom right"]
    ];

    var SETTINGS_FOLDER = new Folder(Folder.userData + "/PasteToReplace");
    var SETTINGS_FILE   = new File(SETTINGS_FOLDER.fullName + "/settings.txt");


    // ================================ main ================================

    function main() {
        if (app.documents.length === 0) { alert("Open a document first.", TITLE); return; }
        var doc = app.activeDocument;
        var sel = doc.selection;

        // Typing inside a text box? Then Ctrl+Shift+R should still mean Illustrator's "Align right".
        if (sel && sel.typename === "TextRange") {
            try { sel.paragraphAttributes.justification = Justification.RIGHT; } catch (e1) {}
            return;
        }

        var settings = loadSettings();                   // null = never saved yet

        if (mode === "dialog" || !settings) {
            var result = showDialog(settings || DEFAULTS);
            if (!result) return;                         // cancelled
            settings = result.settings;
            saveSettings(settings);
            if (result.saveOnly) return;
        }

        if (!sel || sel.length === 0) {
            alert("Select the object(s) you want to replace, then run " + TITLE + " again.", TITLE);
            return;
        }

        replaceSelection(doc, sel, settings);
    }


    // ============================ the real work ============================

    function replaceSelection(doc, sel, s) {
        var i;

        // Keep hold of the targets - the paste will deselect them.
        var targets = [];
        for (i = 0; i < sel.length; i++) targets.push(sel[i]);

        // Measure them now, before anything moves.
        var targetBounds = [];
        for (i = 0; i < targets.length; i++) targetBounds.push(getBounds(targets[i], s.visibleBounds));

        var pasted = pasteFromClipboard(doc, targets[0]);
        if (!pasted) return;

        var newItems = [];
        if (s.multi === "group" || targets.length === 1) {
            // One copy over the combined area of everything selected.
            fitTo(pasted, unionBounds(targetBounds), s);
            pasted.move(targets[0], ElementPlacement.PLACEBEFORE);
            newItems.push(pasted);
        } else {
            // One copy per selected object.
            for (i = 0; i < targets.length; i++) {
                var copy = (i === targets.length - 1) ? pasted : pasted.duplicate();
                fitTo(copy, targetBounds[i], s);
                copy.move(targets[i], ElementPlacement.PLACEBEFORE);
                newItems.push(copy);
            }
        }

        // Out with the old...
        for (i = 0; i < targets.length; i++) { try { targets[i].remove(); } catch (e2) {} }

        // ...and leave the new object(s) selected, Figma-style.
        try {
            doc.selection = null;
            for (i = 0; i < newItems.length; i++) newItems[i].selected = true;
        } catch (e3) {}
    }

    // Pastes the clipboard onto the given item's layer and returns ONE page item
    // (several pasted objects get grouped). Returns null if there was nothing to paste.
    function pasteFromClipboard(doc, nearItem) {
        var oldPRL = null;
        try { oldPRL = app.pasteRemembersLayers; app.pasteRemembersLayers = false; } catch (e4) {}
        try { doc.activeLayer = nearItem.layer; } catch (e5) {}

        var pastedSel = null;
        try { app.paste(); pastedSel = doc.selection; } catch (e6) { pastedSel = null; }

        try { if (oldPRL !== null) app.pasteRemembersLayers = oldPRL; } catch (e7) {}

        if (!pastedSel || pastedSel.typename === "TextRange" || pastedSel.length === 0) {
            alert("There's nothing on the clipboard that Illustrator can paste as an object.\n\n" +
                  "Copy something first (Ctrl+C), then run " + TITLE + ".", TITLE);
            return null;
        }
        if (pastedSel.length === 1) return pastedSel[0];
        return groupUp(doc, pastedSel);
    }

    function groupUp(doc, items) {
        // Illustrator's own Group command keeps the stacking order intact...
        try {
            app.executeMenuCommand("group");
            var g = doc.selection;
            if (g && g.length === 1 && g[0].typename === "GroupItem") return g[0];
        } catch (e8) {}
        // ...otherwise do it by hand.
        var grp = doc.groupItems.add();
        grp.move(items[0], ElementPlacement.PLACEBEFORE);
        for (var i = 0; i < items.length; i++) items[i].move(grp, ElementPlacement.PLACEATEND);
        return grp;
    }

    // Scales and positions `item` onto the target bounds `tb` according to the settings.
    // Illustrator bounds are [left, top, right, bottom] and y grows upwards.
    function fitTo(item, tb, s) {
        var tw = tb[2] - tb[0], th = tb[1] - tb[3];

        // ---------- scaling ----------
        if (s.scale !== "none") {
            var gb = item.geometricBounds, vb = item.visibleBounds;
            var gw = gb[2] - gb[0], gh = gb[1] - gb[3];          // geometry
            var vw = vb[2] - vb[0], vh = vb[1] - vb[3];          // geometry + strokes/effects
            var ew = s.visibleBounds ? vw - gw : 0;              // the "overhang" we have to account for
            var eh = s.visibleBounds ? vh - gh : 0;

            // Pass 1: rough factors from what the user sees, to decide how much the strokes scale.
            var mw = gw + ew, mh = gh + eh;
            var fx = (mw > 0.001 && tw > 0.001) ? tw / mw : null;    // null = axis unusable (e.g. a flat line)
            var fy = (mh > 0.001 && th > 0.001) ? th / mh : null;
            var f = applyMode(s.scale, fx, fy);
            var k = s.scaleStrokes ? Math.sqrt(f[0] * f[1]) : 1;   // stroke weight factor

            // Pass 2: exact geometry factors, so that  geometry * factor + overhang * k  hits the target.
            f = applyMode(s.scale, axisFactor(tw, gw, ew, k), axisFactor(th, gh, eh, k));
            var sx = f[0], sy = f[1];

            if (sx !== 1 || sy !== 1 || k !== 1) {
                item.resize(sx * 100, sy * 100, true, true, true, true, k * 100, Transformation.CENTER);
            }
        }

        // ---------- position ----------
        var b = getBounds(item, s.visibleBounds);
        var w = b[2] - b[0], h = b[1] - b[3];
        // Plain if/else on purpose: ExtendScript misreads chained  a ? b : c ? d : e  expressions.
        var left, top;
        if (s.anchorH === "left")        { left = tb[0]; }
        else if (s.anchorH === "right")  { left = tb[2] - w; }
        else                             { left = tb[0] + (tw - w) / 2; }
        if (s.anchorV === "top")         { top = tb[1]; }
        else if (s.anchorV === "bottom") { top = tb[3] + h; }
        else                             { top = tb[1] - (th - h) / 2; }
        item.translate(left - b[0], top - b[1], true, true, true, true);
    }

    // Turns the per-axis factors (fx, fy - either may be null) into [scaleX, scaleY] for a scaling mode.
    function applyMode(modeName, fx, fy) {
        switch (modeName) {
            case "stretch":  return [fx || 1, fy || 1];
            case "fitW":     return [fx || 1, 1];
            case "fitWProp": return [fx || 1, fx || 1];
            case "fitH":     return [1, fy || 1];
            case "fitHProp": return [fy || 1, fy || 1];
            case "contain":  var mn = pickScale(fx, fy, Math.min); return [mn, mn];
            case "cover":    var mx = pickScale(fx, fy, Math.max); return [mx, mx];
        }
        return [1, 1];
    }

    // The factor the geometry needs so that  geom * factor + overhang * k == target.
    function axisFactor(target, geom, overhang, k) {
        var goal = target - overhang * k;
        return (geom > 0.001 && goal > 0.001) ? goal / geom : null;
    }

    function pickScale(fx, fy, fn) {
        if (fx === null) return (fy === null) ? 1 : fy;
        if (fy === null) return fx;
        return fn(fx, fy);
    }

    function getBounds(item, visible) {
        var b = visible ? item.visibleBounds : item.geometricBounds;
        return [b[0], b[1], b[2], b[3]];
    }

    function unionBounds(list) {
        var u = null;
        for (var i = 0; i < list.length; i++) {
            var b = list[i];
            if (!u) { u = [b[0], b[1], b[2], b[3]]; continue; }
            u[0] = Math.min(u[0], b[0]);
            u[1] = Math.max(u[1], b[1]);
            u[2] = Math.max(u[2], b[2]);
            u[3] = Math.min(u[3], b[3]);
        }
        return u;
    }


    // ============================== settings ==============================

    function loadSettings() {
        if (!SETTINGS_FILE.exists) return null;
        var s = {}, k;
        for (k in DEFAULTS) s[k] = DEFAULTS[k];
        SETTINGS_FILE.encoding = "UTF-8";
        if (!SETTINGS_FILE.open("r")) return null;
        var text = SETTINGS_FILE.read();
        SETTINGS_FILE.close();
        var lines = text.split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
            var eq = lines[i].indexOf("=");
            if (eq < 1) continue;
            var key = lines[i].substring(0, eq), val = lines[i].substring(eq + 1);
            if (!(key in DEFAULTS)) continue;
            s[key] = (typeof DEFAULTS[key] === "boolean") ? (val === "true") : val;
        }
        return s;
    }

    function saveSettings(s) {
        try {
            if (!SETTINGS_FOLDER.exists) SETTINGS_FOLDER.create();
            SETTINGS_FILE.encoding = "UTF-8";
            if (!SETTINGS_FILE.open("w")) return false;
            for (var k in DEFAULTS) SETTINGS_FILE.writeln(k + "=" + s[k]);
            SETTINGS_FILE.close();
            return true;
        } catch (e9) { return false; }
    }


    // =============================== dialog ===============================

    function showDialog(s) {
        var FONT = makeFont("REGULAR", 13), BOLD = makeFont("BOLD", 13);
        var TILE_FONT = makeFont("REGULAR", 14);
        var i;

        var dlg = new Window("dialog", TITLE);
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.margins = 18;
        dlg.spacing = 12;

        function setFont(ctrl, f) { try { if (f) ctrl.graphics.font = f; } catch (eF) {} }

        function panel(title) {
            var p = dlg.add("panel", undefined, title);
            p.orientation = "column";
            p.alignChildren = ["left", "top"];
            p.margins = [14, 20, 14, 12];
            p.spacing = 6;
            setFont(p, BOLD);
            return p;
        }

        // Radio buttons that stay mutually exclusive even when spread over several rows/columns.
        function RadioSet() { this.buttons = []; this.value = null; }
        RadioSet.prototype.add = function (parent, label, value, isCurrent, width) {
            var self = this;
            var rb = parent.add("radiobutton", undefined, label);
            setFont(rb, FONT);
            if (width) rb.preferredSize.width = width;
            rb.value = !!isCurrent;
            if (isCurrent) this.value = value;
            rb.onClick = function () {
                for (var j = 0; j < self.buttons.length; j++) self.buttons[j].value = (self.buttons[j] === rb);
                self.value = value;
            };
            this.buttons.push(rb);
            return rb;
        };

        // -- Scaling (8 picture tiles in 2 rows) --
        var pScale = panel("Scaling");
        pScale.spacing = 10;
        var selectedScale = "none";
        for (i = 0; i < SCALE_TILES.length; i++) {
            if (SCALE_TILES[i].id === s.scale) selectedScale = s.scale;
        }

        var tiles = [];
        var tileRow = null;
        for (i = 0; i < SCALE_TILES.length; i++) {
            if (i % 4 === 0) {
                tileRow = pScale.add("group");
                tileRow.orientation = "row";
                tileRow.spacing = 10;
            }
            tiles.push(makeTile(tileRow, SCALE_TILES[i]));
        }

        var descText = pScale.add("statictext", undefined, "");
        descText.preferredSize = [4 * TILE_W + 3 * 10, 24];
        setFont(descText, FONT);

        var legend = pScale.add("group");
        legend.preferredSize = [4 * TILE_W + 3 * 10, 30];
        legend.onDraw = function () { try { drawLegend(this, FONT); } catch (eL) {} };

        function makeTile(parent, tile) {
            var b = parent.add("button", undefined, "");
            b.preferredSize = [TILE_W, TILE_H];
            b.ptrTile = tile;
            b.ptrOn = (tile.id === selectedScale);
            b.helpTip = tileLabel(tile) + ": " + tile.desc;
            b.onDraw = function () { try { drawTile(this, TILE_FONT); } catch (eD) {} };
            b.onClick = function () { pickScale(this.ptrTile.id); };
            return b;
        }

        function pickScale(id) {
            selectedScale = id;
            for (var t = 0; t < tiles.length; t++) {
                tiles[t].ptrOn = (tiles[t].ptrTile.id === id);
                tiles[t].hide();                 // hide + show = "please repaint"
                tiles[t].show();
            }
            for (var d = 0; d < SCALE_TILES.length; d++) {
                if (SCALE_TILES[d].id === id) descText.text = tileLabel(SCALE_TILES[d]) + ": " + SCALE_TILES[d].desc;
            }
        }
        pickScale(selectedScale);

        // -- Position (3 x 3 anchor grid) --
        var pPos = panel("Position on the old object");
        var anchorSet = new RadioSet();
        for (var r = 0; r < 3; r++) {
            var row = pPos.add("group");
            row.orientation = "row";
            row.spacing = 12;
            for (var c = 0; c < 3; c++) {
                var a = ANCHORS[r * 3 + c];
                anchorSet.add(row, a[1], a[0], (a[0][0] === s.anchorH && a[0][1] === s.anchorV), 130);
            }
        }

        // -- Several objects selected --
        var pMulti = panel("When several objects are selected");
        var multiSet = new RadioSet();
        multiSet.add(pMulti, "Replace each one with its own copy", "each", s.multi === "each");
        multiSet.add(pMulti, "Replace them all with ONE copy over the whole selection", "group", s.multi === "group");

        // -- Measuring --
        var pOpt = panel("Measuring");
        var cbVisible = pOpt.add("checkbox", undefined, "Include strokes and effects in the measurements (visible bounds)");
        var cbStrokes = pOpt.add("checkbox", undefined, "Scale stroke weights along with the object");
        cbVisible.value = !!s.visibleBounds;
        cbStrokes.value = !!s.scaleStrokes;
        setFont(cbVisible, FONT);
        setFont(cbStrokes, FONT);

        // -- Hint --
        var hint1 = dlg.add("statictext", undefined, "Copy first (Ctrl+C), select the object(s) to replace, then press Replace.");
        var hint2 = dlg.add("statictext", undefined, "Ctrl+Shift+R replaces silently with these settings.  Ctrl+Alt+Shift+R opens this window.");
        setFont(hint1, FONT);
        setFont(hint2, FONT);

        // -- Buttons --
        var btns = dlg.add("group");
        btns.orientation = "row";
        btns.alignment = "right";
        btns.spacing = 10;
        var bSave   = btns.add("button", undefined, "Save only");
        var bCancel = btns.add("button", undefined, "Cancel", { name: "cancel" });
        var bOK     = btns.add("button", undefined, "Replace", { name: "ok" });
        setFont(bSave, FONT); setFont(bCancel, FONT); setFont(bOK, BOLD);
        bSave.preferredSize   = [120, 34];
        bCancel.preferredSize = [100, 34];
        bOK.preferredSize     = [140, 34];

        var outcome = null;
        bSave.onClick   = function () { outcome = "save"; dlg.close(); };
        bCancel.onClick = function () { outcome = null;   dlg.close(); };
        bOK.onClick     = function () { outcome = "ok";   dlg.close(); };

        dlg.center();
        dlg.show();
        if (!outcome) return null;

        return {
            saveOnly: (outcome === "save"),
            settings: {
                scale:         selectedScale,
                anchorH:       anchorSet.value ? anchorSet.value[0] : "center",
                anchorV:       anchorSet.value ? anchorSet.value[1] : "middle",
                multi:         multiSet.value || "each",
                visibleBounds: cbVisible.value,
                scaleStrokes:  cbStrokes.value
            }
        };
    }

    // ============================ tile drawing ============================
    // Plain ES3 on purpose (Illustrator's script engine): no forEach/map, no chained ?: expressions.

    function hexColor(hex) {
        return [parseInt(hex.substr(0, 2), 16) / 255,
                parseInt(hex.substr(2, 2), 16) / 255,
                parseInt(hex.substr(4, 2), 16) / 255, 1];
    }

    function mixColor(a, b, t) {          // t = how much of b
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];
    }

    function tileLabel(tile) { return tile.lines.join(" "); }

    function fillRect(g, x, y, w, h, color) {
        if (w <= 0 || h <= 0) return;
        g.newPath();
        g.rectPath(x, y, w, h);
        g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, color));
    }

    function strokeLine(g, x1, y1, x2, y2, color, width) {
        g.newPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.strokePath(g.newPen(g.PenType.SOLID_COLOR, color, width));
    }

    function fillPolygon(g, pts, color) {
        if (pts.length < 3) return;
        g.newPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.closePath();
        g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, color));
    }

    // A dashed straight line (dash and gap in screen pixels).
    function dashedLine(g, x1, y1, x2, y2, color, width, dash, gap) {
        var len = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
        if (len <= 0) return;
        var ux = (x2 - x1) / len, uy = (y2 - y1) / len, pos = 0;
        while (pos < len) {
            var e = Math.min(pos + dash, len);
            strokeLine(g, x1 + ux * pos, y1 + uy * pos, x1 + ux * e, y1 + uy * e, color, width);
            pos = e + gap;
        }
    }

    // Cuts a polygon down to the part inside an axis-aligned rectangle [x0, y0, x1, y1].
    function clipPolygon(pts, box) {
        var out = pts;
        for (var side = 0; side < 4; side++) {
            var input = out;
            out = [];
            if (input.length === 0) break;
            var prev = input[input.length - 1];
            for (var i = 0; i < input.length; i++) {
                var cur = input[i];
                var curIn = insideEdge(cur, box, side), prevIn = insideEdge(prev, box, side);
                if (curIn) {
                    if (!prevIn) out.push(edgeCross(prev, cur, box, side));
                    out.push(cur);
                } else if (prevIn) {
                    out.push(edgeCross(prev, cur, box, side));
                }
                prev = cur;
            }
        }
        return out;
    }

    function insideEdge(p, box, side) {
        if (side === 0) return p[0] >= box[0];
        if (side === 1) return p[0] <= box[2];
        if (side === 2) return p[1] >= box[1];
        return p[1] <= box[3];
    }

    function edgeCross(a, b, box, side) {
        var t;
        if (side === 0) { t = (box[0] - a[0]) / (b[0] - a[0]); return [box[0], a[1] + (b[1] - a[1]) * t]; }
        if (side === 1) { t = (box[2] - a[0]) / (b[0] - a[0]); return [box[2], a[1] + (b[1] - a[1]) * t]; }
        if (side === 2) { t = (box[1] - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, box[1]]; }
        t = (box[3] - a[1]) / (b[1] - a[1]);
        return [a[0] + (b[0] - a[0]) * t, box[3]];
    }

    // Draws the part of the pasted square (with its R) that falls inside `part` ([x, y, w, h], grid units).
    function drawPastedPart(g, P, part, shapeColor, letterColor, ox, oy, S) {
        if (part[2] <= 0 || part[3] <= 0) return;
        fillRect(g, ox + part[0] * S, oy + part[1] * S, part[2] * S, part[3] * S, shapeColor);
        var box = [ox + part[0] * S, oy + part[1] * S, ox + (part[0] + part[2]) * S, oy + (part[1] + part[3]) * S];
        for (var k = 0; k < R_PIECES.length; k++) {
            var poly = [];
            for (var j = 0; j < R_PIECES[k].length; j++) {
                var u = R_PIECES[k][j][0], v = R_PIECES[k][j][1];
                poly.push([ox + (P[0] + u * P[2] / 22) * S, oy + (P[1] + v * P[3] / 22) * S]);
            }
            fillPolygon(g, clipPolygon(poly, box), letterColor);
        }
    }

    function drawFigure(g, fig, ox, oy, S, bg) {
        var P = fig[0], F = fig[1], edges = fig[2];
        var pb = P[1] + P[3], fb = F[1] + F[3], pr = P[0] + P[2], fr = F[0] + F[2];
        var fadedShape = mixColor(COLORS.shape, bg, 0.7), fadedLetter = mixColor(COLORS.letter, bg, 0.7);
        var midTop = Math.max(P[1], F[1]), midBot = Math.min(pb, fb);

        // parts that stick out past the old object: faded
        if (P[1] < F[1]) drawPastedPart(g, P, [P[0], P[1], P[2], F[1] - P[1]], fadedShape, fadedLetter, ox, oy, S);
        if (pb > fb)     drawPastedPart(g, P, [P[0], fb, P[2], pb - fb], fadedShape, fadedLetter, ox, oy, S);
        if (P[0] < F[0]) drawPastedPart(g, P, [P[0], midTop, F[0] - P[0], midBot - midTop], fadedShape, fadedLetter, ox, oy, S);
        if (pr > fr)     drawPastedPart(g, P, [fr, midTop, pr - fr, midBot - midTop], fadedShape, fadedLetter, ox, oy, S);

        // the part inside: solid
        var ix = Math.max(P[0], F[0]), iy = midTop;
        drawPastedPart(g, P, [ix, iy, Math.min(pr, fr) - ix, midBot - iy], COLORS.shape, COLORS.letter, ox, oy, S);

        // the old object: dashed outline
        var x0 = ox + F[0] * S, y0 = oy + F[1] * S, x1 = ox + fr * S, y1 = oy + fb * S;
        var fw = Math.max(1, Math.round(1.5 * S)), dash = 4 * S, gap = 3 * S;
        dashedLine(g, x0, y0, x1, y0, COLORS.frame, fw, dash, gap);
        dashedLine(g, x1, y0, x1, y1, COLORS.frame, fw, dash, gap);
        dashedLine(g, x1, y1, x0, y1, COLORS.frame, fw, dash, gap);
        dashedLine(g, x0, y1, x0, y0, COLORS.frame, fw, dash, gap);

        // the edges it gets matched to: orange
        var ew = Math.max(2, Math.round(2.5 * S));
        if (edges.indexOf("T") >= 0) strokeLine(g, x0, y0, x1, y0, COLORS.edge, ew);
        if (edges.indexOf("B") >= 0) strokeLine(g, x0, y1, x1, y1, COLORS.edge, ew);
        if (edges.indexOf("L") >= 0) strokeLine(g, x0, y0, x0, y1, COLORS.edge, ew);
        if (edges.indexOf("R") >= 0) strokeLine(g, x1, y0, x1, y1, COLORS.edge, ew);
    }

    function drawText(g, text, color, x, y, font) {
        var pen = g.newPen(g.PenType.SOLID_COLOR, color, 1);
        if (font) g.drawString(text, pen, x, y, font);
        else g.drawString(text, pen, x, y);
    }

    function textWidth(g, text, font) {
        var m = font ? g.measureString(text, font) : g.measureString(text);
        return m[0];
    }

    function drawTile(btn, font) {
        var g = btn.graphics;
        var W = btn.size[0], H = btn.size[1];
        var on = btn.ptrOn;
        var bg = on ? COLORS.tileBgOn : COLORS.tileBg;

        fillRect(g, 0, 0, W, H, bg);
        var bc = on ? COLORS.borderOn : COLORS.border;
        strokeLine(g, 1, 1, W - 1, 1, bc, 2);
        strokeLine(g, W - 1, 1, W - 1, H - 1, bc, 2);
        strokeLine(g, W - 1, H - 1, 1, H - 1, bc, 2);
        strokeLine(g, 1, H - 1, 1, 1, bc, 2);

        var ox = (W - 96 * PIC_SCALE) / 2, oy = 12;
        var figs = btn.ptrTile.figs;
        for (var f = 0; f < figs.length; f++) drawFigure(g, figs[f], ox, oy, PIC_SCALE, bg);

        var ink = on ? COLORS.inkOn : COLORS.ink;
        var y = oy + 64 * PIC_SCALE + 8;
        var lines = btn.ptrTile.lines;
        for (var l = 0; l < lines.length; l++) {
            drawText(g, lines[l], ink, (W - textWidth(g, lines[l], font)) / 2, y, font);
            y += 18;
        }
    }

    // The little key under the tiles: what the dashed / light / orange / faded bits mean.
    function drawLegend(grp, font) {
        var g = grp.graphics;
        var W = grp.size[0], H = grp.size[1];
        var bg = COLORS.tileBg;
        fillRect(g, 0, 0, W, H, bg);
        var x = 10, cy = H / 2;
        var items = ["Old object", "Pasted object", "Edges it matches", "Sticks out"];
        for (var i = 0; i < items.length; i++) {
            if (i === 0) {
                dashedLine(g, x, cy - 6, x + 22, cy - 6, COLORS.frame, 2, 5, 3);
                dashedLine(g, x + 22, cy - 6, x + 22, cy + 6, COLORS.frame, 2, 5, 3);
                dashedLine(g, x + 22, cy + 6, x, cy + 6, COLORS.frame, 2, 5, 3);
                dashedLine(g, x, cy + 6, x, cy - 6, COLORS.frame, 2, 5, 3);
            } else if (i === 1) {
                fillRect(g, x, cy - 6, 22, 12, COLORS.shape);
            } else if (i === 2) {
                strokeLine(g, x, cy, x + 22, cy, COLORS.edge, 3);
            } else {
                fillRect(g, x, cy - 6, 22, 12, mixColor(COLORS.shape, bg, 0.7));
            }
            x += 30;
            drawText(g, items[i], COLORS.legendInk, x, cy - 9, font);
            x += textWidth(g, items[i], font) + 22;
        }
    }

    function makeFont(style, size) {
        try { return ScriptUI.newFont("Segoe UI", ScriptUI.FontStyle[style], size); } catch (eA) {}
        try { return ScriptUI.newFont("dialog", ScriptUI.FontStyle[style], size); } catch (eB) {}
        return null;
    }


    // ================================ go ================================

    try {
        main();
    } catch (err) {
        alert(TITLE + " ran into a problem:\n" + err.message + (err.line ? "   (line " + err.line + ")" : ""), TITLE);
    }

})();
