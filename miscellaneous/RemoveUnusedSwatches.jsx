/**
 * RemoveUnusedSwatches.jsx
 * Adobe Illustrator ExtendScript
 *
 * Removes all swatches from the Swatches panel that are NOT actively
 * used as a fill or stroke color on any object in the active document.
 *
 * Safe-keeps:
 *   - [None] and [Registration] (built-in, cannot be deleted anyway)
 *   - Any swatch whose color exactly matches a fill or stroke in use
 *
 * Supports: Process (CMYK/RGB/Grayscale), Spot, and Pattern colors.
 * Gradient swatches are retained if the gradient itself is used as a fill/stroke.
 *
 * Usage: File > Scripts > Other Script…  and select this file.
 */

(function () {

    // ── Guard ────────────────────────────────────────────────────────────────
    if (!app.documents.length) {
        alert("No document is open. Please open a document first.");
        return;
    }

    var doc = app.activeDocument;

    // ── Step 1: collect every color/pattern/gradient used on page objects ────

    var usedColors     = [];   // SpotColor / CMYKColor / RGBColor / GrayColor / LabColor
    var usedPatterns   = [];   // PatternColor  (holds a reference to a Pattern object)
    var usedGradients  = [];   // GradientColor (holds a reference to a Gradient object)

    /**
     * Push a color value into the appropriate "used" bucket if not already there.
     * Recursively unpacks GradientColor stops.
     */
    function registerColor(color) {
        if (!color) return;

        var type = color.typename;

        if (type === "PatternColor") {
            if (!containsRef(usedPatterns, color.pattern)) {
                usedPatterns.push(color.pattern);
            }

        } else if (type === "GradientColor") {
            if (!containsRef(usedGradients, color.gradient)) {
                usedGradients.push(color.gradient);
            }
            // Also register each stop's color so spot swatches inside
            // gradients are preserved.
            var stops = color.gradient.gradientStops;
            for (var s = 0; s < stops.length; s++) {
                registerColor(stops[s].color);
            }

        } else if (type === "SpotColor") {
            if (!containsRef(usedColors, color.spot)) {
                usedColors.push(color.spot);   // store the Spot object
            }

        } else {
            // CMYKColor / RGBColor / GrayColor / LabColor — compare by value
            if (!containsColorValue(usedColors, color)) {
                usedColors.push(color);
            }
        }
    }

    /** Walk every page item (recursively through groups & compounds). */
    function walkItems(items) {
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var type = item.typename;

            if (type === "GroupItem") {
                walkItems(item.pageItems);

            } else if (type === "CompoundPathItem") {
                walkItems(item.pathItems);

            } else {
                // Try fill
                try { registerColor(item.fillColor);   } catch (e) {}
                // Try stroke
                try { registerColor(item.strokeColor); } catch (e) {}

                // Text frames: walk character attributes
                if (type === "TextFrame") {
                    try {
                        var chars = item.textRange.characterAttributes;
                        registerColor(chars.fillColor);
                        registerColor(chars.strokeColor);
                    } catch (e) {}
                    // Per-character overrides
                    try {
                        for (var c = 0; c < item.textRange.characters.length; c++) {
                            var ca = item.textRange.characters[c].characterAttributes;
                            registerColor(ca.fillColor);
                            registerColor(ca.strokeColor);
                        }
                    } catch (e) {}
                }
            }
        }
    }

    walkItems(doc.pageItems);

    // ── Step 2: decide which swatches to delete ──────────────────────────────

    var swatchesToDelete = [];
    var swatches = doc.swatches;

    for (var i = 0; i < swatches.length; i++) {
        var swatch = swatches[i];
        var name   = swatch.name;

        // Always keep the two built-in swatches (Illustrator blocks their deletion)
        if (name === "[None]" || name === "[Registration]") continue;

        var color = swatch.color;
        var type  = color.typename;
        var keep  = false;

        if (type === "PatternColor") {
            keep = containsRef(usedPatterns, color.pattern);

        } else if (type === "GradientColor") {
            keep = containsRef(usedGradients, color.gradient);

        } else if (type === "SpotColor") {
            keep = containsRef(usedColors, color.spot);

        } else {
            // Process color — compare by value
            keep = containsColorValue(usedColors, color);
        }

        if (!keep) {
            swatchesToDelete.push(swatch);
        }
    }

    // ── Step 3: delete unused swatches ───────────────────────────────────────

    if (!swatchesToDelete.length) {
        alert("No unused swatches found. Nothing was removed.");
        return;
    }

    // Confirm with user
    var msg = "Found " + swatchesToDelete.length + " unused swatch(es):\n\n";
    var preview = [];
    for (var d = 0; d < Math.min(swatchesToDelete.length, 20); d++) {
        preview.push("  • " + swatchesToDelete[d].name);
    }
    msg += preview.join("\n");
    if (swatchesToDelete.length > 20) {
        msg += "\n  … and " + (swatchesToDelete.length - 20) + " more.";
    }
    msg += "\n\nProceed?";

    if (!confirm(msg)) return;

    var deleted = 0;
    var failed  = [];

    for (var j = 0; j < swatchesToDelete.length; j++) {
        try {
            swatchesToDelete[j].remove();
            deleted++;
        } catch (e) {
            failed.push(swatchesToDelete[j].name);
        }
    }

    // ── Step 4: report ───────────────────────────────────────────────────────

    var report = "Done!  Removed " + deleted + " unused swatch(es).";
    if (failed.length) {
        report += "\n\nCould not remove " + failed.length + " swatch(es) "
                + "(they may be referenced by a style or locked):\n"
                + failed.join("\n");
    }
    alert(report);

    // ── Helpers ──────────────────────────────────────────────────────────────

    /**
     * Check if an array already contains the exact same object reference.
     * Used for Spot, Pattern, and Gradient objects.
     */
    function containsRef(arr, obj) {
        for (var k = 0; k < arr.length; k++) {
            if (arr[k] === obj) return true;
        }
        return false;
    }

    /**
     * Check if a process color (CMYK / RGB / Grayscale) is already in the
     * usedColors array by comparing channel values.
     */
    function containsColorValue(arr, color) {
        var type = color.typename;
        for (var k = 0; k < arr.length; k++) {
            var c = arr[k];
            if (c.typename !== type) continue;

            if (type === "CMYKColor") {
                if (round4(c.cyan)    === round4(color.cyan)    &&
                    round4(c.magenta) === round4(color.magenta) &&
                    round4(c.yellow)  === round4(color.yellow)  &&
                    round4(c.black)   === round4(color.black))   return true;

            } else if (type === "RGBColor") {
                if (Math.round(c.red)   === Math.round(color.red)   &&
                    Math.round(c.green) === Math.round(color.green) &&
                    Math.round(c.blue)  === Math.round(color.blue))  return true;

            } else if (type === "GrayColor") {
                if (round4(c.gray) === round4(color.gray)) return true;

            } else if (type === "LabColor") {
                if (round4(c.l) === round4(color.l) &&
                    round4(c.a) === round4(color.a) &&
                    round4(c.b) === round4(color.b)) return true;
            }
        }
        return false;
    }

    function round4(n) { return Math.round(n * 10000) / 10000; }

})();
