// Adobe Illustrator Script: Refined Laser Janitor (V2.6)
//
// Ctrl+F5       runs the cleanup with the saved options   (Cleanup.ahk)
// Ctrl+Alt+F5   opens the options window                  (Cleanup.ahk)
// File > Scripts runs the cleanup with the saved options.
// Options are saved in  %AppData%\Cleanup\settings.txt
//
// V2.6: Useless points on straight lines are removed: a point with no curve
//       handles that sits on the straight line between its neighbours
//       (within 0.01 mm) adds nothing to the shape. On/off switch and
//       "which paths" tick boxes in the options window (default: cuts).
//
// V2.5: Speed-up. Very detailed lines (thousands of tiny curve pieces) froze
//       Illustrator, because every checkpoint was compared with every piece
//       of the other line. Each line now sorts its pieces into horizontal
//       strips, so a checkpoint only looks at the pieces at its own height.
//       Same results as V2.4 (same method as Recolor.jsx V2.2).
//
// V2.4: Options window + close anchor points.
//   - Close anchor points: neighbouring points on the same path that are
//     closer than the tolerance (default 0.99 mm, measured along the line)
//     are circled on the "duplicates" layer. Marking only, nothing is moved.
//     Which kinds of paths get checked is chosen with tick boxes.
//   - Each check (duplicates, partial overlaps, close points) can be
//     switched on/off and has its own marker colour, incl. a custom one.
//     Laser colours can't be picked for markers.
//
// V2.3: Speck removal only touches CUTS (exact green 0,255,0 or pink
//       255,0,255 strokes). Tiny engraving, marking, scoring and perforation
//       bits are kept and counted in the alert. Paths with 0-1 anchor points
//       are still deleted whatever their colour (invisible junk).
//
// V2.2: Fixed duplicates being moved but not recoloured (happened with lines
//       pulled out of compound paths, and with zero/hairline strokes).
//
// V2.1: Partial overlaps.
//   - Lines that share a stretch of at least 1 mm (but where neither fully
//     covers the other) are marked on the "duplicates" layer with a thick
//     yellow copy of the shared stretch + a dashed yellow circle, grouped
//     and named "Overlap 1", "Overlap 2"... The original lines are untouched.
//   - Items already on the "duplicates" layer are ignored, so re-running the
//     script never treats its own markers as artwork.
// V2.0: Tolerant duplicate detection (0.05 mm), short-on-long lines,
//       direction/start point independent, compound path fixes.
// V1.4: Speck detection uses bounding box diagonal as well as area.

#target illustrator

// ===================== SETTINGS (safe to tweak) =====================
var DUP_TOLERANCE_MM   = 0.05;  // How close counts as "the same line"
var MIN_OVERLAP_MM     = 1.0;   // Shared stretch must be at least this long to be marked
var SAMPLE_STEP_MM     = 1.0;   // How often along a line we check for full duplicates
var FINE_STEP_MM       = 0.2;   // How finely partial overlaps are traced
var CURVE_STEP_MM      = 0.25;  // How finely curves are measured
var SPECK_AREA         = 8.035; // sq-pt: below this a shape is a candidate speck
var SPECK_DIAG_MM      = 2;     // mm: bounding box diagonal above this is never a speck
var POINT_MERGE_TOL    = 0.001; // pt: anchors closer than this get merged
var STRAIGHT_TOL_MM    = 0.01;  // mm: a point this close to the straight line between its neighbours is useless
var MARK_LINE_WIDTH    = 1.5;   // pt: thickness of the overlap copy
var MARK_PADDING_MM    = 2;     // mm: space between overlap and circle
var MARK_MIN_RADIUS_MM = 3;     // mm: smallest circle drawn
var POINT_DOT_MM       = 0.1;   // mm: diameter of the dots on close anchor points
var DUP_LAYER_NAME     = "duplicates";
// ====================================================================

// ---- Options (changed in the options window, Ctrl+Alt+F5) ----

// Marker colour presets. None of them is an exact laser colour.
var MARKER_PRESETS = [
    { key: "yellow", label: "Yellow", rgb: [255, 255, 0] },
    { key: "orange", label: "Orange", rgb: [255, 140, 0] },
    { key: "red",    label: "Red",    rgb: [235, 30, 30] },   // NOT 255,0,0: that's the score colour
    { key: "purple", label: "Purple", rgb: [150, 60, 220] }
];

// Laser colours, exact RGB (used for the "which paths" tick boxes and the custom colour check)
var LASER_COLORS = [
    { key: "inner",  label: "Inner cut (green)",     rgb: [0, 255, 0] },
    { key: "outer",  label: "Outer cut (pink)",      rgb: [255, 0, 255] },
    { key: "score",  label: "Score (red)",           rgb: [255, 0, 0] },
    { key: "perf",   label: "Perforation (blue)",    rgb: [0, 0, 255] },
    { key: "mark",   label: "Marking (black line)",  rgb: [0, 0, 0] }
];
var PATH_KINDS = LASER_COLORS.concat([
    { key: "engrave", label: "Engraving (black fill)" },
    { key: "other",   label: "Any other colour" }
]);

var OPT_DEFAULTS = {
    checkDuplicates: 1,
    checkOverlaps:   1,
    checkClose:      1,
    closeTolMM:      0.99,
    close_inner:     1,
    close_outer:     1,
    close_score:     0,
    close_perf:      0,
    close_mark:      0,
    close_engrave:   0,
    close_other:     0,
    checkStraight:   1,
    straight_inner:  1,
    straight_outer:  1,
    straight_score:  0,
    straight_perf:   0,
    straight_mark:   0,
    straight_engrave: 0,
    straight_other:  0,
    dupSel:          "yellow",
    dupCustom:       "128,128,128",
    overSel:         "orange",
    overCustom:      "128,128,128",
    closeSel:        "red",
    closeCustom:     "128,128,128"
};

var OPT_FOLDER = new Folder(Folder.userData + "/Cleanup");
var OPT_FILE   = new File(OPT_FOLDER.fullName + "/settings.txt");

