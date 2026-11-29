#target illustrator

/*
    FindReplaceText.jsx
    Find & Replace for live text in Adobe Illustrator.

    - Scope: selected text box(es) only, or the whole document
    - Partial match or whole-word match (accent-aware, so Hungarian letters count as letters)
    - Case sensitive on/off
    - Previous / Next / Replace / Replace all
    - Highlight all: recolours the matching letters with a colour you choose
    - Live counter of how many matches were found
    - Text on locked or hidden layers/objects is skipped
*/

(function () {

    if (app.documents.length === 0) {
        alert("Please open a document first.");
        return;
    }

    var doc = app.activeDocument;

    // ------------------------------------------------------------------
    // Helpers: collecting text frames
    // ------------------------------------------------------------------

    function contains(arr, item) {
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] == item) { return true; }
        }
        return false;
    }

    // True if the item, and everything it sits inside, is unlocked and visible.
    function isEditable(item) {
        var p = item;
        while (p && p.typename !== "Document") {
            try {
                if (p.typename === "Layer") {
                    if (p.locked || !p.visible) { return false; }
                } else {
                    if (p.locked || p.hidden) { return false; }
                }
            } catch (e) { }
            p = p.parent;
        }
        return true;
    }

    function collectFromItems(items, out) {
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (it.typename === "TextFrame") {
                if (!contains(out, it)) { out.push(it); }
            } else if (it.typename === "GroupItem") {
                collectFromItems(it.pageItems, out);
            }
        }
    }

    // What was selected when the script started
    var selectedFrames = [];
    var prefill = "";
    try {
        var sel = app.selection;
        if (sel && sel.typename === "TextRange") {
            // The cursor is inside a text box (text editing mode)
            var storyFrames = sel.story.textFrames;
            for (var s = 0; s < storyFrames.length; s++) { selectedFrames.push(storyFrames[s]); }
            var selText = String(sel.contents);
            if (selText.length > 0 && selText.length < 100 && selText.indexOf("\r") === -1) {
                prefill = selText;
            }
        } else if (sel && sel.length) {
            collectFromItems(sel, selectedFrames);
        }
    } catch (e) { }

    var documentFrames = null; // collected the first time it is needed
    function getDocumentFrames() {
        if (documentFrames === null) {
            documentFrames = [];
            var all = doc.textFrames;
            for (var i = 0; i < all.length; i++) {
                if (isEditable(all[i])) { documentFrames.push(all[i]); }
            }
        }
        return documentFrames;
    }

    // ------------------------------------------------------------------
    // Helpers: searching
    // ------------------------------------------------------------------

    // Letters (including accented ones), digits and underscore count as "part of a word".
    function isWordChar(ch) {
        if (!ch || ch.length === 0) { return false; }
        var c = ch.charCodeAt(0);
        if (c >= 48 && c <= 57) { return true; }      // 0-9
        if (c >= 65 && c <= 90) { return true; }      // A-Z
        if (c >= 97 && c <= 122) { return true; }     // a-z
        if (c === 95) { return true; }                // _
        if (c === 0xD7 || c === 0xF7) { return false; } // multiplication and division signs
        if (c >= 0xC0 && c < 0x2000) { return true; } // accented Latin, Greek, Cyrillic etc.
        return false;
    }

    // Returns the start positions of every match inside one piece of text.
    function findInString(text, needle, caseSensitive, wholeWord) {
        var result = [];
        if (needle.length === 0) { return result; }
        var hay = caseSensitive ? text : text.toLowerCase();
        var ndl = caseSensitive ? needle : needle.toLowerCase();
        var pos = 0;
        var idx;
        while ((idx = hay.indexOf(ndl, pos)) !== -1) {
            var ok = true;
            if (wholeWord) {
                var before = idx > 0 ? text.charAt(idx - 1) : "";
                var afterPos = idx + ndl.length;
                var after = afterPos < text.length ? text.charAt(afterPos) : "";
                if (isWordChar(before) || isWordChar(after)) { ok = false; }
            }
            if (ok) {
                result.push(idx);
                pos = idx + ndl.length;
            } else {
                pos = idx + 1;
            }
        }
        return result;
    }

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    var entries = [];      // [{frame, text}] for the current scope
    var entriesScope = ""; // which scope "entries" was built for
    var matches = [];      // [{entry, start, len}]
    var current = -1;      // index of the match currently shown

    var hlRGB = [255, 90, 0]; // for the little preview square
    var hlColor = new RGBColor();
    hlColor.red = hlRGB[0]; hlColor.green = hlRGB[1]; hlColor.blue = hlRGB[2];

    function readText(frame) {
        try { return String(frame.contents); } catch (e) { return ""; }
    }

    function buildEntries(scope) {
        var frames = (scope === "selection") ? selectedFrames : getDocumentFrames();
        entries = [];
        for (var i = 0; i < frames.length; i++) {
            entries.push({ frame: frames[i], text: readText(frames[i]) });
        }
        entriesScope = scope;
    }

    // ------------------------------------------------------------------
    // The window
    // ------------------------------------------------------------------

    var LABEL_W = 110;

    var w = new Window("dialog", "Find & Replace Text");
    w.orientation = "column";
    w.alignChildren = "fill";
    w.spacing = 10;
    w.margins = 16;

    var findRow = w.add("group");
    var findLbl = findRow.add("statictext", undefined, "Find:");
    findLbl.preferredSize.width = LABEL_W;
    var findEt = findRow.add("edittext", undefined, prefill);
    findEt.characters = 32;

    var replRow = w.add("group");
    var replLbl = replRow.add("statictext", undefined, "Replace with:");
    replLbl.preferredSize.width = LABEL_W;
    var replEt = replRow.add("edittext", undefined, "");
    replEt.characters = 32;

    var optRow = w.add("group");
    optRow.orientation = "row";
    optRow.alignChildren = ["fill", "top"];

    var scopePanel = optRow.add("panel", undefined, "Search in");
    scopePanel.orientation = "column";
    scopePanel.alignChildren = "left";
    scopePanel.margins = [12, 16, 12, 10];
    var scopeSelRb = scopePanel.add("radiobutton", undefined, "This text box only");
    var scopeDocRb = scopePanel.add("radiobutton", undefined, "Whole document");

    var matchPanel = optRow.add("panel", undefined, "Match");
    matchPanel.orientation = "column";
    matchPanel.alignChildren = "left";
    matchPanel.margins = [12, 16, 12, 10];
    var partialRb = matchPanel.add("radiobutton", undefined, "Partial match");
    var exactRb = matchPanel.add("radiobutton", undefined, "Exact match (whole word)");
    var caseCb = matchPanel.add("checkbox", undefined, "Case sensitive");

    partialRb.value = true;
    partialRb.helpTip = "\"electric\" is also found inside \"electrical\"";
    exactRb.helpTip = "\"electric\" is found only when it stands on its own";

    if (selectedFrames.length > 0) {
        scopeSelRb.value = true;
        if (selectedFrames.length > 1) {
            scopeSelRb.text = "Selected text boxes only (" + selectedFrames.length + ")";
        }
    } else {
        scopeDocRb.value = true;
        scopeSelRb.enabled = false;
        scopeSelRb.helpTip = "Select a text box before running the script to use this.";
    }

    var hlRow = w.add("group");
    var hlLbl = hlRow.add("statictext", undefined, "Highlight colour:");
    hlLbl.preferredSize.width = LABEL_W;
    var swatch = hlRow.add("group");
    swatch.preferredSize = [48, 24];
    var pickBtn = hlRow.add("button", undefined, "Choose\u2026");

    swatch.onDraw = function () {
        try {
            var gfx = this.graphics;
            var brush = gfx.newBrush(gfx.BrushType.SOLID_COLOR,
                [hlRGB[0] / 255, hlRGB[1] / 255, hlRGB[2] / 255, 1]);
            var pen = gfx.newPen(gfx.PenType.SOLID_COLOR, [0, 0, 0, 1], 1);
            gfx.newPath();
            gfx.rectPath(0, 0, this.size[0], this.size[1]);
            gfx.fillPath(brush);
            gfx.strokePath(pen);
        } catch (e) { }
    };

    var statusPanel = w.add("panel", undefined, "Result");
    statusPanel.orientation = "column";
    statusPanel.alignChildren = "fill";
    statusPanel.margins = [12, 16, 12, 10];
    var statusTxt = statusPanel.add("statictext", undefined, "Type something to search for.");
    statusTxt.characters = 48;
    var contextTxt = statusPanel.add("statictext", undefined, " ");
    contextTxt.characters = 48;

    var btnRow1 = w.add("group");
    btnRow1.alignment = "center";
    var prevBtn = btnRow1.add("button", undefined, "Previous");
    var nextBtn = btnRow1.add("button", undefined, "Next");
    var replBtn = btnRow1.add("button", undefined, "Replace");
    var replAllBtn = btnRow1.add("button", undefined, "Replace all");

    var btnRow2 = w.add("group");
    btnRow2.alignment = "center";
    var hlBtn = btnRow2.add("button", undefined, "Highlight all");
    var closeBtn = btnRow2.add("button", undefined, "Close", { name: "cancel" });

    w.defaultElement = nextBtn; // pressing Enter = Next

    // ------------------------------------------------------------------
    // Logic
    // ------------------------------------------------------------------

    function currentScope() {
        return scopeSelRb.value ? "selection" : "document";
    }

    function countLabel(n) {
        return n + (n === 1 ? " match" : " matches");
    }

    function setStatus(line1, line2) {
        statusTxt.text = line1;
        contextTxt.text = (line2 && line2.length) ? line2 : " ";
    }

    function snippet(m) {
        var t = m.entry.text;
        var PAD = 22;
        var a = Math.max(0, m.start - PAD);
        var b = Math.min(t.length, m.start + m.len + PAD);
        var s = (a > 0 ? "\u2026" : "") +
            t.substring(a, m.start) +
            "\u00BB" + t.substr(m.start, m.len) + "\u00AB" +
            t.substring(m.start + m.len, b) +
            (b < t.length ? "\u2026" : "");
        return s.replace(/[\r\n\u0003]/g, " ");
    }

    function rescan() {
        var scope = currentScope();
        if (entriesScope !== scope) { buildEntries(scope); }

        matches = [];
        current = -1;
        var needle = findEt.text;

        if (needle.length === 0) {
            setStatus("Type something to search for.", "");
            return;
        }

        for (var i = 0; i < entries.length; i++) {
            var starts = findInString(entries[i].text, needle, caseCb.value, exactRb.value);
            for (var j = 0; j < starts.length; j++) {
                matches.push({ entry: entries[i], start: starts[j], len: needle.length });
            }
        }

        if (matches.length === 0) {
            setStatus("No matches found.", "");
        } else {
            setStatus(countLabel(matches.length) + " found.", "Press Next to step through them.");
        }
    }

    // Selects the match in the document and scrolls the view to it.
    function showMatch(m) {
        try {
            var f = m.entry.frame;
            doc.selection = null;

            var rangeSelected = false;
            try {
                f.characters[m.start].select();
                for (var k = 1; k < m.len; k++) {
                    f.characters[m.start + k].select(true);
                }
                rangeSelected = true;
            } catch (e1) { }

            if (!rangeSelected) {
                try { f.selected = true; } catch (e2) { }
            }

            var b = f.geometricBounds; // [left, top, right, bottom]
            doc.activeView.centerPoint = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
            app.redraw();
        } catch (e) { }
    }

    function showCurrent() {
        if (matches.length === 0 || current < 0) { return; }
        var m = matches[current];
        setStatus("Match " + (current + 1) + " of " + matches.length, snippet(m));
        showMatch(m);
    }

    function step(direction) {
        if (findEt.text.length === 0) {
            setStatus("Type something to search for.", "");
            return;
        }
        if (matches.length === 0) {
            setStatus("No matches found.", "");
            return;
        }
        if (current === -1) {
            current = (direction > 0) ? 0 : matches.length - 1;
        } else {
            current = (current + direction + matches.length) % matches.length;
        }
        showCurrent();
    }

    // Swaps the matched letters for the replacement, keeping the formatting of the first letter.
    function replaceInDocument(m, replacement) {
        var f = m.entry.frame;
        for (var k = m.len - 1; k >= 1; k--) {
            f.characters[m.start + k].remove();
        }
        if (replacement.length > 0) {
            f.characters[m.start].contents = replacement;
        } else {
            f.characters[m.start].remove();
        }
    }

    function replaceOne() {
        if (matches.length === 0) {
            setStatus(findEt.text.length ? "No matches found." : "Type something to search for.", "");
            return;
        }
        if (current === -1) {
            // Nothing is shown yet: show the first match first, like most Find & Replace tools.
            step(1);
            return;
        }

        var m = matches[current];
        var replacement = replEt.text;

        try {
            replaceInDocument(m, replacement);
        } catch (e) {
            alert("Could not replace this match:\n" + e);
            return;
        }

        // Keep our records in step with the document
        m.entry.text = readText(m.entry.frame);
        var shift = replacement.length - m.len;
        matches.splice(current, 1);
        for (var i = 0; i < matches.length; i++) {
            if (matches[i].entry === m.entry && matches[i].start > m.start) {
                matches[i].start += shift;
            }
        }

        if (matches.length === 0) {
            current = -1;
            doc.selection = null;
            app.redraw();
            setStatus("Replaced. No more matches left.", "");
            return;
        }
        if (current >= matches.length) { current = 0; }
        showCurrent();
    }

    function replaceAll() {
        if (matches.length === 0) {
            setStatus(findEt.text.length ? "No matches found." : "Type something to search for.", "");
            return;
        }

        var replacement = replEt.text;
        var done = 0;
        var failed = 0;

        // Going backwards means earlier positions are not shifted by later replacements.
        for (var i = matches.length - 1; i >= 0; i--) {
            try {
                replaceInDocument(matches[i], replacement);
                done++;
            } catch (e) {
                failed++;
            }
        }

        for (var j = 0; j < entries.length; j++) {
            entries[j].text = readText(entries[j].frame);
        }

        matches = [];
        current = -1;
        try { doc.selection = null; } catch (e2) { }
        app.redraw();

        setStatus("Replaced " + done + (done === 1 ? " match." : " matches.") +
            (failed ? "  (" + failed + " could not be changed)" : ""), "");
    }

    function highlightAll() {
        if (matches.length === 0) {
            setStatus(findEt.text.length ? "No matches found." : "Type something to search for.", "");
            return;
        }

        var done = 0;
        for (var i = 0; i < matches.length; i++) {
            var m = matches[i];
            try {
                for (var k = 0; k < m.len; k++) {
                    m.entry.frame.characters[m.start + k].characterAttributes.fillColor = hlColor;
                }
                done++;
            } catch (e) { }
        }

        app.redraw();
        setStatus("Highlighted " + done + " of " + countLabel(matches.length) + ".", "");
    }

    function pickColour() {
        try {
            var picked = app.showColorPicker(hlColor);
            if (!picked) { return; }

            if (picked.typename === "RGBColor") {
                hlRGB = [picked.red, picked.green, picked.blue];
            } else if (picked.typename === "CMYKColor") {
                var kk = 1 - picked.black / 100;
                hlRGB = [
                    255 * (1 - picked.cyan / 100) * kk,
                    255 * (1 - picked.magenta / 100) * kk,
                    255 * (1 - picked.yellow / 100) * kk
                ];
            } else if (picked.typename === "GrayColor") {
                var gv = 255 * (1 - picked.gray / 100);
                hlRGB = [gv, gv, gv];
            }
            hlColor = picked;

            // Nudge the preview square so it repaints
            swatch.visible = false;
            swatch.visible = true;
        } catch (e) {
            alert("The colour picker could not be opened:\n" + e);
        }
    }

    // ------------------------------------------------------------------
    // Wiring
    // ------------------------------------------------------------------

    findEt.onChanging = rescan;
    scopeSelRb.onClick = rescan;
    scopeDocRb.onClick = rescan;
    partialRb.onClick = rescan;
    exactRb.onClick = rescan;
    caseCb.onClick = rescan;

    nextBtn.onClick = function () { step(1); };
    prevBtn.onClick = function () { step(-1); };
    replBtn.onClick = replaceOne;
    replAllBtn.onClick = replaceAll;
    hlBtn.onClick = highlightAll;
    pickBtn.onClick = pickColour;
    closeBtn.onClick = function () { w.close(); };

    w.onShow = function () {
        rescan();
        findEt.active = true;
    };

    w.center();
    w.show();

})();
