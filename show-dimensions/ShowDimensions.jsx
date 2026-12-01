// ============================================================
// ShowDimensions.jsx
// Adobe Illustrator ExtendScript
//
// Displays the width & height (in mm) of selected object(s)
// as a label placed directly above each item.
//
// Behaviour:
//   • Single object or Group  → one label for the whole selection
//   • Multiple ungrouped items → one label per item
// ============================================================

(function () {

    // ── Helpers ─────────────────────────────────────────────

    var PT_TO_MM = 25.4 / 72; // 1 pt = 25.4/72 mm

    // Large Canvas documents (artboards over 5.77 m) store every size at 1/10.
    // SF is 10 there and 1 in normal documents; it's read from the document in Main.
    var SF = 1;

    function ptToMm(pt) {
        return pt * SF * PT_TO_MM;
    }

    function round2(n) {
        return Math.round(n * 100) / 100;
    }

    /**
     * Build the label string from a geometric bounds array.
     * bounds = [left, top, right, bottom]  (Illustrator convention)
     */
    function makeLabel(bounds) {
        var wPt = Math.abs(bounds[2] - bounds[0]);
        var hPt = Math.abs(bounds[1] - bounds[3]);
        var wMm = round2(ptToMm(wPt));
        var hMm = round2(ptToMm(hPt));
        return "[Width: " + wMm + " mm | Height: " + hMm + " mm]";
    }

    /**
     * Add a point-text label centred above the given bounds.
     * The label sits 14 pt above the top edge of the object.
     */
    function addLabel(doc, bounds, labelText) {
        var GAP_PT   = 14 / SF;   // gap between object top and label baseline
        var FONT_PT  = 18 / SF;   // label font size

        var left   = bounds[0];
        var top    = bounds[1]; // highest y in Illustrator coords (larger = higher)
        var right  = bounds[2];

        var centerX = (left + right) / 2;
        var labelY  = top + GAP_PT + FONT_PT; // place baseline above the object

        var layer = doc.activeLayer;
        var tf    = layer.textFrames.add();
        tf.contents = labelText;

        // Style
        var attr = tf.textRange.characterAttributes;
        try {
            attr.textFont = app.textFonts.getByName("ArialMT"); // fallback-friendly
        } catch (e) {
            // keep whatever the document default is
        }
        attr.size = FONT_PT;
        attr.fillColor = makeBlack(doc);

        // Position: centre the text horizontally above the object
        tf.position = [centerX - tf.width / 2, labelY];

        // Lock geometry so the label cannot be accidentally moved by further
        // selections in this same script run
        tf.locked = false; // keep editable but don't group with source
    }

    /** Returns a CMYK or RGB black depending on document colour mode. */
    function makeBlack(doc) {
        if (doc.documentColorSpace === DocumentColorSpace.CMYK) {
            var c = new CMYKColor();
            c.cyan = 0; c.magenta = 0; c.yellow = 0; c.black = 100;
            return c;
        } else {
            var r = new RGBColor();
            r.red = 0; r.green = 0; r.blue = 0;
            return r;
        }
    }

    // ── Main ────────────────────────────────────────────────

    if (app.documents.length === 0) {
        alert("No document is open.");
        return;
    }

    var doc = app.activeDocument;
    var sel = doc.selection;
    try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}

    if (!sel || sel.length === 0) {
        alert("Nothing is selected.\nPlease select one or more objects and run the script again.");
        return;
    }

    /**
     * Determine whether the selection should be treated as a single unit.
     * Treat as single when:
     *   • Exactly one item is selected (regardless of type), OR
     *   • That one item is a GroupItem
     */
    if (sel.length === 1) {
        // Single item (could itself be a group) → one label
        var item   = sel[0];
        var bounds = item.geometricBounds; // [L, T, R, B]
        addLabel(doc, bounds, makeLabel(bounds));
    } else {
        // Multiple top-level items → label each independently
        for (var i = 0; i < sel.length; i++) {
            var item   = sel[i];
            var bounds = item.geometricBounds;
            addLabel(doc, bounds, makeLabel(bounds));
        }
    }

})();