// ---- Which mode? (Cleanup.ahk sets CLEANUP_MODE before running this file) ----
var RUN_MODE = (typeof CLEANUP_MODE === "string") ? CLEANUP_MODE : "run";
if (typeof CLEANUP_MODE !== "undefined") { try { CLEANUP_MODE = undefined; } catch (eM) {} }

// Large Canvas documents (artboards over 5.77 m) store every size at 1/10;
// SF is 10 there and 1 in normal documents, so the sizes below are divided by it.
var SF = 1;
try { if (app.documents.length > 0 && app.activeDocument.scaleFactor > 0) SF = app.activeDocument.scaleFactor; } catch (eSF) {}

var PT_PER_MM   = 2.834645669 / SF;
var TOL         = DUP_TOLERANCE_MM * PT_PER_MM;
var TOL_SQ      = TOL * TOL;
var MIN_OVERLAP = MIN_OVERLAP_MM * PT_PER_MM;
// Coarse checkpoints must be no further apart than the minimum overlap,
// otherwise a qualifying overlap could slip between two checkpoints.
var SAMPLE_STEP = Math.min(SAMPLE_STEP_MM, MIN_OVERLAP_MM) * PT_PER_MM;
var FINE_STEP   = FINE_STEP_MM * PT_PER_MM;
var CURVE_STEP  = CURVE_STEP_MM * PT_PER_MM;
var SPECK_DIAG  = SPECK_DIAG_MM * PT_PER_MM;

function start() {
    var opt = loadOptions();
    if (RUN_MODE === "options") {
        var res = showOptions(opt);
        if (!res) return;                 // cancelled
        saveOptions(res.options);
        if (!res.run) return;             // "Save" only
        opt = res.options;
    }
    refinedJanitor(opt);
}

function refinedJanitor(opt) {
    if (app.documents.length === 0) { alert("No document open."); return; }
    var doc = app.activeDocument;
    var sel = doc.selection;

    // --- STEP 1: Gather paths into a flat list ---
    var allPaths = [];
    if (sel && sel.length > 0) {
        findPaths(sel, allPaths);
    } else {
        var top = [];
        for (var t = 0; t < doc.pageItems.length; t++) {
            var it = doc.pageItems[t];
            if (it.parent.typename === "Layer") top.push(it);
        }
        findPaths(top, allPaths);
    }

    // --- STEP 2: Clean points & remove specks (always on) ---
    var specksRemoved = 0;
    var pointsCleaned = 0;
    var tinyNonCutKept = 0;
    for (var i = allPaths.length - 1; i >= 0; i--) {
        var item = allPaths[i];
        try {
            pointsCleaned += cleanPoints(item);
            if (item.pathPoints.length < 2) {
                // Empty / single-point path: junk whatever its colour
                item.remove();
                allPaths.splice(i, 1);
                specksRemoved++;
            } else if (isSpeck(item)) {
                if (isCut(item)) {
                    item.remove();
                    allPaths.splice(i, 1);
                    specksRemoved++;
                } else {
                    // Tiny engraving dot, perforation dash, marking etc. — keep it
                    tinyNonCutKept++;
                }
            }
        } catch (e) {
            allPaths.splice(i, 1);
        }
    }

    // --- STEP 2b: Useless points on straight lines (switchable) ---
    var straightRemoved = 0;
    if (opt.checkStraight) {
        for (var sp = 0; sp < allPaths.length; sp++) {
            try {
                if (!opt["straight_" + pathKind(allPaths[sp])]) continue;
                straightRemoved += removeStraightPoints(allPaths[sp]);
            } catch (eS) { }
        }
    }

    // --- STEP 3: Full duplicates (a line lying entirely on another) ---
    var infos = [];
    if (opt.checkDuplicates || opt.checkOverlaps) {
        for (var p = 0; p < allPaths.length; p++) {
            var info = buildInfo(allPaths[p]);
            if (info) infos.push(info);
        }
        infos.sort(function (a, b) { return a.minX - b.minX; });
    }

    var dupItems = [];
    if (opt.checkDuplicates) {
        for (var j = 0; j < infos.length; j++) {
            var A = infos[j];
            if (A.flagged) continue;
            for (var k = j + 1; k < infos.length; k++) {
                var B = infos[k];
                if (B.minX > A.maxX + TOL) break;
                if (B.flagged) continue;
                if (isCoveredBy(B, A)) {
                    B.flagged = true;
                    dupItems.push(B.item);
                } else if (isCoveredBy(A, B)) {
                    A.flagged = true;
                    dupItems.push(A.item);
                    break;
                }
            }
        }
    }

    // --- STEP 4: Partial overlaps (only between lines that stay) ---
    var overlaps = []; // each entry: array of [x, y] points along the shared stretch
    if (opt.checkOverlaps) {
        for (var j2 = 0; j2 < infos.length; j2++) {
            var A2 = infos[j2];
            if (A2.flagged) continue;
            for (var k2 = j2 + 1; k2 < infos.length; k2++) {
                var B2 = infos[k2];
                if (B2.minX > A2.maxX + TOL) break;
                if (B2.flagged) continue;
                // Trace along the shorter line of the pair
                if (A2.length <= B2.length) findPartialOverlaps(A2, B2, overlaps);
                else findPartialOverlaps(B2, A2, overlaps);
            }
        }
    }

    // --- STEP 5: Close anchor points (only on lines that stay, of the ticked kinds) ---
    var closeGroups = []; // each entry: array of [x, y] anchor points that sit too close together
    var closeTol = opt.closeTolMM * PT_PER_MM;
    if (opt.checkClose) {
        for (var c = 0; c < allPaths.length; c++) {
            var path = allPaths[c];
            if (containsItem(dupItems, path)) continue;
            try {
                if (!opt["close_" + pathKind(path)]) continue;
                findClosePoints(path, closeTol, closeGroups);
            } catch (eC) { }
        }
    }

    // --- STEP 6: Move duplicates & draw markers ---
    var moveFailed = 0;
    var overlapMarkers = 0;
    var closeMarkers = 0;
    if (dupItems.length > 0 || overlaps.length > 0 || closeGroups.length > 0) {
        var dupLayer = getDupLayer(doc);
        var dupColor   = makeRGB(markerRGB(opt, "dup"));
        var overColor  = makeRGB(markerRGB(opt, "over"));
        var closeColor = makeRGB(markerRGB(opt, "close"));

        for (var m = 0; m < dupItems.length; m++) {
            if (!moveDuplicate(dupItems[m], dupLayer, dupColor)) moveFailed++;
        }
        for (var o = 0; o < overlaps.length; o++) {
            try {
                drawOverlapMarker(dupLayer, overlaps[o], overlapMarkers + 1, overColor);
                overlapMarkers++;
            } catch (e) { }
        }
        for (var q = 0; q < closeGroups.length; q++) {
            try {
                drawClosePointMarker(dupLayer, closeGroups[q], closeMarkers + 1, closeColor);
                closeMarkers++;
            } catch (e) { }
        }
    }

    app.redraw();
    var off = " (switched off)";
    alert("Cleanup Complete!\n" +
          "- Specks Removed: " + specksRemoved + "\n" +
          "- Tiny Non-Cut Items Kept: " + tinyNonCutKept + "\n" +
          "- Duplicate Points Removed: " + pointsCleaned + "\n" +
          "- Useless Points on Straight Lines Removed: " + (opt.checkStraight ? straightRemoved : "-" + off) + "\n" +
          "- Duplicates Moved to '" + DUP_LAYER_NAME + "' Layer: " + (opt.checkDuplicates ? (dupItems.length - moveFailed) : "-" + off) + "\n" +
          "- Partial Overlaps Marked: " + (opt.checkOverlaps ? overlapMarkers : "-" + off) + "\n" +
          "- Close Anchor Points Marked: " + (opt.checkClose ? closeMarkers : "-" + off) +
          (moveFailed > 0 ? "\n- Duplicates found but couldn't be moved: " + moveFailed : "") +
          "\n\n(Duplicate tolerance: " + DUP_TOLERANCE_MM + " mm, minimum overlap: " + MIN_OVERLAP_MM + " mm" +
          (opt.checkClose ? ", close points: under " + opt.closeTolMM + " mm" : "") + ")" +
          "\nCtrl+Alt+F5 opens the options.");
}

