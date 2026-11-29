// Adobe Illustrator Script: Explode Path (Rhino-Style) — v2.4
// Breaks selected paths into individual segments based on anchor points.
//
// Fixes vs v1:
//  - No longer fails when the active layer (or any involved layer/item) is locked:
//    segments are created in the SAME container as the source path, and any
//    locked/hidden states encountered are temporarily lifted and restored.
//  - Correct Bezier handles per segment (no stray "ghost" handles).
//  - Preserves stacking order and full stroke appearance.
//  - try/finally guarantees lock/visibility states are restored even on error.

function explodePathScript() {
    if (app.documents.length === 0) return;
    var doc = app.activeDocument;
    var sel = doc.selection;

    if (!sel || sel.length === 0) {
        alert("Please select the paths you want to explode.");
        return;
    }

    var explodedCount = 0;
    var skippedCount = 0;

    // Remember everything we unlock/show so we can restore it afterwards.
    var restoreList = []; // { obj: layer|item, prop: "locked"|"visible"|"hidden", value: bool }

    function rememberAndSet(obj, prop, newValue) {
        try {
            if (obj[prop] !== newValue) {
                restoreList.push({ obj: obj, prop: prop, value: obj[prop] });
                obj[prop] = newValue;
            }
        } catch (e) { /* property not present on this object type */ }
    }

    // Walk up the parent chain of an item and make sure every ancestor
    // (groups, sublayers, layers) is editable.
    function ensureEditable(item) {
        var node = item;
        while (node) {
            if (node.typename === "Layer") {
                rememberAndSet(node, "locked", false);
                rememberAndSet(node, "visible", true);
            } else {
                rememberAndSet(node, "locked", false);
                rememberAndSet(node, "hidden", false);
            }
            node = (node.typename === "Document") ? null : node.parent;
            if (node && node.typename === "Document") node = null;
        }
    }

    function explodeItem(item) {
        if (item.typename === "GroupItem") {
            for (var g = item.pageItems.length - 1; g >= 0; g--) {
                explodeItem(item.pageItems[g]);
            }
            // Optionally remove now-empty groups
            if (item.pageItems.length === 0) {
                ensureEditable(item);
                item.remove();
            }
        } else if (item.typename === "CompoundPathItem") {
            ensureEditable(item);
            
            // --- Isolation and execution of native release command ---
            doc.selection = null;
            item.selected = true;
            
            app.executeMenuCommand('noCompoundPath');
            
            var releasedItems = doc.selection;
            doc.selection = null;
            
            for (var c = releasedItems.length - 1; c >= 0; c--) {
                explodeItem(releasedItems[c]);
            }
            
        } else if (item.typename === "PathItem") {
            ensureEditable(item);
            explodePath(item);
            item.remove(); // Remove the original path
        } else {
            skippedCount++; // Text, images, etc. — leave untouched
        }
    }

    function copyStrokeAppearance(src, dst) {
        dst.filled = false; // Exploded segments shouldn't be filled
        dst.stroked = src.stroked;
        if (src.stroked) {
            dst.strokeColor = src.strokeColor;
            dst.strokeWidth = src.strokeWidth;
            dst.strokeCap = src.strokeCap;
            dst.strokeJoin = src.strokeJoin;
            dst.strokeMiterLimit = src.strokeMiterLimit;
            dst.strokeDashes = src.strokeDashes;
            dst.strokeDashOffset = src.strokeDashOffset;
        }
        dst.opacity = src.opacity;
        dst.blendingMode = src.blendingMode;
    }

    function explodePath(path) {
        var points = path.pathPoints;
        var len = points.length;
        if (len < 2) return;

        // Closed paths need one extra segment from the last point back to the first.
        var segmentCount = path.closed ? len : len - 1;

        // The container the source path lives in (layer, sublayer, or group).
        var container = path.parent;

        for (var j = 0; j < segmentCount; j++) {
            var p1 = points[j];
            var p2 = points[(j + 1) % len];

            var newPath = container.pathItems.add();
            copyStrokeAppearance(path, newPath);

            // Keep the segment at the source path's stacking position.
            newPath.move(path, ElementPlacement.PLACEBEFORE);

            // Segment start point: only its RIGHT handle shapes this segment.
            var newP1 = newPath.pathPoints.add();
            newP1.anchor = p1.anchor;
            newP1.rightDirection = p1.rightDirection ? p1.rightDirection : p1.anchor; // Value fallback
            newP1.leftDirection = p1.anchor;     // collapse unused handle
            newP1.pointType = PointType.CORNER;  // handles are no longer colinear

            // Segment end point: only its LEFT handle shapes this segment.
            var newP2 = newPath.pathPoints.add();
            newP2.anchor = p2.anchor;
            newP2.leftDirection = p2.leftDirection ? p2.leftDirection : p2.anchor;   // Value fallback
            newP2.rightDirection = p2.anchor;    // collapse unused handle
            newP2.pointType = PointType.CORNER;

            newPath.closed = false;
            explodedCount++;
        }
    }

    try {
        // Run the main loop on a static copy of the initial selection array
        var initialSel = [];
        for (var s = 0; s < sel.length; s++) {
            initialSel.push(sel[s]);
        }
        
        for (var i = initialSel.length - 1; i >= 0; i--) {
            explodeItem(initialSel[i]);
        }
    } catch (err) {
        alert("Explode stopped: " + err.message);
    } finally {
        // Restore every lock/visibility state we changed, in reverse order.
        for (var r = restoreList.length - 1; r >= 0; r--) {
            try {
                restoreList[r].obj[restoreList[r].prop] = restoreList[r].value;
            } catch (e) { /* object may have been removed */ }
        }
        app.redraw();
    }

    var msg = "Explode Complete: Generated " + explodedCount + " individual segments.";
    if (skippedCount > 0) msg += "\n(" + skippedCount + " non-path item(s) were skipped.)";
    alert(msg);
}

explodePathScript();