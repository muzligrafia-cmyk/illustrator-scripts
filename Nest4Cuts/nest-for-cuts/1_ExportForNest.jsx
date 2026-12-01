/*
================================================================================
 1_ExportForNest.jsx — Step 1 of 3: send parts to the nesting engine
================================================================================
 Samples the contours of the parts to nest (selection, or every unlocked
 visible top-level object outside the Arranged/UNFITTED layers) plus the
 Arranged-layer obstacles, and writes them to  Desktop/nest_input.json.
 Each part is tagged (item.note = "NEST_n") so 3_ApplyNest.jsx can find it
 again — nothing is moved by this script.

 HOLES: every contour is sent with its laser colour (pink / green / …) and
 whether it is closed, so the engine can tell which green cuts are holes in
 a pink outline and nest smaller parts inside them. When you nest a
 selection, loose green outlines that sit inside a selected object are
 picked up automatically, even if you forgot to select them.
================================================================================
*/
// #target illustrator
(function () {
    var CFG = {
        SPACING:        2.0,    // min gap between contours (mm)
        MARGIN:         5.0,    // min distance from artboard edges (mm)
        ROTATION_STEP:  45,     // rotation variants every N degrees (360 = none)
        TIME_LIMIT_S:   60,     // engine time limit (seconds)
        CURVE_SAMPLES:  10,     // polyline samples per Bézier segment
        SIMPLIFY_TOL:   0.3,    // decimate points closer than this (mm)
        ARRANGED_LAYER: "Arranged",
        UNFITTED_LAYER: "UNFITTED",
        OUT_FILE:       Folder.desktop.fsName + "/nest_input.json"
    };
    var PT_PER_MM = 2.834645669291339, SIMP = CFG.SIMPLIFY_TOL * PT_PER_MM;

    // ---- laser colours (exact RGB, each channel 0 or 255) -------------------
    function rgbOf(col) {
        if (!col) return null;
        try {
            if (col.typename === "RGBColor") return [col.red, col.green, col.blue];
            if (col.typename === "SpotColor") return rgbOf(col.spot.color);
        } catch (e) {}
        return null;
    }
    function laserColour(path) {
        var c = null;
        try {
            if (path.stroked) c = rgbOf(path.strokeColor);
            else if (path.filled) c = rgbOf(path.fillColor);
        } catch (e) {}
        if (!c) return "other";
        var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
        if (r === 255 && g === 0 && b === 255) return "pink";
        if (r === 0 && g === 255 && b === 0) return "green";
        if (r === 255 && g === 0 && b === 0) return "red";
        if (r === 0 && g === 0 && b === 255) return "blue";
        if (r === 0 && g === 0 && b === 0) return "black";
        return "other";
    }
    function isClosed(path) {
        if (path.closed) return true;
        var pts = path.pathPoints, n = pts.length;
        if (n < 3) return false;
        var a = pts[0].anchor, z = pts[n - 1].anchor;
        return Math.abs(a[0] - z[0]) < 0.01 && Math.abs(a[1] - z[1]) < 0.01;
    }

    // ---- sampling ---------------------------------------------------------
    function decimate(r, tol) {
        if (tol <= 0 || r.length <= 8) return r;
        var t2 = tol * tol, out = [r[0], r[1]], lx = r[0], ly = r[1];
        for (var i = 2; i < r.length; i += 2) {
            var dx = r[i] - lx, dy = r[i + 1] - ly;
            if (dx * dx + dy * dy >= t2) { out.push(r[i], r[i + 1]); lx = r[i]; ly = r[i + 1]; }
        }
        return out.length >= 6 ? out : r;
    }
    function samplePathItem(path) {
        var pts = path.pathPoints, n = pts.length;
        if (n === 0) return null;
        var ring = [], segs = path.closed ? n : n - 1;
        for (var i = 0; i < segs; i++) {
            var p = pts[i], q = pts[(i + 1) % n];
            var p0 = p.anchor, p1 = p.rightDirection, p2 = q.leftDirection, p3 = q.anchor;
            ring.push(p0[0], p0[1]);
            var straight = Math.abs(p1[0] - p0[0]) < 1e-6 && Math.abs(p1[1] - p0[1]) < 1e-6 &&
                           Math.abs(p2[0] - p3[0]) < 1e-6 && Math.abs(p2[1] - p3[1]) < 1e-6;
            if (!straight) for (var s = 1; s < CFG.CURVE_SAMPLES; s++) {
                var t = s / CFG.CURVE_SAMPLES, u = 1 - t;
                var a = u*u*u, b = 3*u*u*t, c = 3*u*t*t, d = t*t*t;
                ring.push(a*p0[0] + b*p1[0] + c*p2[0] + d*p3[0], a*p0[1] + b*p1[1] + c*p2[1] + d*p3[1]);
            }
        }
        if (!path.closed) ring.push(pts[n - 1].anchor[0], pts[n - 1].anchor[1]);
        if (ring.length < 4) return null;
        return decimate(ring, SIMP);
    }
    function ringOf(path, colour) {
        var p = samplePathItem(path);
        return p ? { p: p, c: colour || laserColour(path), z: isClosed(path) } : null;
    }
    function boundsRing(gb) { return { p: [gb[0], gb[3], gb[2], gb[3], gb[2], gb[1], gb[0], gb[1]], c: "other", z: true }; }
    function collectRings(item, rings) {
        var tn = item.typename, i, r;
        if (tn === "PathItem") { r = ringOf(item); if (r) rings.push(r); }
        else if (tn === "CompoundPathItem") {
            // all sub-paths of a compound share one style
            var cc = item.pathItems.length ? laserColour(item.pathItems[0]) : "other";
            for (i = 0; i < item.pathItems.length; i++) { r = ringOf(item.pathItems[i], cc); if (r) rings.push(r); }
        } else if (tn === "GroupItem") {
            if (item.clipped) {
                var found = false;
                for (i = 0; i < item.pageItems.length; i++) {
                    var ch = item.pageItems[i];
                    if (ch.typename === "PathItem" && ch.clipping) { r = ringOf(ch, "other"); if (r) { rings.push(r); found = true; } }
                    else if (ch.typename === "CompoundPathItem")
                        for (var k = 0; k < ch.pathItems.length; k++) if (ch.pathItems[k].clipping) {
                            r = ringOf(ch.pathItems[k], "other"); if (r) { rings.push(r); found = true; } }
                }
                if (!found) rings.push(boundsRing(item.geometricBounds));
            } else for (i = 0; i < item.pageItems.length; i++) collectRings(item.pageItems[i], rings);
        } else rings.push(boundsRing(item.geometricBounds));
    }
    // A loose hole: an object made only of closed green outlines
    function isGreenOnly(it) {
        var tn = it.typename, i;
        if (tn === "PathItem") return isClosed(it) && laserColour(it) === "green";
        if (tn === "CompoundPathItem") {
            if (!it.pathItems.length || laserColour(it.pathItems[0]) !== "green") return false;
            for (i = 0; i < it.pathItems.length; i++) if (!isClosed(it.pathItems[i])) return false;
            return true;
        }
        if (tn === "GroupItem" && !it.clipped) {
            if (!it.pageItems.length) return false;
            for (i = 0; i < it.pageItems.length; i++) if (!isGreenOnly(it.pageItems[i])) return false;
            return true;
        }
        return false;
    }

    // ---- minimal JSON writer (ExtendScript has no JSON object) --------------
    function num(v) { return String(Math.round(v * 1000) / 1000); }
    function ringsJSON(rings) {
        var o = [];
        for (var i = 0; i < rings.length; i++) {
            var r = rings[i], s = new Array(r.p.length);
            for (var j = 0; j < r.p.length; j++) s[j] = num(r.p[j]);
            o.push('{"c":"' + r.c + '","z":' + (r.z ? 1 : 0) + ',"p":[' + s.join(",") + "]}");
        }
        return "[" + o.join(",") + "]";
    }

    if (app.documents.length === 0) { alert("Open a document first."); return; }
    var doc = app.activeDocument;
    // Large Canvas documents (artboards over 5.77 m) store every size at 1/10;
    // SF is 10 there and 1 in normal documents, so sizes below are divided by it.
    var SF = 1;
    try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
    SIMP = SIMP / SF;
    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;

    var selItems = [], s0;
    for (s0 = 0; s0 < doc.selection.length; s0++) selItems.push(doc.selection[s0]);
    function isSelected(it) { for (var k = 0; k < selItems.length; k++) if (selItems[k] == it) return true; return false; }
    function eligible(it) {
        if (it.parent.typename !== "Layer" || it.locked || it.hidden) return false;
        if (it.layer.locked || !it.layer.visible) return false;
        if (it.layer.name === CFG.ARRANGED_LAYER || it.layer.name === CFG.UNFITTED_LAYER) return false;
        if (it.typename === "PathItem" && (it.guides || it.clipping)) return false;
        return true;
    }
    function boundsInside(a, b) { return a[0] >= b[0] && a[2] <= b[2] && a[1] <= b[1] && a[3] >= b[3]; }

    var sources = [], extras = [], pi, it;
    if (selItems.length) {
        sources = selItems;
        // pick up loose green holes sitting inside a selected object
        var selB = [];
        for (pi = 0; pi < selItems.length; pi++) selB.push(selItems[pi].geometricBounds);
        for (pi = 0; pi < doc.pageItems.length; pi++) {
            it = doc.pageItems[pi];
            if (!eligible(it) || isSelected(it)) continue;
            var ib = it.geometricBounds, inside = false;
            for (var q = 0; q < selB.length && !inside; q++) if (boundsInside(ib, selB[q])) inside = true;
            if (inside && isGreenOnly(it)) extras.push(it);
        }
    } else for (pi = 0; pi < doc.pageItems.length; pi++) {
        it = doc.pageItems[pi];
        if (eligible(it)) sources.push(it);
    }
    if (!sources.length) { alert("Nothing to nest. Select objects, or add objects outside the \"" + CFG.ARRANGED_LAYER + "\" layer."); return; }

    var partsJ = [], nParts = 0, nExtra = 0;
    function addPart(item, optional) {
        var rings = []; collectRings(item, rings);
        if (!rings.length) return;
        var id = "NEST_" + (nParts + nExtra);
        if (optional) nExtra++; else nParts++;
        item.note = id;
        partsJ.push('{"id":"' + id + '"' + (optional ? ',"opt":1' : "") + ',"rings":' + ringsJSON(rings) + "}");
    }
    for (pi = 0; pi < sources.length; pi++) addPart(sources[pi], false);
    for (pi = 0; pi < extras.length; pi++) addPart(extras[pi], true);

    var obsJ = [], nObs = 0;
    for (pi = 0; pi < doc.pageItems.length; pi++) {
        it = doc.pageItems[pi];
        if (it.parent.typename !== "Layer" || it.layer.name !== CFG.ARRANGED_LAYER || isSelected(it)) continue;
        if (it.typename === "PathItem" && (it.guides || it.clipping)) continue;
        var gb = it.geometricBounds;
        if (gb[2] < ab[0] || gb[0] > ab[2] || gb[1] < ab[3] || gb[3] > ab[1]) continue;
        var orings = []; collectRings(it, orings);
        if (!orings.length) continue;
        obsJ.push('{"rings":' + ringsJSON(orings) + "}"); nObs++;
    }

    var json = '{"artboard":[' + num(ab[0]) + "," + num(ab[1]) + "," + num(ab[2]) + "," + num(ab[3]) + "]," +
        '"scaleFactor":' + SF + ',"spacingMM":' + CFG.SPACING + ',"marginMM":' + CFG.MARGIN + ',"rotationStep":' + CFG.ROTATION_STEP +
        ',"timeLimitS":' + CFG.TIME_LIMIT_S + ',"obstacles":[' + obsJ.join(",") + '],"parts":[' + partsJ.join(",") + "]}";

    var f = new File(CFG.OUT_FILE);
    f.encoding = "UTF-8";
    if (!f.open("w")) { alert("Could not write " + CFG.OUT_FILE); return; }
    f.write(json); f.close();

    alert("Exported " + nParts + " object(s)" +
          (nExtra ? " + " + nExtra + " loose hole outline(s) found inside them" : "") +
          (nObs ? " and " + nObs + " existing object(s)" : "") +
          " to\n" + CFG.OUT_FILE + "\n\nNext: double-click 2_RunNest, then run 3_ApplyNest.jsx.");
})();