function containsItem(list, item) {
    for (var i = 0; i < list.length; i++) if (list[i] === item) return true;
    return false;
}

// ===================== Layer & markers =====================

function getDupLayer(doc) {
    var layer;
    try {
        layer = doc.layers.getByName(DUP_LAYER_NAME);
    } catch (e) {
        layer = doc.layers.add();
        layer.name = DUP_LAYER_NAME;
    }
    layer.locked = false;
    layer.visible = true;
    return layer;
}

// Moves a duplicate to the duplicates layer and paints it.
// Doesn't trust the reference returned by move(): when a path is pulled out
// of a compound path, that reference can go stale and the recolour silently
// fails. Instead we grab the item fresh from the top of the layer.
function moveDuplicate(item, layer, color) {
    var inCompound = false;
    try { inCompound = item.parent.typename === "CompoundPathItem"; } catch (e) { }

    // Standalone path: paint it before moving (the colour travels with it).
    // A compound sub-path can't be painted in place — that would recolour
    // the whole compound path — so it's painted after the move instead.
    if (!inCompound) {
        try { paintDuplicate(item, color); } catch (e) { }
    }

    try {
        item.move(layer, ElementPlacement.PLACEATBEGINNING);
    } catch (e) {
        return false;
    }

    // Fresh reference: the item we just placed at the top of the layer
    try { paintDuplicate(layer.pageItems[0], color); } catch (e) { }
    return true;
}

function paintDuplicate(p, color) {
    p.stroked = true;
    p.strokeColor = color;
    if (p.strokeWidth < 1 / SF) p.strokeWidth = 1 / SF; // Hairline/zero strokes would stay invisible (1 pt)
}

function drawOverlapMarker(layer, pts, number, color) {
    var g = layer.groupItems.add();
    g.name = "Overlap " + number;

    // Thick copy of just the shared stretch
    var copy = g.pathItems.add();
    copy.setEntirePath(pts);
    copy.closed = false;
    copy.filled = false;
    copy.stroked = true;
    copy.strokeColor = color;
    copy.strokeWidth = MARK_LINE_WIDTH / SF;
    copy.strokeCap = StrokeCap.ROUNDENDCAP;
    copy.name = "Overlapping stretch";

    var circle = markerCircle(g, pts, color);
    circle.name = "Overlap marker";
}

// Dots on the anchor points that sit too close + a dashed circle around them
function drawClosePointMarker(layer, pts, number, color) {
    var g = layer.groupItems.add();
    g.name = "Close points " + number;
    var r = POINT_DOT_MM * PT_PER_MM / 2;
    for (var i = 0; i < pts.length; i++) {
        var dot = g.pathItems.ellipse(pts[i][1] + r, pts[i][0] - r, 2 * r, 2 * r);
        dot.stroked = false;
        dot.filled = true;
        dot.fillColor = color;
        dot.name = "Close point";
    }
    var circle = markerCircle(g, pts, color);
    circle.name = "Close points marker";
}

// Dashed circle around a set of points
function markerCircle(g, pts, color) {
    var minX = pts[0][0], maxX = pts[0][0], minY = pts[0][1], maxY = pts[0][1];
    for (var i = 1; i < pts.length; i++) {
        if (pts[i][0] < minX) minX = pts[i][0];
        if (pts[i][0] > maxX) maxX = pts[i][0];
        if (pts[i][1] < minY) minY = pts[i][1];
        if (pts[i][1] > maxY) maxY = pts[i][1];
    }
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var w = maxX - minX, h = maxY - minY;
    var r = Math.sqrt(w * w + h * h) / 2 + MARK_PADDING_MM * PT_PER_MM;
    var minR = MARK_MIN_RADIUS_MM * PT_PER_MM;
    if (r < minR) r = minR;

    var circle = g.pathItems.ellipse(cy + r, cx - r, 2 * r, 2 * r); // top, left, width, height
    circle.filled = false;
    circle.stroked = true;
    circle.strokeColor = color;
    circle.strokeWidth = 1 / SF;
    circle.strokeDashes = [4 / SF, 3 / SF];
    return circle;
}

