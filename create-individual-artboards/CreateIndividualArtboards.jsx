/*
    CreateIndividualArtboards.jsx
    ------------------------------------------------------------
    Gives every selected artwork its own artboard (a group counts as one).
    Artboards are laid out in a tidy grid, numbered in visual order
    (rows left -> right, top -> bottom), and the artwork moves with them.

    Shift + 0 (via CreateIndividualArtboards.ahk) opens the options panel,
    filled in with your last-used settings. Enter / Create runs it.
    Running it from File > Scripts does the same.

    Settings are saved to
    %AppData%\CreateIndividualArtboards\CreateIndividualArtboards_settings.txt
    (all lengths stored in points).

    If you're typing live text, Shift + 0 does nothing here and the .ahk
    types a § character instead, so the hotkey never gets in your way.
*/

(function () {

    // ---------------------------------------------------------------
    //  How we were launched
    // ---------------------------------------------------------------
    // Settings live in AppData, which can always be written to
    // (the script itself may sit in a protected system folder).
    var SETTINGS_NAME = "CreateIndividualArtboards_settings.txt";
    var SETTINGS_DIR = new Folder(Folder.userData.fsName + "/CreateIndividualArtboards");
    var SETTINGS_FILE = new File(SETTINGS_DIR.fsName + "/" + SETTINGS_NAME);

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
        if (!SETTINGS_FILE.exists) return { s: s, found: false };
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
        try { if (!SETTINGS_DIR.exists) SETTINGS_DIR.create(); } catch (e) {}
        if (writeSettingsTo(SETTINGS_FILE, s)) return true;
        alert("Couldn't save your settings, so the panel won't remember them next time.\n\n" +
              "Tried: " + SETTINGS_FILE.fsName);
        return false;
    }

    // Link / unlink icons as vector outlines (from linked.svg + unlinked.svg), in a 0..1 box
    var ICONS = {
        linked: [[0.3489,0.6051,0.3394,0.6051,0.33,0.6051,0.3206,0.6051,0.3111,0.6051,0.3017,0.6051,0.2923,0.6051,0.2829,0.6051,0.2734,0.6051,0.264,0.6051,0.2546,0.6051,0.2451,0.6051,0.2357,0.6051,0.2263,0.6051,0.2169,0.6051,0.2074,0.6051,0.1975,0.6047,0.1879,0.6034,0.1785,0.6012,0.1695,0.5983,0.1608,0.5946,0.1525,0.5902,0.1446,0.5851,0.1372,0.5794,0.1304,0.573,0.124,0.5662,0.1183,0.5588,0.1132,0.5509,0.1088,0.5426,0.1051,0.5338,0.1022,0.5248,0.1001,0.5153,0.09873,0.5057,0.09829,0.4957,0.09873,0.4858,0.1001,0.4761,0.1022,0.4667,0.1051,0.4576,0.1088,0.4488,0.1132,0.4405,0.1183,0.4326,0.124,0.4252,0.1304,0.4182,0.1372,0.4119,0.1446,0.4062,0.1525,0.401,0.1608,0.3966,0.1695,0.3929,0.1785,0.3899,0.1879,0.3878,0.1975,0.3865,0.2074,0.386,0.2171,0.386,0.2268,0.386,0.2365,0.386,0.2461,0.386,0.2558,0.386,0.2655,0.386,0.2752,0.386,0.2849,0.386,0.2945,0.386,0.3042,0.386,0.3139,0.386,0.3236,0.386,0.3333,0.386,0.3429,0.386,0.3526,0.386,0.3623,0.386,0.372,0.386,0.3817,0.386,0.3913,0.386,0.401,0.386,0.4107,0.386,0.4204,0.386,0.4301,0.386,0.4397,0.386,0.4494,0.386,0.4593,0.3865,0.4688,0.3878,0.4781,0.39,0.4871,0.3929,0.4957,0.3966,0.5028,0.4002,0.5096,0.4043,0.5159,0.4088,0.5217,0.4137,0.5283,0.4201,0.5343,0.4269,0.5398,0.4343,0.5446,0.442,0.5487,0.4502,0.5522,0.4587,0.5549,0.4676,0.5569,0.4767,0.5582,0.4861,0.5586,0.4957,0.5582,0.5053,0.5569,0.5147,0.5549,0.5238,0.5522,0.5326,0.5487,0.5411,0.5446,0.5492,0.5398,0.5569,0.5343,0.5642,0.5283,0.5711,0.5217,0.5774,0.5283,0.5789,0.535,0.5797,0.542,0.58,0.5515,0.58,0.5609,0.58,0.5704,0.58,0.5798,0.58,0.5893,0.58,0.5988,0.58,0.6082,0.58,0.6177,0.58,0.6271,0.58,0.6311,0.5714,0.6346,0.5626,0.6377,0.5535,0.6403,0.5443,0.6424,0.5348,0.6441,0.5252,0.6453,0.5155,0.646,0.5057,0.6463,0.4957,0.646,0.4858,0.6453,0.4759,0.6441,0.4662,0.6424,0.4567,0.6403,0.4472,0.6377,0.438,0.6346,0.4288,0.6311,0.4199,0.6271,0.4111,0.623,0.4025,0.6184,0.3941,0.6131,0.386,0.6076,0.3781,0.6016,0.3705,0.5953,0.3632,0.5886,0.3562,0.5816,0.3495,0.5743,0.3432,0.5666,0.3372,0.5587,0.3316,0.5504,0.3264,0.5419,0.3216,0.5331,0.3172,0.5241,0.3133,0.5149,0.3097,0.5054,0.3066,0.4957,0.304,0.4867,0.3019,0.4776,0.3003,0.4684,0.2991,0.459,0.2985,0.4494,0.2983,0.4397,0.2983,0.4301,0.2983,0.4204,0.2983,0.4107,0.2983,0.401,0.2983,0.3913,0.2983,0.3817,0.2983,0.372,0.2983,0.3623,0.2983,0.3526,0.2983,0.3429,0.2983,0.3333,0.2983,0.3236,0.2983,0.3139,0.2983,0.3042,0.2983,0.2945,0.2983,0.2849,0.2983,0.2752,0.2983,0.2655,0.2983,0.2558,0.2983,0.2461,0.2983,0.2365,0.2983,0.2268,0.2983,0.2171,0.2983,0.2074,0.2983,0.197,0.2986,0.1866,0.2994,0.1765,0.3007,0.1665,0.3026,0.1566,0.3049,0.147,0.3077,0.1376,0.311,0.1284,0.3148,0.1195,0.319,0.1108,0.3236,0.1023,0.3287,0.09419,0.3341,0.08633,0.34,0.07877,0.3462,0.07153,0.3528,0.06463,0.3597,0.05807,0.3669,0.05187,0.3745,0.04605,0.3824,0.04061,0.3905,0.03557,0.399,0.03095,0.4077,0.02676,0.4167,0.02301,0.4259,0.01972,0.4353,0.01689,0.4449,0.01455,0.4547,0.0127,0.4647,0.01137,0.4749,0.01056,0.4852,0.01029,0.4957,0.01056,0.5062,0.01137,0.5165,0.0127,0.5267,0.01455,0.5367,0.01689,0.5465,0.01972,0.5561,0.02301,0.5655,0.02676,0.5747,0.03095,0.5837,0.03557,0.5924,0.04061,0.6008,0.04605,0.609,0.05187,0.6168,0.05807,0.6244,0.06463,0.6316,0.07153,0.6385,0.07877,0.6451,0.08633,0.6513,0.09419,0.6571,0.1023,0.6625,0.1108,0.6676,0.1195,0.6722,0.1284,0.6764,0.1376,0.6801,0.147,0.6834,0.1566,0.6863,0.1665,0.6886,0.1765,0.6904,0.1866,0.6918,0.197,0.6926,0.2074,0.6929,0.2171,0.6929,0.2268,0.6929,0.2365,0.6929,0.2461,0.6929,0.2558,0.6929,0.2655,0.6929,0.2752,0.6929,0.2849,0.6929,0.2945,0.6929,0.3042,0.6929,0.3139,0.6929,0.3236,0.6929,0.3332,0.6929,0.3429,0.6929,0.3526,0.6929,0.3623,0.6929,0.372,0.6929,0.3816,0.6929,0.3913,0.6929,0.401,0.6929,0.4107,0.6929,0.4204,0.6929,0.43,0.6929,0.4397,0.6929,0.431,0.6881,0.4225,0.683,0.4143,0.6775,0.4064,0.6717,0.3987,0.6655,0.3913,0.659,0.3843,0.6522,0.3775,0.6451,0.3711,0.6376,0.365,0.6299,0.3592,0.6219,0.3539,0.6137], [0.7837,0.2983,0.774,0.2983,0.7644,0.2983,0.7547,0.2983,0.745,0.2983,0.7354,0.2983,0.7257,0.2983,0.716,0.2983,0.7064,0.2983,0.6967,0.2983,0.687,0.2983,0.6774,0.2983,0.6677,0.2983,0.658,0.2983,0.6484,0.2983,0.6387,0.2983,0.629,0.2983,0.6194,0.2983,0.6097,0.2983,0.6,0.2983,0.5904,0.2983,0.5807,0.2983,0.571,0.2983,0.5614,0.2983,0.5517,0.2983,0.5604,0.303,0.5688,0.3082,0.577,0.3137,0.5849,0.3195,0.5925,0.3257,0.5999,0.3322,0.607,0.3391,0.6137,0.3462,0.6202,0.3536,0.6263,0.3613,0.6321,0.3693,0.6375,0.3775,0.6426,0.386,0.652,0.386,0.6614,0.386,0.6708,0.386,0.6802,0.386,0.6896,0.386,0.699,0.386,0.7084,0.386,0.7178,0.386,0.7273,0.386,0.7367,0.386,0.7461,0.386,0.7555,0.386,0.7649,0.386,0.7743,0.386,0.7837,0.386,0.7937,0.3864,0.8033,0.3878,0.8128,0.3899,0.8218,0.3929,0.8306,0.3966,0.8389,0.401,0.8468,0.4061,0.8542,0.4118,0.861,0.4181,0.8674,0.425,0.8731,0.4325,0.8782,0.4403,0.8826,0.4487,0.8863,0.4574,0.8892,0.4666,0.8914,0.476,0.8927,0.4857,0.8931,0.4957,0.8927,0.5057,0.8914,0.5154,0.8892,0.5249,0.8863,0.534,0.8826,0.5427,0.8782,0.551,0.8731,0.5589,0.8674,0.5663,0.861,0.5731,0.8542,0.5795,0.8468,0.5852,0.8389,0.5902,0.8306,0.5946,0.8218,0.5983,0.8128,0.6012,0.8033,0.6034,0.7937,0.6047,0.7837,0.6051,0.774,0.6051,0.7644,0.6051,0.7547,0.6051,0.745,0.6051,0.7354,0.6051,0.7257,0.6051,0.716,0.6051,0.7064,0.6051,0.6967,0.6051,0.687,0.6051,0.6774,0.6051,0.6677,0.6051,0.658,0.6051,0.6484,0.6051,0.6387,0.6051,0.629,0.6051,0.6193,0.6051,0.6097,0.6051,0.6,0.6051,0.5903,0.6051,0.5807,0.6051,0.571,0.6051,0.5613,0.6051,0.5517,0.6051,0.542,0.6051,0.5323,0.6047,0.5228,0.6035,0.5135,0.6014,0.5045,0.5984,0.4957,0.5946,0.4887,0.591,0.482,0.587,0.4756,0.5825,0.4694,0.5774,0.4628,0.5711,0.4568,0.5643,0.4514,0.557,0.4466,0.5493,0.4424,0.5412,0.439,0.5327,0.4362,0.5239,0.4342,0.5148,0.433,0.5054,0.4326,0.4957,0.433,0.4861,0.4342,0.4766,0.4362,0.4675,0.439,0.4586,0.4424,0.4501,0.4466,0.442,0.4514,0.4342,0.4568,0.4269,0.4628,0.4201,0.4694,0.4137,0.4628,0.4123,0.4562,0.4114,0.4494,0.4111,0.44,0.4111,0.4305,0.4111,0.421,0.4111,0.4116,0.4111,0.4021,0.4111,0.3927,0.4111,0.3832,0.4111,0.3737,0.4111,0.3643,0.4111,0.3602,0.4199,0.3566,0.4288,0.3535,0.4379,0.3509,0.4471,0.3487,0.4565,0.347,0.4661,0.3458,0.4758,0.3451,0.4857,0.3449,0.4957,0.3451,0.5057,0.3458,0.5156,0.347,0.5254,0.3487,0.535,0.3509,0.5444,0.3535,0.5536,0.3566,0.5626,0.3602,0.5714,0.3643,0.58,0.3681,0.5887,0.3727,0.597,0.3777,0.6051,0.3833,0.6131,0.3893,0.6207,0.3957,0.628,0.4024,0.6351,0.4094,0.6418,0.4168,0.6481,0.4245,0.6541,0.4325,0.6597,0.4408,0.6649,0.4493,0.6698,0.4581,0.6741,0.4672,0.6781,0.4765,0.6816,0.486,0.6846,0.4957,0.6871,0.5048,0.6893,0.5139,0.6909,0.5232,0.692,0.5325,0.6926,0.542,0.6929,0.5517,0.6929,0.5613,0.6929,0.571,0.6929,0.5807,0.6929,0.5903,0.6929,0.6,0.6929,0.6097,0.6929,0.6193,0.6929,0.629,0.6929,0.6387,0.6929,0.6484,0.6929,0.658,0.6929,0.6677,0.6929,0.6774,0.6929,0.687,0.6929,0.6967,0.6929,0.7064,0.6929,0.716,0.6929,0.7257,0.6929,0.7354,0.6929,0.745,0.6929,0.7547,0.6929,0.7644,0.6929,0.774,0.6929,0.7837,0.6929,0.7942,0.6926,0.8045,0.6918,0.8146,0.6904,0.8246,0.6886,0.8344,0.6862,0.844,0.6834,0.8534,0.6801,0.8626,0.6763,0.8715,0.6721,0.8802,0.6675,0.8887,0.6625,0.8968,0.657,0.9047,0.6512,0.9123,0.645,0.9195,0.6384,0.9264,0.6315,0.933,0.6243,0.9392,0.6167,0.945,0.6088,0.9505,0.6007,0.9555,0.5922,0.9601,0.5835,0.9643,0.5746,0.9681,0.5654,0.9714,0.556,0.9742,0.5464,0.9766,0.5366,0.9784,0.5266,0.9798,0.5165,0.9806,0.5062,0.9809,0.4957,0.9806,0.4853,0.9798,0.475,0.9784,0.4648,0.9766,0.4548,0.9742,0.445,0.9714,0.4354,0.9681,0.426,0.9643,0.4168,0.9601,0.4078,0.9555,0.3991,0.9505,0.3907,0.945,0.3825,0.9392,0.3746,0.933,0.367,0.9264,0.3598,0.9195,0.3529,0.9123,0.3463,0.9047,0.3401,0.8968,0.3342,0.8887,0.3288,0.8802,0.3237,0.8715,0.3191,0.8626,0.3149,0.8534,0.3111,0.844,0.3078,0.8344,0.3049,0.8246,0.3026,0.8146,0.3007,0.8045,0.2994,0.7942,0.2986]],
        unlinked: [[0.4809,0.386,0.4907,0.386,0.5005,0.386,0.5103,0.386,0.5201,0.386,0.5299,0.386,0.5397,0.386,0.5495,0.386,0.5593,0.386,0.5691,0.386,0.579,0.386,0.5888,0.386,0.5986,0.386,0.6084,0.386,0.6182,0.386,0.628,0.386,0.6378,0.386,0.6476,0.386,0.6574,0.386,0.6672,0.386,0.677,0.386,0.6869,0.386,0.6967,0.386,0.7065,0.386,0.7163,0.386,0.7261,0.386,0.7359,0.386,0.7457,0.386,0.7557,0.3864,0.7654,0.3878,0.7748,0.3899,0.7839,0.3929,0.7926,0.3966,0.801,0.401,0.8089,0.4061,0.8163,0.4118,0.8232,0.4181,0.8295,0.425,0.8353,0.4325,0.8404,0.4403,0.8448,0.4487,0.8485,0.4574,0.8515,0.4666,0.8537,0.476,0.855,0.4857,0.8554,0.4957,0.855,0.5057,0.8537,0.5154,0.8515,0.5249,0.8485,0.534,0.8448,0.5427,0.8404,0.551,0.8353,0.5589,0.8295,0.5663,0.8232,0.5731,0.8163,0.5795,0.8089,0.5852,0.801,0.5902,0.7926,0.5946,0.7839,0.5983,0.7748,0.6012,0.7654,0.6034,0.7557,0.6047,0.7457,0.6051,0.7371,0.6051,0.7284,0.6051,0.7198,0.6051,0.7111,0.6051,0.7024,0.6051,0.6938,0.6051,0.6851,0.6051,0.6918,0.6123,0.6985,0.6195,0.7051,0.6266,0.7118,0.6338,0.7185,0.641,0.7251,0.6481,0.7318,0.6553,0.7385,0.6625,0.7451,0.6696,0.7518,0.6768,0.7585,0.684,0.7651,0.6911,0.7754,0.6898,0.7854,0.688,0.7953,0.6857,0.805,0.683,0.8145,0.6797,0.8238,0.676,0.8328,0.6718,0.8416,0.6673,0.8501,0.6623,0.8583,0.6569,0.8663,0.6511,0.8739,0.6449,0.8812,0.6384,0.8882,0.6315,0.8948,0.6243,0.9011,0.6167,0.907,0.6089,0.9125,0.6008,0.9175,0.5924,0.9222,0.5837,0.9265,0.5747,0.9303,0.5656,0.9336,0.5562,0.9365,0.5465,0.9388,0.5367,0.9407,0.5267,0.942,0.5165,0.9429,0.5062,0.9431,0.4957,0.9429,0.4856,0.9421,0.4756,0.9409,0.4657,0.9391,0.456,0.9369,0.4464,0.9343,0.4371,0.9311,0.4279,0.9276,0.4189,0.9236,0.4102,0.9193,0.4017,0.9145,0.3934,0.9094,0.3854,0.9039,0.3777,0.898,0.3702,0.8918,0.363,0.8852,0.3562,0.8784,0.3496,0.8712,0.3434,0.8638,0.3376,0.856,0.3321,0.848,0.3269,0.8397,0.3222,0.8312,0.3178,0.8225,0.3138,0.8135,0.3103,0.8044,0.3072,0.795,0.3045,0.7855,0.3023,0.7757,0.3006,0.7659,0.2993,0.7559,0.2985,0.7457,0.2983,0.7358,0.2983,0.7259,0.2983,0.716,0.2983,0.7061,0.2983,0.6962,0.2983,0.6863,0.2983,0.6763,0.2983,0.6664,0.2983,0.6565,0.2983,0.6466,0.2983,0.6367,0.2983,0.6268,0.2983,0.6169,0.2983,0.607,0.2983,0.5971,0.2983,0.5872,0.2983,0.5772,0.2983,0.5673,0.2983,0.5574,0.2983,0.5475,0.2983,0.5376,0.2983,0.5277,0.2983,0.5178,0.2983,0.5079,0.2983,0.498,0.2983,0.488,0.2983,0.4781,0.2983,0.4682,0.2983,0.4583,0.2983,0.4484,0.2983,0.4385,0.2983,0.4286,0.2983,0.4187,0.2983,0.4088,0.2983,0.3989,0.2983,0.4052,0.305,0.4115,0.3118,0.4178,0.3185,0.4241,0.3253,0.4304,0.332,0.4367,0.3388,0.443,0.3455,0.4493,0.3523,0.4556,0.359,0.4619,0.3658,0.4682,0.3725,0.4745,0.3793], [0.4971,0.6051,0.4875,0.6051,0.4778,0.6051,0.4681,0.6051,0.4584,0.6051,0.4487,0.6051,0.4391,0.6051,0.4294,0.6051,0.4197,0.6051,0.41,0.6051,0.4003,0.6051,0.3906,0.6051,0.381,0.6051,0.3713,0.6051,0.3616,0.6051,0.3519,0.6051,0.3422,0.6051,0.3326,0.6051,0.3229,0.6051,0.3132,0.6051,0.3035,0.6051,0.2938,0.6051,0.2842,0.6051,0.2745,0.6051,0.2648,0.6051,0.2551,0.6051,0.2454,0.6051,0.2355,0.6047,0.2258,0.6034,0.2164,0.6012,0.2073,0.5983,0.1986,0.5946,0.1903,0.5902,0.1824,0.5851,0.175,0.5794,0.1681,0.573,0.1618,0.5662,0.1561,0.5588,0.151,0.5509,0.1466,0.5426,0.1429,0.5338,0.1399,0.5248,0.1378,0.5153,0.1364,0.5057,0.136,0.4957,0.1364,0.4858,0.1378,0.4761,0.1399,0.4667,0.1429,0.4576,0.1466,0.4488,0.151,0.4405,0.1561,0.4326,0.1618,0.4252,0.1681,0.4182,0.175,0.4119,0.1824,0.4062,0.1903,0.401,0.1986,0.3966,0.2073,0.3929,0.2164,0.3899,0.2258,0.3878,0.2355,0.3865,0.2454,0.386,0.2549,0.386,0.2643,0.386,0.2737,0.386,0.2831,0.386,0.2926,0.386,0.286,0.379,0.2794,0.3719,0.2729,0.3649,0.2663,0.3578,0.2597,0.3508,0.2531,0.3437,0.2466,0.3367,0.24,0.3296,0.2334,0.3226,0.2269,0.3155,0.2203,0.3085,0.2137,0.3014,0.2038,0.3033,0.194,0.3057,0.1844,0.3086,0.175,0.3119,0.1659,0.3157,0.157,0.3199,0.1483,0.3245,0.1399,0.3296,0.1317,0.335,0.1239,0.3408,0.1164,0.347,0.1091,0.3535,0.1023,0.3604,0.09571,0.3676,0.08953,0.3751,0.08372,0.383,0.07829,0.3911,0.07326,0.3995,0.06865,0.4081,0.06446,0.417,0.06071,0.4262,0.05742,0.4356,0.0546,0.4451,0.05226,0.4549,0.05042,0.4649,0.04908,0.475,0.04827,0.4853,0.048,0.4957,0.04827,0.5062,0.04909,0.5165,0.05043,0.5267,0.05228,0.5367,0.05463,0.5465,0.05746,0.5561,0.06076,0.5655,0.06452,0.5747,0.06873,0.5837,0.07336,0.5924,0.07841,0.6008,0.08385,0.609,0.08969,0.6168,0.0959,0.6244,0.1025,0.6316,0.1094,0.6385,0.1166,0.6451,0.1242,0.6513,0.1321,0.6571,0.1403,0.6625,0.1487,0.6676,0.1574,0.6722,0.1664,0.6764,0.1756,0.6801,0.185,0.6834,0.1946,0.6863,0.2045,0.6886,0.2145,0.6904,0.2246,0.6918,0.235,0.6926,0.2454,0.6929,0.2552,0.6929,0.265,0.6929,0.2748,0.6929,0.2847,0.6929,0.2945,0.6929,0.3043,0.6929,0.3141,0.6929,0.3239,0.6929,0.3337,0.6929,0.3435,0.6929,0.3533,0.6929,0.3631,0.6929,0.3729,0.6929,0.3827,0.6929,0.3925,0.6929,0.4023,0.6929,0.4121,0.6929,0.4219,0.6929,0.4318,0.6929,0.4416,0.6929,0.4514,0.6929,0.4612,0.6929,0.471,0.6929,0.4808,0.6929,0.4906,0.6929,0.5004,0.6929,0.5102,0.6929,0.52,0.6929,0.5298,0.6929,0.5396,0.6929,0.5494,0.6929,0.5592,0.6929,0.5691,0.6929,0.5789,0.6929,0.572,0.6855,0.5652,0.6782,0.5584,0.6709,0.5516,0.6636,0.5448,0.6563,0.538,0.649,0.5312,0.6417,0.5244,0.6344,0.5176,0.6271,0.5108,0.6198,0.504,0.6125], [0.1287,0.1026,0.1341,0.09833,0.1402,0.09493,0.1466,0.09251,0.1534,0.09114,0.1603,0.09083,0.1671,0.09162,0.1738,0.09346,0.1801,0.09632,0.1858,0.1001,0.1909,0.1048,0.8642,0.8267,0.8685,0.8322,0.8719,0.8382,0.8743,0.8446,0.8757,0.8514,0.876,0.8583,0.8752,0.8652,0.8733,0.8718,0.8705,0.8781,0.8667,0.8838,0.862,0.8889,0.8622,0.8887,0.8568,0.893,0.8508,0.8964,0.8443,0.8989,0.8376,0.9002,0.8307,0.9005,0.8238,0.8998,0.8171,0.8979,0.8109,0.895,0.8051,0.8912,0.8,0.8866,0.1268,0.1646,0.1225,0.1592,0.1191,0.1532,0.1167,0.1467,0.1153,0.14,0.115,0.1331,0.1158,0.1262,0.1176,0.1196,0.1205,0.1133,0.1243,0.1075,0.129,0.1024]]
    };

    // ---------------------------------------------------------------
    //  Theme + small custom controls
    // ---------------------------------------------------------------

    // Draws one of the vector icons into a box (sharp at any display scaling)
    function drawIcon(gr, shapes, x0, y0, size, col) {
        var br = gr.newBrush(gr.BrushType.SOLID_COLOR, col);
        for (var i = 0; i < shapes.length; i++) {
            var pts = shapes[i];
            gr.newPath();
            gr.moveTo(x0 + pts[0] * size, y0 + pts[1] * size);
            for (var k = 2; k < pts.length; k += 2) gr.lineTo(x0 + pts[k] * size, y0 + pts[k + 1] * size);
            gr.closePath();
            gr.fillPath(br);
        }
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
        var live = isLive(sw);
        var on = sw.value;
        var outline, track, knob;
        if (!live) {                       // unavailable: flat dark grey, clearly "off limits"
            outline = [0.36, 0.36, 0.36, 1];
            track   = [0.24, 0.24, 0.24, 1];
            knob    = [0.36, 0.36, 0.36, 1];
        } else if (on) {
            outline = [0.16, 0.52, 0.96, 1];
            track   = [0.16, 0.52, 0.96, 1];
            knob    = [1, 1, 1, 1];
        } else {
            outline = [0.88, 0.88, 0.88, 1];
            track   = [0.22, 0.22, 0.22, 1];
            knob    = [0.88, 0.88, 0.88, 1];
        }
        function pill(x, y, w, h, col) {
            var br = gr.newBrush(gr.BrushType.SOLID_COLOR, col);
            gr.newPath(); gr.ellipsePath(x, y, h, h); gr.fillPath(br);
            gr.newPath(); gr.ellipsePath(x + w - h, y, h, h); gr.fillPath(br);
            gr.newPath(); gr.rectPath(x + h / 2, y, w - h, h); gr.fillPath(br);
        }
        var t = 2.5;
        pill(0, 0, W, H, outline);
        pill(t, t, W - 2 * t, H - 2 * t, track);
        var d = H - 2 * t - 5;
        var kx = on ? (W - t - 2.5 - d) : (t + 2.5);
        gr.newPath(); gr.ellipsePath(kx, t + 2.5, d, d);
        gr.fillPath(gr.newBrush(gr.BrushType.SOLID_COLOR, knob));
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
        var lastFlip = 0;
        function flip() {
            if (!isLive(sw)) return;
            var now = new Date().getTime();
            if (now - lastFlip < 250) return;
            lastFlip = now;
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
                       "Left", "Center", "Right",
                       "Bottom left", "Bottom", "Bottom right"];
    var FIT_LABELS = ["No fit", "Fit inside", "Stretch", "Fill width", "Fill height"];
    var FIT_TIPS = "No fit: artwork keeps its size\n" +
                   "Fit inside: as big as fits, proportions kept\n" +
                   "Stretch: fills the artboard, distorts\n" +
                   "Fill width / Fill height: proportions kept, may overflow";

    function fmt(v) {
        var r = Math.round(v * 1000) / 1000;
        return String(r);
    }
    function readNum(edit, fallback) {
        var n = parseFloat(String(edit.text).replace(",", "."));
        return isNaN(n) ? fallback : n;
    }

    // 3 × 3 dot picker for the artwork position
    function addAlignPicker(parent, value, onChange) {
        var CELL = 30, SIZE = CELL * 3;
        var g = parent.add("group");
        g.preferredSize = g.minimumSize = g.maximumSize = [SIZE, SIZE];
        g.value = value;
        g.onDraw = function () {
            var gr = this.graphics;
            var live = isLive(this);
            var fg = live ? [0.85, 0.85, 0.85, 1] : [0.36, 0.36, 0.36, 1];
            var accent = live ? [0.16, 0.52, 0.96, 1] : [0.36, 0.36, 0.36, 1];
            gr.newPath();
            gr.rectPath(1, 1, SIZE - 2, SIZE - 2);
            gr.strokePath(gr.newPen(gr.PenType.SOLID_COLOR, fg, 1.5));
            for (var i = 0; i < 9; i++) {
                var cx = CELL / 2 + (i % 3) * CELL, cy = CELL / 2 + Math.floor(i / 3) * CELL;
                var d = (i === this.value) ? 16 : 7;
                gr.newPath();
                gr.ellipsePath(cx - d / 2, cy - d / 2, d, d);
                gr.fillPath(gr.newBrush(gr.BrushType.SOLID_COLOR, i === this.value ? accent : fg));
            }
        };
        g.addEventListener("mousedown", function (e) {
            if (!isLive(g)) return;
            var c = Math.max(0, Math.min(2, Math.floor(e.clientX / CELL)));
            var r = Math.max(0, Math.min(2, Math.floor(e.clientY / CELL)));
            g.value = r * 3 + c;
            redraw(g);
            if (onChange) onChange(g.value);
        });
        return g;
    }

    function showDialog(S0) {
        var S = clone(S0);
        var unit = UNITS[unitIndex(S.unit)];
        var unitLabels = [];
        var drawn = [];      // custom-drawn controls to repaint when things enable/disable
        allToggles = [];

        var bigFont, boldFont;
        try { bigFont = ScriptUI.newFont("dialog", "REGULAR", 15); } catch (e) {}
        try { boldFont = ScriptUI.newFont("dialog", "BOLD", 15); } catch (e) {}

        var w = new Window("dialog", "Create Individual Artboards");
        w.orientation = "column";
        w.alignChildren = ["fill", "top"];
        w.spacing = 14;
        w.margins = [22, 20, 22, 18];

        // Dropdowns get their font BEFORE their items, so the list is sized to its content
        function addDropdown(parent, items, selIdx) {
            var dd = parent.add("dropdownlist");
            if (bigFont) { try { dd.graphics.font = bigFont; } catch (e) {} }
            for (var k = 0; k < items.length; k++) dd.add("item", items[k]);
            dd.selection = selIdx;
            return dd;
        }
        // One section: bold title on the left, controls on the right
        var titles = [];
        function section(title) {
            var r = w.add("group");
            r.orientation = "row";
            r.alignChildren = ["left", "top"];
            r.spacing = 16;
            var t = r.add("statictext", undefined, title);
            t.preferredSize.width = 100;
            titles.push(t);
            var body = r.add("group");
            body.orientation = "column";
            body.alignChildren = ["left", "center"];
            body.spacing = 10;
            return body;
        }
        function divider() {
            var d = w.add("panel");
            d.alignment = ["fill", "top"];
            d.margins = 0;
            d.preferredSize.height = 2;
            d.minimumSize.height = 2;
            d.maximumSize.height = 2;
        }
        function numField(parent, chars, tip) {
            var e = parent.add("edittext", undefined, "");
            e.characters = chars;
            if (tip) e.helpTip = tip;
            return e;
        }

        // --- Size --------------------------------------------------
        var sSize = section("Size");
        var gModes = sSize.add("group");
        gModes.spacing = 18;
        var rLargest = gModes.add("radiobutton", undefined, "Largest");
        var rFixed   = gModes.add("radiobutton", undefined, "Custom");
        var rFit     = gModes.add("radiobutton", undefined, "Fit to artwork");
        rLargest.helpTip = "Every artboard gets the size of the widest and tallest artwork";
        rFixed.helpTip = "Every artboard gets the size you type in";
        rFit.helpTip = "Each artboard hugs its own artwork";
        rLargest.value = (S.sizeMode === "largest");
        rFixed.value   = (S.sizeMode === "fixed");
        rFit.value     = (S.sizeMode === "fit");

        var gCustom = sSize.add("group");
        gCustom.orientation = "column";
        gCustom.alignChildren = ["left", "center"];
        gCustom.spacing = 8;
        var gWH = gCustom.add("group");
        gWH.spacing = 6;
        gWH.add("statictext", undefined, "W");
        var eW = numField(gWH, 6, "Width");
        gWH.add("statictext", undefined, "×  H");
        var eH = numField(gWH, 6, "Height");
        unitLabels.push(gWH.add("statictext", undefined, "mmmm"));
        var gFitRow = gCustom.add("group");
        gFitRow.spacing = 14;
        var fitIdx = 0;
        for (var fi = 0; fi < ENUMS.fitMode.length; fi++) if (ENUMS.fitMode[fi] === S.fitMode) fitIdx = fi;
        var ddFit = addDropdown(gFitRow, FIT_LABELS, fitIdx);
        ddFit.helpTip = FIT_TIPS;
        var tStroke = addToggle(gFitRow, "Scale strokes", "", S.scaleStrokes);

        divider();

        // --- Position ---------------------------------------------
        var sPos = section("Position");
        var gPos = sPos.add("group");
        gPos.spacing = 14;
        gPos.alignChildren = ["left", "center"];
        var lAlign;
        var picker = addAlignPicker(gPos, S.align, function (v) {
            S.align = v;
            lAlign.text = ALIGN_NAMES[v];
        });
        drawn.push(picker);
        lAlign = gPos.add("statictext", undefined, "Bottom right...");
        lAlign.text = ALIGN_NAMES[S.align];

        divider();

        // --- Padding (+ shape, link in the middle) -----------------
        var sPad = section("Padding");
        var gPadRow = sPad.add("group");
        gPadRow.spacing = 24;
        gPadRow.alignChildren = ["left", "center"];

        var gPlus = gPadRow.add("group");
        gPlus.orientation = "column";
        gPlus.alignChildren = ["center", "center"];
        gPlus.spacing = 6;
        var eT = numField(gPlus, 5, "Top");
        var gMid = gPlus.add("group");
        gMid.alignChildren = ["center", "center"];
        gMid.spacing = 8;
        var eL = numField(gMid, 5, "Left");

        // Link icon: drawn by the script itself, one click = one swap
        var linked = S.padLinked;
        var gLink = gMid.add("group");
        gLink.preferredSize = gLink.minimumSize = gLink.maximumSize = [34, 34];
        gLink.onDraw = function () {
            try { drawIcon(this.graphics, linked ? ICONS.linked : ICONS.unlinked, 2, 2, 30, [0.88, 0.88, 0.88, 1]); } catch (e) {}
        };
        function showLink() {
            gLink.helpTip = linked ? "Linked - click to unlink" : "Unlinked - click to link all four sides";
            redraw(gLink);
        }
        var lastLink = 0;
        gLink.addEventListener("mousedown", function () {
            var now = new Date().getTime();
            if (now - lastLink < 250) return;      // Windows can report one click twice
            lastLink = now;
            linked = !linked;
            if (linked) { eR.text = eT.text; eB.text = eT.text; eL.text = eT.text; }
            showLink();
        });

        var eR = numField(gMid, 5, "Right");
        var eB = numField(gPlus, 5, "Bottom");

        var padEdits = [eT, eR, eB, eL];
        for (var pe = 0; pe < padEdits.length; pe++) {
            padEdits[pe].onChanging = function () {
                if (!linked) return;
                for (var k = 0; k < padEdits.length; k++) {
                    if (padEdits[k] !== this) padEdits[k].text = this.text;
                }
            };
        }

        var ulist = [];
        for (var u = 0; u < UNITS.length; u++) ulist.push(UNITS[u].label);
        var ddU = addDropdown(gPadRow, ulist, unitIndex(S.unit));
        ddU.helpTip = "Units for padding, custom size and gap";

        divider();

        // --- Measure ----------------------------------------------
        var sMeas = section("Measure");
        var tVis = addToggle(sMeas, "Visible bounds", "includes stroke widths", S.visibleBounds);

        divider();

        // --- Grid -------------------------------------------------
        var sGrid = section("Grid");
        var gGrid1 = sGrid.add("group");
        gGrid1.spacing = 6;
        gGrid1.alignChildren = ["left", "center"];
        gGrid1.add("statictext", undefined, "Columns");
        var eCols = numField(gGrid1, 4, "Type a number, or leave it on Auto");
        eCols.text = S.cols > 0 ? String(S.cols) : "Auto";
        var sp = gGrid1.add("statictext", undefined, "");
        sp.preferredSize.width = 14;
        gGrid1.add("statictext", undefined, "Gap");
        var eGap = numField(gGrid1, 5, "Space between artboards");
        unitLabels.push(gGrid1.add("statictext", undefined, "mmmm"));
        var gGrid2 = sGrid.add("group");
        gGrid2.spacing = 6;
        gGrid2.alignChildren = ["left", "center"];
        gGrid2.add("statictext", undefined, "Existing artboards");
        var ddEx = addDropdown(gGrid2, ["Keep", "Replace"], S.existing === "replace" ? 1 : 0);
        ddEx.helpTip = "Keep: new artboards go below the current ones\nReplace: the current artboards are removed";

        // --- Buttons ----------------------------------------------
        var gBtn = w.add("group");
        gBtn.alignment = ["right", "top"];
        gBtn.margins = [0, 6, 0, 0];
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
            gCustom.enabled = fixed;
            tStroke.enabled = fixed && ddFit.selection.index !== 0;
            gPos.enabled = !rFit.value;
            for (var k = 0; k < allToggles.length; k++) redraw(allToggles[k]);
            for (k = 0; k < drawn.length; k++) redraw(drawn[k]);
        }
        rLargest.onClick = refresh;
        rFixed.onClick = refresh;
        rFit.onClick = refresh;
        ddFit.onChange = refresh;

        // --- Fonts: everything 15 pt, section titles bold ---------
        function setFonts(c) {
            if (bigFont && c.type !== "dropdownlist") { try { c.graphics.font = bigFont; } catch (e) {} }
            if (c.children) for (var k = 0; k < c.children.length; k++) setFonts(c.children[k]);
        }
        setFonts(w);
        if (boldFont) for (var ti = 0; ti < titles.length; ti++) { try { titles[ti].graphics.font = boldFont; } catch (e) {} }

        w.onShow = function () { showLink(); refresh(); };
        showLink();
        refresh();

        if (w.show() !== 1) return null;

        // --- Collect results --------------------------------------
        readLengths();
        S.unit = UNITS[ddU.selection.index].key;
        S.sizeMode = rLargest.value ? "largest" : (rFixed.value ? "fixed" : "fit");
        S.fitMode = ENUMS.fitMode[ddFit.selection.index];
        S.scaleStrokes = tStroke.getValue();
        S.align = picker.value;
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
            alert("Open a document first.");
            return;
        }
        var doc = app.activeDocument;
        var sel = doc.selection;

        // Typing live text -> don't touch anything; the .ahk types § instead
        if (isTextEditing(sel)) { setResult("TEXT"); return; }

        if (!sel || sel.length === 0) {
            alert("Select some artwork first, then press Shift + 0.");
            return;
        }

        // Always ask, starting from the last-used settings
        var S = showDialog(loadSettings().s);
        if (!S) return;
        saveSettings(S);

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
