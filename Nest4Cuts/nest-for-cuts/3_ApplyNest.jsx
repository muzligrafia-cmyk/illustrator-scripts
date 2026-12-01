/*
================================================================================
 3_ApplyNest.jsx — Step 3 of 3: move the parts where the engine put them
================================================================================
 Reads Desktop/nest_result.json, finds each tagged part (item.note = NEST_n),
 rotates and moves it, then moves it to the Arranged layer. A part can be
 several loose objects (e.g. a pink outline + its loose green hole) — they
 move together as one. Parts the engine could not fit are parked beside the
 artboard on the UNFITTED layer.
================================================================================
*/
// #target illustrator
(function () {
    var CFG = {
        ARRANGED_LAYER: "Arranged",
        UNFITTED_LAYER: "UNFITTED",
        IN_FILE: Folder.desktop.fsName + "/nest_result.json",
        SPACING_MM: 2.0
    };
    var PT_PER_MM = 2.834645669291339;

    if (app.documents.length === 0) { alert("Open the document first."); return; }
    var doc = app.activeDocument;
    // Large Canvas documents (artboards over 5.77 m) store every size at 1/10;
    // SF is 10 there and 1 in normal documents, so sizes below are divided by it.
    var SF = 1;
    try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}

    var f = new File(CFG.IN_FILE);
    if (!f.exists) { alert("Can't find " + CFG.IN_FILE + "\nRun 2_RunNest first."); return; }
    f.encoding = "UTF-8"; f.open("r"); var txt = f.read(); f.close();
    var res;
    try { res = eval("(" + txt + ")"); } catch (e) { alert("nest_result.json is unreadable."); return; }
    if (res.error) { alert("Engine reported: " + res.error); return; }

    // map tag -> item (top-level items only)
    var byId = {}, pi;
    for (pi = 0; pi < doc.pageItems.length; pi++) {
        var it = doc.pageItems[pi];
        if (it.parent.typename !== "Layer") continue;
        var n = it.note;
        if (n && n.indexOf("NEST_") === 0) byId[n] = it;
    }
    function getLayer(name) {
        for (var L = 0; L < doc.layers.length; L++) if (doc.layers[L].name === name) return doc.layers[L];
        var nl = doc.layers.add(); nl.name = name; return nl;
    }
    function withLayer(name, fn) {
        var ly = getLayer(name), wasLocked = ly.locked, wasHidden = ly.visible === false;
        ly.locked = false; ly.visible = true;
        fn(ly);
        if (wasLocked) ly.locked = true;
        if (wasHidden) ly.visible = false;
    }
    var missing = 0;
    // ids may be a single id (old results) or a list of ids that move together
    function itemsFor(ids) {
        if (!(ids instanceof Array)) ids = [ids];
        var out = [];
        for (var k = 0; k < ids.length; k++) { var x = byId[ids[k]]; if (x) out.push(x); else missing++; }
        return out;
    }
    // Rotate + move a set of objects as one rigid piece, then drop them on layer ly.
    function moveRigid(items, angle, minX, minY, ly) {
        if (items.length === 1) {
            var one = items[0];
            if (angle && Math.abs(angle) > 1e-9) one.rotate(angle);
            var b1 = one.geometricBounds; // [L, T, R, B]
            if (minX !== null) one.translate(minX - b1[0], minY - b1[3]);
            one.move(ly, ElementPlacement.PLACEATEND);
            return b1;
        }
        var g = ly.groupItems.add(), k;   // temporary group, removed again below
        for (k = 0; k < items.length; k++) items[k].move(g, ElementPlacement.PLACEATEND);
        if (angle && Math.abs(angle) > 1e-9) g.rotate(angle);
        var gb = g.geometricBounds;
        if (minX !== null) g.translate(minX - gb[0], minY - gb[3]);
        while (g.pageItems.length) g.pageItems[0].move(ly, ElementPlacement.PLACEATEND);
        g.remove();
        return gb;
    }
    function unionBounds(items) {
        var a = items[0].geometricBounds, b = [a[0], a[1], a[2], a[3]];
        for (var k = 1; k < items.length; k++) { var c = items[k].geometricBounds;
            if (c[0] < b[0]) b[0] = c[0]; if (c[1] > b[1]) b[1] = c[1]; if (c[2] > b[2]) b[2] = c[2]; if (c[3] < b[3]) b[3] = c[3]; }
        return b;
    }

    var placedN = 0, i;
    withLayer(CFG.ARRANGED_LAYER, function (ly) {
        for (i = 0; i < res.placed.length; i++) {
            var p = res.placed[i], items = itemsFor(p.items || p.id);
            if (!items.length) continue;
            moveRigid(items, p.angle, p.minX, p.minY, ly);
            placedN++;
        }
    });

    var unfN = 0;
    if (res.unfitted && res.unfitted.length) {
        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
        var stackY = ab[1], parkX = ab[2] + 20;
        withLayer(CFG.UNFITTED_LAYER, function (ly) {
            for (i = 0; i < res.unfitted.length; i++) {
                var us = itemsFor(res.unfitted[i]);
                if (!us.length) continue;
                var ub = unionBounds(us);
                for (var k = 0; k < us.length; k++) { us[k].translate(parkX - ub[0], stackY - ub[1]); us[k].move(ly, ElementPlacement.PLACEATEND); }
                stackY -= (ub[1] - ub[3]) + CFG.SPACING_MM * PT_PER_MM / SF;
                unfN++;
            }
        });
    }
    // clear every tag, including loose hole outlines that weren't used
    for (var key in byId) if (byId.hasOwnProperty(key)) { try { byId[key].note = ""; } catch (e) {} }
    app.redraw();

    var msg = "Placed " + placedN + " part(s) on \"" + CFG.ARRANGED_LAYER + "\"" +
              (res.seconds ? " (engine took " + Math.round(res.seconds * 10) / 10 + " s)." : ".");
    if (res.inHoles) msg += "\n" + res.inHoles + " of them tucked inside holes.";
    if (unfN) msg += "\n" + unfN + " didn't fit → parked on \"" + CFG.UNFITTED_LAYER + "\".";
    if (res.colourWarnings) msg += "\n" + res.colourWarnings + " part(s) break the pink/green rule (a hole in a green outline, or a pink outline with no hole). Nested anyway; worth a look.";
    if (res.timedOut) msg += "\nEngine hit its time limit; select the parked parts and repeat steps 1–3.";
    if (missing) msg += "\n" + missing + " object(s) from the result were not found in this document (wrong document open?).";
    alert(msg);
})();
