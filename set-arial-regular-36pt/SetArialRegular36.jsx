/*
  SetArialRegular36.jsx                                                     v2.0
  --------------------------------------------------------------------------
  Sets editable text (point text, area/paragraph text, text on a path) to a
  font, style and size you choose.  Out of the box that is Arial Regular, 36 pt
  - the same as before - until you save something else.

  What gets changed:
  - Text boxes are selected  -> only those (also inside selected groups).
  - Text is highlighted inside a box you're editing -> only the highlighted
    characters (or the whole box if the cursor is just blinking in it).
  - Nothing text-related is selected -> EVERY text box in the document.

  Two ways to run it:
    dialog  - shows the settings window, saves your choices, then applies them.
              (File > Scripts, or Shift+F7 through the AutoHotkey file)
    silent  - applies the last saved choices straight away.
              (F7 through the AutoHotkey file)

  Settings are saved to   %AppData%\SetArialRegular36\settings.txt
  so they are still there after you quit Illustrator.
*/

(function () {

    // ---- which mode? (the AutoHotkey file sets TEXTSTYLE_MODE before running this file) ----
    var mode = (typeof TEXTSTYLE_MODE === "string") ? TEXTSTYLE_MODE : "dialog";
    if (typeof TEXTSTYLE_MODE !== "undefined") { try { TEXTSTYLE_MODE = undefined; } catch (e0) {} }

    var TITLE = "Set Text Style";

    // What you get until you save something else (= the old Arial Regular 36 pt behaviour).
    var DEFAULTS = {
        fontFamily: "Arial",
        fontStyle:  "Regular",
        fontPS:     "ArialMT",   // Illustrator's internal name for the font
        size:       36,          // points
        confirm:    true         // show a "Done" message after applying
    };

    var SETTINGS_FOLDER = new Folder(Folder.userData + "/SetArialRegular36");
    var SETTINGS_FILE   = new File(SETTINGS_FOLDER.fullName + "/settings.txt");


    // ================================ main ================================

    function main() {
        var settings = loadSettings();                       // null = never saved yet
        var s = settings || copyOf(DEFAULTS);
        var needDialog = (mode === "dialog");
        var font = null;

        if (!needDialog) {
            if (app.documents.length === 0) { alert("Open a document first.", TITLE); return; }
            font = resolveFont(s);
            if (!font) {
                alert("The saved font (" + describe(s) + ") isn't installed on this computer.\n" +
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
            font = resolveFont(s);
            if (!font) { alert("Couldn't load that font. Please pick another one.", TITLE); return; }
        }

        if (app.documents.length === 0) { alert("Open a document first.", TITLE); return; }

        applyStyle(app.activeDocument, font, s);
    }


    // ============================ the real work ============================

    function applyStyle(doc, font, s) {
        // Large Canvas documents (artboards over 5.77 m) store every size at 1/10,
        // so 36 pt has to be written as 36 / scaleFactor (10 there, 1 normally).
        var SF = 1;
        try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
        var size = s.size / SF;

        var sel = null;
        try { sel = doc.selection; } catch (eSel) {}

        var changed = 0, skipped = 0, scope = "";

        if (sel && sel.typename === "TextRange") {
            // You're inside a text box. Highlighted letters -> just those; blinking cursor -> the whole box.
            var target = sel, wholeBox = false;
            try {
                if (sel.length === 0) { target = sel.story.textRange; wholeBox = true; }
            } catch (eStory) {}
            try {
                target.characterAttributes.textFont = font;
                target.characterAttributes.size = size;
                changed = 1;
            } catch (eT) { skipped = 1; }
            scope = wholeBox ? "the text box you were editing" : "the highlighted text";
        } else {
            var frames = [];
            if (sel && sel.length > 0) {
                for (var i = 0; i < sel.length; i++) collectTextFrames(sel[i], frames);
            }
            if (frames.length > 0) {
                scope = "your selection";
            } else {
                // Nothing text-related selected -> every text box in the document
                for (var t = 0; t < doc.textFrames.length; t++) frames.push(doc.textFrames[t]);
                scope = "the whole document";
            }

            for (var g = 0; g < frames.length; g++) {
                try {
                    var attrs = frames[g].textRange.characterAttributes;
                    attrs.textFont = font;
                    attrs.size = size;                       // 36 pt on screen
                    changed++;
                } catch (err) {
                    skipped++;                               // e.g. locked or hidden
                }
            }
        }

        if (changed === 0 && skipped === 0) {
            alert("No editable text boxes were found.", TITLE);
            return;
        }

        var msg = "Done. Set " + changed + " text box" + (changed === 1 ? "" : "es") + " in " + scope +
                  " to " + describe(s) + ".";
        if (skipped > 0) {
            msg += "\n\n" + skipped + " couldn't be changed (most likely locked or hidden).";
        }
        if (s.confirm || skipped > 0) alert(msg, TITLE);
    }

    // Gathers text frames from a selected item, looking inside groups (and groups inside groups).
    function collectTextFrames(item, bucket) {
        if (!item) return;
        if (item.typename === "TextFrame") {
            bucket.push(item);
        } else if (item.typename === "GroupItem") {
            for (var i = 0; i < item.pageItems.length; i++) collectTextFrames(item.pageItems[i], bucket);
        }
        // other item types (paths, images, ...) are ignored
    }

    // Finds the real installed font for the saved settings: internal name first, then family + style.
    function resolveFont(s) {
        var names = [s.fontPS];
        if (s.fontPS === DEFAULTS.fontPS) names.push("Arial-Regular", "Arial");   // other common Arial Regular names
        var i;
        for (i = 0; i < names.length; i++) {
            if (!names[i]) continue;
            try {
                var f = app.textFonts.getByName(names[i]);
                if (f) return f;
            } catch (e) { /* not found under that name, keep trying */ }
        }
        for (i = 0; i < app.textFonts.length; i++) {
            var tf = app.textFonts[i];
            var fam = "", sty = "";
            try { fam = String(tf.family); sty = String(tf.style); } catch (e2) { continue; }
            if (fam === s.fontFamily && sty.toLowerCase() === String(s.fontStyle).toLowerCase()) return tf;
        }
        return null;
    }

    function describe(s) {
        return s.fontFamily + " " + s.fontStyle + ", " + s.size + " pt";
    }

    function copyOf(o) {
        var c = {};
        for (var k in o) c[k] = o[k];
        return c;
    }


    // ============================== settings ==============================

    function loadSettings() {
        if (!SETTINGS_FILE.exists) return null;
        var s = copyOf(DEFAULTS);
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
            if (typeof DEFAULTS[key] === "boolean") {
                s[key] = (val === "true");
            } else if (typeof DEFAULTS[key] === "number") {
                var n = parseFloat(val);
                if (!isNaN(n) && n > 0) s[key] = n;
            } else if (val !== "") {
                s[key] = val;
            }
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


    // ============================== the font list ==============================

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

    // Reads the font and size from whatever is selected right now (null if there's no text).
    function readFromSelection(doc) {
        var sel = null;
        try { sel = doc.selection; } catch (e0) { return null; }
        if (!sel) return null;

        var range = null;
        if (sel.typename === "TextRange") {
            range = sel;
        } else if (sel.length > 0) {
            var frames = [];
            for (var i = 0; i < sel.length; i++) collectTextFrames(sel[i], frames);
            if (frames.length > 0) range = frames[0].textRange;
        }
        if (!range) return null;

        try {
            var attrs = (range.characters.length > 0) ? range.characters[0].characterAttributes : range.characterAttributes;
            var tf = attrs.textFont;
            var SF = 1;
            try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
            return {
                family: String(tf.family), style: String(tf.style), ps: String(tf.name),
                size: Math.round(attrs.size * SF * 100) / 100
            };
        } catch (e1) { return null; }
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

        if (idx.list.length === 0) {
            alert("Couldn't read the list of installed fonts.", TITLE);
            return null;
        }

        var state = { fam: null };          // the family currently chosen (it may be filtered out of view)

        var dlg = new Window("dialog", TITLE);
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.margins = 18;
        dlg.spacing = 12;

        // -- Font --
        var pFont = dlg.add("panel", undefined, "Font");
        pFont.orientation = "column";
        pFont.alignChildren = ["fill", "top"];
        pFont.margins = [14, 20, 14, 12];
        pFont.spacing = 8;

        var rowSearch = pFont.add("group");
        rowSearch.orientation = "row";
        rowSearch.alignChildren = ["left", "center"];
        rowSearch.add("statictext", undefined, "Find a font:");
        var search = rowSearch.add("edittext", undefined, "");
        search.preferredSize.width = 270;
        search.helpTip = "Type part of a font's name to narrow the list.";

        var famList = pFont.add("listbox", undefined, []);
        famList.preferredSize = [360, 230];

        var rowStyle = pFont.add("group");
        rowStyle.orientation = "row";
        rowStyle.alignChildren = ["left", "center"];
        rowStyle.add("statictext", undefined, "Style:");
        var styleDD = rowStyle.add("dropdownlist", undefined, []);
        styleDD.preferredSize.width = 240;
        styleDD.helpTip = "Regular, Bold, Italic, Narrow ... Pick Regular for the plain version.";

        var bGrab = pFont.add("button", undefined, "Use the font and size of the selected text");
        bGrab.alignment = ["left", "top"];
        bGrab.helpTip = "Select some text first, then click this to copy its font and size into this window.";

        // -- Size --
        var pSize = dlg.add("panel", undefined, "Size");
        pSize.orientation = "row";
        pSize.alignChildren = ["left", "center"];
        pSize.margins = [14, 20, 14, 12];
        pSize.spacing = 8;
        var sizeBox = pSize.add("edittext", undefined, String(s.size));
        sizeBox.preferredSize.width = 80;
        pSize.add("statictext", undefined, "pt");

        // -- After applying --
        var cbConfirm = dlg.add("checkbox", undefined, "Show a message when it's done");
        cbConfirm.value = !!s.confirm;

        // -- Summary + hint --
        var summary = dlg.add("statictext", undefined, "");
        summary.preferredSize.width = 380;
        var hint = dlg.add("statictext", undefined, "F7 applies these settings straight away.  Shift+F7 opens this window.");

        // -- Buttons --
        var btns = dlg.add("group");
        btns.orientation = "row";
        btns.alignment = "right";
        btns.spacing = 10;
        var bSave   = btns.add("button", undefined, "Save only");
        var bCancel = btns.add("button", undefined, "Cancel", { name: "cancel" });
        // No "ok" name on purpose: pressing Enter in the search box must not apply the style by accident.
        var bOK     = btns.add("button", undefined, "Save and Apply");
        bSave.preferredSize   = [110, 32];
        bCancel.preferredSize = [100, 32];
        bOK.preferredSize     = [140, 32];

        // ---- behaviour ----

        function updateSummary() {
            var styleName = (styleDD.selection) ? state.fam.styles[styleDD.selection.index].style : "-";
            var famName = state.fam ? state.fam.family : "(no font picked)";
            summary.text = "Will use:  " + famName + "  " + styleName + ",  " + sizeBox.text + " pt";
        }

        // Fills the style drop-down for a family and picks `wantedStyle` (or Regular, which is listed first).
        function setFamily(fam, wantedStyle) {
            state.fam = fam;
            styleDD.removeAll();
            var pick = 0;
            for (var i = 0; i < fam.styles.length; i++) {
                styleDD.add("item", fam.styles[i].style);
                if (wantedStyle && fam.styles[i].style.toLowerCase() === wantedStyle.toLowerCase()) pick = i;
            }
            styleDD.selection = pick;
            updateSummary();
        }

        // Rebuilds the family list, showing only names that contain the search text.
        function fillFamilies() {
            var needle = search.text.toLowerCase();
            famList.removeAll();
            var current = null;
            for (var i = 0; i < idx.list.length; i++) {
                var fam = idx.list[i];
                if (needle && fam.lower.indexOf(needle) < 0) continue;
                var item = famList.add("item", fam.family);
                item.famRef = fam;
                if (fam === state.fam) current = item;
            }
            if (current) {
                famList.selection = current;
                try { famList.revealItem(current); } catch (eR) {}
            }
        }

        search.onChanging = function () { fillFamilies(); };

        famList.onChange = function () {
            if (!famList.selection) return;
            if (famList.selection.famRef === state.fam) return;   // same family: keep the style you picked
            setFamily(famList.selection.famRef, null);
        };

        styleDD.onChange = function () { updateSummary(); };
        sizeBox.onChanging = function () { updateSummary(); };

        bGrab.onClick = function () {
            var doc = (app.documents.length > 0) ? app.activeDocument : null;
            var got = doc ? readFromSelection(doc) : null;
            if (!got) {
                alert("Select a text box (or some text) in your document first.", TITLE);
                return;
            }
            var fam = idx.map["k_" + got.family.toLowerCase()];
            if (!fam) { alert("That font isn't in the list of installed fonts.", TITLE); return; }
            search.text = "";
            setFamily(fam, got.style);
            fillFamilies();
            sizeBox.text = String(got.size);
            updateSummary();
        };

        // Starting point: the saved family and style, if that font is installed here.
        var startFam = idx.map["k_" + String(s.fontFamily).toLowerCase()];
        if (startFam) setFamily(startFam, s.fontStyle);
        fillFamilies();
        updateSummary();

        var outcome = null;
        var chosen = null;

        // Checks the window's contents; returns the settings, or null (after telling you what's wrong).
        function collect() {
            if (!state.fam || !styleDD.selection) { alert("Please pick a font first.", TITLE); return null; }
            var raw = String(sizeBox.text).replace(/^\s+|\s+$/g, "").replace(",", ".");
            var n = parseFloat(raw);
            if (!/^\d+(\.\d+)?$/.test(raw) || isNaN(n) || n < 0.1 || n > 1296) {
                alert("The size has to be a number between 0.1 and 1296.", TITLE);
                return null;
            }
            var st = state.fam.styles[styleDD.selection.index];
            return {
                fontFamily: state.fam.family,
                fontStyle:  st.style,
                fontPS:     st.ps,
                size:       n,
                confirm:    cbConfirm.value
            };
        }

        bSave.onClick   = function () { chosen = collect(); if (!chosen) return; outcome = "save"; dlg.close(); };
        bCancel.onClick = function () { outcome = null; dlg.close(); };
        bOK.onClick     = function () { chosen = collect(); if (!chosen) return; outcome = "ok"; dlg.close(); };

        search.active = true;               // start with the cursor in the search box
        dlg.center();
        dlg.show();
        if (!outcome) return null;

        return { saveOnly: (outcome === "save"), settings: chosen };
    }

    main();

})();
