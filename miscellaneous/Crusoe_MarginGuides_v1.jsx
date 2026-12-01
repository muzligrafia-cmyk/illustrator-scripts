#target illustrator

// Illustrator Margin Script
// Created by Jon Brommet / Crusoe Design Co.
// www.crusoedesignco.com

// ─────────────────────────────────────────────────────────
//  Margin Guides
//  Creates margin guides on the active or all artboards.
//  Guides are real Illustrator guides — hideable via
//  View > Guides, non-printing, non-selectable.
// ─────────────────────────────────────────────────────────

// ── Unit conversion ───────────────────────────────────────

// Large Canvas documents (artboards over 5.77 m) store every size at 1/10.
// SF is 10 there and 1 in normal documents; real sizes are divided by it.
var SF = 1;
try { if (app.documents.length > 0 && app.activeDocument.scaleFactor > 0) SF = app.activeDocument.scaleFactor; } catch (eSF) {}

function toPt(val, unit) {
    var factors = { 'px': 1, 'pt': 1, 'mm': 72/25.4, 'cm': 72/2.54, 'in': 72 };
    return val * (factors[unit] || 1) / SF;
}

function fromPt(pt, unit) {
    var factors = { 'px': 1, 'pt': 1, 'mm': 25.4/72, 'cm': 2.54/72, 'in': 1/72 };
    return pt * SF * (factors[unit] || 1);
}

// ── Dialog ────────────────────────────────────────────────

