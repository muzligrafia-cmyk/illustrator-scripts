/*
    CreateIndividualArtboards.jsx
    ------------------------------------------------------------
    Gives every selected artwork its own artboard (a group counts as one).
    Artboards are laid out in a tidy grid, numbered in visual order
    (rows left -> right, top -> bottom), and the artwork moves with them.

    Hotkeys (via CreateIndividualArtboards.ahk):
        Shift + 0         quick run with the last-used settings
        Shift + Alt + 0   options panel, then run

    Run from File > Scripts it opens the options panel.

    Settings are saved next to this file in
    CreateIndividualArtboards_settings.txt (all lengths stored in points).

    If you're typing live text, Shift + 0 does nothing here and the .ahk
    types a § character instead, so the hotkey never gets in your way.
*/

(function () {

    // ---------------------------------------------------------------
    //  How we were launched
    // ---------------------------------------------------------------
    var MODE = (typeof CIA_MODE !== "undefined") ? CIA_MODE : "options";
    var SCRIPT_DIR;
    try {
        SCRIPT_DIR = (typeof CIA_DIR !== "undefined") ? new Folder(CIA_DIR) : File($.fileName).parent;
    } catch (e) {
        SCRIPT_DIR = Folder.userData;
    }
    // Settings live next to the script. If that folder can't be written to
    // (e.g. inside Program Files), they go to AppData\Roaming\CreateIndividualArtboards instead.
    var SETTINGS_NAME = "CreateIndividualArtboards_settings.txt";
    var SETTINGS_LOCAL = new File(SCRIPT_DIR.fsName + "/" + SETTINGS_NAME);
    var BACKUP_DIR = new Folder(Folder.userData.fsName + "/CreateIndividualArtboards");
    var SETTINGS_BACKUP = new File(BACKUP_DIR.fsName + "/" + SETTINGS_NAME);

    // The newest existing settings file, or null
    function findSettingsFile() {
        var a = SETTINGS_LOCAL.exists ? SETTINGS_LOCAL : null;
        var b = SETTINGS_BACKUP.exists ? SETTINGS_BACKUP : null;
        if (a && b) {
            try { return (b.modified > a.modified) ? b : a; } catch (e) { return a; }
        }
        return a || b;
    }

    function setResult(v) {
        try { CIA_RESULT = v; } catch (e) {}
    }

    // ---------------------------------------------------------------
    //  Units
    // ---------------------------------------------------------------
    var UNITS = [
        { key: "mm",   label: "Millimetres (mm)", abbr: "mm", f: 72 / 25.4 },
        { key: "cm",   label: "Centimetres (cm)", abbr: "cm", f: 72 / 2.54 },
        { key: "m",    label: "Metres (m)",       abbr: "m",  f: 7200 / 2.54 },
        { key: "in",   label: "Inches (in)",      abbr: "in", f: 72 },
        { key: "pt",   label: "Points (pt)",      abbr: "pt", f: 1 },
        { key: "px",   label: "Pixels (px)",      abbr: "px", f: 1 },
        { key: "pica", label: "Picas (p)",        abbr: "p",  f: 12 }
    ];
    function unitIndex(key) {
        for (var i = 0; i < UNITS.length; i++) if (UNITS[i].key === key) return i;
        return 0;
    }

    var MM = 72 / 25.4;

    // ---------------------------------------------------------------
    //  Settings (all lengths in points)
    // ---------------------------------------------------------------
    var DEFAULTS = {
        sizeMode: "fit",          // largest | fixed | fit
        unit: "mm",
        fixedW: 210 * MM,
        fixedH: 297 * MM,
        fitMode: "contain",       // none | contain | stretch | fillW | fillH
        scaleStrokes: false,
        align: 4,                 // 0..8, top-left -> bottom-right
        padT: 0, padR: 0, padB: 0, padL: 0,
        padLinked: true,
        visibleBounds: true,
        cols: 0,                  // 0 = automatic
        gap: 10 * MM,
        existing: "keep"          // keep | replace
    };
    var ENUMS = {
        sizeMode: ["largest", "fixed", "fit"],
        fitMode: ["none", "contain", "stretch", "fillW", "fillH"],
        existing: ["keep", "replace"]
    };

    function clone(o) {
        var c = {};
        for (var k in o) if (o.hasOwnProperty(k)) c[k] = o[k];
        return c;
    }
    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
    function inArray(a, v) {
        for (var i = 0; i < a.length; i++) if (a[i] === v) return true;
        return false;
    }

    function loadSettings() {
        var s = clone(DEFAULTS);
        var legacyNoPadding = false;   // old settings files had a padding on/off switch
        var SETTINGS_FILE = findSettingsFile();
        if (!SETTINGS_FILE) return { s: s, found: false };
        try {
            SETTINGS_FILE.encoding = "UTF-8";
            if (!SETTINGS_FILE.open("r")) return { s: s, found: false };
            while (!SETTINGS_FILE.eof) {
                var line = SETTINGS_FILE.readln();
                var i = line.indexOf("=");
                if (i < 1) continue;
                var k = trim(line.substring(0, i));
                var v = trim(line.substring(i + 1));
                if (k === "usePadding" && v === "false") legacyNoPadding = true;
                if (!DEFAULTS.hasOwnProperty(k)) continue;
                var d = DEFAULTS[k];
                if (typeof d === "number") {
                    var n = parseFloat(v);
                    if (!isNaN(n)) s[k] = n;
                } else if (typeof d === "boolean") {
                    s[k] = (v === "true");
                } else {
                    if (!ENUMS[k] || inArray(ENUMS[k], v)) s[k] = v;
                }
            }
            SETTINGS_FILE.close();
        } catch (e) {
            try { SETTINGS_FILE.close(); } catch (e2) {}
        }
        if (legacyNoPadding) { s.padT = 0; s.padR = 0; s.padB = 0; s.padL = 0; }
        if (unitIndex(s.unit) === 0 && s.unit !== "mm") s.unit = "mm";
        if (s.align < 0 || s.align > 8) s.align = 4;
        s.align = Math.round(s.align);
        s.cols = Math.max(0, Math.round(s.cols));
        return { s: s, found: true };
    }

    function writeSettingsTo(f, s) {
        try {
            f.encoding = "UTF-8";
            if (!f.open("w")) return false;
            var ok = f.writeln("# CreateIndividualArtboards settings - lengths are in points");
            for (var k in DEFAULTS) {
                if (DEFAULTS.hasOwnProperty(k)) ok = f.writeln(k + "=" + s[k]) && ok;
            }
            f.close();
            return ok && f.exists;
        } catch (e) {
            try { f.close(); } catch (e2) {}
            return false;
        }
    }

    function saveSettings(s) {
        if (writeSettingsTo(SETTINGS_LOCAL, s)) return true;
        try { if (!BACKUP_DIR.exists) BACKUP_DIR.create(); } catch (e) {}
        if (writeSettingsTo(SETTINGS_BACKUP, s)) return true;
        alert("Couldn't save your settings, so Shift + 0 will keep opening this panel.\n\n" +
              "Tried:\n" + SETTINGS_LOCAL.fsName + "\n" + SETTINGS_BACKUP.fsName);
        return false;
    }

    // Link / unlink icons (PNG data, made from linked.svg + unlinked.svg)
    var ICONS = {
    "linked_dark": "\x89PNG\x0d\x0a\x1a\x0a\x00\x00\x00\x0dIHDR\x00\x00\x00\x1e\x00\x00\x00\x1e\x08\x06\x00\x00\x00;0\xae\xa2\x00\x00\x00\x06bKGD\x00\xff\x00\xff\x00\xff\xa0\xbd\xa7\x93\x00\x00\x02\x85IDATH\x89\xedT=k\x14Q\x14=\xf7:\xd1\xdd\xf1+V*\xa8l \xd1\xec\xbe\x8d\xacE\x94\xe8?\x10\xb4J\x22\xa6PD\x08**\x9a\xc2\xdf`\x84TB@\x88 \x22\x8ah\xa3(Z\xc4B\x8b\x14\xc2\xc6\x10\xf3^\x02Z\x04\xbf\x1a\xb1q\xa3\xb8;\xce\xbb\x16\xbe]&\x9b\x99\x0d\x96\xc2\x9c\xea\xbew\xcf\xb9_3\xef\x02)R\xa4\xf8\xdfAI\x8eR\xa9\xd4\x1e\x86a\xac\x9f\x88j\xb3\xb3\xb3?\x00\xa0\xb3\xb3s]6\x9b\xf5\xe3x\xd6\xda@k\xbd\xb4Zb.\x14\x0aC\x00\xce\x00\xe8\x05\xb0v\x95\xa2\xbf\x11\xd1$\x80\xeb\x00\x86E\xe4D\x02\xef\xbb\x88L2\xf3\xa8\xd6\xfa\xf5\xb2\xc4\xb9\x5c.\xe3\xfb\xfe}\x00GWI\xb6\xb2r\xa2PDF\x88\xa8CD.\xb5\xa0Z\x00W\x8c1c\x8d\xc4J\xa9\x09\x119\xed\x08U\x11yID\x8bI\x11D\x84\x98\xb9(\x22}\xf5+f\xee\xb7\xd6\xf6\x01\xd8\x14\xa1z\x00\x14\x80\x03\x91\xbbAc\xcc\x03*\x16\x8b{\xad\xb53\xae\x88\x0f\x00\x0e\x1bcts\xb2\xee\xee\xee\x1c3_s]~\xd1Z_VJ\x1d\x17\x91;N\xfb\xce\x18\xb3\x07\x804k\x95R\xfd\x22r\xcf\x15\xf2\xd1\x18\xd3\xc1a\x18\xf6\xd7;'\xa2\xf3qI\x9do\x10\xc0\x00\x80\x01\x22z\x05@\xb4\xd6w\x01\xdcp\x94\xae|>\xbf/N\xab\xb5~\x08`\xdc\x1dw*\xa5\xfa\x98\x99\xbb\x5c\xe00\x93\xc9\xbcH\x1ao\x9d\xf7w\xd2\xf2$\xe2z\x1c\xb1\xbb\x90\x8c\xe7uCDv\xb3\xb5\xb6\xea\x0ek*\x95J\xec\xb3p\xa8\xd5\x9bokk\x8b\xf26D\xecj\x0b\xfd\xc6h,\x060S?y\x9ew2Ie\xad}\xd3P\xd5j\xe7\x9c\xc9\xee\xf9\xb9\xdae&^\x0d\x00h\xc4&\xa2iRJm\x13\x91\xf7\x00\xd6\x03\xf8%\x22#\xbe\xefO\x94\xcb\xe5 \xaa*\x95J\xedA\x10,\x8a\xc8f\x00\xbf\x01\x5c\x10\x91G\xcc|\xc4Q\x96\xdc7_\x86\x9e\x9e\x9e-a\x18^\x050\xec\xaa\x9b\x9a\x9f\x9f?D\x00\x90\xcf\xe7\xcf\x12\xd1x\x84_\x05\xf0\xb9)\xc64\x80g\x00nF\xee*\x00\xbe\xb6\xe8\xd2\x03\xb0\xc3M\x06\x00\x96\xac\xb5\x07\x17\x16\x16\xde66W\xa1P\xb8\x08`\x14@&)\x8a\x88\x8c\xba\xf7=\x06\xa0\xd5\xff\x10\x87O\xcc|lnnn\x0a\xcd\xbbZ)\xb5KDN\x11Q\xaf\xb5v+3\xaf\xd8\xd5\x22\xf2\xd4\xf3\xbc[A\x10\x0c\x11\xd1~\x00\xdb\x89\x88\x9by\x8e\x1b\xb8\xc9Mf\xb3\xd9\xdb\xe5r\xf9\xe7?\x16\x9b\x22E\x8a\x14+\xf1\x07\xdbF\xfcZ\xd4\x03*R\x00\x00\x00\x00IEND\xaeB`\x82",
    "linked_white": "\x89PNG\x0d\x0a\x1a\x0a\x00\x00\x00\x0dIHDR\x00\x00\x00\x1e\x00\x00\x00\x1e\x08\x06\x00\x00\x00;0\xae\xa2\x00\x00\x00\x06bKGD\x00\xff\x00\xff\x00\xff\xa0\xbd\xa7\x93\x00\x00\x02zIDATH\x89\xed\x94\xbdk\x14Q\x14\xc5\x7f\xf7m\xa2A\xe3\xcel\x021\x06\x15S\xa8\x85\x22XD\x89\xfe\x07\x82VI\xc4\x14\x8a\x08!\x8a\x8a\xa6\xf0o0B*! D\x10\x11E\xb4Q\x14-b\xa1E\x0a\x8b\x18\x10+-\x82_\x8d\xb8\xf3\xe1\x1a6\xbb\x99w-|\x1b&\x9b\xc9\x06KaO5\xef\xbes\xee9of\xde\x85&\x9ah\xe2\x7f\x87\xac\xb5\x11\x04\x81/\x22\x99\xfb\xe5r\xb9\xd2\xdd\xdd\xfd\x1b@U7FQ\xb4)\x8bW\xa9T\xaa]]]\xa5\x86\xc6\xaaj\xe28\x1e\xb6\xd6\x8e\x8aH\x1f\xb0a\x9d\xd0?\x81ic\xccMU\x1dQ\xd5\xd3k\xf0b`ZD\xc6=\xcf{\xbb\xc2XU\xdb\xe28~\xa8\xaa'\xd61\xcbB\x22\x22c@\xaf\xaa^i\xc0\xb3\xaaz\xadP(L,\x1b\x87a8\x05\x9cs\x84E\xe050\xdf\xa0\x89\x00\xfb\x81~\xb7\xd6\x5c.7\x90$I?\x90O\xf1Z\x80}\xc0\xe1Tm\xc8\xf7\xfdGR,\x16\x0f\x18c\xe6\x5c\xb3\xcfI\x92\x1c\xeb\xec\xec\xfcP\xef\x14\x04\xc1.\x11\xb9\x01 \x22\xdf\xf3\xf9\xfc\xd58\x8eO\xa9\xea=\xa7\xfd\xe8y\xde^\x11\xd1zm\x18\x86\x03\xc0\x03\x17\xe4\x8b\xe7y\xbdFD\x06j'\xb7\xd6^\xcc2ufC\xc0 0h\xad}#\x22\xeay\xde}\xe0\x96\xa3\xec\x8e\xa2\xe8`\x96\xd6\xf7\xfd\xc7\xaa:\xe9\x96;\x82 \xe87\x22\xb2\xdb\x15\x92r\xb9\xfc\xaa\xc1\xeb\xad\xf1\xd4\xf7\xfdg\xa9@O38\xab`\x8cy\x99\xd2\xec1\x22\xb2\xe8\xd6\xb9\xf6\xf6\xf6\xcck\xe1P\xa9\xe9\xc20\x5c\xe6\xa9j{\xeay1S\xf9woK*D\xc5Xk\xe7j\x85$I\xce40~\x97J|\xc153\xc0h\xad70\xb7\xa6\x1a\x96{\x1bcf\xa5T*u/--}\x026\x03e`\xcc\xf3\xbc)\x11\xa9\xa6Un\xa0\xcc\x03\x1e\xb0\x04\x5cjmm}R\xadV\x8f\xbb0%\xf7\xcdW \x0c\xc3\x02p\x1d\x18qag\x0a\x85\xc2\xd1\xdau:\x0fL\xa6\xf8\x8b\xc0\xb7\xba\x1e\xb3\xaa\xfaBDn\xa7j\xbf\x80\x1f\x0dN\xd9\x02l\x07\x8c[\x97\xac\xb5G:::\xde/O\xae(\x8a.\xab\xea8\xd0\xd6\xa0\xd1\xb8\xbb\xdf\x13@\xa3\xff!\x0b_\x8d1'\xf3\xf9\xfc\x0c\xf5\xb3\xbaX,\xee\xcc\xe5rg\xad\xb5}\x22\xb25k\x96\xab\xeas\x11\xb9\x03\x0c\x8b\xc8!U\xdd\x96:Q=\xaa\xee\xcdM/,,\xdc\xed\xe9\xe9Y\xf8\xc7\xb0M4\xd1D\x13\xab\xf1\x07\xbc\xc6\xf4)\xa2\x13Z\x09\x00\x00\x00\x00IEND\xaeB`\x82",
    "unlinked_dark": "\x89PNG\x0d\x0a\x1a\x0a\x00\x00\x00\x0dIHDR\x00\x00\x00\x1e\x00\x00\x00\x1e\x08\x06\x00\x00\x00;0\xae\xa2\x00\x00\x00\x06bKGD\x00\xff\x00\xff\x00\xff\xa0\xbd\xa7\x93\x00\x00\x03\xbaIDATH\x89\xed\x96_h\x1cU\x14\xc6\xbfsfv\xd8Q\xc9j\xcc\xa6J\x97\x18C\xb2\xd9\xcc\xdd\xac\x7fJ\x11\xa4-(4P5/\xa9T\xfb`i\x0a\x8a\xa0\x82}PD\x10\xdf,\x22\x15\xf4\xa5O\x8a(\x86>\x08\x15\x22\xa1\x0dh\x03\xf1\x1f\xa5\x914\xce\xec\xb2\x8dF\x8b\xc1T\x92\x18\x15\x1bw\x93\xec=>\xf4N\x197\xd9$\xca\xc6\x17\xfd\x9e\xf6;\xf7\xdc\xfb\x9bsw\xce\xbd\x03\xfc\xd7dU\x072\x99\xcc\x8e\xc6\xc6\xc6\xe5\xf9\xf9\xf9\xc5\xad\x04s\xd4(\xa5\x0e3\xf3y\xdb\xb6\xbf\xced2\xe9\x7f\x0d\xac\xb5v\xcd\xcf[\x98y8\x97\xcb\xa5\xb6\x0aL\xd5\x0f\xa2\x94z_D\x1e5~\x92\x99w\xfb\xbe\xffS\xbd\xc1\x5c\xe5u<\x1e?\x04`\xc8\xf8\x0e\xad\xf5\x99\xee\xee\xee\x9b\xea\x0d\xae\xae\x18\x00\x90J\xa5\xdc\x86\x86\x86\xd3\x00\xf6\x00\x00\x11}aY\xd6\xde\x89\x89\x89+[\x0a\x06\x80\xf6\xf6\xf6\x06\xc7q\xce\x02\xb8\x1b\x00Dd\x98\x99{\x99\xf9\xfa\xcd,\xbc\xb0\xb0P\x9a\x9e\x9e\xfec\xd3\xe0l6\xdb\xa3\xb5~VD\x5c\xad\xf5\x11\xcb\xb2\x86\x00d\xcc\xf0\x00\x80\xef\x01\xbc\xb8\xa9\xaa\x88f\xb5\xd6CZ\xebc\xc5b\xb1X\x0bL\x9e\xe7\xbd\x01\xe0\x99H\xec\x13f~Bk\xfd1\x80\xdb\xccb'\xb4\xd6\x9a\x88\x9e\xda\x0c\xdc\xa8$\x22\xfd\x85B\xe1\xe4*\xb0R\xea\x05\x119f\xac&\xa2Q\x00\x93\x22\xf2\x91\x88\xe4\x8d\xdff\xc6_!\xa2\xb2\x88l_\x07\xe6\x00\xd8\x09@\x19\xbf,\x22{\x0a\x85\xc2\x97\xd7\xc0\xe9t\xba\xc9\xb6\xedK\x00\xae\x03\xf0\x1b\x80\x87\xf2\xf9\xfcht\x15\xa5\xd4\x1d\x222\x02\xe0F\x5c\xfd\xcf\x9f/\x14\x0a\xafmP))\xa5\x8e\x8a\xc8q\xe3?\xcb\xe7\xf3\xbb\x10\xb6\x93m\xdb\xbd\x06\x0a\x00/UC\x01 \x08\x82\x0b\xcc\xfc \x80+\xb8\xba\xe5\xaf*\xa5\x1e\xdf\x00,A\x10\xbc\x0e`\xd0\xf8{\xd3\xe9\xf4vD\xfa\xb8#\xcc\xb4,k\xb8\xd6*\xbe\xef\x7f\xce\xcc}\x00\x96\xccn\x9d\xe8\xea\xeazd\x038D\xe4t\xb8\x03\x8e\xe3tD\xc1\xe5H\xd2\x0d\xeb-\xe2\xfb\xfe0\x11\xf5\x03\xd0\x22b\x11\xd1{\x9e\xe7\xed[o\x0e37D\xec\xd250\x11}\x15F+\x95\xca\xe1\x8d*\x08\x82`@D\x9e66\x06\xe0\x03\xcf\xf3v\xaf\x95\xab\x94r\xb4\xd6\x07Ch\xa9T\xf2\x11^\x8b\x89D\xe2\x92eY\x87\x00$\x88hg2\x99\xa4\x96\x96\x96s333\xcb\xb5\xe0sss\xe7\x9b\x9a\x9aV\x88\xe8~\x001\x22\xeaK&\x93gfgg/\x879\xb9\x5c.\xa5\xb5~\x87\x88\xc2\x13p\xa0X,\x9eD\xb4\x9d<\xcf\xdbGD\x83\x22\x12\xde\xd1+\x00\xa6\x01\xe8\x1al\x11\x91'\x99\xb9GD\x9e3\x0b\xcfV*\x95\x03\xcc|\x9c\x88\xb6U\xb5\xdb\x8fD\xb4#\x08\x82\xcb\xa8>\xb9\xb2\xd9l\x9f\x88\xbc-\x22\x89\xf5\xb6:\xa2\xdfEd/\x80#D\x14\xbe\xe1?\x10\xd1Q\x11y7\xd2)\x17\x98y\xbf\xef\xfb\xdf\x86\x13W\x1d\x99\x99L\xe6ff\xee\x07\xb0\x0b\xc0\xadD\xb4\xea+\xa5J?/..>\xe6\xba\xee\x9b\x00\x0e\x98\xd8$\x11\xbd,\x22=\x00\x86\x9a\x9b\x9bO\x8d\x8c\x8c\xacD'\xd5\xbc$\xfe\xae\x94R\x8e\x88|\x08 |\xc3\xc7\x1d\xc7\xb9o||\xfc\x97\xb5\xf2\xab\xef\xe3\x7f\xac \x08\x96\x5c\xd7}\x18\xc0\xa7&tg\xb9\x5c>\xd5\xda\xda\x1a_+\xbfn\x15\x87jkkK\xc4\xe3\xf1\xb3\x00\xee2\xa1A\xd7u\xf7\x8f\x8d\x8d\xfd\xa5C\xeaVq\xa8\xa9\xa9\xa9_\x89\xe8\x01\x00\xdf\x98Po\xa9Tz\xab:\xaf\xee\x15\x87\xea\xec\xec\xbc\xdd\xb6\xed\xd1\xb0\xa5\x88\xe8\x9e \x08\xce\x85\xe3u\xaf8T\xb1X\xfc\x0e@\x8f\xf9p\xc8\xc7b\xb1\x8b[\xc5\xfa_\xeb\xeaOLlXP\x7f\x9b\xd7\x8a\x00\x00\x00\x00IEND\xaeB`\x82",
    "unlinked_white": "\x89PNG\x0d\x0a\x1a\x0a\x00\x00\x00\x0dIHDR\x00\x00\x00\x1e\x00\x00\x00\x1e\x08\x06\x00\x00\x00;0\xae\xa2\x00\x00\x00\x06bKGD\x00\xff\x00\xff\x00\xff\xa0\xbd\xa7\x93\x00\x00\x03=IDATH\x89\xedUMh\x5cU\x14\xfe\xbey\x93h5\xcc}\xc1\x82-i\x10\x17\x15\xc1E\xab\xa5\x14D\x85.\x1a\xa8\xe0\xa6-\x15\x17BSP\x04\xadhA\x10]\xe8\xaa]\xb9\xa8\x9b\xee\x5c\xb4P]\x08\xfd\xd1\x06\x09h\xa1-\x22\x22\xc5\xa2\x14l\x10+J\x084o\xee\xb9o\xc6\xd8ff\xee\xe9\xc2{\x87\xc7d&3\xca\xa4\x1b\xfb\xc1\x83w\xcf9\xf7|\xf7\xfc\xdd\x0b\xfc\xef!\x22\xdb\xf2<_\xbf\xd6<\xa5\xe2\xc2Z{\x00\xc0\x0f\xde\xfb\x9f\xf2<\x7f\xec\xae\x11\x93\x5c\x17~7x\xefg\xb3,\xdb\xb4\x96\xe4m\xa8jID>\x15\x11\x0d\xdf\xf5z\xbd\xfe\xf0Zp\xb1\x0b\xf9\x88s\xee\x0c\x80\xe7\x83\xe8*\x80\x9di\x9a\xdaa\x12\x97:\x05$\x1b\xb5Zm\x1f\x80\x8bA\xb4\x05\xc0\xf9\x85\x85\x85\x07\x87I\xbc\x22\xe2\x88,\xcb*I\x92\x5c\x00\xf0T\x10\xcd\x1ac^p\xce\x0dt\x80Z\xadvkrr\xf2\xef\x81\x89Ed\x0a\xc0[\x00\xd6\x018\x08`\x06\xc0\xe3A}\x0a\xc0\x0d\x00\xef\x0dB\x0e\xe0&\xc9\x19\x92G+\x95\xca/]\x89U\x95\x22r\x8c\xe4\xa1\x82\xfe\x1b\x00\xaf\x02\xf8\x1a\xc0#Av\x5cU=\xc9\xd7\x07$\x07\x80[$\xa7\x8d1\x9f\xad \x16\x91w\x01\x1c\x0dK\x0f\xe0\x12\x809U\xfd\xb2T*]S\xd5K\x00b\x87\x1f!y[U'z1\x91\x1c\x05\xb0]U\x9f\x08\xa2\x06\xc9\xe7\x8c1\xdf\xb5\x8d\xf2<_/\x22\x7f\x85\x11r\xd5j\xf5\xd9NG\xd6\xda-\x22b\x0b\xa3\xf6N\xbf0U\x95\xd6\xda\xc3q\x8f\xb5\xf6r\xa7\xd3\xe9\xa8t\xce\xbd\xd9\xcbQ\x9e\xe7O\x8bH=\xd8z\x11y\xa5\x1f9\x008\xe7\xce\xc5=\x8b\x8b\x8b\x13\x88\xe3Drs!E\xb3\xbd\x1cT*\x95o\x01\xec\x01\xb0\x1c\xcat\x5cD^\x1c\x80\xfb\xab\xe8>I\x92\xcdE\xe2\xdb\xd1\xc2{?\xb6\x9a\x874MgIN\x87>H\x00\x9ct\xce\xed^m\x8f\xaaV\xe2\x7f\x92$\xcbm\xe2V\xabu\xa5`t\xa0\xdf\xf1\x8d1\xa7\x00\xbc\x11\x96#\xaa\xfay\xb7\xbe\x08\xfeF\x01\xbc\x14\x96\xcb\x8dF\xe3\xe7\xa2\xf2>\x11\xf9=\xd6\xc1Z\xfb\xe1\xfc\xfc\xfc\x03\xfd\x0e \x22\xef\x17\x9aM\xac\xb5O\x16\xf5Y\x96mr\xce\x9d-4\xd7\x89\xa8k\x8f\x93sn\xb7\xaa~\x11\xd2\x07\x00M\x00\x7f\x86\x94v\x0d\x06\xc0k\x00\xa6\x00\xc4\x0e\xbf\xa9\xaa\xfbI~\x14F\xaf=n$\xe7\x93$\xd9666\xb6\x80\xce\x9b\xcbZ\xbb\x87\xe4'\x00L\xbfh\x03\xea$w\xa9\xeaA\x00\xb1\xc3\xff\x00\xf06\x80\x13\x00b\xd6\xae\x02\xd8\x9b\xa6\xe9\xaf+\x22\x8e\xc8\xf3\xfc!\xef\xfd4\xc9gTuc!\x03\xbdP-\x97\xcb/7\x9b\xcd\x8f\x01\xec\x0f\xb2\xb9r\xb9\xfcA\xab\xd5\x9aR\xd5\x19c\xcci\x92\xcd\xe2\xa6\x9e\x8f\xc4\xbf\x85\xaa\x8e\x86\xe74v\xf8\x8f\xaa\xbas||\x5c\xba\xd9\xafx\x16\xff+H./--\xed#\x19o\xa7\xad$O\xab\xea\xfd\xc3\xe2X\x15\xd5j\xd5\x88\xc8\x95\xc2MxNUG\xee\x0ay\xbd^\xdf \x22s\xdd\xc6(bh5\xee\x84\x88<\x1a^\xb8\x09\xfcS\x8a\x1d\xc6\x98\xef\xa3~h5\xeeD\x9a\xa6\xbf%I2\x05\xe0\x86\xaa^\xf3\xde__+\xae{X\x15w\x00\x82\x9b\xc7w\x0c\xadR\x8c\x00\x00\x00\x00IEND\xaeB`\x82"
    };

    // ---------------------------------------------------------------
    //  Theme + small custom controls
    // ---------------------------------------------------------------
    var LIGHT_UI = false;
    try { LIGHT_UI = app.preferences.getRealPreference("uiBrightness") >= 0.5; } catch (e) {}

    function img(str) {
        try { return ScriptUI.newImage(str); } catch (e) { return str; }
    }
    function linkImage(linked) {
        var k = (linked ? "linked" : "unlinked") + (LIGHT_UI ? "_dark" : "_white");
        return img(ICONS[k]);
    }

    // Is this control (and everything it sits in) enabled?
    function isLive(c) {
        try {
            while (c) {
                if (c.enabled === false) return false;
                c = c.parent;
            }
        } catch (e) {}
        return true;
    }
    function redraw(c) {
        try { c.hide(); c.show(); } catch (e) {}
    }

    // Toggle switch: outlined pill with a round knob (left = off, right = on)
    function drawToggle(sw) {
        var gr = sw.graphics;
        var W = sw.size.width, H = sw.size.height;
        var a = isLive(sw) ? 1 : 0.35;
        var fg = LIGHT_UI ? [0.12, 0.12, 0.12, a] : [0.92, 0.92, 0.92, a];
        var accent = [0.16, 0.52, 0.96, a];
        var offTrack = LIGHT_UI ? [0.88, 0.88, 0.88, a] : [0.22, 0.22, 0.22, a];

        function pill(x, y, w, h, col) {
            var br = gr.newBrush(gr.BrushType.SOLID_COLOR, col);
            gr.newPath(); gr.ellipsePath(x, y, h, h); gr.fillPath(br);
            gr.newPath(); gr.ellipsePath(x + w - h, y, h, h); gr.fillPath(br);
            gr.newPath(); gr.rectPath(x + h / 2, y, w - h, h); gr.fillPath(br);
        }
        var t = 2.5;
        pill(0, 0, W, H, sw.value ? accent : fg);
        pill(t, t, W - 2 * t, H - 2 * t, sw.value ? accent : offTrack);

        var d = H - 2 * t - 5;
        var kx = sw.value ? (W - t - 2.5 - d) : (t + 2.5);
        var knob = gr.newBrush(gr.BrushType.SOLID_COLOR, sw.value ? [1, 1, 1, a] : fg);
        gr.newPath(); gr.ellipsePath(kx, t + 2.5, d, d); gr.fillPath(knob);
    }

    var allToggles = [];
    function addToggle(parent, labelText, hintText, value) {
        var g = parent.add("group");
        g.orientation = "row";
        g.alignChildren = ["left", "center"];
        g.spacing = 10;
        var sw = g.add("group");
        sw.preferredSize = sw.minimumSize = sw.maximumSize = [46, 26];
        sw.value = !!value;
        sw.onDraw = function () { drawToggle(this); };
        var lbl = g.add("statictext", undefined, labelText);
        if (hintText) g.add("statictext", undefined, hintText);
        function flip() {
            if (!isLive(sw)) return;
            sw.value = !sw.value;
            redraw(sw);
            if (g.onChange) g.onChange();
        }
        sw.addEventListener("mousedown", flip);
        lbl.addEventListener("mousedown", flip);
        g.getValue = function () { return sw.value; };
        g.sw = sw;
        allToggles.push(sw);
        return g;
    }

    // ---------------------------------------------------------------
    //  Options panel
    // ---------------------------------------------------------------
    var ALIGN_NAMES = ["Top left", "Top", "Top right",
                       "Middle left", "Center", "Middle right",
                       "Bottom left", "Bottom", "Bottom right"];
    var FIT_LABELS = ["No fit - keep original size",
                      "Fit inside - keep aspect ratio",
                      "Stretch to fill - distorts",
                      "Fill width - keep aspect ratio (may overflow)",
                      "Fill height - keep aspect ratio (may overflow)"];

    function fmt(v) {
        var r = Math.round(v * 1000) / 1000;
        return String(r);
    }
    function readNum(edit, fallback) {
        var n = parseFloat(String(edit.text).replace(",", "."));
        return isNaN(n) ? fallback : n;
    }

    function showDialog(S0) {
        var S = clone(S0);
        var unit = UNITS[unitIndex(S.unit)];
        var unitLabels = [];
        allToggles = [];

        var bigFont;
        try { bigFont = ScriptUI.newFont("dialog", "REGULAR", 15); } catch (e) {}

        // Dropdowns get their font BEFORE their items, so the list is sized to its content
        function addDropdown(parent, items, selIdx) {
            var dd = parent.add("dropdownlist");
            if (bigFont) { try { dd.graphics.font = bigFont; } catch (e) {} }
            for (var k = 0; k < items.length; k++) dd.add("item", items[k]);
            dd.selection = selIdx;
            return dd;
        }
        function panel(title) {
            var p = w.add("panel", undefined, title);
            p.alignChildren = ["left", "top"];
            p.margins = [14, 22, 14, 14];
            p.spacing = 8;
            return p;
        }

        var w = new Window("dialog", "Create Individual Artboards");
        w.orientation = "column";
        w.alignChildren = ["fill", "top"];
        w.spacing = 12;
        w.margins = 18;

        // --- Artboard size ----------------------------------------
        var pSize = panel("Artboard size");
        var rLargest = pSize.add("radiobutton", undefined, "Same size for all - based on the largest artwork");
        var rFixed   = pSize.add("radiobutton", undefined, "Same size for all - custom size (artwork may overflow)");
        var gFixed = pSize.add("group");
        gFixed.margins = [26, 0, 0, 0];
        gFixed.add("statictext", undefined, "Width:");
        var eW = gFixed.add("edittext", undefined, "");
        eW.characters = 7;
        gFixed.add("statictext", undefined, "Height:");
        var eH = gFixed.add("edittext", undefined, "");
        eH.characters = 7;
        unitLabels.push(gFixed.add("statictext", undefined, "mmmm"));
        var rFit = pSize.add("radiobutton", undefined, "Fit each artboard to its artwork (sizes may vary)");

        // These three aren't side by side in the panel, so they're kept exclusive by hand
        var sizeRadios = [rLargest, rFixed, rFit];
        function pickSize(r) {
            for (var k = 0; k < sizeRadios.length; k++) sizeRadios[k].value = (sizeRadios[k] === r);
        }
        pickSize(S.sizeMode === "largest" ? rLargest : (S.sizeMode === "fixed" ? rFixed : rFit));

        // --- Fit artwork (custom size only) -----------------------
        var pFitArt = panel("Fit artwork onto artboards (custom size only)");
        var fitIdx = 0;
        for (var fi = 0; fi < ENUMS.fitMode.length; fi++) if (ENUMS.fitMode[fi] === S.fitMode) fitIdx = fi;
        var ddFit = addDropdown(pFitArt, FIT_LABELS, fitIdx);
        var tStroke = addToggle(pFitArt, "Scale stroke widths too", "", S.scaleStrokes);

        // --- Alignment --------------------------------------------
        var pAlign = panel("Artwork position on the artboard");
        pAlign.orientation = "row";
        pAlign.alignChildren = ["left", "center"];
        pAlign.spacing = 20;
        var gGrid = pAlign.add("group");
        gGrid.orientation = "column";
        gGrid.spacing = 4;
        var aRadios = [];
        var lAlign;
        for (var row = 0; row < 3; row++) {
            var gr = gGrid.add("group");
            gr.spacing = 10;
            for (var col = 0; col < 3; col++) {
                var rb = gr.add("radiobutton", undefined, "");
                rb.idx = row * 3 + col;
                rb.onClick = function () {
                    for (var k = 0; k < aRadios.length; k++) aRadios[k].value = (aRadios[k] === this);
                    S.align = this.idx;
                    lAlign.text = ALIGN_NAMES[this.idx];
                };
                aRadios.push(rb);
            }
        }
        lAlign = pAlign.add("statictext", undefined, "Middle right......");
        lAlign.text = ALIGN_NAMES[S.align];
        for (var ar = 0; ar < aRadios.length; ar++) aRadios[ar].value = (ar === S.align);

        // --- Padding (with units) ---------------------------------
        var pPad = panel("Padding");
        pPad.alignChildren = ["center", "top"];
        var gU = pPad.add("group");
        gU.alignment = ["left", "top"];
        gU.add("statictext", undefined, "Units:");
        var ulist = [];
        for (var u = 0; u < UNITS.length; u++) ulist.push(UNITS[u].label);
        var ddU = addDropdown(gU, ulist, unitIndex(S.unit));

        // + shape: Top above, Left / link / Right in the middle, Bottom below
        var gPlus = pPad.add("group");
        gPlus.orientation = "column";
        gPlus.alignChildren = ["center", "center"];
        gPlus.spacing = 6;

        var gTop = gPlus.add("group");
        gTop.orientation = "column";
        gTop.spacing = 2;
        gTop.add("statictext", undefined, "Top");
        var eT = gTop.add("edittext", undefined, ""); eT.characters = 6;

        var gMid = gPlus.add("group");
        gMid.alignChildren = ["center", "center"];
        gMid.spacing = 8;
        gMid.add("statictext", undefined, "Left");
        var eL = gMid.add("edittext", undefined, ""); eL.characters = 6;
        var linked = S.padLinked;
        var bLink = gMid.add("iconbutton", undefined, linkImage(linked), { style: "toolbutton" });
        bLink.preferredSize = [40, 40];
        bLink.helpTip = "Link / unlink all four sides";
        var eR = gMid.add("edittext", undefined, ""); eR.characters = 6;
        gMid.add("statictext", undefined, "Right");

        var gBot = gPlus.add("group");
        gBot.orientation = "column";
        gBot.spacing = 2;
        var eB = gBot.add("edittext", undefined, ""); eB.characters = 6;
        gBot.add("statictext", undefined, "Bottom");

        var padEdits = [eT, eR, eB, eL];
        for (var pe = 0; pe < padEdits.length; pe++) {
            padEdits[pe].onChanging = function () {
                if (!linked) return;
                for (var k = 0; k < padEdits.length; k++) {
                    if (padEdits[k] !== this) padEdits[k].text = this.text;
                }
            };
        }
        bLink.onClick = function () {
            linked = !linked;
            bLink.image = linkImage(linked);
            if (linked) { eR.text = eT.text; eB.text = eT.text; eL.text = eT.text; }
        };

        // --- Measuring --------------------------------------------
        var pMeas = panel("Measuring");
        var tVis = addToggle(pMeas, "Visible bounds", "(includes stroke widths)", S.visibleBounds);

        // --- Layout -----------------------------------------------
        var pLay = panel("Grid layout");
        var gCols = pLay.add("group");
        gCols.add("statictext", undefined, "Columns:");
        var eCols = gCols.add("edittext", undefined, String(S.cols));
        eCols.characters = 4;
        gCols.add("statictext", undefined, "(0 = automatic)");
        var gGap = pLay.add("group");
        gGap.add("statictext", undefined, "Gap between artboards:");
        var eGap = gGap.add("edittext", undefined, "");
        eGap.characters = 6;
        unitLabels.push(gGap.add("statictext", undefined, "mmmm"));
        var gEx = pLay.add("group");
        gEx.add("statictext", undefined, "Existing artboards:");
        var ddEx = addDropdown(gEx, ["Keep them - new ones go below", "Replace them"], S.existing === "replace" ? 1 : 0);

        // --- Buttons ----------------------------------------------
        var gBtn = w.add("group");
        gBtn.alignment = ["right", "top"];
        gBtn.add("button", undefined, "Cancel", { name: "cancel" });
        gBtn.add("button", undefined, "Create", { name: "ok" });

        // --- Length fields in the current unit --------------------
        function writeLengths() {
            eW.text = fmt(S.fixedW / unit.f);
            eH.text = fmt(S.fixedH / unit.f);
            eT.text = fmt(S.padT / unit.f);
            eR.text = fmt(S.padR / unit.f);
            eB.text = fmt(S.padB / unit.f);
            eL.text = fmt(S.padL / unit.f);
            eGap.text = fmt(S.gap / unit.f);
            for (var k = 0; k < unitLabels.length; k++) unitLabels[k].text = unit.abbr;
        }
        function readLengths() {
            S.fixedW = readNum(eW, S.fixedW / unit.f) * unit.f;
            S.fixedH = readNum(eH, S.fixedH / unit.f) * unit.f;
            S.padT = readNum(eT, S.padT / unit.f) * unit.f;
            S.padR = readNum(eR, S.padR / unit.f) * unit.f;
            S.padB = readNum(eB, S.padB / unit.f) * unit.f;
            S.padL = readNum(eL, S.padL / unit.f) * unit.f;
            S.gap = readNum(eGap, S.gap / unit.f) * unit.f;
        }
        writeLengths();

        ddU.onChange = function () {
            readLengths();
            unit = UNITS[ddU.selection.index];
            S.unit = unit.key;
            writeLengths();
        };

        // --- Enable / disable dependent controls ------------------
        function refresh() {
            var fixed = rFixed.value;
            gFixed.enabled = fixed;
            pFitArt.enabled = fixed;
            tStroke.enabled = fixed && ddFit.selection.index !== 0;
            pAlign.enabled = !rFit.value;
            for (var k = 0; k < allToggles.length; k++) redraw(allToggles[k]);
        }
        rLargest.onClick = function () { pickSize(this); refresh(); };
        rFixed.onClick = function () { pickSize(this); refresh(); };
        rFit.onClick = function () { pickSize(this); refresh(); };
        ddFit.onChange = refresh;

        // --- Bigger, easier-to-read text (dropdowns already done) --
        function setFonts(c) {
            if (bigFont && c.type !== "dropdownlist") { try { c.graphics.font = bigFont; } catch (e) {} }
            if (c.children) for (var k = 0; k < c.children.length; k++) setFonts(c.children[k]);
        }
        setFonts(w);

        w.onShow = refresh;
        refresh();

        if (w.show() !== 1) return null;

        // --- Collect results --------------------------------------
        readLengths();
        S.unit = UNITS[ddU.selection.index].key;
        S.sizeMode = rLargest.value ? "largest" : (rFixed.value ? "fixed" : "fit");
        S.fitMode = ENUMS.fitMode[ddFit.selection.index];
        S.scaleStrokes = tStroke.getValue();
        S.padLinked = linked;
        S.visibleBounds = tVis.getValue();
        S.cols = Math.max(0, Math.round(readNum(eCols, 0)));
        S.gap = Math.max(0, S.gap);
        S.padT = Math.max(0, S.padT); S.padR = Math.max(0, S.padR);
        S.padB = Math.max(0, S.padB); S.padL = Math.max(0, S.padL);
        S.fixedW = Math.max(1, S.fixedW);
        S.fixedH = Math.max(1, S.fixedH);
        S.existing = (ddEx.selection.index === 1) ? "replace" : "keep";
        return S;
    }

    // ---------------------------------------------------------------
    //  Selection helpers
    // ---------------------------------------------------------------
    function isTextEditing(sel) {
        try {
            if (!sel) return false;
            if (sel.typename === "TextRange") return true;
            if (sel.length > 0 && sel[0] && sel[0].typename === "TextRange") return true;
        } catch (e) {}
        return false;
    }

    // Each selected thing -> its top-level item (so a group counts as one), no duplicates
    function collectItems(sel) {
        var MARK = "__CIA_TMP__";
        var out = [];
        var touched = [];
        for (var i = 0; i < sel.length; i++) {
            var it = sel[i];
            try {
                while (it.parent && it.parent.typename !== "Layer") it = it.parent;
            } catch (e) {}
            var n;
            try { n = it.note; } catch (e) { continue; }
            if (String(n).indexOf(MARK) === 0) continue;   // already collected
            touched.push({ item: it, note: n });
            try { it.note = MARK + out.length; } catch (e) {}
            out.push(it);
        }
        for (var t = 0; t < touched.length; t++) {
            try { touched[t].item.note = touched[t].note; } catch (e) {}
        }
        return out;
    }

    // ---------------------------------------------------------------
    //  Measuring
    // ---------------------------------------------------------------
    function rawBounds(it, vis) {
        return vis ? it.visibleBounds : it.geometricBounds;
    }
    function union(a, b) {
        return [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3])];
    }
    function findClipPath(g) {
        for (var i = 0; i < g.pageItems.length; i++) {
            var c = g.pageItems[i];
            try {
                if (c.typename === "PathItem" && c.clipping) return c;
                if (c.typename === "CompoundPathItem" && c.pathItems.length > 0 && c.pathItems[0].clipping) return c;
            } catch (e) {}
        }
        return null;
    }
    // [left, top, right, bottom]; clipping groups use their mask only
    function getBounds(it, vis) {
        if (it.typename === "GroupItem") {
            if (it.clipped) {
                var cp = findClipPath(it);
                if (cp) return rawBounds(cp, vis);
            }
            var b = null;
            for (var i = 0; i < it.pageItems.length; i++) {
                var c = it.pageItems[i];
                try { if (c.hidden) continue; } catch (e) {}
                var cb = getBounds(c, vis);
                b = b ? union(b, cb) : cb;
            }
            if (b) return b;
        }
        return rawBounds(it, vis);
    }

    // ---------------------------------------------------------------
    //  Visual order: rows top -> bottom, each row left -> right
    // ---------------------------------------------------------------
    function sortVisual(entries) {
        entries.sort(function (a, b) { return b.b[1] - a.b[1]; });
        var rows = [];
        var cur = null;
        for (var i = 0; i < entries.length; i++) {
            var e = entries[i];
            var cy = (e.b[1] + e.b[3]) / 2;
            if (cur && cy <= cur.top && cy >= cur.bottom) {
                cur.items.push(e);
            } else {
                cur = { top: e.b[1], bottom: e.b[3], items: [e] };
                rows.push(cur);
            }
        }
        var out = [];
        for (var r = 0; r < rows.length; r++) {
            rows[r].items.sort(function (a, b) { return a.b[0] - b.b[0]; });
            for (var k = 0; k < rows[r].items.length; k++) out.push(rows[r].items[k]);
        }
        return out;
    }

    // ---------------------------------------------------------------
    //  Main
    // ---------------------------------------------------------------
    function main() {
        if (app.documents.length === 0) {
            if (MODE === "options") alert("Open a document first.");
            return;
        }
        var doc = app.activeDocument;
        var sel = doc.selection;

        // Typing live text -> don't touch anything; the .ahk types § instead
        if (isTextEditing(sel)) { setResult("TEXT"); return; }

        var loaded = loadSettings();
        var S = loaded.s;
        if (MODE === "options" || !loaded.found) {
            S = showDialog(S);
            if (!S) return;
            saveSettings(S);
        }

        if (!sel || sel.length === 0) {
            alert("Nothing is selected.\nSettings are saved - select some artwork and press Shift + 0.");
            return;
        }

        var items = collectItems(sel);
        if (items.length === 0) return;

        // Large Canvas documents (artboards over 5.77 m) store every size at 1/10:
        // typed-in lengths get divided by the scale factor (10 there, 1 normally).
        var SF = 1;
        try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}
        var fixedW = S.fixedW / SF, fixedH = S.fixedH / SF, gap = S.gap / SF;

        var pad = { t: S.padT / SF, r: S.padR / SF, b: S.padB / SF, l: S.padL / SF };
        var vis = S.visibleBounds;

        var oldCount = doc.artboards.length;
        var finalCount = (S.existing === "keep" ? oldCount : 0) + items.length;
        if (finalCount > 1000) {
            alert("That would make " + finalCount + " artboards - Illustrator's limit is 1000.");
            return;
        }

        // Measure
        var entries = [];
        for (var i = 0; i < items.length; i++) {
            entries.push({ item: items[i], b: getBounds(items[i], vis) });
        }
        entries = sortVisual(entries);

        var maxW = 0, maxH = 0;
        for (i = 0; i < entries.length; i++) {
            var b = entries[i].b;
            entries[i].w = b[2] - b[0];
            entries[i].h = b[1] - b[3];
            if (entries[i].w > maxW) maxW = entries[i].w;
            if (entries[i].h > maxH) maxH = entries[i].h;
        }

        // Artboard size + scale for each item
        for (i = 0; i < entries.length; i++) {
            var e = entries[i];
            e.sx = 1; e.sy = 1;
            if (S.sizeMode === "fit") {
                e.abW = e.w + pad.l + pad.r;
                e.abH = e.h + pad.t + pad.b;
            } else if (S.sizeMode === "largest") {
                e.abW = maxW + pad.l + pad.r;
                e.abH = maxH + pad.t + pad.b;
            } else {
                e.abW = fixedW;
                e.abH = fixedH;
                var aw = Math.max(1, fixedW - pad.l - pad.r);
                var ah = Math.max(1, fixedH - pad.t - pad.b);
                var w = Math.max(0.001, e.w), h = Math.max(0.001, e.h);
                if (S.fitMode === "contain") { e.sx = e.sy = Math.min(aw / w, ah / h); }
                else if (S.fitMode === "stretch") { e.sx = aw / w; e.sy = ah / h; }
                else if (S.fitMode === "fillW") { e.sx = e.sy = aw / w; }
                else if (S.fitMode === "fillH") { e.sx = e.sy = ah / h; }
            }
            e.abW = Math.max(1, e.abW);
            e.abH = Math.max(1, e.abH);
        }

        // Grid
        var n = entries.length;
        var cols = S.cols > 0 ? Math.min(S.cols, n) : Math.ceil(Math.sqrt(n));
        var rowsN = Math.ceil(n / cols);
        var colW = [], rowH = [];
        for (i = 0; i < cols; i++) colW.push(0);
        for (i = 0; i < rowsN; i++) rowH.push(0);
        for (i = 0; i < n; i++) {
            var c = i % cols, r = Math.floor(i / cols);
            if (entries[i].abW > colW[c]) colW[c] = entries[i].abW;
            if (entries[i].abH > rowH[r]) rowH[r] = entries[i].abH;
        }

        // Where the grid starts
        var x0, y0;
        if (S.existing === "keep" && oldCount > 0) {
            var minL = Infinity, minB = Infinity;
            for (i = 0; i < oldCount; i++) {
                var ab = doc.artboards[i].artboardRect;
                if (ab[0] < minL) minL = ab[0];
                if (ab[3] < minB) minB = ab[3];
            }
            x0 = minL;
            y0 = minB - Math.max(gap, 20 / SF);
        } else {
            x0 = Infinity; y0 = -Infinity;
            for (i = 0; i < n; i++) {
                if (entries[i].b[0] < x0) x0 = entries[i].b[0];
                if (entries[i].b[1] > y0) y0 = entries[i].b[1];
            }
        }

        var colX = [x0], rowY = [y0];
        for (i = 1; i < cols; i++) colX.push(colX[i - 1] + colW[i - 1] + gap);
        for (i = 1; i < rowsN; i++) rowY.push(rowY[i - 1] - rowH[i - 1] - gap);

        for (i = 0; i < n; i++) {
            var cc = i % cols, rr = Math.floor(i / cols);
            var L = colX[cc], T = rowY[rr];
            entries[i].rect = [L, T, L + entries[i].abW, T - entries[i].abH];
        }

        // Create all artboards first; if one fails, undo them and stop before moving any art
        var added = 0;
        try {
            for (i = 0; i < n; i++) {
                doc.artboards.add(entries[i].rect);
                added++;
            }
        } catch (err) {
            for (var k = 0; k < added; k++) {
                try { doc.artboards.remove(doc.artboards.length - 1); } catch (e2) {}
            }
            alert("Couldn't create all the artboards - the grid most likely ran past the edge of Illustrator's canvas.\n" +
                  "Try more columns or a smaller gap.\n\n(" + err.message + ")");
            return;
        }

        // Scale (custom size + fit option) and place each artwork
        for (i = 0; i < n; i++) {
            var en = entries[i];
            var it = en.item;
            if (Math.abs(en.sx - 1) > 0.000001 || Math.abs(en.sy - 1) > 0.000001) {
                var strokePct = S.scaleStrokes ? Math.sqrt(en.sx * en.sy) * 100 : 100;
                it.resize(en.sx * 100, en.sy * 100, true, true, true, true, strokePct, Transformation.CENTER);
            }
            var nb = getBounds(it, vis);
            var iw = nb[2] - nb[0], ih = nb[1] - nb[3];

            var R = en.rect;
            var cL = R[0] + pad.l, cR = R[2] - pad.r;
            var cT = R[1] - pad.t, cB = R[3] + pad.b;

            var align = (S.sizeMode === "fit") ? 0 : S.align;
            var hx = align % 3, vy = Math.floor(align / 3);

            var targetL = (hx === 0) ? cL : (hx === 1 ? (cL + cR) / 2 - iw / 2 : cR - iw);
            var targetT = (vy === 0) ? cT : (vy === 1 ? (cT + cB) / 2 + ih / 2 : cB + ih);

            it.translate(targetL - nb[0], targetT - nb[1]);
        }

        // Replace: drop the old artboards (they're the first ones in the list)
        if (S.existing === "replace") {
            for (i = oldCount - 1; i >= 0; i--) {
                try { doc.artboards.remove(i); } catch (e3) {}
            }
        }

        try { doc.artboards.setActiveArtboardIndex(S.existing === "replace" ? 0 : oldCount); } catch (e4) {}
        app.redraw();
    }

    var oldCS = app.coordinateSystem;
    try {
        app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
        main();
    } catch (err) {
        alert("CreateIndividualArtboards hit a problem:\n" + err.message + (err.line ? "\n(line " + err.line + ")" : ""));
    } finally {
        try { app.coordinateSystem = oldCS; } catch (e) {}
    }

})();