// ===================== Close anchor points =====================

// Finds runs of neighbouring anchor points closer than "tol" (measured along
// the line). Each run is added to "out" as an array of [x, y] anchor points.
function findClosePoints(path, tol, out) {
    var pts = path.pathPoints, n = pts.length, closed = path.closed;
    if (n < 2) return;
    var segCount = closed ? n : n - 1;

    var anchors = [], isShort = [];
    for (var i = 0; i < n; i++) anchors.push(pts[i].anchor);
    for (var s = 0; s < segCount; s++) {
        var P = pts[s], Q = pts[(s + 1) % n];
        isShort.push(segmentLength(P.anchor, P.rightDirection, Q.leftDirection, Q.anchor) < tol);
    }

    // Runs of short segments next to each other become one marker
    var runs = [], cur = null;
    for (var k = 0; k < segCount; k++) {
        if (isShort[k]) {
            if (!cur) cur = { start: k, end: k };
            else cur.end = k;
        } else if (cur) {
            runs.push(cur);
            cur = null;
        }
    }
    if (cur) runs.push(cur);

    // Closed shape: a run crossing the start point is split in two — join it
    if (closed && runs.length > 1 && runs[0].start === 0 && runs[runs.length - 1].end === segCount - 1) {
        var last = runs.pop();
        runs[0] = { start: last.start, end: runs[0].end + segCount };
    }

    for (var r = 0; r < runs.length; r++) {
        var group = [];
        // segments start..end touch anchors start..end+1
        var lastAnchor = runs[r].end + 1;
        if (closed && runs[r].end - runs[r].start + 1 >= segCount) lastAnchor = runs[r].start + segCount - 1; // whole shape
        for (var a = runs[r].start; a <= lastAnchor; a++) {
            var p = anchors[a % n];
            group.push([p[0], p[1]]);
        }
        out.push(group);
    }
}

function segmentLength(p0, p1, p2, p3) {
    var poly = [p0[0], p0[1]];
    flattenSegment(p0, p1, p2, p3, poly);
    var len = 0;
    for (var i = 2; i < poly.length; i += 2) {
        var dx = poly[i] - poly[i - 2], dy = poly[i + 1] - poly[i - 1];
        len += Math.sqrt(dx * dx + dy * dy);
    }
    return len;
}

// ===================== Colours =====================

// The exact RGB of a colour, or null (CMYK, grey, gradient, none...)
function exactRGB(c) {
    if (!c) return null;
    if (c.typename === "SpotColor") c = c.spot.color;     // global swatches / CC library colours
    if (c.typename !== "RGBColor") return null;
    return [Math.round(c.red), Math.round(c.green), Math.round(c.blue)];
}