function showDialog() {
    var dlg = new Window('dialog', 'Margin Guides');
    dlg.orientation  = 'column';
    dlg.alignChildren = ['fill', 'top'];
    dlg.spacing  = 12;
    dlg.margins  = 16;

    // ── Unit config ──
    var unitKeys   = ['px',     'pt',     'mm',          'cm',          'in'    ];
    var unitLabels = ['Pixels', 'Points', 'Millimeters', 'Centimeters', 'Inches'];
    var docUnit = 'px';
    try {
        var ru = app.activeDocument.rulerUnits;
        if      (ru === RulerUnits.Inches)      docUnit = 'in';
        else if (ru === RulerUnits.Points)      docUnit = 'pt';
        else if (ru === RulerUnits.Millimeters) docUnit = 'mm';
        else if (ru === RulerUnits.Centimeters) docUnit = 'cm';
        else if (ru === RulerUnits.Pixels)      docUnit = 'px';
    } catch(e) {}

    // Every unit steps by the equivalent of 0.125" so the increment is consistent
    // regardless of which unit the document uses.
    //   0.125 in = 9 pt = 9 px = 3.175 mm = 0.3175 cm
    var unitConfigs = {
        'px': { def: 9,      step: 9,      dec: 0 },
        'pt': { def: 9,      step: 9,      dec: 0 },
        'mm': { def: 3.175,  step: 3.175,  dec: 3 },
        'cm': { def: 0.3175, step: 0.3175, dec: 4 },
        'in': { def: 0.125,  step: 0.125,  dec: 3 }
    };
    var cfg = unitConfigs[docUnit];

    // Mutated in place so every closure always sees the current step/dec/unit
    var stepState = { step: cfg.step, dec: cfg.dec, unit: docUnit };

    // Declared here so makeField closures (sync) can reference it via hoisting
    var linked = true;

    // ── Row 1: Apply to ──
    var abGroup = dlg.add('group');
    abGroup.spacing = 8;
    abGroup.alignChildren = 'center';
    abGroup.add('statictext', undefined, 'Apply to:');
    var rbAll    = abGroup.add('radiobutton', undefined, 'All Artboards');
    var rbActive = abGroup.add('radiobutton', undefined, 'Active Artboard');
    rbAll.value = true;

    // ── Row 2: Units dropdown ──
    var unitGroup = dlg.add('group');
    unitGroup.spacing = 8;
    unitGroup.alignChildren = 'center';
    unitGroup.add('statictext', undefined, 'Units:');
    var unitList = unitGroup.add('dropdownlist', [0, 0, 140, 22], unitLabels);
    for (var ui = 0; ui < unitKeys.length; ui++) {
        if (unitKeys[ui] === docUnit) { unitList.selection = ui; break; }
    }

    // ── Row 3: Margin fields ──
    // FW = field width   FH = field height   LH = label height
    // SW = stepper width  halfH = top-half height for up arrow
    var FW = 72, FH = 22, LH = 16;
    var SW = 20, halfH = Math.floor(FH / 2);   // halfH = 11,  FH-halfH = 11

    var marginsRow = dlg.add('group');
    marginsRow.orientation  = 'row';
    marginsRow.spacing = 6;
    marginsRow.alignChildren = ['left', 'top'];

    // ─────────────────────────────────────────────────────
    //  makeField  —  builds one labelled field with steppers
    //
    //  Layout (per field):
    //    col (column group)
    //      lbl  (statictext, SW+2+FW wide)
    //      inputRow (row group)
    //        stepCol (column group, SW × FH)
    //          upG   (group SW × halfH)  ← ▲ statictext + mousedown
    //          dnG   (group SW × 11)     ← ▼ statictext + mousedown
    //        fld  (edittext, FW × FH)
    //
    //  fld.getNum()  →  parseFloat stops at the space in "0.125 in"
    //  fld.setNum(n) →  writes "0.125 in" style text
    // ─────────────────────────────────────────────────────
    function makeField(parent, labelText) {
        var col = parent.add('group');
        col.orientation  = 'column';
        col.spacing = 2;
        col.alignChildren = ['center', 'top'];

        // Label — wide enough to span stepper + field
        var lbl = col.add('statictext', [0, 0, SW + 2 + FW, LH], labelText);
        lbl.justify = 'center';

        var inputRow = col.add('group');
        inputRow.spacing = 2;
        inputRow.alignChildren = ['left', 'center'];

        // ── Stepper column ──
        var stepCol = inputRow.add('group');
        stepCol.orientation = 'column';
        stepCol.spacing  = 0;
        stepCol.margins  = 0;
        stepCol.preferredSize = [SW, FH];
        stepCol.minimumSize  = [SW, FH];
        stepCol.maximumSize  = [SW, FH];

        // ── Up arrow (top half of stepper) ──
        // Using statictext inside a sized group: confirmed visible in Illustrator's
        // ScriptUI. ▲ (U+25B2) and ▼ (U+25BC) are in the standard Geometric Shapes
        // block and render consistently as matched solid triangles.
        var upG = stepCol.add('group');
        upG.orientation  = 'column';
        upG.alignChildren = ['center', 'center'];
        upG.preferredSize = [SW, halfH];
        upG.minimumSize  = [SW, halfH];
        upG.maximumSize  = [SW, halfH];
        var upTxt = upG.add('statictext', [0, 0, SW, halfH], '∧');
        upTxt.justify = 'center';
        upTxt.graphics.foregroundColor = upTxt.graphics.newPen(
            upTxt.graphics.PenType.SOLID_COLOR, [1, 1, 1, 1], 1);

        // ── Down arrow (bottom half of stepper) ──
        var dnG = stepCol.add('group');
        dnG.orientation  = 'column';
        dnG.alignChildren = ['center', 'center'];
        dnG.preferredSize = [SW, FH - halfH];
        dnG.minimumSize  = [SW, FH - halfH];
        dnG.maximumSize  = [SW, FH - halfH];
        var dnTxt = dnG.add('statictext', [0, 0, SW, FH - halfH], '∨');
        dnTxt.justify = 'center';
        dnTxt.graphics.foregroundColor = dnTxt.graphics.newPen(
            dnTxt.graphics.PenType.SOLID_COLOR, [1, 1, 1, 1], 1);

        // ── Text field ──
        var fld = inputRow.add('edittext', [0, 0, FW, FH], '');
        fld.justify = 'right';

        // Value helpers — setNum writes "value unit" (e.g. "0.125 in");
        // getNum uses parseFloat which stops at the space, ignoring the suffix.
        fld.getNum = function() { return parseFloat(fld.text) || 0; };
        fld.setNum = function(n) {
            fld.text = n.toFixed(stepState.dec) + ' ' + stepState.unit;
        };
        fld.setNum(cfg.def);

        // Reformat with suffix when user tabs/clicks away after typing
        fld.onChange = function() { fld.setNum(fld.getNum()); };

        // ── Keyboard: ↑ / ↓ arrow keys while field is focused ──
        // Check keyCode (38/40), key name, and keyIdentifier — different
        // Illustrator versions surface arrow keys through different properties.
        fld.addEventListener('keydown', function(evt) {
            var kc  = evt.keyCode        || 0;
            var key = evt.key            || '';
            var kid = evt.keyIdentifier  || '';
            var isUp   = (kc === 38) || (key === 'Up')   || (key === 'ArrowUp')   || (kid === 'Up');
            var isDown = (kc === 40) || (key === 'Down') || (key === 'ArrowDown') || (kid === 'Down');
            if (isUp) {
                fld.setNum(fld.getNum() + stepState.step);
                if (fld.onChanging) fld.onChanging();
                try { evt.preventDefault(); } catch(e) {}
            } else if (isDown) {
                fld.setNum(Math.max(0, fld.getNum() - stepState.step));
                if (fld.onChanging) fld.onChanging();
                try { evt.preventDefault(); } catch(e) {}
            }
        });

        // ── Mouse clicks on stepper halves ──
        // Timestamp guard prevents the event firing twice when it bubbles from
        // the statictext child up to the group, which would double the increment.
        var lastUpClick = 0, lastDnClick = 0;
        upG.addEventListener('mousedown', function() {
            var now = (Date.now ? Date.now() : +new Date());
            if (now - lastUpClick < 200) return;
            lastUpClick = now;
            fld.setNum(fld.getNum() + stepState.step);
            if (fld.onChanging) fld.onChanging();
        });
        dnG.addEventListener('mousedown', function() {
            var now = (Date.now ? Date.now() : +new Date());
            if (now - lastDnClick < 200) return;
            lastDnClick = now;
            fld.setNum(Math.max(0, fld.getNum() - stepState.step));
            if (fld.onChanging) fld.onChanging();
        });

        return fld;
    }

    var fTop   = makeField(marginsRow, 'Top');
    var fBot   = makeField(marginsRow, 'Bottom');
    var fLeft  = makeField(marginsRow, 'Left');
    var fRight = makeField(marginsRow, 'Right');

    // ── Chain link button ──
    // Uses a panel for the container — the OS always renders a panel border,
    // making it reliably visible in dark mode regardless of ScriptUI version.
    // A statictext child shows the link state in color: bright blue = linked,
    // mid-gray = unlinked. Changing .text triggers a repaint that picks up the
    // new foregroundColor, so both color and label update on each toggle.
    var linkCol = marginsRow.add('group');
    linkCol.orientation  = 'column';
    linkCol.spacing = 2;
    linkCol.alignChildren = ['center', 'top'];
    linkCol.add('statictext', [0, 0, 32, LH], '');  // spacer aligns with field labels

    var linkPanel = linkCol.add('panel', [0, 0, 32, FH], '');
    linkPanel.margins     = [0, 3, 0, 3];
    linkPanel.orientation = 'column';
    linkPanel.alignChildren = ['center', 'center'];

    var linkLabel = linkPanel.add('statictext', undefined, '[=]');
    linkLabel.minimumSize = [28, 14];
    linkLabel.alignment   = 'center';
    linkLabel.justify     = 'center';

    function updateLinkVisual() {
        // Set color BEFORE setting text — the text-change repaint picks up new color.
        var c = linked ? [1, 1, 1, 1] : [0.45, 0.45, 0.45, 1];
        linkLabel.graphics.foregroundColor = linkLabel.graphics.newPen(
            linkLabel.graphics.PenType.SOLID_COLOR, c, 1);
        linkLabel.text = linked ? '∞' : '—';
    }
    updateLinkVisual();

    // Both panel and label get the handler. A timestamp guard prevents a single
    // click from toggling twice if the event fires on both elements.
    var lastLinkToggle = 0;
    function onLinkClick() {
        var now = (Date.now ? Date.now() : +new Date());
        if (now - lastLinkToggle < 200) return;
        lastLinkToggle = now;
        linked = !linked;
        updateLinkVisual();
    }
    linkPanel.addEventListener('mousedown', onLinkClick);
    linkLabel.addEventListener('mousedown', onLinkClick);

    // ── Unit change: convert all field values to the newly selected unit ──
    unitList.onChange = function() {
        if (!unitList.selection) return;
        var newKey = unitKeys[unitList.selection.index];
        var oldKey = stepState.unit;
        if (newKey === oldKey) return;

        var newCfg = unitConfigs[newKey] || unitConfigs['px'];
        var allFlds = [fTop, fBot, fLeft, fRight];

        // Snapshot current values in points before updating stepState.unit
        var ptVals = [];
        for (var fi = 0; fi < allFlds.length; fi++) {
            ptVals.push(toPt(allFlds[fi].getNum(), oldKey));
        }

        stepState.step = newCfg.step;
        stepState.dec  = newCfg.dec;
        stepState.unit = newKey;

        for (var fi = 0; fi < allFlds.length; fi++) {
            allFlds[fi].setNum(fromPt(ptVals[fi], newKey));
        }
    };

    // ── Sync: mirror all four fields when linked ──
    function sync(source) {
        if (!linked) return;
        var v = source.getNum();
        if (source !== fTop)   fTop.setNum(v);
        if (source !== fBot)   fBot.setNum(v);
        if (source !== fLeft)  fLeft.setNum(v);
        if (source !== fRight) fRight.setNum(v);
    }
    fTop.onChanging   = function() { sync(fTop);   };
    fBot.onChanging   = function() { sync(fBot);   };
    fLeft.onChanging  = function() { sync(fLeft);  };
    fRight.onChanging = function() { sync(fRight); };

    // ── Cancel / OK ──
    var btnGroup = dlg.add('group');
    btnGroup.alignment = ['right', 'center'];
    btnGroup.add('button', undefined, 'Cancel', { name: 'cancel' });
    btnGroup.add('button', undefined, 'OK',     { name: 'ok'     });

    // ── Branding ──
    var brandRow = dlg.add('group');
    brandRow.alignment = ['center', 'center'];
    brandRow.spacing = 0;

    var brand = brandRow.add('statictext', undefined, 'Script by @CrusoeDesignCo');
    var built = brandRow.add('statictext', undefined, ' | Built With Claude Code');
    built.minimumSize = [165, 14];
    built.graphics.foregroundColor = built.graphics.newPen(
        built.graphics.PenType.SOLID_COLOR, [0.5, 0.5, 0.5, 1], 1);

    if (dlg.show() !== 1) return null;

    var selIdx  = unitList.selection ? unitList.selection.index : 0;
    var unitKey = unitKeys[selIdx] || 'px';
    return {
        allBoards: rbAll.value,
        unit:      unitKey,
        top:    toPt(fTop.getNum(),   unitKey),
        right:  toPt(fRight.getNum(), unitKey),
        bottom: toPt(fBot.getNum(),   unitKey),
        left:   toPt(fLeft.getNum(),  unitKey)
    };
}

