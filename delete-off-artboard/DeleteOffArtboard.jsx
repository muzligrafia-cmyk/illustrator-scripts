#target illustrator

// DeleteOffArtboard.jsx
// Permanently deletes every top-level object that does not touch ANY artboard,
// then removes any layers that are left empty.
// - Objects that overlap an artboard even slightly (strokes included) are kept whole.
// - Groups are judged as a whole (a group touching an artboard stays intact).
// - Locked and hidden layers/objects are included (unlocked where needed).
// - Guides are left alone.
// - Runs immediately with no confirmation prompt (Ctrl+Z undoes it).
// - Illustrator always needs at least one layer, so the last layer is never removed.

(function () {
    if (app.documents.length === 0) {
        alert("No document is open.");
        return;
    }

    var doc = app.activeDocument;

    // Collect all artboard rectangles: [left, top, right, bottom]
    var abRects = [];
    for (var a = 0; a < doc.artboards.length; a++) {
        abRects.push(doc.artboards[a].artboardRect);
    }

    // True if bounds b ([left, top, right, bottom]) overlap or touch any artboard
    function touchesArtboard(b) {
        for (var i = 0; i < abRects.length; i++) {
            var r = abRects[i];
            if (b[0] <= r[2] && b[2] >= r[0] && b[3] <= r[1] && b[1] >= r[3]) {
                return true;
            }
        }
        return false;
    }

    // Removes layers (and sublayers) that contain nothing. Returns how many were removed.
    function removeEmptyLayers(layers) {
        var removed = 0;
        for (var i = layers.length - 1; i >= 0; i--) {
            var l = layers[i];
            removed += removeEmptyLayers(l.layers);
            if (l.layers.length === 0 && l.pageItems.length === 0) {
                // Illustrator needs at least one top-level layer
                if (l.parent.typename === "Document" && doc.layers.length <= 1) continue;
                try {
                    l.locked = false;
                    l.remove();
                    removed++;
                } catch (e) {}
            }
        }
        return removed;
    }

    // ---- Pass 1: look only, change nothing ----
    var toDelete = [];
    var kept = 0;
    var unreadable = 0;
    var items = doc.pageItems;

    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        try {
            // Only top-level objects; children of groups travel with their group
            if (it.parent.typename !== "Layer") continue;
            // Leave guides alone
            if (it.guides) continue;

            if (touchesArtboard(it.visibleBounds)) {
                kept++;
            } else {
                toDelete.push(it);
            }
        } catch (e) {
            unreadable++;
        }
    }

    if (toDelete.length === 0) {
        // Nothing off-artboard, but still tidy up any empty layers
        if (removeEmptyLayers(doc.layers) === 0) {
            alert("Nothing to delete. Everything already touches an artboard.");
        }
        return;
    }

    // ---- Pass 2: delete ----
    function unlockChain(obj) {
        try { obj.locked = false; } catch (e) {}
        var p = obj.parent;
        while (p && p.typename === "Layer") {
            try { p.locked = false; } catch (e2) {}
            p = p.parent;
        }
    }

    function showChain(obj) {
        try { obj.hidden = false; } catch (e) {}
        var p = obj.parent;
        while (p && p.typename === "Layer") {
            try { p.visible = true; } catch (e2) {}
            p = p.parent;
        }
    }

    var deleted = 0;
    var failed = 0;

    for (var d = toDelete.length - 1; d >= 0; d--) {
        var obj = toDelete[d];
        try {
            unlockChain(obj);
            try {
                obj.remove();
            } catch (e3) {
                // Probably hidden: show it and try again
                showChain(obj);
                obj.remove();
            }
            deleted++;
        } catch (e4) {
            failed++;
        }
    }

    // ---- Pass 3: remove empty layers ----
    var layersRemoved = removeEmptyLayers(doc.layers);

    app.redraw();

    // Only speak up if something went wrong
    if (failed > 0) {
        alert("Couldn't delete " + failed + " object(s).");
    }

    /* Summary of what happened (switched off on purpose; remove the comment markers to bring it back)
    var msg = "Deleted: " + deleted + "\nKept: " + kept + "\nEmpty layers removed: " + layersRemoved;
    if (failed > 0) msg += "\nCouldn't delete: " + failed;
    if (unreadable > 0) msg += "\nCouldn't read (skipped): " + unreadable;
    alert(msg);
    */
})();
