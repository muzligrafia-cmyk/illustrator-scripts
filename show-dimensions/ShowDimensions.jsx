/*
  ShowDimensions.jsx                                                        v2.0
  --------------------------------------------------------------------------
  Adds a width and height label above each selected item.
    - One item (or one group) selected -> one label.
    - Several items selected           -> one label per item.

  Two ways to run it:
    run      - labels the selection with the saved options.
               (Ctrl+Shift+M through ShowDimensions.ahk, or File > Scripts)
    options  - opens the options window first (font, size, unit, decimals,
               decimal mark, label format, text before/after).
               (Ctrl+Alt+Shift+M through ShowDimensions.ahk)

  Options are saved to   %AppData%\ShowDimensions\settings.txt
  Out of the box it looks like before: Arial 18 pt, millimetres,
  "[Width: 120.00 mm | Height: 80.00 mm]".
*/

(function () {

    // ---- which mode? (ShowDimensions.ahk sets SHOWDIM_MODE before running this file) ----
    var mode = (typeof SHOWDIM_MODE === "string") ? SHOWDIM_MODE : "run";
    if (typeof SHOWDIM_MODE !== "undefined") { try { SHOWDIM_MODE = undefined; } catch (e0) {} }

    var TITLE = "Show Dimensions";

    var DEFAULTS = {
        fontFamily: "Arial",
        fontStyle:  "Regular",
        fontPS:     "ArialMT",   // Illustrator's internal name for the font
        size:       18,          // pt
        unit:       "mm",        // see UNITS below
        decimals:   2,           // 0, 1 or 2
        decimalMark: ".",        // "." or ","
        showUnit:   true,
        format:     "labels",    // see FORMATS below
        before:     "[",
        after:      "]"
    };

    var UNITS = [
        { key: "mm",    label: "Millimetres (mm)" },
        { key: "cm",    label: "Centimetres (cm)" },
        { key: "m",     label: "Metres (m)" },
        { key: "pt",    label: "Points (pt)" },
        { key: "px",    label: "Pixels (px)" },
        { key: "pc",    label: "Picas (e.g. 3p6)" },
        { key: "in",    label: "Inches (in)" },
        { key: "ftin",  label: "Feet + inches (e.g. 3' 4.25\")" },
        { key: "frin",  label: "Fractional inches (e.g. 4 3/8\", to 1/16)" },
        { key: "doc",   label: "Follow the document's ruler units" }
    ];

    var FORMATS = [
        { key: "labels",   label: "Width: 120 mm | Height: 80 mm" },
        { key: "eachUnit", label: "120 mm \u00D7 80 mm" },
        { key: "oneUnit",  label: "120 \u00D7 80 mm" }
    ];

    var SETTINGS_FOLDER = new Folder(Folder.userData + "/ShowDimensions");
    var SETTINGS_FILE   = new File(SETTINGS_FOLDER.fullName + "/settings.txt");

    // Large Canvas documents (artboards over 5.77 m) store every size at 1/10.
    // SF is 10 there and 1 in normal documents.
    var SF = 1;


    // ================================ main ================================

    function main() {
        var s = loadSettings();
        var needDialog = (mode === "options");
        var font = null;

        if (!needDialog) {
            if (!checkSelection()) return;
            font = resolveFont(s);
            if (!font) {
                alert("The saved font (" + s.fontFamily + " " + s.fontStyle + ") isn't installed on this computer.\n" +
                      "Please pick another one in the next window.", TITLE);
                needDialog = true;
            }
        }

        if (needDialog) {
            var result = showDialog(s);
            if (!result) return;                             // cancelled
            s = result.settings;
            saveSettings(s);
            if (result.saveOnly) return;
            if (!checkSelection()) return;
            font = resolveFont(s);
            if (!font) { alert("Couldn't load that font. Please pick another one.", TITLE); return; }
        }

        labelSelection(app.activeDocument, font, s);
    }

    function checkSelection() {
        if (app.documents.length === 0) { alert("No document is open.", TITLE); return false; }
        var sel = app.activeDocument.selection;
        if (!sel || sel.length === 0 || sel.typename === "TextRange") {
            alert("Nothing is selected.\nPlease select one or more objects and run the script again.", TITLE);
            return false;
        }
        return true;
    }


    // ============================ the labels ============================

    function labelSelection(doc, font, s) {
        try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
        var sel = doc.selection;
        var items = [];
        for (var i = 0; i < sel.length; i++) items.push(sel[i]);   // copy: adding labels changes the selection
        var unit = (s.unit === "doc") ? docUnit(doc) : s.unit;
        for (var j = 0; j < items.length; j++) {
            var b = items[j].geometricBounds;                       // [left, top, right, bottom]
            addLabel(doc, b, makeLabel(b, s, unit), font, s);
        }
    }

    function makeLabel(bounds, s, unit) {
        var wPt = Math.abs(bounds[2] - bounds[0]) * SF;
        var hPt = Math.abs(bounds[1] - bounds[3]) * SF;
        return s.before + formatPair(wPt, hPt, s, unit) + s.after;
    }

    // Builds "Width: ... | Height: ..." or "... x ..." from two sizes in points.
    function formatPair(wPt, hPt, s, unit) {
        var w = formatValue(wPt, s, unit), h = formatValue(hPt, s, unit);
        var x = " \u00D7 ";
        if (s.format === "eachUnit") return w.num + w.unit + x + h.num + h.unit;
        if (s.format === "oneUnit")  return w.num + w.bare + x + h.num + h.unit;
        return "Width: " + w.num + w.unit + " | Height: " + h.num + h.unit;
    }

    // One size in points -> { num, unit, bare }.
    // "unit" is what follows the number (empty when the unit is hidden).
    // "bare" is what follows the first number in "120 x 80 mm" (units that are part of the number keep theirs).
    function formatValue(pt, s, unit) {
        var label = s.showUnit;
        if (unit === "pc") {
            var picas = Math.floor(pt / 12 + 1e-9);
            var rest = pt - picas * 12;
            var r = num(rest, s);
            if (parseFloat(r.replace(",", ".")) >= 12) { picas += 1; r = num(0, s); }   // 11.999 rounding up
            return { num: picas + "p" + r, unit: "", bare: "" };
        }
        if (unit === "ftin") {
            var inches = pt / 72;
            var feet = Math.floor(inches / 12 + 1e-9);
            var rem = inches - feet * 12;
            var ri = num(rem, s);
            if (parseFloat(ri.replace(",", ".")) >= 12) { feet += 1; ri = num(0, s); }
            var t = (feet > 0 ? feet + "' " : "") + ri + "\"";
            return { num: t, unit: "", bare: "" };
        }
        if (unit === "frin") {
            var six = Math.round(pt / 72 * 16);
            var whole = Math.floor(six / 16), part = six - whole * 16, den = 16;
            while (part > 0 && part % 2 === 0) { part /= 2; den /= 2; }
            var txt = (part === 0) ? String(whole) : ((whole > 0 ? whole + " " : "") + part + "/" + den);
            var mark = label ? "\"" : "";
            return { num: txt, unit: mark, bare: mark };
        }
        var factor = 1, name = unit;
        if (unit === "mm") factor = 25.4 / 72;
        else if (unit === "cm") factor = 2.54 / 72;
        else if (unit === "m") factor = 0.0254 / 72;
        else if (unit === "in") factor = 1 / 72;
        else if (unit === "px") factor = 1;
        else { factor = 1; name = "pt"; }
        return { num: num(pt * factor, s), unit: label ? " " + name : "", bare: "" };
    }

    // A number with a fixed number of decimals and the chosen decimal mark.
    function num(v, s) {
        var d = Math.max(0, Math.min(2, Math.round(s.decimals)));
        var t = v.toFixed(d);
        if (t === "-0" || /^-0[.]0+$/.test(t)) t = t.substring(1);
        if (s.decimalMark === ",") t = t.replace(".", ",");
        return t;
    }

    // The document's own ruler units as one of ours.
    function docUnit(doc) {
        var u;
        try { u = doc.rulerUnits; } catch (e) { return "mm"; }
        if (u === RulerUnits.Millimeters) return "mm";
        if (u === RulerUnits.Centimeters) return "cm";
        if (u === RulerUnits.Inches) return "in";
        if (u === RulerUnits.Points) return "pt";
        if (u === RulerUnits.Picas) return "pc";
        if (u === RulerUnits.Pixels) return "px";
        try { if (u === RulerUnits.Meters) return "m"; } catch (e1) {}
        try { if (u === RulerUnits.Feet || u === RulerUnits.FeetInches) return "ftin"; } catch (e2) {}
        return "mm";
    }

    function addLabel(doc, bounds, text, font, s) {
        var size  = s.size / SF;
        var gap   = 14 / SF;                       // gap between the object's top and the label
        var centerX = (bounds[0] + bounds[2]) / 2;

        var tf = doc.activeLayer.textFrames.add();
        tf.contents = text;
        var attr = tf.textRange.characterAttributes;
        try { attr.textFont = font; } catch (eF) {}
        attr.size = size;
        attr.fillColor = makeBlack(doc);

        // Centred above the object, with its bottom edge "gap" above the object's top
        var vb = tf.visibleBounds;                 // [left, top, right, bottom]
        var w = vb[2] - vb[0], h = vb[1] - vb[3];
        tf.position = [centerX - w / 2, bounds[1] + gap + h];
    }

    function makeBlack(doc) {
        if (doc.documentColorSpace === DocumentColorSpace.CMYK) {
            var c = new CMYKColor();
            c.cyan = 0; c.magenta = 0; c.yellow = 0; c.black = 100;
            return c;
        }
        var r = new RGBColor();
        r.red = 0; r.green = 0; r.blue = 0;
        return r;
    }


    // ============================== fonts ==============================

    // Finds the real installed font for the saved settings: internal name first, then family + style.
    function resolveFont(s) {
        var names = [s.fontPS];
        if (s.fontPS === DEFAULTS.fontPS) names.push("Arial-Regular", "Arial");
        var i;
        for (i = 0; i < names.length; i++) {
            if (!names[i]) continue;
            try {
                var f = app.textFonts.getByName(names[i]);
                if (f) return f;
            } catch (e) { }
        }
        for (i = 0; i < app.textFonts.length; i++) {
            var tf = app.textFonts[i];
            var fam = "", sty = "";
            try { fam = String(tf.family); sty = String(tf.style); } catch (e2) { continue; }
            if (fam === s.fontFamily && sty.toLowerCase() === String(s.fontStyle).toLowerCase()) return tf;
        }
        return null;
    }

    // Reads every installed font once and groups the styles under their family.
    function buildFontIndex() {
        var list = [], map = {};
        var all = app.textFonts;
        for (var i = 0; i < all.length; i++) {
            var fam = "", sty = "", ps = "";
            try { fam = String(all[i].family); sty = String(all[i].style); ps = String(all[i].name); } catch (e) { continue; }
            if (!fam || !ps) continue;
            var key = "k_" + fam.toLowerCase();
            if (!map[key]) {
                map[key] = { family: fam, lower: fam.toLowerCase(), styles: [] };
                list.push(map[key]);
            }
            map[key].styles.push({ style: sty, ps: ps });
        }
        list.sort(function (a, b) { return a.lower < b.lower ? -1 : (a.lower > b.lower ? 1 : 0); });
        for (var j = 0; j < list.length; j++) list[j].styles.sort(compareStyles);
        return { list: list, map: map };
    }

    function styleRank(name) {
        var n = name.toLowerCase();
        return (n === "regular" || n === "roman" || n === "book" || n === "normal") ? 0 : 1;
    }

    function compareStyles(a, b) {                           // "Regular" first, then A-Z
        var ra = styleRank(a.style), rb = styleRank(b.style);
        if (ra !== rb) return ra - rb;
        var x = a.style.toLowerCase(), y = b.style.toLowerCase();
        return x < y ? -1 : (x > y ? 1 : 0);
    }

    // Font and size of the selected text (null if no text is selected).
    function readFromSelection(doc) {
        var sel = null;
        try { sel = doc.selection; } catch (e0) { return null; }
        if (!sel) return null;
        var range = null;
        if (sel.typename === "TextRange") {
            range = sel;
        } else if (sel.length > 0) {
            for (var i = 0; i < sel.length && !range; i++) range = firstText(sel[i]);
        }
        if (!range) return null;
        try {
            var attrs = (range.characters.length > 0) ? range.characters[0].characterAttributes : range.characterAttributes;
            var tf = attrs.textFont;
            var sf = 1;
            try { if (doc.scaleFactor > 0) sf = doc.scaleFactor; } catch (eSF) {}
            return { family: String(tf.family), style: String(tf.style), size: Math.round(attrs.size * sf * 100) / 100 };
        } catch (e1) { return null; }
    }

    function firstText(item) {
        if (item.typename === "TextFrame") return item.textRange;
        if (item.typename === "GroupItem") {
            for (var i = 0; i < item.pageItems.length; i++) {
                var r = firstText(item.pageItems[i]);
                if (r) return r;
            }
        }
        return null;
    }


    // ============================== settings ==============================

    function copyOf(o) {
        var c = {};
        for (var k in o) c[k] = o[k];
        return c;
    }

    function loadSettings() {
        var s = copyOf(DEFAULTS);
        try {
            if (!SETTINGS_FILE.exists) return s;
            SETTINGS_FILE.encoding = "UTF-8";
            if (!SETTINGS_FILE.open("r")) return s;
            var lines = SETTINGS_FILE.read().split(/\r?\n/);
            SETTINGS_FILE.close();
            for (var i = 0; i < lines.length; i++) {
                var eq = lines[i].indexOf("=");
                if (eq < 1) continue;
                var key = lines[i].substring(0, eq), val = lines[i].substring(eq + 1);
                if (!(key in DEFAULTS)) continue;
                if (typeof DEFAULTS[key] === "boolean") s[key] = (val === "true");
                else if (typeof DEFAULTS[key] === "number") { var n = parseFloat(val); if (!isNaN(n)) s[key] = n; }
                else s[key] = val;                    // text (before/after may be empty on purpose)
            }
        } catch (e) { }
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
        // Reading all the fonts can take a moment on a big font library, so say so.
        var wait = null;
        try {
            wait = new Window("palette", TITLE);
            wait.margins = 24;
            wait.add("statictext", undefined, "Loading your fonts, one moment...");
            wait.center();
            wait.show();
            wait.update();
        } catch (eW) { wait = null; }
        var idx = buildFontIndex();
        if (wait) { try { wait.close(); } catch (eC) {} }
        if (idx.list.length === 0) { alert("Couldn't read the list of installed fonts.", TITLE); return null; }

        // Preview size: the first selected item, or a made-up 120.5 x 80 mm
        var previewW = 120.5 * 72 / 25.4, previewH = 80 * 72 / 25.4, previewUnitDoc = "mm";
        if (app.documents.length > 0) {
            var d0 = app.activeDocument;
            previewUnitDoc = docUnit(d0);
            try {
                var sel0 = d0.selection;
                if (sel0 && sel0.length > 0 && sel0.typename !== "TextRange") {
                    var sf0 = 1;
                    try { if (d0.scaleFactor > 0) sf0 = d0.scaleFactor; } catch (eS0) {}
                    var b0 = sel0[0].geometricBounds;
                    previewW = Math.abs(b0[2] - b0[0]) * sf0;
                    previewH = Math.abs(b0[1] - b0[3]) * sf0;
                }
            } catch (eP0) {}
        }

        var state = { fam: null };

        var dlg = new Window("dialog", TITLE);
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.margins = 18;
        dlg.spacing = 12;

        var cols = dlg.add("group");
        cols.orientation = "row";
        cols.alignChildren = ["fill", "top"];
        cols.spacing = 12;
        var left = cols.add("group");
        left.orientation = "column";
        left.alignChildren = ["fill", "top"];
        left.spacing = 12;
        var right = cols.add("group");
        right.orientation = "column";
        right.alignChildren = ["fill", "top"];
        right.spacing = 12;

        // -- Font (same layout as Set Text Style) --
        var pFont = left.add("panel", undefined, "Font");
        pFont.orientation = "column";
        pFont.alignChildren = ["fill", "top"];
        pFont.margins = [14, 20, 14, 12];
        pFont.spacing = 8;

        var rowSearch = pFont.add("group");
        rowSearch.orientation = "row";
        rowSearch.alignChildren = ["left", "center"];
        rowSearch.add("statictext", undefined, "Find a font:");
        var search = rowSearch.add("edittext", undefined, "");
        search.preferredSize.width = 230;
        search.helpTip = "Type part of a font's name to narrow the list.";

        var famList = pFont.add("listbox", undefined, []);
        famList.preferredSize = [330, 230];

        var rowStyle = pFont.add("group");
        rowStyle.orientation = "row";
        rowStyle.alignChildren = ["left", "center"];
        rowStyle.add("statictext", undefined, "Style:");
        var styleDD = rowStyle.add("dropdownlist", undefined, []);
        styleDD.preferredSize.width = 220;

        var rowSize = pFont.add("group");
        rowSize.orientation = "row";
        rowSize.alignChildren = ["left", "center"];
        rowSize.add("statictext", undefined, "Size:");
        var sizeBox = rowSize.add("edittext", undefined, String(s.size));
        sizeBox.preferredSize.width = 70;
        rowSize.add("statictext", undefined, "pt");

        var bGrab = pFont.add("button", undefined, "Use the font and size of the selected text");
        bGrab.alignment = ["left", "top"];
        bGrab.helpTip = "Select some text first, then click this to copy its font and size into this window.";

        // -- Numbers --
        var pNum = right.add("panel", undefined, "Numbers");
        pNum.orientation = "column";
        pNum.alignChildren = ["left", "top"];
        pNum.margins = [14, 20, 14, 12];
        pNum.spacing = 8;

        function row(parent, label) {
            var g = parent.add("group");
            g.orientation = "row";
            g.alignChildren = ["left", "center"];
            var l = g.add("statictext", undefined, label);
            l.preferredSize.width = 100;
            return g;
        }

        var unitDD = row(pNum, "Unit:").add("dropdownlist", undefined, []);
        for (var u = 0; u < UNITS.length; u++) unitDD.add("item", UNITS[u].label);
        unitDD.preferredSize.width = 270;
        unitDD.selection = indexOfKey(UNITS, s.unit);

        var decDD = row(pNum, "Decimal places:").add("dropdownlist", undefined, ["0  (12)", "1  (12.5)", "2  (12.50)"]);
        decDD.selection = Math.max(0, Math.min(2, Math.round(s.decimals)));

        var gMark = row(pNum, "Decimal mark:");
        var rPoint = gMark.add("radiobutton", undefined, "Point  (12.50)");
        var rComma = gMark.add("radiobutton", undefined, "Comma  (12,50)");
        rComma.value = (s.decimalMark === ",");
        rPoint.value = !rComma.value;

        var cbUnit = pNum.add("checkbox", undefined, "Show the unit (mm, cm, in ...)");
        cbUnit.value = !!s.showUnit;

        // -- Label --
        var pLab = right.add("panel", undefined, "Label");
        pLab.orientation = "column";
        pLab.alignChildren = ["left", "top"];
        pLab.margins = [14, 20, 14, 12];
        pLab.spacing = 8;

        var fmtDD = row(pLab, "Format:").add("dropdownlist", undefined, []);
        for (var f = 0; f < FORMATS.length; f++) fmtDD.add("item", FORMATS[f].label);
        fmtDD.preferredSize.width = 270;
        fmtDD.selection = indexOfKey(FORMATS, s.format);

        var beforeBox = row(pLab, "Text before:").add("edittext", undefined, s.before);
        beforeBox.preferredSize.width = 120;
        beforeBox.helpTip = "Anything you like in front of the numbers, e.g. [  (  or nothing at all.";
        var afterBox = row(pLab, "Text after:").add("edittext", undefined, s.after);
        afterBox.preferredSize.width = 120;
        afterBox.helpTip = "Anything you like after the numbers, e.g. ]  )  or nothing at all.";

        // -- Preview --
        var pPrev = right.add("panel", undefined, "Preview");
        pPrev.alignChildren = ["fill", "top"];
        pPrev.margins = [14, 20, 14, 12];
        var preview = pPrev.add("statictext", undefined, "");
        preview.preferredSize.width = 370;

        var hint = dlg.add("statictext", undefined, "Ctrl+Shift+M labels the selection with these options.  Ctrl+Alt+Shift+M opens this window.");

        // -- Buttons --
        var btns = dlg.add("group");
        btns.orientation = "row";
        btns.alignment = "right";
        btns.spacing = 10;
        var bSave   = btns.add("button", undefined, "Save only");
        var bCancel = btns.add("button", undefined, "Cancel", { name: "cancel" });
        // No "ok" name on purpose: pressing Enter in the search box must not apply by accident.
        var bOK     = btns.add("button", undefined, "Save and Apply");
        bSave.preferredSize   = [110, 32];
        bCancel.preferredSize = [100, 32];
        bOK.preferredSize     = [140, 32];

        // ---- behaviour ----

        function current() {
            var c = copyOf(s);
            c.unit = UNITS[unitDD.selection ? unitDD.selection.index : 0].key;
            c.decimals = decDD.selection ? decDD.selection.index : 2;
            c.decimalMark = rComma.value ? "," : ".";
            c.showUnit = cbUnit.value;
            c.format = FORMATS[fmtDD.selection ? fmtDD.selection.index : 0].key;
            c.before = beforeBox.text;
            c.after = afterBox.text;
            return c;
        }

        function updatePreview() {
            var c = current();
            var unit = (c.unit === "doc") ? previewUnitDoc : c.unit;
            preview.text = c.before + formatPair(previewW, previewH, c, unit) + c.after;
        }

        function setFamily(fam, wantedStyle) {
            state.fam = fam;
            styleDD.removeAll();
            var pick = 0;
            for (var i = 0; i < fam.styles.length; i++) {
                styleDD.add("item", fam.styles[i].style);
                if (wantedStyle && fam.styles[i].style.toLowerCase() === wantedStyle.toLowerCase()) pick = i;
            }
            styleDD.selection = pick;
        }

        function fillFamilies() {
            var needle = search.text.toLowerCase();
            famList.removeAll();
            var cur = null;
            for (var i = 0; i < idx.list.length; i++) {
                var fam = idx.list[i];
                if (needle && fam.lower.indexOf(needle) < 0) continue;
                var item = famList.add("item", fam.family);
                item.famRef = fam;
                if (fam === state.fam) cur = item;
            }
            if (cur) {
                famList.selection = cur;
                try { famList.revealItem(cur); } catch (eR) {}
            }
        }

        search.onChanging = function () { fillFamilies(); };
        famList.onChange = function () {
            if (!famList.selection) return;
            if (famList.selection.famRef === state.fam) return;
            setFamily(famList.selection.famRef, null);
        };

        unitDD.onChange = decDD.onChange = fmtDD.onChange = updatePreview;
        rPoint.onClick = rComma.onClick = cbUnit.onClick = updatePreview;
        beforeBox.onChanging = afterBox.onChanging = updatePreview;

        bGrab.onClick = function () {
            var doc = (app.documents.length > 0) ? app.activeDocument : null;
            var got = doc ? readFromSelection(doc) : null;
            if (!got) { alert("Select a text box (or some text) in your document first.", TITLE); return; }
            var fam = idx.map["k_" + got.family.toLowerCase()];
            if (!fam) { alert("That font isn't in the list of installed fonts.", TITLE); return; }
            search.text = "";
            setFamily(fam, got.style);
            fillFamilies();
            sizeBox.text = String(got.size);
        };

        var startFam = idx.map["k_" + String(s.fontFamily).toLowerCase()];
        if (startFam) setFamily(startFam, s.fontStyle);
        fillFamilies();
        updatePreview();

        var outcome = null, chosen = null;

        function collect() {
            if (!state.fam || !styleDD.selection) { alert("Please pick a font first.", TITLE); return null; }
            var raw = String(sizeBox.text).replace(/^\s+|\s+$/g, "").replace(",", ".");
            var n = parseFloat(raw);
            if (!/^\d+(\.\d+)?$/.test(raw) || isNaN(n) || n < 0.1 || n > 1296) {
                alert("The size has to be a number between 0.1 and 1296.", TITLE);
                return null;
            }
            var c = current();
            var st = state.fam.styles[styleDD.selection.index];
            c.fontFamily = state.fam.family;
            c.fontStyle = st.style;
            c.fontPS = st.ps;
            c.size = n;
            return c;
        }

        bSave.onClick   = function () { chosen = collect(); if (!chosen) return; outcome = "save"; dlg.close(); };
        bCancel.onClick = function () { outcome = null; dlg.close(); };
        bOK.onClick     = function () { chosen = collect(); if (!chosen) return; outcome = "ok"; dlg.close(); };

        search.active = true;
        dlg.center();
        dlg.show();
        if (!outcome) return null;
        return { saveOnly: (outcome === "save"), settings: chosen };
    }

    function indexOfKey(list, key) {
        for (var i = 0; i < list.length; i++) if (list[i].key === key) return i;
        return 0;
    }

    main();

})();
