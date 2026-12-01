/*
    LASER COLOR  for Adobe Illustrator                                       v1.3
    ------------------------------------------------------------------------------
    One-key laser colours for the selection.

      Alt+0      inner cut    stroke 0,255,0   (green), no fill
      Alt+1      score        stroke 255,0,0   (red),   no fill
      Alt+2      perforation  stroke 0,0,255   (blue),  no fill
      Alt+3      marking      stroke 0,0,0     (black), no fill
      Alt+4      engraving    fill   0,0,0     (black), no stroke
      Alt+5      outer cut    stroke 255,0,255 (pink),  no fill

    Strokes keep their existing weight; objects that had no stroke get 1 pt
    (also in Large Canvas documents, where sizes are stored at 1/10).
    Groups and compound paths are recoloured all the way down. Locked or hidden
    objects inside groups, guides and clipping paths are left alone.
    Text frames get the colour on their characters.

    Run through LaserColor.ahk, which sets LASER_MODE before running this file.
    Plain ES3 on purpose (Illustrator's script engine): no chained ?: expressions.
*/

(function () {

    var TITLE = "Laser Color";

    var mode = (typeof LASER_MODE === "string") ? LASER_MODE : "";
    if (typeof LASER_MODE !== "undefined") { try { LASER_MODE = undefined; } catch (e0) {} }

    var MODES = {
        inner:   { rgb: [0, 255, 0],   stroke: true },
        outer:   { rgb: [255, 0, 255], stroke: true },
        score:   { rgb: [255, 0, 0],   stroke: true },
        perf:    { rgb: [0, 0, 255],   stroke: true },
        mark:    { rgb: [0, 0, 0],     stroke: true },
        engrave: { rgb: [0, 0, 0],     stroke: false }
    };

    var skipped = 0;          // images, symbols etc. that can't take a laser colour
    var NEW_STROKE = 1;       // weight for objects that had no stroke; set per document in main()


    function main() {
        if (!MODES.hasOwnProperty(mode)) {
            alert("Run this through the Alt+0 to Alt+5 hotkeys.", TITLE);
            return;
        }
        if (app.documents.length === 0) return;
        var doc = app.activeDocument;

        // Large Canvas documents (artboards over 5.77 m) store every size at 1/10,
        // so 1 pt has to be written as 1 / scaleFactor (10 there, 1 normally).
        try { if (doc.scaleFactor > 0) NEW_STROKE = 1 / doc.scaleFactor; } catch (eSF) {}

        if (doc.documentColorSpace !== DocumentColorSpace.RGB) {
            alert("This document is in CMYK mode, so the laser colours wouldn't come out as exact RGB codes.\n\n" +
                  "Switch it with File > Document Color Mode > RGB Color, then try again.", TITLE);
            return;
        }

        var sel = doc.selection;
        var spec = MODES[mode];
        var color = makeRGB(spec.rgb);

        // Typing inside a text box with characters highlighted: colour those characters.
        if (sel && sel.typename === "TextRange") {
            colorText(sel.characterAttributes, color, spec.stroke);
            return;
        }

        if (!sel || sel.length === 0) {
            try { $.beep(); } catch (e1) {}
            return;
        }

        for (var i = 0; i < sel.length; i++) recolor(sel[i], color, spec.stroke);

        if (skipped > 0) {
            alert(skipped + (skipped === 1 ? " object" : " objects") +
                  " couldn't take a laser colour (images, symbols, meshes and the like) and were left as they were.", TITLE);
        }
    }

    function recolor(item, color, asStroke) {
        if (item.locked || item.hidden) return;

        switch (item.typename) {
            case "GroupItem":
                for (var g = 0; g < item.pageItems.length; g++) recolor(item.pageItems[g], color, asStroke);
                return;

            case "CompoundPathItem":
                for (var c = 0; c < item.pathItems.length; c++) colorPath(item.pathItems[c], color, asStroke);
                return;

            case "PathItem":
                colorPath(item, color, asStroke);
                return;

            case "TextFrame":
                colorText(item.textRange.characterAttributes, color, asStroke);
                return;
        }
        skipped++;
    }

    function colorPath(p, color, asStroke) {
        if (p.guides || p.clipping) return;
        if (asStroke) {
            var hadStroke = p.stroked && p.strokeWidth > 0;
            p.stroked = true;
            if (!hadStroke) p.strokeWidth = NEW_STROKE;
            p.strokeColor = color;
            p.filled = false;
        } else {
            p.filled = true;
            p.fillColor = color;
            p.stroked = false;
        }
    }

    function colorText(attrs, color, asStroke) {
        if (asStroke) {
            var hadStroke = attrs.strokeColor && attrs.strokeColor.typename !== "NoColor" && attrs.strokeWeight > 0;
            attrs.strokeColor = color;
            if (!hadStroke) attrs.strokeWeight = NEW_STROKE;
            attrs.fillColor = new NoColor();
        } else {
            attrs.fillColor = color;
            attrs.strokeColor = new NoColor();
        }
    }

    function makeRGB(rgb) {
        var c = new RGBColor();
        c.red = rgb[0];
        c.green = rgb[1];
        c.blue = rgb[2];
        return c;
    }


    try {
        main();
    } catch (err) {
        alert(TITLE + " ran into a problem:\n" + err.message + (err.line ? "   (line " + err.line + ")" : ""), TITLE);
    }

})();
