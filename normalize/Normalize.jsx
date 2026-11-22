// Adobe Illustrator Script: Normalize Compound Paths
// Rebuilds compound paths via release → re-compound.
// Converts Shape Builder compounds into standard ones so they behave
// predictably for downstream operations. Touches NOTHING else:
//   - Simple paths: untouched
//   - Groups: recursed into, group structure preserved
//   - Compound paths: normalized in place, fills and strokes unchanged

function normalizeCompoundPaths() {
    if (app.documents.length === 0) return;
    var doc = app.activeDocument;
    if (doc.selection.length === 0) {
        alert("Select the artwork to process.");
        return;
    }

    var items = [];
    for (var s = 0; s < doc.selection.length; s++) items.push(doc.selection[s]);

    var normalizedCount = 0;

    for (var i = items.length - 1; i >= 0; i--) {
        try { processItem(items[i]); } catch (e) {}
    }
    doc.selection = null;

    if (normalizedCount === 0) {
        alert("No compound paths found in selection.");
    } else {
        alert("Normalized " + normalizedCount + " compound path" +
              (normalizedCount === 1 ? "" : "s") + ".");
    }

    function processItem(item) {
        if (item.typename === "GroupItem") {
            for (var g = item.pageItems.length - 1; g >= 0; g--) {
                try { processItem(item.pageItems[g]); } catch (e) {}
            }
            return;
        }
        if (item.typename === "CompoundPathItem") {
            if (normalizeCompound(item)) normalizedCount++;
            return;
        }
        // PathItems and everything else are intentionally untouched
    }

    function normalizeCompound(item) {
        doc.selection = null;
        item.selected = true;

        try { app.executeMenuCommand("noCompoundPath"); }
        catch (e) { doc.selection = null; return false; }

        try { app.executeMenuCommand("compoundPath"); }
        catch (e) {
            // Re-compound failed — selection holds released paths
            doc.selection = null;
            return false;
        }

        doc.selection = null;
        return true;
    }
}

normalizeCompoundPaths();