// ── Guide creation ────────────────────────────────────────

// Convert a path to a real Illustrator guide.
// path.guides = true is the correct API in Illustrator 30.x (2026).
function tryMakeGuides(path) {
    try { path.guides = true; return true; } catch(e) {}
    var cmds = ['Make Guides', 'AI Make Guides', 'guidesMake', 'guidesMakeFromSelection'];
    for (var i = 0; i < cmds.length; i++) {
        try { app.executeMenuCommand(cmds[i]); return true; } catch(e) {}
    }
    return false;
}

// Fallback: styled rectangle on a locked non-printing layer.
// Looks and behaves like a guide — toggle via the eye icon in the Layers panel.
function makeVisualGuide(doc, gT, gL, w, h) {
    var layerName = 'Margin Guides';
    var mLayer = null;
    for (var i = 0; i < doc.layers.length; i++) {
        if (doc.layers[i].name === layerName) { mLayer = doc.layers[i]; break; }
    }
    if (!mLayer) {
        mLayer = doc.layers.add();
        mLayer.name      = layerName;
        mLayer.printable = false;
    }
    mLayer.locked = false;

    var path = mLayer.pathItems.rectangle(gT, gL, w, h);
    path.filled      = false;
    path.stroked     = true;
    path.strokeWidth = 1 / SF;
    path.strokeDashes = [];

    var c = new RGBColor();
    c.red = 106; c.green = 176; c.blue = 222;
    path.strokeColor = c;

    doc.selection = null;
    mLayer.locked = true;
    return true;
}