function sameRGB(a, b) {
    return a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

// Which tick box a path belongs to: inner / outer / score / perf / mark / engrave / other
function pathKind(item) {
    var col = null;
    try { if (item.stroked) col = exactRGB(item.strokeColor); } catch (e) { }
    if (col) {
        for (var i = 0; i < LASER_COLORS.length; i++) if (sameRGB(col, LASER_COLORS[i].rgb)) return LASER_COLORS[i].key;
        return "other";
    }
    // No stroke: a black fill is engraving. Sub-paths of compound paths carry the compound's paint.
    var src = item;
    try { if (item.parent.typename === "CompoundPathItem") src = item.parent.pathItems[0]; } catch (e2) { }
    try {
        if (src.filled && sameRGB(exactRGB(src.fillColor), [0, 0, 0])) return "engrave";
    } catch (e3) { }
    return "other";
}

// Is this path a cut? Only an exact green (0,255,0) or pink (255,0,255)
// stroke counts. Works with plain RGB colours and with global swatches
// (e.g. colours from a CC library), which Illustrator reports as SpotColor.
function isCut(item) {
    if (!item.stroked) return false;
    var k = pathKind(item);
    return k === "inner" || k === "outer";
}

function makeRGB(rgb) {
    var c = new RGBColor();
    c.red = rgb[0]; c.green = rgb[1]; c.blue = rgb[2];
    return c;
}

function parseRGB(text) {
    var p = String(text).split(",");
    if (p.length !== 3) return null;
    var out = [];
    for (var i = 0; i < 3; i++) {
        var v = parseInt(p[i], 10);
        if (isNaN(v) || v < 0 || v > 255) return null;
        out.push(v);
    }
    return out;
}

// The colour picked for a marker type ("dup", "over", "close")
function markerRGB(opt, type) {
    var sel = opt[type + "Sel"];
    if (sel === "custom") return parseRGB(opt[type + "Custom"]) || [128, 128, 128];
    for (var i = 0; i < MARKER_PRESETS.length; i++) if (MARKER_PRESETS[i].key === sel) return MARKER_PRESETS[i].rgb;
    return [255, 255, 0];
}

function laserColorName(rgb) {
    for (var i = 0; i < LASER_COLORS.length; i++) if (sameRGB(rgb, LASER_COLORS[i].rgb)) return LASER_COLORS[i].label;
    return null;
}

// ===================== Saving the options =====================

function copyOpt(o) {
    var c = {};
    for (var k in o) c[k] = o[k];
    return c;
}

function loadOptions() {
    var o = copyOpt(OPT_DEFAULTS);
    try {
        if (!OPT_FILE.exists) return o;
        OPT_FILE.encoding = "UTF-8";
        if (!OPT_FILE.open("r")) return o;
        var lines = OPT_FILE.read().split(/\r?\n/);
        OPT_FILE.close();
        for (var i = 0; i < lines.length; i++) {
            var eq = lines[i].indexOf("=");
            if (eq < 1) continue;
            var key = lines[i].substring(0, eq), val = lines[i].substring(eq + 1);
            if (!(key in OPT_DEFAULTS)) continue;
            if (typeof OPT_DEFAULTS[key] === "number") {
                var n = parseFloat(val);
                if (!isNaN(n)) o[key] = n;
            } else if (val !== "") {
                o[key] = val;
            }
        }
    } catch (e) { }
    return o;
}

function saveOptions(o) {
    try {
        if (!OPT_FOLDER.exists) OPT_FOLDER.create();
        OPT_FILE.encoding = "UTF-8";
        if (!OPT_FILE.open("w")) return false;
        for (var k in OPT_DEFAULTS) OPT_FILE.writeln(k + "=" + o[k]);
        OPT_FILE.close();
        return true;
    } catch (e) { return false; }
}

// ===================== Options window =====================

function showOptions(opt) {
    var st = copyOpt(opt);

    var dlg = new Window("dialog", "Cleanup options");
    dlg.orientation = "column";
    dlg.alignChildren = ["fill", "top"];
    dlg.margins = 18;
    dlg.spacing = 12;

    dlg.add("statictext", undefined, "Specks and stacked points are always cleaned up. Choose what else to check:");

    // ---- one panel per check: on/off box + its marker colour ----
    function checkPanel(title, onKey, type, help) {
        var p = dlg.add("panel", undefined, "");
        p.orientation = "column";
        p.alignChildren = ["left", "top"];
        p.margins = [14, 14, 14, 12];
        p.spacing = 8;
        var cb = p.add("checkbox", undefined, title);
        cb.value = !!st[onKey];
        var hint = p.add("statictext", undefined, help);
        var body = p.add("group");
        body.orientation = "column";
        body.alignChildren = ["left", "top"];
        body.spacing = 8;
        cb.onClick = function () { st[onKey] = cb.value ? 1 : 0; body.enabled = cb.value; };
        body.enabled = cb.value;
        return body;
    }

    var bDup   = checkPanel("Duplicates", "checkDuplicates", "dup",
                            "Lines lying on top of another get moved to the '" + DUP_LAYER_NAME + "' layer.");
    colorRow(bDup, "dup");

    var bOver  = checkPanel("Partial overlaps", "checkOverlaps", "over",
                            "Lines sharing a stretch of at least " + MIN_OVERLAP_MM + " mm get circled.");
    colorRow(bOver, "over");

    var bClose = checkPanel("Close anchor points", "checkClose", "close",
                            "Neighbouring points on the same path closer than this get circled (measured along the line).");
    var gTol = bClose.add("group");
    gTol.orientation = "row";
    gTol.alignChildren = ["left", "center"];
    var lTol = gTol.add("statictext", undefined, "Tolerance:");
    lTol.preferredSize.width = 90;
    var tolBox = gTol.add("edittext", undefined, String(st.closeTolMM));
    tolBox.preferredSize.width = 70;
    gTol.add("statictext", undefined, "mm");

    kindBoxes(bClose, "close_");
    colorRow(bClose, "close");

    var bStraight = checkPanel("Useless points on straight lines", "checkStraight", "straight",
                               "Points sitting on a straight line between their neighbours (within " + STRAIGHT_TOL_MM + " mm) get removed.");
    kindBoxes(bStraight, "straight_");

    // ---- "which paths" tick boxes, two columns; prefix is "close_" or "straight_" ----
    function kindBoxes(parent, prefix) {
        parent.add("statictext", undefined, "Check these paths:");
        var grid = parent.add("group");
        grid.orientation = "row";
        grid.alignChildren = ["left", "top"];
        grid.spacing = 24;
        var colA = grid.add("group"); colA.orientation = "column"; colA.alignChildren = ["left", "top"]; colA.spacing = 4;
        var colB = grid.add("group"); colB.orientation = "column"; colB.alignChildren = ["left", "top"]; colB.spacing = 4;
        for (var i = 0; i < PATH_KINDS.length; i++) {
            (function (kind, col) {
                var cb = col.add("checkbox", undefined, kind.label);
                cb.value = !!st[prefix + kind.key];
                cb.onClick = function () { st[prefix + kind.key] = cb.value ? 1 : 0; };
            })(PATH_KINDS[i], i < 4 ? colA : colB);
        }
    }

    // ---- marker colour tiles for one check ----
    function colorRow(parent, type) {
        var row = parent.add("group");
        row.orientation = "row";
        row.alignChildren = ["center", "top"];
        row.spacing = 6;
        var lbl = row.add("statictext", undefined, "Marker colour:");
        lbl.preferredSize.width = 90;
        var tiles = [];

        function rgbOf(key) {
            if (key === "custom") return parseRGB(st[type + "Custom"]) || [128, 128, 128];
            for (var i = 0; i < MARKER_PRESETS.length; i++) if (MARKER_PRESETS[i].key === key) return MARKER_PRESETS[i].rgb;
            return [0, 0, 0];
        }
        function repaint() { for (var j = 0; j < tiles.length; j++) { tiles[j].hide(); tiles[j].show(); } }

        function addTile(key, label, isPipette) {
            var col = row.add("group");
            col.orientation = "column";
            col.alignChildren = ["center", "top"];
            col.spacing = 3;
            var t = col.add("group");
            t.preferredSize = [44, 44];
            t.helpTip = isPipette ? "Pick any colour (except the laser colours)" : label + "  (RGB " + rgbOf(key).join(", ") + ")";
            var tl = col.add("statictext", undefined, label);
            tl.preferredSize.width = 56;
            tl.justify = "center";

            t.onDraw = function () {
                var g = this.graphics;
                var w = this.size[0], h = this.size[1];
                var rgb = rgbOf(key);
                var on = (st[type + "Sel"] === key);
                g.newPath(); g.rectPath(0, 0, w, h);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, on ? [0.15, 0.45, 0.95, 1] : [0.75, 0.75, 0.75, 1]));
                g.newPath(); g.rectPath(on ? 4 : 1, on ? 4 : 1, w - (on ? 8 : 2), h - (on ? 8 : 2));
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [1, 1, 1, 1]));
                g.newPath(); g.rectPath(7, 7, w - 14, h - 14);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1]));
                if (isPipette) {
                    g.newPath(); g.rectPath(w - 23, h - 23, 16, 16);
                    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [1, 1, 1, 1]));
                    g.newPath(); g.moveTo(w - 20, h - 10); g.lineTo(w - 12, h - 18);
                    g.strokePath(g.newPen(g.PenType.SOLID_COLOR, [0.1, 0.1, 0.1, 1], 2));
                    g.newPath(); g.ellipsePath(w - 15, h - 22, 6, 6);
                    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [0.1, 0.1, 0.1, 1]));
                }
            };

            t.addEventListener("mousedown", function () {
                if (!parent.enabled) return;
                if (isPipette) {
                    var cur = rgbOf("custom");
                    var picked = null;
                    try { picked = app.showColorPicker(makeRGB(cur)); } catch (eP) { }
                    var rgb = picked ? pickerToRGB(picked) : null;
                    if (rgb) {
                        var laser = laserColorName(rgb);
                        if (laser) {
                            alert("That's an exact laser colour: " + laser + ".\n\n" +
                                  "A forgotten marker in that colour would be cut by the laser. " +
                                  "Pick a slightly different shade.", "Cleanup options");
                            return;
                        }
                        st[type + "Custom"] = rgb.join(",");
                    }
                }
                st[type + "Sel"] = key;
                repaint();
            });
            tiles.push(t);
        }

        for (var i = 0; i < MARKER_PRESETS.length; i++) addTile(MARKER_PRESETS[i].key, MARKER_PRESETS[i].label, false);
        addTile("custom", "Custom", true);
    }

    dlg.add("statictext", undefined, "Ctrl+F5 runs the cleanup with these options. Ctrl+Alt+F5 opens this window.");

    // ---- buttons ----
    var btns = dlg.add("group");
    btns.orientation = "row";
    btns.alignment = "right";
    btns.spacing = 10;
    var bCancel = btns.add("button", undefined, "Cancel", { name: "cancel" });
    var bSave   = btns.add("button", undefined, "Save");
    var bRun    = btns.add("button", undefined, "Save and run", { name: "ok" });
    bCancel.preferredSize = [100, 32];
    bSave.preferredSize   = [100, 32];
    bRun.preferredSize    = [130, 32];

    var outcome = null;
    function collect(run) {
        var raw = String(tolBox.text).replace(/^\s+|\s+$/g, "").replace(",", ".");
        var n = parseFloat(raw);
        if (!/^\d*\.?\d+$/.test(raw) || isNaN(n) || n <= 0 || n > 100) {
            alert("The tolerance has to be a number between 0 and 100 (mm).", "Cleanup options");
            tolBox.active = true;
            return;
        }
        st.closeTolMM = n;
        outcome = { options: st, run: run };
        dlg.close();
    }
    bCancel.onClick = function () { dlg.close(); };
    bSave.onClick   = function () { collect(false); };
    bRun.onClick    = function () { collect(true); };

    dlg.center();
    dlg.show();
    return outcome;
}

// Whatever the colour picker gives back, as 0-255 RGB.
function pickerToRGB(c) {
    try {
        if (c.typename === "RGBColor") return [Math.round(c.red), Math.round(c.green), Math.round(c.blue)];
        if (c.typename === "GrayColor") { var v = Math.round(255 * (1 - c.gray / 100)); return [v, v, v]; }
        if (c.typename === "CMYKColor") {
            var k = 1 - c.black / 100;
            return [Math.round(255 * (1 - c.cyan / 100) * k),
                    Math.round(255 * (1 - c.magenta / 100) * k),
                    Math.round(255 * (1 - c.yellow / 100) * k)];
        }
    } catch (e) { }
    return null;
}

// ===================== Collecting paths =====================

function findPaths(collection, array) {
    for (var i = 0; i < collection.length; i++) {
        var item = collection[i];
        if (!isUsable(item)) continue;
        if (item.typename === "PathItem") {
            if (!item.guides) array.push(item);
        } else if (item.typename === "GroupItem") {
            findPaths(item.pageItems, array);
        } else if (item.typename === "CompoundPathItem") {
            findPaths(item.pathItems, array);
        }
    }
}

function isUsable(item) {
    try {
        if (item.locked || item.hidden) return false;
        if (item.layer) {
            if (item.layer.locked || !item.layer.visible) return false;
            if (item.layer.name === DUP_LAYER_NAME) return false; // Our own markers/duplicates
        }
    } catch (e) {
        return false;
    }
    return true;
}

// ===================== Cleaning =====================

function isSpeck(item) {
    if (Math.abs(item.area) >= SPECK_AREA / (SF * SF)) return false;   // area: divide twice
    var b = item.geometricBounds; // [left, top, right, bottom]
    var w = Math.abs(b[2] - b[0]);
    var h = Math.abs(b[1] - b[3]);
    return Math.sqrt(w * w + h * h) < SPECK_DIAG;
}

function samePoint(a, b) {
    return Math.abs(a[0] - b[0]) < POINT_MERGE_TOL / SF && Math.abs(a[1] - b[1]) < POINT_MERGE_TOL / SF;
}

function cleanPoints(path) {
    var removed = 0;
    var pts = path.pathPoints;
    if (pts.length < 2) return 0;

    for (var i = pts.length - 1; i > 0; i--) {
        if (samePoint(pts[i].anchor, pts[i - 1].anchor)) {
            pts[i - 1].rightDirection = pts[i].rightDirection;
            pts[i].remove();
            removed++;
        }
    }

    if (path.closed && pts.length > 2) {
        var last = pts[pts.length - 1];
        var first = pts[0];
        if (samePoint(last.anchor, first.anchor)) {
            first.leftDirection = last.leftDirection;
            last.remove();
            removed++;
        }
    }
    return removed;
}