function addMarginGuide(doc, artboard, m, usedVisualFallback) {
    // artboardRect = [left, top, right, bottom]
    // Illustrator document coords: Y increases upward, so top > bottom.
    var r = artboard.artboardRect;
    var L = r[0], T = r[1], R = r[2], B = r[3];

    var gL = L + m.left;
    var gT = T - m.top;
    var gR = R - m.right;
    var gB = B + m.bottom;

    var w = gR - gL;
    var h = gT - gB;

    if (w <= 0 || h <= 0) {
        alert('Margins are larger than artboard "' + artboard.name + '" — skipped.');
        return false;
    }

    var path = doc.pathItems.rectangle(gT, gL, w, h);
    path.filled  = false;
    path.stroked = false;

    doc.selection = [path];
    app.redraw();

    var converted = tryMakeGuides(path);

    doc.selection = null;

    if (converted) return true;

    // Real guide conversion failed — remove the unconverted path and use
    // the visual layer fallback instead.
    try { path.remove(); } catch(e) {}
    makeVisualGuide(doc, gT, gL, w, h);
    usedVisualFallback[0] = true;
    return true;
}

// ── Main ──────────────────────────────────────────────────

function main() {
    if (!app.documents.length) { alert('No document open.'); return; }

    var opts = showDialog();
    if (!opts) return;

    var doc = app.activeDocument;

    // Unlock guides so new ones can be added even if guides are locked
    try { app.executeMenuCommand('unlockGuides'); } catch(e) {}

    var count = 0;
    var usedVisualFallback = [false];

    if (opts.allBoards) {
        for (var i = 0; i < doc.artboards.length; i++) {
            if (addMarginGuide(doc, doc.artboards[i], opts, usedVisualFallback)) count++;
        }
    } else {
        var idx = doc.artboards.getActiveArtboardIndex();
        if (addMarginGuide(doc, doc.artboards[idx], opts, usedVisualFallback)) count++;
    }
}

main();