// ---- Useless points on straight lines ----
// A point is useless when it has no curve handles, both lines touching it
// are straight, and it sits on the straight line between the points kept
// either side of it (within STRAIGHT_TOL), in order (no back-and-forth
// spikes). Removing it doesn't change the shape. Runs of several useless
// points in a row are checked together, so small errors can't add up.
// Returns how many points were removed.
function removeStraightPoints(path) {
    var pts = path.pathPoints, n = pts.length, closed = path.closed;
    if (n < 3) return 0;
    var tol = STRAIGHT_TOL_MM * PT_PER_MM;

    var A = [], L = [], R = [];
    for (var i = 0; i < n; i++) {
        A.push(pts[i].anchor); L.push(pts[i].leftDirection); R.push(pts[i].rightDirection);
    }
    function noHandle(a, h) { return dist(a, h) <= tol; }
    // Is the line from point i to the next point j straight (no curve handles)?
    function straightSeg(i, j) { return noHandle(A[i], R[i]) && noHandle(A[j], L[j]); }

    // On the straight line from a to b, between them and in order?
    function onChord(ia, ib, first, last) {
        var ax = A[ia][0], ay = A[ia][1], dx = A[ib][0] - ax, dy = A[ib][1] - ay;
        var len2 = dx * dx + dy * dy;
        if (len2 <= 0) return false;
        var lastT = 0, k = first;
        while (true) {
            var px = A[k][0] - ax, py = A[k][1] - ay;
            var t = (px * dx + py * dy) / len2;
            var off = Math.abs(px * dy - py * dx) / Math.sqrt(len2);
            if (t <= lastT || t >= 1 || off > tol) return false;
            lastT = t;
            if (k === last) return true;
            k = (k + 1) % n;
        }
    }

    // Walk the points in order. "kept" is the last point we keep; a point is
    // dropped if everything from just after "kept" up to it lies on the
    // straight line from "kept" to the next point.
    var start, count;
    if (closed) {
        // Start from a point that is clearly needed (a corner or a curve point)
        start = -1;
        for (var c = 0; c < n; c++) {
            var pv = (c - 1 + n) % n, nx = (c + 1) % n;
            if (!(noHandle(A[c], L[c]) && noHandle(A[c], R[c]) && straightSeg(pv, c) && straightSeg(c, nx) &&
                  onChord(pv, nx, c, c))) { start = c; break; }
        }
        if (start < 0) return 0;  // every point looks removable: odd shape, leave it alone
        count = n;                // visit every other point once, ending back at start
    } else {
        start = 0;
        count = n - 1;            // end points of open lines are always kept
    }

    var drop = [], kept = start, runFirst = -1;
    for (var step = 1; step < count; step++) {
        var cur = (start + step) % n, nxt = (cur + 1) % n;
        var ok = noHandle(A[cur], L[cur]) && noHandle(A[cur], R[cur]) &&
                 straightSeg((cur - 1 + n) % n, cur) && straightSeg(cur, nxt);
        if (ok) ok = onChord(kept, nxt, runFirst < 0 ? cur : runFirst, cur);
        if (ok) {
            if (runFirst < 0) runFirst = cur;
            drop.push(cur);
        } else {
            kept = cur;
            runFirst = -1;
        }
    }

    // A closed shape needs at least 3 points
    if (closed && n - drop.length < 3) return 0;
    if (drop.length === 0) return 0;

    drop.sort(function (a, b) { return b - a; }); // remove from the end so indexes stay valid
    for (var d = 0; d < drop.length; d++) pts[drop[d]].remove();
    return drop.length;
}

// ===================== Geometry =====================

function dist(a, b) {
    var dx = a[0] - b[0], dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
}

function flattenSegment(p0, p1, p2, p3, out) {
    var straight = dist(p0, p1) < 0.001 && dist(p2, p3) < 0.001;
    if (straight) { out.push(p3[0], p3[1]); return; }

    var est = dist(p0, p1) + dist(p1, p2) + dist(p2, p3);
    var steps = Math.ceil(est / CURVE_STEP);
    if (steps < 4) steps = 4;
    if (steps > 200) steps = 200;
    for (var i = 1; i <= steps; i++) {
        var t = i / steps, mt = 1 - t;
        var a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
        out.push(a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                 a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]);
    }
}

function buildInfo(path) {
    var pts, n, closed;
    try { pts = path.pathPoints; n = pts.length; closed = path.closed; } catch (e) { return null; }
    if (n < 2) return null;

    var poly = [];
    var a0 = pts[0].anchor;
    poly.push(a0[0], a0[1]);
    var segCount = closed ? n : n - 1;
    for (var s = 0; s < segCount; s++) {
        var P = pts[s], Q = pts[(s + 1) % n];
        flattenSegment(P.anchor, P.rightDirection, Q.leftDirection, Q.anchor, poly);
    }

    var minX = poly[0], maxX = poly[0], minY = poly[1], maxY = poly[1], length = 0;
    for (var i = 2; i < poly.length; i += 2) {
        var x = poly[i], y = poly[i + 1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        var dx = x - poly[i - 2], dy = y - poly[i - 1];
        length += Math.sqrt(dx * dx + dy * dy);
    }

    return {
        item: path, poly: poly, closed: closed,
        samples: makeSamples(poly, SAMPLE_STEP),
        fine: null, // fine checkpoints, made only when needed
        minX: minX, maxX: maxX, minY: minY, maxY: maxY,
        length: length, flagged: false
    };
}

// Checkpoints along the line: every corner, plus extra points every "step"
function makeSamples(poly, step) {
    var out = [];
    var m = poly.length / 2;
    for (var i = 0; i < m - 1; i++) {
        var x1 = poly[2 * i], y1 = poly[2 * i + 1], x2 = poly[2 * i + 2], y2 = poly[2 * i + 3];
        out.push(x1, y1);
        var L = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
        if (L > TOL) {
            var extra = Math.floor(L / step);
            if (extra < 1) extra = 1;
            for (var e = 1; e <= extra; e++) {
                var t = e / (extra + 1);
                out.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
            }
        }
    }
    out.push(poly[poly.length - 2], poly[poly.length - 1]);
    return out;
}

function segDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy, t = 0;
    if (len2 > 0) {
        t = ((px - x1) * dx + (py - y1) * dy) / len2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
    }
    var cx = x1 + t * dx - px, cy = y1 + t * dy - py;
    return cx * cx + cy * cy;
}

// Speed-up (V2.5): a detailed line can be thousands of tiny straight pieces.
// Each line gets a "shelf": its height is cut into horizontal strips, and
// every strip lists only the pieces that reach into it (plus the tolerance).
// A point then only looks at the pieces in its own strip instead of all of
// them. Exactly the same answers as before, found much faster.
function getShelf(b) {
    if (b.shelf) return b.shelf;
    var p = b.poly, n = p.length / 2, pieces = n - 1;
    var y0 = b.minY - TOL, y1 = b.maxY + TOL;
    var count = Math.ceil(pieces / 4);
    if (count < 1) count = 1; if (count > 1000) count = 1000;
    var h = (y1 - y0) / count;
    if (!(h > 0)) { h = 1; count = 1; }
    var strips = [];
    for (var s = 0; s < count; s++) strips.push([]);
    for (var i = 0; i < pieces; i++) {
        var ya = p[2 * i + 1], yb = p[2 * i + 3];
        var lo = (ya < yb ? ya : yb) - TOL, hi = (ya > yb ? ya : yb) + TOL;
        var s0 = Math.floor((lo - y0) / h), s1 = Math.floor((hi - y0) / h);
        if (s0 < 0) s0 = 0; if (s1 > count - 1) s1 = count - 1;
        for (var t = s0; t <= s1; t++) strips[t].push(i);
    }
    b.shelf = { y0: y0, h: h, count: count, strips: strips };
    return b.shelf;
}

function nearPoly(px, py, b) {
    if (px < b.minX - TOL || px > b.maxX + TOL || py < b.minY - TOL || py > b.maxY + TOL) return false;
    var sh = getShelf(b);
    var si = Math.floor((py - sh.y0) / sh.h);
    if (si < 0) si = 0; if (si > sh.count - 1) si = sh.count - 1;
    var strip = sh.strips[si];
    var p = b.poly;
    for (var e = 0; e < strip.length; e++) {
        var i = strip[e];
        var x1 = p[2 * i], y1 = p[2 * i + 1], x2 = p[2 * i + 2], y2 = p[2 * i + 3];
        if (px < (x1 < x2 ? x1 : x2) - TOL || px > (x1 > x2 ? x1 : x2) + TOL ||
            py < (y1 < y2 ? y1 : y2) - TOL || py > (y1 > y2 ? y1 : y2) + TOL) continue;
        if (segDistSq(px, py, x1, y1, x2, y2) <= TOL_SQ) return true;
    }
    return false;
}

// Does line a lie entirely on top of line b (within tolerance)?
function isCoveredBy(a, b) {
    if (a.minX < b.minX - TOL || a.maxX > b.maxX + TOL ||
        a.minY < b.minY - TOL || a.maxY > b.maxY + TOL) return false;
    if (a.length > b.length + 2 * TOL) return false;

    var s = a.samples, m = s.length / 2;
    var quick = [0, m - 1, Math.floor(m / 2)];
    for (var q = 0; q < 3; q++) {
        if (!nearPoly(s[2 * quick[q]], s[2 * quick[q] + 1], b)) return false;
    }
    for (var i = 0; i < m; i++) {
        if (!nearPoly(s[2 * i], s[2 * i + 1], b)) return false;
    }
    return true;
}

// Finds stretches of line a (at least MIN_OVERLAP long) that lie on line b.
// Each stretch found is added to "out" as an array of [x, y] points.
function findPartialOverlaps(a, b, out) {
    // Boxes must touch at all
    if (a.minX > b.maxX + TOL || a.maxX < b.minX - TOL ||
        a.minY > b.maxY + TOL || a.maxY < b.minY - TOL) return;

    // Quick hint using the coarse checkpoints (spaced no wider than MIN_OVERLAP,
    // so any qualifying overlap contains at least one of them)
    var cs = a.samples, cm = cs.length / 2, hint = false;
    for (var c = 0; c < cm; c++) {
        if (nearPoly(cs[2 * c], cs[2 * c + 1], b)) { hint = true; break; }
    }
    if (!hint) return;

    // Fine trace
    if (!a.fine) a.fine = makeSamples(a.poly, FINE_STEP);
    var s = a.fine, m = s.length / 2;
    var runs = [], cur = null;
    for (var i = 0; i < m; i++) {
        if (nearPoly(s[2 * i], s[2 * i + 1], b)) {
            if (!cur) cur = { start: i, end: i, wrap: false };
            else cur.end = i;
        } else if (cur) {
            runs.push(cur);
            cur = null;
        }
    }
    if (cur) runs.push(cur);

    // Closed shape: a stretch crossing the start point is split in two — join it
    if (a.closed && runs.length > 1 && runs[0].start === 0 && runs[runs.length - 1].end === m - 1) {
        var lastRun = runs.pop();
        runs[0] = { start: lastRun.start, end: runs[0].end, wrap: true };
    }

    for (var r = 0; r < runs.length; r++) {
        var run = runs[r];
        var idx = [];
        if (run.wrap) {
            // Last checkpoint of a closed shape equals the first, so stop one early
            for (var w1 = run.start; w1 < m - 1; w1++) idx.push(w1);
            for (var w2 = 0; w2 <= run.end; w2++) idx.push(w2);
        } else {
            for (var w3 = run.start; w3 <= run.end; w3++) idx.push(w3);
        }
        if (idx.length < 2) continue;

        var pts = [], len = 0;
        for (var q = 0; q < idx.length; q++) {
            var x = s[2 * idx[q]], y = s[2 * idx[q] + 1];
            if (q > 0) {
                var dx = x - pts[q - 1][0], dy = y - pts[q - 1][1];
                len += Math.sqrt(dx * dx + dy * dy);
            }
            pts.push([x, y]);
        }
        if (len >= MIN_OVERLAP) out.push(pts);
    }
}

start();
