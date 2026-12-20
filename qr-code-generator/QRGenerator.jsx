#target illustrator
/*
    QR Generator for Adobe Illustrator  -  v1.0
    ------------------------------------------------
    Generates static QR codes as clean vector artwork.

    Content types: web link, text, phone, email, SMS, Wi-Fi,
                   contact card (vCard), map location, calendar event
    Styles:        square / rounded / dot modules, square / rounded / circle eyes,
                   custom colours, background, logo space in the middle
    Purposes:      Print (K100 black in CMYK docs) or Laser engraving
                   (RGB 0,0,0 fill, no stroke, optional green cut outline)
    Placement:     centre of the active artboard at a size in mm,
                   or fitted into a selected placeholder object

    Everything is generated locally - no internet needed.
    Works in Large Canvas documents too (sizes are stored at 1/10 there).
    Settings are remembered between runs (except Wi-Fi passwords) in
    %AppData%\QRGenerator\settings.txt
*/
(function () {

// ===== QR CORE START =====
var QR = (function () {

    var ECC_PER_BLOCK = {
        L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
        Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
    };
    var NUM_BLOCKS = {
        L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
        M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
        Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
        H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
    };
    var FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
    var ECL_ORDER = ["L", "M", "Q", "H"];
    var MODE_NUMERIC = { bits: 1, cc: [10, 12, 14], name: "numeric" };
    var MODE_ALNUM = { bits: 2, cc: [9, 11, 13], name: "alphanumeric" };
    var MODE_BYTE = { bits: 4, cc: [8, 16, 16], name: "byte" };
    var ALNUM_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

    function appendBits(val, len, arr) {
        for (var i = len - 1; i >= 0; i--) arr.push((val >>> i) & 1);
    }
    function getBit(x, i) { return ((x >>> i) & 1) !== 0; }

    function utf8Bytes(str) {
        var out = [], i, c, d, cp;
        for (i = 0; i < str.length; i++) {
            c = str.charCodeAt(i);
            if (c < 0x80) {
                out.push(c);
            } else if (c < 0x800) {
                out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
            } else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length &&
                       (d = str.charCodeAt(i + 1)) >= 0xDC00 && d <= 0xDFFF) {
                cp = ((c - 0xD800) << 10) + (d - 0xDC00) + 0x10000;
                i++;
                out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
            } else {
                if (c >= 0xD800 && c <= 0xDFFF) c = 0xFFFD; // lone surrogate
                out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
            }
        }
        return out;
    }

    function makeSegment(text) {
        var bits = [], i, n, bytes;
        if (/^[0-9]*$/.test(text)) {
            for (i = 0; i < text.length; i += n) {
                n = Math.min(3, text.length - i);
                appendBits(parseInt(text.substr(i, n), 10), n * 3 + 1, bits);
            }
            return { mode: MODE_NUMERIC, numChars: text.length, bits: bits };
        }
        if (/^[0-9A-Z $%*+\-.\/:]*$/.test(text)) {
            for (i = 0; i + 2 <= text.length; i += 2) {
                appendBits(ALNUM_CHARS.indexOf(text.charAt(i)) * 45 + ALNUM_CHARS.indexOf(text.charAt(i + 1)), 11, bits);
            }
            if (i < text.length) appendBits(ALNUM_CHARS.indexOf(text.charAt(i)), 6, bits);
            return { mode: MODE_ALNUM, numChars: text.length, bits: bits };
        }
        bytes = utf8Bytes(text);
        for (i = 0; i < bytes.length; i++) appendBits(bytes[i], 8, bits);
        return { mode: MODE_BYTE, numChars: bytes.length, bits: bits };
    }

    function ccBits(mode, ver) { return mode.cc[ver < 10 ? 0 : (ver < 27 ? 1 : 2)]; }

    function totalBits(seg, ver) {
        var cc = ccBits(seg.mode, ver);
        if (seg.numChars >= (1 << cc)) return Infinity;
        return 4 + cc + seg.bits.length;
    }

    function numRawDataModules(ver) {
        var result = (16 * ver + 128) * ver + 64, numAlign;
        if (ver >= 2) {
            numAlign = Math.floor(ver / 7) + 2;
            result -= (25 * numAlign - 10) * numAlign - 55;
            if (ver >= 7) result -= 36;
        }
        return result;
    }

    function numDataCodewords(ver, ecl) {
        return Math.floor(numRawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver];
    }

    // ---- Reed-Solomon over GF(2^8) ----
    function rsMul(x, y) {
        var z = 0, i;
        for (i = 7; i >= 0; i--) {
            z = (z << 1) ^ ((z >>> 7) * 0x11D);
            z ^= ((y >>> i) & 1) * x;
        }
        return z;
    }
    function rsDivisor(degree) {
        var result = [], i, j, root = 1;
        for (i = 0; i < degree; i++) result.push(0);
        result[degree - 1] = 1;
        for (i = 0; i < degree; i++) {
            for (j = 0; j < result.length; j++) {
                result[j] = rsMul(result[j], root);
                if (j + 1 < result.length) result[j] ^= result[j + 1];
            }
            root = rsMul(root, 0x02);
        }
        return result;
    }
    function rsRemainder(data, divisor) {
        var result = [], i, j, factor;
        for (i = 0; i < divisor.length; i++) result.push(0);
        for (i = 0; i < data.length; i++) {
            factor = data[i] ^ result.shift();
            result.push(0);
            for (j = 0; j < divisor.length; j++) result[j] ^= rsMul(divisor[j], factor);
        }
        return result;
    }

    function addEccAndInterleave(data, ver, ecl) {
        var numBlocks = NUM_BLOCKS[ecl][ver];
        var blockEccLen = ECC_PER_BLOCK[ecl][ver];
        var rawCodewords = Math.floor(numRawDataModules(ver) / 8);
        var numShortBlocks = numBlocks - rawCodewords % numBlocks;
        var shortBlockLen = Math.floor(rawCodewords / numBlocks);
        var blocks = [], div = rsDivisor(blockEccLen), k = 0, i, j, dat, len;
        for (i = 0; i < numBlocks; i++) {
            len = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
            dat = data.slice(k, k + len);
            k += len;
            var ecc = rsRemainder(dat, div);
            if (i < numShortBlocks) dat.push(0);
            blocks.push(dat.concat(ecc));
        }
        var result = [];
        for (i = 0; i < blocks[0].length; i++) {
            for (j = 0; j < blocks.length; j++) {
                if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(blocks[j][i]);
            }
        }
        return result;
    }

    function alignmentPositions(ver) {
        if (ver === 1) return [];
        var numAlign = Math.floor(ver / 7) + 2;
        var size = ver * 4 + 17;
        var step = (ver === 32) ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
        var result = [6], pos;
        for (pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
        return result;
    }

    function build(ver, ecl, dataCodewords) {
        var size = ver * 4 + 17;
        var modules = [], isFn = [], x, y, i, j;
        for (y = 0; y < size; y++) {
            modules.push([]); isFn.push([]);
            for (x = 0; x < size; x++) { modules[y].push(false); isFn[y].push(false); }
        }
        function setFn(x, y, dark) { modules[y][x] = dark; isFn[y][x] = true; }

        function drawFinder(cx, cy) {
            var dx, dy, dist, xx, yy;
            for (dy = -4; dy <= 4; dy++) {
                for (dx = -4; dx <= 4; dx++) {
                    dist = Math.max(Math.abs(dx), Math.abs(dy));
                    xx = cx + dx; yy = cy + dy;
                    if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist !== 2 && dist !== 4);
                }
            }
        }
        function drawAlign(cx, cy) {
            var dx, dy;
            for (dy = -2; dy <= 2; dy++)
                for (dx = -2; dx <= 2; dx++)
                    setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
        function drawFormat(mask) {
            var data = (FORMAT_BITS[ecl] << 3) | mask, rem = data, k, bits;
            for (k = 0; k < 10; k++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
            bits = ((data << 10) | rem) ^ 0x5412;
            for (k = 0; k <= 5; k++) setFn(8, k, getBit(bits, k));
            setFn(8, 7, getBit(bits, 6));
            setFn(8, 8, getBit(bits, 7));
            setFn(7, 8, getBit(bits, 8));
            for (k = 9; k < 15; k++) setFn(14 - k, 8, getBit(bits, k));
            for (k = 0; k < 8; k++) setFn(size - 1 - k, 8, getBit(bits, k));
            for (k = 8; k < 15; k++) setFn(8, size - 15 + k, getBit(bits, k));
            setFn(8, size - 8, true);
        }
        function drawVersion() {
            if (ver < 7) return;
            var rem = ver, k, bits, a, b, c;
            for (k = 0; k < 12; k++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
            bits = (ver << 12) | rem;
            for (k = 0; k < 18; k++) {
                c = getBit(bits, k);
                a = size - 11 + k % 3;
                b = Math.floor(k / 3);
                setFn(a, b, c);
                setFn(b, a, c);
            }
        }
        function applyMask(mask) {
            var inv;
            for (y = 0; y < size; y++) {
                for (x = 0; x < size; x++) {
                    switch (mask) {
                        case 0: inv = (x + y) % 2 === 0; break;
                        case 1: inv = y % 2 === 0; break;
                        case 2: inv = x % 3 === 0; break;
                        case 3: inv = (x + y) % 3 === 0; break;
                        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
                        case 5: inv = x * y % 2 + x * y % 3 === 0; break;
                        case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
                        default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0; break;
                    }
                    if (!isFn[y][x] && inv) modules[y][x] = !modules[y][x];
                }
            }
        }
        function addHistory(len, h) {
            if (h[0] === 0) len += size;
            h.pop();
            h.unshift(len);
        }
        function countPatterns(h) {
            var n = h[1];
            var core = n > 0 && h[2] === n && h[3] === n * 3 && h[4] === n && h[5] === n;
            return (core && h[0] >= n * 4 && h[6] >= n ? 1 : 0) + (core && h[6] >= n * 4 && h[0] >= n ? 1 : 0);
        }
        function terminateAndCount(runColor, runLen, h) {
            if (runColor) { addHistory(runLen, h); runLen = 0; }
            runLen += size;
            addHistory(runLen, h);
            return countPatterns(h);
        }
        function penalty() {
            var result = 0, a, b, runColor, run, hist, c, dark = 0, total, kk, pass;
            for (pass = 0; pass < 2; pass++) {
                for (a = 0; a < size; a++) {
                    runColor = false; run = 0; hist = [0, 0, 0, 0, 0, 0, 0];
                    for (b = 0; b < size; b++) {
                        c = pass === 0 ? modules[a][b] : modules[b][a];
                        if (c === runColor) {
                            run++;
                            if (run === 5) result += 3;
                            else if (run > 5) result++;
                        } else {
                            addHistory(run, hist);
                            if (!runColor) result += countPatterns(hist) * 40;
                            runColor = c;
                            run = 1;
                        }
                    }
                    result += terminateAndCount(runColor, run, hist) * 40;
                }
            }
            for (a = 0; a < size - 1; a++) {
                for (b = 0; b < size - 1; b++) {
                    c = modules[a][b];
                    if (c === modules[a][b + 1] && c === modules[a + 1][b] && c === modules[a + 1][b + 1]) result += 3;
                }
            }
            for (a = 0; a < size; a++) for (b = 0; b < size; b++) if (modules[a][b]) dark++;
            total = size * size;
            kk = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
            result += kk * 10;
            return result;
        }

        // function patterns
        for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
        drawFinder(3, 3); drawFinder(size - 4, 3); drawFinder(3, size - 4);
        var ap = alignmentPositions(ver), na = ap.length;
        for (i = 0; i < na; i++) {
            for (j = 0; j < na; j++) {
                if (!((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0))) drawAlign(ap[i], ap[j]);
            }
        }
        drawFormat(0);
        drawVersion();

        // data
        var all = addEccAndInterleave(dataCodewords, ver, ecl);
        var bitIdx = 0, right, vert, upward;
        for (right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (vert = 0; vert < size; vert++) {
                for (j = 0; j < 2; j++) {
                    x = right - j;
                    upward = ((right + 1) & 2) === 0;
                    y = upward ? size - 1 - vert : vert;
                    if (!isFn[y][x] && bitIdx < all.length * 8) {
                        modules[y][x] = getBit(all[bitIdx >>> 3], 7 - (bitIdx & 7));
                        bitIdx++;
                    }
                }
            }
        }

        // mask
        var best = 0, minP = Infinity, p, m;
        for (m = 0; m < 8; m++) {
            applyMask(m);
            drawFormat(m);
            p = penalty();
            if (p < minP) { minP = p; best = m; }
            applyMask(m);
        }
        applyMask(best);
        drawFormat(best);

        var centers = [];
        for (i = 0; i < na; i++) {
            for (j = 0; j < na; j++) {
                if (!((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0))) centers.push([ap[i], ap[j]]);
            }
        }
        return { version: ver, size: size, ecl: ecl, mask: best, modules: modules, isFunction: isFn, alignCenters: centers };
    }

    // text -> QR object. ecl: "L"|"M"|"Q"|"H". boost: raise ECC if it fits in the same size.
    function encode(text, ecl, boost) {
        var seg = makeSegment(text), ver, used, cap, e, i;
        for (ver = 1; ; ver++) {
            cap = numDataCodewords(ver, ecl) * 8;
            used = totalBits(seg, ver);
            if (used <= cap) break;
            if (ver >= 40) throw new Error("TOO_LONG");
        }
        if (boost) {
            for (i = 0; i < ECL_ORDER.length; i++) if (ECL_ORDER[i] === ecl) break;
            for (e = i + 1; e < ECL_ORDER.length; e++) {
                if (used <= numDataCodewords(ver, ECL_ORDER[e]) * 8) ecl = ECL_ORDER[e];
            }
        }
        var bits = [];
        appendBits(seg.mode.bits, 4, bits);
        appendBits(seg.numChars, ccBits(seg.mode, ver), bits);
        for (i = 0; i < seg.bits.length; i++) bits.push(seg.bits[i]);
        cap = numDataCodewords(ver, ecl) * 8;
        appendBits(0, Math.min(4, cap - bits.length), bits);
        appendBits(0, (8 - bits.length % 8) % 8, bits);
        for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) appendBits(pad, 8, bits);
        var bytes = [];
        for (i = 0; i < bits.length; i += 8) {
            var b = 0;
            for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
            bytes.push(b);
        }
        var q = build(ver, ecl, bytes);
        q.modeName = seg.mode.name;
        q.dataBytes = Math.ceil(seg.bits.length / 8);
        return q;
    }

    // Trace a boolean grid [y][x] into outline loops (grid units, y down).
    // Outer outlines run clockwise, holes counter-clockwise. Diagonal touches stay separate.
    function trace(grid, n) {
        var W = n + 1, edges = [], out = {}, x, y;
        function dark(xx, yy) { return xx >= 0 && yy >= 0 && xx < n && yy < n && grid[yy][xx]; }
        function add(x0, y0, x1, y1) {
            var idx = edges.length, k = y0 * W + x0;
            edges.push({ x0: x0, y0: y0, x1: x1, y1: y1, dx: x1 - x0, dy: y1 - y0, used: false });
            if (!out[k]) out[k] = [];
            out[k].push(idx);
        }
        for (y = 0; y < n; y++) {
            for (x = 0; x < n; x++) {
                if (!grid[y][x]) continue;
                if (!dark(x, y - 1)) add(x, y, x + 1, y);
                if (!dark(x + 1, y)) add(x + 1, y, x + 1, y + 1);
                if (!dark(x, y + 1)) add(x + 1, y + 1, x, y + 1);
                if (!dark(x - 1, y)) add(x, y + 1, x, y);
            }
        }
        var loops = [], s, e, E, cand, c, C, nextE, straight, left, rx, ry, pts, guard;
        for (s = 0; s < edges.length; s++) {
            if (edges[s].used) continue;
            pts = []; e = s; guard = 0;
            do {
                E = edges[e];
                E.used = true;
                pts.push([E.x0, E.y0]);
                cand = out[E.y1 * W + E.x1];
                rx = -E.dy; ry = E.dx;
                nextE = -1; straight = -1; left = -1;
                for (c = 0; c < cand.length; c++) {
                    C = edges[cand[c]];
                    if (C.dx === rx && C.dy === ry) nextE = cand[c];
                    else if (C.dx === E.dx && C.dy === E.dy) straight = cand[c];
                    else left = cand[c];
                }
                if (nextE < 0) nextE = straight >= 0 ? straight : left;
                e = nextE;
            } while (e !== s && ++guard < 1000000);
            var simp = [], L = pts.length, i, pp, q, r;
            for (i = 0; i < L; i++) {
                pp = pts[(i + L - 1) % L]; q = pts[i]; r = pts[(i + 1) % L];
                if ((q[0] - pp[0]) * (r[1] - q[1]) - (q[1] - pp[1]) * (r[0] - q[0]) !== 0) simp.push(q);
            }
            loops.push(simp);
        }
        return loops;
    }

    return { encode: encode, trace: trace, utf8Bytes: utf8Bytes };
})();
// ===== QR CORE END =====


// =====================================================================
//  Helpers
// =====================================================================
function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
function nl(s) { return String(s).replace(/\r\n|\r/g, "\n"); }
function mm2pt(v) { return v * 72 / 25.4; }
function pt2mm(v) { return v * 25.4 / 72; }
function num(s) { return parseFloat(String(s).replace(",", ".")); }
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function roundTo(v, d) { var f = Math.pow(10, d); return Math.round(v * f) / f; }

function percentEncode(str) {
    var bytes = QR.utf8Bytes(str), out = "", i, b, hex = "0123456789ABCDEF";
    for (i = 0; i < bytes.length; i++) {
        b = bytes[i];
        if ((b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || b === 45 || b === 46 || b === 95 || b === 126) {
            out += String.fromCharCode(b);
        } else {
            out += "%" + hex.charAt(b >> 4) + hex.charAt(b & 15);
        }
    }
    return out;
}
function escWifi(s) { return String(s).replace(/([\\;,:"])/g, "\\$1"); }
function escV(s) {
    return nl(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
function parseHex(s) {
    s = trim(s).replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return [parseInt(s.substr(0, 2), 16), parseInt(s.substr(2, 2), 16), parseInt(s.substr(4, 2), 16)];
}

// =====================================================================
//  Content types
// =====================================================================
var TYPES = [
    { id: "url", name: "Web link (URL)", fields: [
        { key: "url", label: "Web address", hint: "e.g. edinaspaper.hu - https:// is added if missing" }
    ]},
    { id: "text", name: "Plain text", fields: [
        { key: "text", label: "Text", multi: true }
    ]},
    { id: "tel", name: "Phone call", fields: [
        { key: "phone", label: "Phone number", hint: "e.g. +36 30 123 4567" }
    ]},
    { id: "email", name: "Email", fields: [
        { key: "emailTo", label: "Email address" },
        { key: "emailSubject", label: "Subject" },
        { key: "emailBody", label: "Message", multi: true }
    ]},
    { id: "sms", name: "SMS", fields: [
        { key: "smsNum", label: "Phone number" },
        { key: "smsMsg", label: "Message", multi: true }
    ]},
    { id: "wifi", name: "Wi-Fi login", fields: [
        { key: "wifiSsid", label: "Network name" },
        { key: "wifiPass", label: "Password", noSave: true },
        { key: "wifiSec", label: "Security", kind: "drop", items: ["WPA / WPA2 / WPA3", "WEP (old)", "No password"] },
        { key: "wifiHidden", label: "Hidden network", kind: "check" }
    ]},
    { id: "vcard", name: "Contact card (vCard)", fields: [
        { key: "vFirst", label: "First name" },
        { key: "vLast", label: "Last name" },
        { key: "vOrg", label: "Company" },
        { key: "vTitle", label: "Job title" },
        { key: "vMobile", label: "Mobile phone" },
        { key: "vWork", label: "Work phone" },
        { key: "vEmail", label: "Email" },
        { key: "vWeb", label: "Website" },
        { key: "vStreet", label: "Street" },
        { key: "vCity", label: "City" },
        { key: "vZip", label: "Postcode" },
        { key: "vCountry", label: "Country" },
        { key: "vNote", label: "Note" }
    ]},
    { id: "geo", name: "Map location", fields: [
        { key: "geoLat", label: "Latitude", hint: "e.g. 47.4979" },
        { key: "geoLon", label: "Longitude", hint: "e.g. 19.0402" },
        { key: "geoMaps", label: "Use a Google Maps link (opens on every phone)", kind: "check", def: true }
    ]},
    { id: "event", name: "Calendar event", fields: [
        { key: "evTitle", label: "Event title" },
        { key: "evDate", label: "Date (YYYY-MM-DD)" },
        { key: "evStart", label: "Start time (HH:MM)" },
        { key: "evEnd", label: "End time (HH:MM)", hint: "Empty = 1 hour" },
        { key: "evAllDay", label: "All-day event", kind: "check" },
        { key: "evLoc", label: "Location" },
        { key: "evDesc", label: "Description", multi: true }
    ]}
];

function buildPayload(typeIdx, v) {
    var t = TYPES[typeIdx], s, parts, i;
    function req(val, msg) { if (trim(val) === "") throw new Error(msg); return trim(val); }
    switch (t.id) {
        case "url":
            s = req(v.url, "Type a web address.");
            if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s)) s = "https://" + s;
            return { data: s, label: s };
        case "text":
            s = nl(v.text);
            if (trim(s) === "") throw new Error("Type some text.");
            return { data: s, label: s };
        case "tel":
            s = req(v.phone, "Type a phone number.").replace(/[\s\-\(\)\.\/]/g, "");
            if (!/^\+?[0-9*#]+$/.test(s)) throw new Error("The phone number can only contain digits and a leading +.");
            return { data: "tel:" + s, label: s };
        case "email":
            s = req(v.emailTo, "Type an email address.");
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) throw new Error("That email address doesn't look right.");
            parts = [];
            if (trim(v.emailSubject) !== "") parts.push("subject=" + percentEncode(trim(v.emailSubject)));
            if (trim(v.emailBody) !== "") parts.push("body=" + percentEncode(nl(v.emailBody)));
            return { data: "mailto:" + s + (parts.length ? "?" + parts.join("&") : ""), label: s };
        case "sms":
            s = req(v.smsNum, "Type a phone number.").replace(/[\s\-\(\)\.\/]/g, "");
            return { data: "SMSTO:" + s + ":" + nl(v.smsMsg), label: s };
        case "wifi":
            var ssid = req(v.wifiSsid, "Type the Wi-Fi network name.");
            var sec = ["WPA", "WEP", "nopass"][v.wifiSec];
            s = "WIFI:T:" + sec + ";S:" + escWifi(ssid) + ";";
            if (sec !== "nopass") {
                if (v.wifiPass === "") throw new Error("Type the Wi-Fi password (or choose 'No password').");
                s += "P:" + escWifi(v.wifiPass) + ";";
            }
            if (v.wifiHidden) s += "H:true;";
            return { data: s + ";", label: ssid };
        case "vcard":
            var first = trim(v.vFirst), last = trim(v.vLast), org = trim(v.vOrg);
            if (first === "" && last === "" && org === "") throw new Error("Type at least a name or a company.");
            var fn = trim(first + " " + last);
            if (fn === "") fn = org;
            parts = ["BEGIN:VCARD", "VERSION:3.0", "N:" + escV(last) + ";" + escV(first) + ";;;", "FN:" + escV(fn)];
            if (org) parts.push("ORG:" + escV(org));
            if (trim(v.vTitle)) parts.push("TITLE:" + escV(trim(v.vTitle)));
            if (trim(v.vMobile)) parts.push("TEL;TYPE=CELL:" + trim(v.vMobile));
            if (trim(v.vWork)) parts.push("TEL;TYPE=WORK:" + trim(v.vWork));
            if (trim(v.vEmail)) parts.push("EMAIL:" + trim(v.vEmail));
            if (trim(v.vWeb)) parts.push("URL:" + trim(v.vWeb));
            if (trim(v.vStreet) || trim(v.vCity) || trim(v.vZip) || trim(v.vCountry)) {
                parts.push("ADR;TYPE=WORK:;;" + escV(trim(v.vStreet)) + ";" + escV(trim(v.vCity)) + ";;" + escV(trim(v.vZip)) + ";" + escV(trim(v.vCountry)));
            }
            if (trim(v.vNote)) parts.push("NOTE:" + escV(trim(v.vNote)));
            parts.push("END:VCARD");
            return { data: parts.join("\r\n"), label: fn };
        case "geo":
            var lat = num(v.geoLat), lon = num(v.geoLon);
            if (isNaN(lat) || lat < -90 || lat > 90) throw new Error("Latitude must be a number between -90 and 90.");
            if (isNaN(lon) || lon < -180 || lon > 180) throw new Error("Longitude must be a number between -180 and 180.");
            s = roundTo(lat, 6) + "," + roundTo(lon, 6);
            return { data: v.geoMaps ? "https://maps.google.com/?q=" + s : "geo:" + s, label: s };
        case "event":
            var title = req(v.evTitle, "Type an event title.");
            var dm = /^\s*(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})\.?\s*$/.exec(v.evDate);
            if (!dm) throw new Error("Type the date like 2026-12-24.");
            var Y = +dm[1], Mo = +dm[2], D = +dm[3];
            var start, end, dStr;
            var stamp = function (d, withTime) {
                var r = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
                return withTime ? r + "T" + pad2(d.getHours()) + pad2(d.getMinutes()) + "00" : r;
            };
            parts = ["BEGIN:VEVENT", "SUMMARY:" + escV(title)];
            if (v.evAllDay) {
                start = new Date(Y, Mo - 1, D);
                end = new Date(Y, Mo - 1, D + 1);
                parts.push("DTSTART;VALUE=DATE:" + stamp(start, false));
                parts.push("DTEND;VALUE=DATE:" + stamp(end, false));
            } else {
                var sm = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(v.evStart);
                if (!sm) throw new Error("Type the start time like 18:30 (or tick All-day).");
                start = new Date(Y, Mo - 1, D, +sm[1], +sm[2]);
                if (trim(v.evEnd) === "") {
                    end = new Date(start.getTime() + 3600000);
                } else {
                    var em = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(v.evEnd);
                    if (!em) throw new Error("Type the end time like 20:00.");
                    end = new Date(Y, Mo - 1, D, +em[1], +em[2]);
                    if (end.getTime() <= start.getTime()) end = new Date(Y, Mo - 1, D + 1, +em[1], +em[2]);
                }
                parts.push("DTSTART:" + stamp(start, true));
                parts.push("DTEND:" + stamp(end, true));
            }
            if (start.getMonth() !== Mo - 1 || start.getDate() !== D) throw new Error("That date doesn't exist.");
            if (trim(v.evLoc)) parts.push("LOCATION:" + escV(trim(v.evLoc)));
            if (trim(v.evDesc)) parts.push("DESCRIPTION:" + escV(trim(v.evDesc)));
            parts.push("END:VEVENT");
            dStr = Y + "-" + pad2(Mo) + "-" + pad2(D);
            return { data: parts.join("\r\n"), label: title + " " + dStr };
    }
    throw new Error("Unknown type");
}

// Turns the QR + style options into the grid that actually gets drawn.
function makeDrawGrid(q, opt) {
    var n = q.size, g = [], x, y, gap, a;
    for (y = 0; y < n; y++) { g.push([]); for (x = 0; x < n; x++) g[y].push(q.modules[y][x]); }
    if (opt.gapFrac > 0) {
        gap = Math.round(n * opt.gapFrac);
        if (gap % 2 !== n % 2) gap++;
        a = (n - gap) / 2;
        for (y = a; y < a + gap; y++) for (x = a; x < a + gap; x++) g[y][x] = false;
    }
    return g;
}
function finderOrigins(n) { return [[0, 0], [n - 7, 0], [0, n - 7]]; }
// alignment patterns still present (not removed by the logo space)
function activeAligns(q, grid) {
    var out = [], i, c;
    for (i = 0; i < q.alignCenters.length; i++) {
        c = q.alignCenters[i];
        if (grid[c[1]][c[0]]) out.push(c);
    }
    return out;
}
function inAligns(aligns, x, y) {
    for (var i = 0; i < aligns.length; i++) {
        if (Math.abs(x - aligns[i][0]) <= 2 && Math.abs(y - aligns[i][1]) <= 2) return true;
    }
    return false;
}
function inFinder(x, y, n) {
    return (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
}

// =====================================================================
//  Settings memory
// =====================================================================
var SETTINGS_FOLDER = new Folder(Folder.userData + "/QRGenerator");
var SETTINGS_FILE = new File(SETTINGS_FOLDER.fullName + "/settings.txt");
function loadSettings() {
    var o = {};
    try {
        if (!SETTINGS_FILE.exists) return o;
        SETTINGS_FILE.encoding = "UTF-8";
        SETTINGS_FILE.open("r");
        var lines = SETTINGS_FILE.read().split("\n");
        SETTINGS_FILE.close();
        for (var i = 0; i < lines.length; i++) {
            var p = lines[i].indexOf("=");
            if (p < 1) continue;
            var raw = lines[i].substr(p + 1).replace(/\r$/, ""), val = "", c;
            for (var k = 0; k < raw.length; k++) {
                c = raw.charAt(k);
                if (c === "\\" && k + 1 < raw.length) {
                    k++;
                    val += raw.charAt(k) === "n" ? "\n" : raw.charAt(k);
                } else val += c;
            }
            o[lines[i].substr(0, p)] = val;
        }
    } catch (e) {}
    return o;
}
function saveSettings(o) {
    try {
        var s = "";
        for (var k in o) {
            if (!o.hasOwnProperty(k)) continue;
            s += k + "=" + String(o[k]).replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n") + "\n";
        }
        if (!SETTINGS_FOLDER.exists) SETTINGS_FOLDER.create();
        SETTINGS_FILE.encoding = "UTF-8";
        SETTINGS_FILE.open("w");
        SETTINGS_FILE.write(s);
        SETTINGS_FILE.close();
    } catch (e) {}
}

// =====================================================================
//  Main
// =====================================================================
if (app.documents.length === 0) { alert("Open or create a document first, then run the QR Generator again."); return; }
var doc = app.activeDocument;
var isCMYK = doc.documentColorSpace === DocumentColorSpace.CMYK;
// Large Canvas documents store every size at 1/scaleFactor (10 there, 1 normally).
var SF = 1;
try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}

function getSelectionBounds() {
    var sel = doc.selection;
    if (!sel || !sel.length || typeof sel.length !== "number") return null;
    var b = null, i, gb;
    for (i = 0; i < sel.length; i++) {
        try { gb = sel[i].geometricBounds; } catch (e) { continue; }
        if (!b) b = [gb[0], gb[1], gb[2], gb[3]];
        else { b[0] = Math.min(b[0], gb[0]); b[1] = Math.max(b[1], gb[1]); b[2] = Math.max(b[2], gb[2]); b[3] = Math.min(b[3], gb[3]); }
    }
    return b;
}

var S = loadSettings();
var FONT = ScriptUI.newFont("dialog", "REGULAR", 15);
var FONT_B = ScriptUI.newFont("dialog", "BOLD", 16);
var LABEL_W = 200, FIELD_W = 380, ROW_H = 32;
var ctrls = {};   // key -> control (for saving and reading)

var win = new Window("dialog", "QR Code Generator");
win.orientation = "row";
win.alignChildren = ["fill", "top"];
win.margins = 18;
win.spacing = 18;

var leftCol = win.add("group");
leftCol.orientation = "column";
leftCol.alignChildren = ["fill", "top"];

var tabs = leftCol.add("tabbedpanel");
tabs.alignChildren = ["fill", "top"];
var tabContent = tabs.add("tab", undefined, "  Content  ");
var tabStyle = tabs.add("tab", undefined, "  Style  ");
var tabOut = tabs.add("tab", undefined, "  Size & placement  ");
var allTabs = [tabContent, tabStyle, tabOut];
for (var ti = 0; ti < allTabs.length; ti++) {
    allTabs[ti].orientation = "column";
    allTabs[ti].alignChildren = ["fill", "top"];
    allTabs[ti].margins = 14;
    allTabs[ti].spacing = 10;
}

function row(parent, label) {
    var r = parent.add("group");
    r.orientation = "row";
    r.alignChildren = ["left", "center"];
    r.spacing = 10;
    if (label !== null) {
        var l = r.add("statictext", undefined, label);
        l.preferredSize.width = LABEL_W;
    }
    return r;
}
function addEdit(parent, key, label, def, width, multi) {
    var r = row(parent, label);
    var e = multi ? r.add("edittext", undefined, "", { multiline: true, scrolling: true }) : r.add("edittext", undefined, "");
    e.preferredSize = [width || FIELD_W, multi ? 96 : ROW_H];
    e.text = S[key] !== undefined ? S[key] : (def || "");
    ctrls[key] = e;
    return e;
}
function addDrop(parent, key, label, items, def) {
    var r = row(parent, label);
    var d = r.add("dropdownlist", undefined, items);
    d.preferredSize = [FIELD_W, ROW_H];
    var idx = S[key] !== undefined ? parseInt(S[key], 10) : (def || 0);
    if (isNaN(idx) || idx < 0 || idx >= items.length) idx = 0;
    d.selection = idx;
    ctrls[key] = d;
    return d;
}
function addCheck(parent, key, label, def) {
    var r = row(parent, "");
    var c = r.add("checkbox", undefined, label);
    c.value = S[key] !== undefined ? S[key] === "1" : !!def;
    ctrls[key] = c;
    return c;
}
function addHint(parent, text) {
    var r = row(parent, "");
    var h = r.add("statictext", undefined, text);
    try { h.graphics.foregroundColor = h.graphics.newPen(h.graphics.PenType.SOLID_COLOR, [0.45, 0.45, 0.45], 1); } catch (e) {}
    return h;
}

// ---------- Content tab ----------
var typeNames = [];
for (var t = 0; t < TYPES.length; t++) typeNames.push(TYPES[t].name);
var ddType = addDrop(tabContent, "type", "QR code type", typeNames, 0);
tabContent.add("panel").preferredSize.height = 2;

var typeStack = tabContent.add("group");
typeStack.orientation = "stack";
typeStack.alignChildren = ["fill", "top"];
var typeGroups = [];
for (t = 0; t < TYPES.length; t++) {
    var tg = typeStack.add("group");
    tg.orientation = "column";
    tg.alignChildren = ["fill", "top"];
    tg.spacing = 8;
    for (var f = 0; f < TYPES[t].fields.length; f++) {
        var fd = TYPES[t].fields[f];
        if (fd.kind === "drop") addDrop(tg, fd.key, fd.label, fd.items, 0);
        else if (fd.kind === "check") addCheck(tg, fd.key, fd.label, fd.def);
        else addEdit(tg, fd.key, fd.label, "", FIELD_W, fd.multi);
        if (fd.noSave) ctrls[fd.key].noSave = true;
        if (fd.hint) addHint(tg, fd.hint);
    }
    typeGroups.push(tg);
}

// ---------- Style tab ----------
var ddPurpose = addDrop(tabStyle, "purpose", "Made for", ["Print / screen", "Laser engraving"], 0);
var ddShape = addDrop(tabStyle, "shape", "Module shape", ["Square", "Rounded square", "Dot"], 0);
var etScale = addEdit(tabStyle, "scale", "Module size (%)", "100", 80);
addHint(tabStyle, "100% = modules touch. Lower it for separated dots/squares.");
var ddEye = addDrop(tabStyle, "eye", "Corner eyes", ["Square", "Rounded", "Circle"], 0);
var etQuiet = addEdit(tabStyle, "quiet", "Quiet zone (modules)", "4", 80);
var ddGap = addDrop(tabStyle, "gap", "Logo space in middle", ["None", "Small (15%)", "Medium (20%)", "Large (25%)"], 0);
var ddEcc = addDrop(tabStyle, "ecc", "Error correction", ["Auto (best that fits)", "L - 7% damage", "M - 15% damage", "Q - 25% damage", "H - 30% damage"], 0);

var purposeStack = tabStyle.add("group");
purposeStack.orientation = "stack";
purposeStack.alignChildren = ["fill", "top"];

var pPrint = purposeStack.add("panel", undefined, "Colours");
pPrint.alignChildren = ["fill", "top"];
pPrint.margins = [12, 18, 12, 12];
pPrint.spacing = 8;
var ddCodeCol = addDrop(pPrint, "codeCol", "Code colour", [isCMYK ? "Black (K 100)" : "Black (0,0,0)", "Custom (hex)"], 0);
var etCodeHex = addEdit(pPrint, "codeHex", "      Hex", "#1A1A1A", 130);
var ddEyeCol = addDrop(pPrint, "eyeCol", "Eye colour", ["Same as code", "Custom (hex)"], 0);
var etEyeHex = addEdit(pPrint, "eyeHex", "      Hex", "#E4002B", 130);
var ddBg = addDrop(pPrint, "bg", "Background", ["None (transparent)", "White", "Custom (hex)"], 0);
var etBgHex = addEdit(pPrint, "bgHex", "      Hex", "#FFF4D6", 130);
addHint(pPrint, "Keep the code dark on a light background.");

var pLaser = purposeStack.add("panel", undefined, "Laser");
pLaser.alignChildren = ["fill", "top"];
pLaser.margins = [12, 18, 12, 12];
pLaser.spacing = 8;
addHint(pLaser, "Code = engraving: RGB 0,0,0 fill, no stroke, one compound path.");
var cbOutline = addCheck(pLaser, "outline", "Add a cut outline around the quiet zone (green)", false);
var etRadius = addEdit(pLaser, "outlineRadius", "Outline corner radius (mm)", "0", 80);

// ---------- Output tab ----------
var gPlace = tabOut.add("group");
gPlace.orientation = "column";
gPlace.alignChildren = ["left", "top"];
gPlace.spacing = 8;
var rbArtboard = gPlace.add("radiobutton", undefined, "Centre of the active artboard");
var rbFit = gPlace.add("radiobutton", undefined, "Fit into the selected object (placeholder)");
rbFit.value = S.place === "fit";
rbArtboard.value = !rbFit.value;
var etSize = addEdit(tabOut, "size", "Code size (mm)", "30", 100);
var cbDelete = addCheck(tabOut, "deletePh", "Delete the placeholder afterwards", true);
addHint(tabOut, "Size = the code itself. The quiet zone is added around it.");
var stSel = addHint(tabOut, "");

tabs.selection = tabContent;

// ---------- Right column: preview ----------
var rightCol = win.add("group");
rightCol.orientation = "column";
rightCol.alignChildren = ["fill", "top"];
rightCol.spacing = 12;

var pPrev = rightCol.add("panel", undefined, "Preview");
pPrev.margins = [12, 18, 12, 12];
pPrev.alignChildren = ["center", "top"];
var PREV = 260;
var previewBox = pPrev.add("group");
previewBox.preferredSize = [PREV, PREV];
var stInfo = pPrev.add("statictext", undefined, "", { multiline: true });
stInfo.preferredSize = [PREV + 20, 150];

var btnRefresh = rightCol.add("button", undefined, "Refresh preview");
btnRefresh.preferredSize.height = 40;
var gBtns = rightCol.add("group");
gBtns.orientation = "row";
gBtns.alignChildren = ["fill", "center"];
var btnCancel = gBtns.add("button", undefined, "Cancel", { name: "cancel" });
var btnOk = gBtns.add("button", undefined, "Create QR", { name: "ok" });
btnCancel.preferredSize = [130, 44];
btnOk.preferredSize = [150, 44];

// ---------- Reading the window ----------
function values() {
    var v = {}, k, c;
    for (k in ctrls) {
        if (!ctrls.hasOwnProperty(k)) continue;
        c = ctrls[k];
        if (c.type === "edittext") v[k] = c.text;
        else if (c.type === "checkbox") v[k] = c.value;
        else if (c.type === "dropdownlist") v[k] = c.selection ? c.selection.index : 0;
    }
    return v;
}
function styleOptions(v) {
    var o = {};
    o.laser = v.purpose === 1;
    o.shape = ["square", "rounded", "dot"][v.shape];
    o.scale = num(v.scale);
    if (isNaN(o.scale)) o.scale = 100;
    o.scale = Math.max(30, Math.min(100, o.scale)) / 100;
    o.eye = ["square", "rounded", "circle"][v.eye];
    o.quiet = parseInt(v.quiet, 10);
    if (isNaN(o.quiet) || o.quiet < 0) o.quiet = 4;
    if (o.quiet > 20) o.quiet = 20;
    o.gapFrac = [0, 0.15, 0.20, 0.25][v.gap];
    o.eccIdx = v.ecc;
    o.codeRGB = (!o.laser && v.codeCol === 1) ? parseHex(v.codeHex) : null;
    o.eyeRGB = (!o.laser && v.eyeCol === 1) ? parseHex(v.eyeHex) : null;
    o.bg = o.laser ? 0 : v.bg;
    o.bgRGB = o.bg === 2 ? parseHex(v.bgHex) : (o.bg === 1 ? [255, 255, 255] : null);
    o.outline = o.laser && v.outline;
    o.radiusMm = Math.max(0, num(v.outlineRadius) || 0);
    o.fit = rbFit.value;
    o.sizeMm = num(v.size);
    o.deletePh = v.deletePh;
    return o;
}
function encodeWith(data, o) {
    var ecl, boost;
    if (o.eccIdx === 0) {
        ecl = o.gapFrac > 0 ? "H" : "M";
        boost = o.gapFrac === 0;
    } else {
        ecl = ["L", "M", "Q", "H"][o.eccIdx - 1];
        boost = false;
    }
    try {
        return QR.encode(data, ecl, boost);
    } catch (e) {
        if (e.message === "TOO_LONG") throw new Error("Too much content for one QR code - please shorten it.");
        throw e;
    }
}

var current = null; // { q, payload, opt, grid }

function codeSizePt(o) {
    if (o.fit) {
        var b = getSelectionBounds();
        if (!b) return null;
        return Math.min(b[2] - b[0], b[1] - b[3]) * SF;
    }
    if (isNaN(o.sizeMm) || o.sizeMm <= 0) return null;
    return mm2pt(o.sizeMm);
}

function refresh() {
    var v = values(), o = styleOptions(v), msg = [];
    try {
        var payload = buildPayload(v.type, v);
        var q = encodeWith(payload.data, o);
        current = { q: q, payload: payload, opt: o, grid: makeDrawGrid(q, o) };
        msg.push("Version " + q.version + "  (" + q.size + " x " + q.size + " modules)");
        msg.push("Error correction " + q.ecl + "  -  " + q.dataBytes + " bytes, " + q.modeName);
        var sz = codeSizePt(o);
        if (sz) {
            var modMm = pt2mm(sz) / q.size;
            msg.push("Code " + roundTo(pt2mm(sz), 1) + " mm, module " + roundTo(modMm, 2) + " mm");
            if (modMm < (o.laser ? 0.4 : 0.3)) msg.push("Warning: modules are very small - may not scan. Make it bigger or shorten the content.");
        } else if (o.fit) {
            msg.push("Select a placeholder object before you click Create.");
        }
        if (o.gapFrac > 0 && q.ecl !== "H") msg.push("Tip: logo space works best with error correction H.");
        if (o.gapFrac > 0 || o.shape !== "square" || o.eye !== "square" || o.scale < 1) msg.push("Styled code: test-scan it with a phone before printing.");
        if ((!o.laser && v.codeCol === 1 && !o.codeRGB) || (!o.laser && v.eyeCol === 1 && !o.eyeRGB) || (o.bg === 2 && !o.bgRGB)) msg.push("Check the hex colour - use e.g. #1A1A1A.");
        if (o.laser && isCMYK) msg.push("Warning: this document is CMYK. Laser files must be RGB.");
    } catch (e) {
        current = null;
        msg.push(e.message);
    }
    stInfo.text = msg.join("\n");
    var sb = getSelectionBounds();
    stSel.text = sb ? "Selection: " + roundTo(pt2mm((sb[2] - sb[0]) * SF), 1) + " x " + roundTo(pt2mm((sb[1] - sb[3]) * SF), 1) + " mm" : "Nothing selected in the document.";
    previewBox.hide();
    previewBox.show();
}

previewBox.onDraw = function () {
    var g = this.graphics, W = this.size[0], H = this.size[1];
    var c = current;
    var bgc = (c && c.opt.bgRGB) ? [c.opt.bgRGB[0] / 255, c.opt.bgRGB[1] / 255, c.opt.bgRGB[2] / 255, 1] : [1, 1, 1, 1];
    g.newPath();
    g.rectPath(0, 0, W, H);
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, bgc));
    if (!c) {
        g.newPath();
        g.moveTo(W * 0.3, H * 0.3); g.lineTo(W * 0.7, H * 0.7);
        g.moveTo(W * 0.7, H * 0.3); g.lineTo(W * 0.3, H * 0.7);
        g.strokePath(g.newPen(g.PenType.SOLID_COLOR, [0.8, 0.8, 0.8, 1], 3));
        return;
    }
    var n = c.q.size, qz = c.opt.quiet, cell = Math.min(W, H) / (n + 2 * qz);
    var off = qz * cell, x, y, s = c.opt.scale, inset = cell * (1 - s) / 2;
    var colA = c.opt.codeRGB ? [c.opt.codeRGB[0] / 255, c.opt.codeRGB[1] / 255, c.opt.codeRGB[2] / 255, 1] : [0, 0, 0, 1];
    var colE = c.opt.eyeRGB ? [c.opt.eyeRGB[0] / 255, c.opt.eyeRGB[1] / 255, c.opt.eyeRGB[2] / 255, 1] : colA;
    var al = activeAligns(c.q, c.grid);
    g.newPath();
    for (y = 0; y < n; y++) {
        for (x = 0; x < n; x++) {
            if (!c.grid[y][x] || inFinder(x, y, n)) continue;
            if (inAligns(al, x, y)) {
                g.rectPath(off + x * cell, off + y * cell, cell + 0.6, cell + 0.6);
                continue;
            }
            if (c.opt.shape === "dot") g.ellipsePath(off + x * cell + inset, off + y * cell + inset, cell * s, cell * s);
            else g.rectPath(off + x * cell + inset, off + y * cell + inset, cell * s + (s === 1 ? 0.6 : 0), cell * s + (s === 1 ? 0.6 : 0));
        }
    }
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, colA));
    var fo = finderOrigins(n), i, fx, fy;
    g.newPath();
    for (i = 0; i < 3; i++) {
        fx = off + fo[i][0] * cell; fy = off + fo[i][1] * cell;
        if (c.opt.eye === "circle") {
            g.ellipsePath(fx, fy, 7 * cell, 7 * cell);
        } else {
            g.rectPath(fx, fy, 7 * cell, 7 * cell);
        }
    }
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, colE));
    g.newPath();
    for (i = 0; i < 3; i++) {
        fx = off + fo[i][0] * cell; fy = off + fo[i][1] * cell;
        if (c.opt.eye === "circle") g.ellipsePath(fx + cell, fy + cell, 5 * cell, 5 * cell);
        else g.rectPath(fx + cell, fy + cell, 5 * cell, 5 * cell);
    }
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, bgc));
    g.newPath();
    for (i = 0; i < 3; i++) {
        fx = off + fo[i][0] * cell; fy = off + fo[i][1] * cell;
        if (c.opt.eye === "circle") g.ellipsePath(fx + 2 * cell, fy + 2 * cell, 3 * cell, 3 * cell);
        else g.rectPath(fx + 2 * cell, fy + 2 * cell, 3 * cell, 3 * cell);
    }
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, colE));
};

function updateUI() {
    var i, ti2 = ddType.selection ? ddType.selection.index : 0;
    for (i = 0; i < typeGroups.length; i++) typeGroups[i].visible = (i === ti2);
    var laser = ddPurpose.selection.index === 1;
    pPrint.visible = !laser;
    pLaser.visible = laser;
    etCodeHex.enabled = ddCodeCol.selection.index === 1;
    etEyeHex.enabled = ddEyeCol.selection.index === 1;
    etBgHex.enabled = ddBg.selection.index === 2;
    etRadius.enabled = cbOutline.value;
    etSize.enabled = rbArtboard.value;
    cbDelete.enabled = rbFit.value;
}

(function wire() {
    var k, c;
    for (k in ctrls) {
        if (!ctrls.hasOwnProperty(k)) continue;
        c = ctrls[k];
        if (c.type === "edittext") c.onChange = refresh;
        else c.onChange = c.onClick = function () { updateUI(); refresh(); };
    }
    rbArtboard.onClick = rbFit.onClick = function () { updateUI(); refresh(); };
    btnRefresh.onClick = refresh;
})();

btnOk.onClick = function () {
    refresh();
    if (!current) { alert(stInfo.text); return; }
    var o = current.opt;
    if (o.fit && !getSelectionBounds()) { alert("Select a placeholder object in the document first.\n(Close this window, select it, then run the script again.)"); return; }
    if (!o.fit && (isNaN(o.sizeMm) || o.sizeMm <= 0)) { alert("Type a code size in mm."); return; }
    var v = values();
    if (!o.laser && ((v.codeCol === 1 && !o.codeRGB) || (v.eyeCol === 1 && !o.eyeRGB) || (o.bg === 2 && !o.bgRGB))) { alert("One of the hex colours isn't valid. Use e.g. #1A1A1A."); return; }
    if (o.laser && isCMYK && !confirm("This document is CMYK, but laser files must be RGB.\nCreate the QR code anyway?")) return;
    win.close(1);
};

// load fonts and show
(function setFonts(c) {
    try { c.graphics.font = FONT; } catch (e) {}
    if (c.children) for (var i = 0; i < c.children.length; i++) setFonts(c.children[i]);
})(win);
try { btnOk.graphics.font = FONT_B; } catch (e) {}

updateUI();
win.onShow = function () { refresh(); };
var result = win.show();

// remember settings
(function () {
    var o = {}, k, c;
    for (k in ctrls) {
        if (!ctrls.hasOwnProperty(k)) continue;
        c = ctrls[k];
        if (c.noSave) continue;
        if (c.type === "edittext") o[k] = c.text;
        else if (c.type === "checkbox") o[k] = c.value ? "1" : "0";
        else if (c.type === "dropdownlist") o[k] = c.selection ? c.selection.index : 0;
    }
    o.place = rbFit.value ? "fit" : "artboard";
    saveSettings(o);
})();

if (result !== 1 || !current) return;

// =====================================================================
//  Drawing in Illustrator
// =====================================================================
var q = current.q, opt = current.opt, grid = current.grid, n = q.size;

function makeColor(rgb, kBlack) {
    if (kBlack) {
        if (isCMYK && !opt.laser) { var k = new CMYKColor(); k.cyan = 0; k.magenta = 0; k.yellow = 0; k.black = 100; return k; }
        var b = new RGBColor(); b.red = 0; b.green = 0; b.blue = 0; return b;
    }
    if (isCMYK) {
        var c = new CMYKColor(), conv = null;
        try { conv = app.convertSampleColor(ImageColorSpace.RGB, rgb, ImageColorSpace.CMYK, ColorConvertPurpose.defaultpurpose); } catch (e) {}
        if (!conv) {
            var r = rgb[0] / 255, g = rgb[1] / 255, bl = rgb[2] / 255, kk = 1 - Math.max(r, g, bl);
            conv = kk >= 1 ? [0, 0, 0, 100] : [(1 - r - kk) / (1 - kk) * 100, (1 - g - kk) / (1 - kk) * 100, (1 - bl - kk) / (1 - kk) * 100, kk * 100];
        }
        c.cyan = conv[0]; c.magenta = conv[1]; c.yellow = conv[2]; c.black = conv[3];
        return c;
    }
    var rc = new RGBColor(); rc.red = rgb[0]; rc.green = rgb[1]; rc.blue = rgb[2];
    return rc;
}

var layer = doc.activeLayer;
if (layer.locked || !layer.visible) { alert("The active layer is locked or hidden - unlock/show it and try again."); return; }

// size & position
var placeholders = [];
var codePt, cx, cy;
if (opt.fit) {
    var sb = getSelectionBounds();
    codePt = Math.min(sb[2] - sb[0], sb[1] - sb[3]);
    cx = (sb[0] + sb[2]) / 2; cy = (sb[1] + sb[3]) / 2;
    for (var si = 0; si < doc.selection.length; si++) placeholders.push(doc.selection[si]);
} else {
    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
    codePt = mm2pt(opt.sizeMm) / SF;
    cx = (ab[0] + ab[2]) / 2; cy = (ab[1] + ab[3]) / 2;
}
var m = codePt / n;
var ox = cx - codePt / 2, oy = cy + codePt / 2;   // top-left of the code (doc coords, y up)
function P(gx, gy) { return [ox + gx * m, oy - gy * m]; }

// path builders -------------------------------------------------------
function addPoly(parent, pts) {
    var p = parent.pathItems.add();
    p.setEntirePath(pts);
    p.closed = true;
    return p;
}
function addBez(parent, anchors, reverse) {
    var i, a, p = parent.pathItems.add(), list = [];
    for (i = 0; i < anchors.length; i++) list.push(anchors[i]);
    if (reverse) {
        list.reverse();
        for (i = 0; i < list.length; i++) list[i] = [list[i][0], list[i][1], list[i][4], list[i][5], list[i][2], list[i][3]];
    }
    for (i = 0; i < list.length; i++) {
        a = list[i];
        var pp = p.pathPoints.add();
        pp.anchor = [a[0], a[1]];
        pp.leftDirection = [a[2], a[3]];
        pp.rightDirection = [a[4], a[5]];
        pp.pointType = (a[2] === a[0] && a[3] === a[1]) || (a[4] === a[0] && a[5] === a[1]) ? PointType.CORNER : PointType.SMOOTH;
    }
    p.closed = true;
    return p;
}
var KAPPA = 0.5522847498;
// shape in doc coords: L = left, T = top, w, h, r = corner radius
function addRoundRect(parent, L, T, w, h, r, reverse) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    var R = L + w, B = T - h;
    if (r < 0.0001) {
        var pts = [[L, T], [R, T], [R, B], [L, B]];
        if (reverse) pts.reverse();
        return addPoly(parent, pts);
    }
    if (Math.abs(w - h) < 0.0001 && r >= w / 2 - 0.0001) return addCircle(parent, L + w / 2, T - h / 2, w / 2, reverse);
    var k = r * KAPPA;
    return addBez(parent, [
        [L + r, T, L + r - k, T, L + r, T],
        [R - r, T, R - r, T, R - r + k, T],
        [R, T - r, R, T - r + k, R, T - r],
        [R, B + r, R, B + r, R, B + r - k],
        [R - r, B, R - r + k, B, R - r, B],
        [L + r, B, L + r, B, L + r - k, B],
        [L, B + r, L, B + r - k, L, B + r],
        [L, T - r, L, T - r, L, T - r + k]
    ], reverse);
}
function addCircle(parent, X, Y, rad, reverse) {
    var k = rad * KAPPA;
    return addBez(parent, [
        [X, Y + rad, X - k, Y + rad, X + k, Y + rad],
        [X + rad, Y, X + rad, Y + k, X + rad, Y - k],
        [X, Y - rad, X + k, Y - rad, X - k, Y - rad],
        [X - rad, Y, X - rad, Y - k, X - rad, Y + k]
    ], reverse);
}
function styleFill(cp, col) {
    if (!cp.pathItems.length) return;
    var p = cp.pathItems[0];
    p.filled = true;
    p.fillColor = col;
    p.stroked = false;
}

// build ---------------------------------------------------------------
var group = layer.groupItems.add();
var label = current.payload.label.replace(/[\r\n]+/g, " ");
if (label.length > 40) label = label.substr(0, 40) + "...";
group.name = "QR - " + TYPES[ddType.selection.index].name + " - " + label;

var qzPt = opt.quiet * m;
var outerL = ox - qzPt, outerT = oy + qzPt, outerW = codePt + 2 * qzPt;

if (opt.bgRGB) {
    var bgRect = addPoly(group, [[outerL, outerT], [outerL + outerW, outerT], [outerL + outerW, outerT - outerW], [outerL, outerT - outerW]]);
    bgRect.name = "QR background";
    bgRect.filled = true;
    bgRect.fillColor = makeColor(opt.bgRGB, false);
    bgRect.stroked = false;
}

var codeColor = opt.codeRGB ? makeColor(opt.codeRGB, false) : makeColor(null, true);
var eyesOwnColour = !!opt.eyeRGB;
var eyesInGrid = opt.shape === "square" && opt.scale >= 1 && opt.eye === "square" && !eyesOwnColour;

var cpCode = group.compoundPathItems.add();
cpCode.name = "QR modules";

var x, y, s = opt.scale, inset = m * (1 - s) / 2;
var traced = opt.shape === "square" && s >= 1;
// In styled modes the small alignment patterns are drawn solid (as mini eyes) so phones lock on reliably.
var aligns = traced ? [] : activeAligns(q, grid);
var drawGrid = [];
for (y = 0; y < n; y++) {
    drawGrid.push([]);
    for (x = 0; x < n; x++) drawGrid[y].push(grid[y][x] && (eyesInGrid || !inFinder(x, y, n)) && !inAligns(aligns, x, y));
}

if (traced) {
    var loops = QR.trace(drawGrid, n), li, lj, pts;
    for (li = 0; li < loops.length; li++) {
        pts = [];
        for (lj = 0; lj < loops[li].length; lj++) pts.push(P(loops[li][lj][0], loops[li][lj][1]));
        addPoly(cpCode, pts);
    }
} else {
    for (y = 0; y < n; y++) {
        for (x = 0; x < n; x++) {
            if (!drawGrid[y][x]) continue;
            var tl = P(x, y);
            if (opt.shape === "dot") addCircle(cpCode, tl[0] + m / 2, tl[1] - m / 2, m * s / 2, false);
            else if (opt.shape === "rounded") addRoundRect(cpCode, tl[0] + inset, tl[1] - inset, m * s, m * s, m * s * 0.35, false);
            else addRoundRect(cpCode, tl[0] + inset, tl[1] - inset, m * s, m * s, 0, false);
        }
    }
}

var ai, ac;
for (ai = 0; ai < aligns.length; ai++) {
    ac = P(aligns[ai][0] + 0.5, aligns[ai][1] + 0.5);   // centre of the pattern
    if (opt.eye === "circle") {
        addCircle(cpCode, ac[0], ac[1], 2.5 * m, false);
        addCircle(cpCode, ac[0], ac[1], 1.5 * m, true);
        addCircle(cpCode, ac[0], ac[1], 0.5 * m, false);
    } else {
        var ar = opt.eye === "rounded";
        addRoundRect(cpCode, ac[0] - 2.5 * m, ac[1] + 2.5 * m, 5 * m, 5 * m, ar ? 1.5 * m : 0, false);
        addRoundRect(cpCode, ac[0] - 1.5 * m, ac[1] + 1.5 * m, 3 * m, 3 * m, ar ? 0.9 * m : 0, true);
        addRoundRect(cpCode, ac[0] - 0.5 * m, ac[1] + 0.5 * m, m, m, ar ? 0.3 * m : 0, false);
    }
}

if (!eyesInGrid) {
    var cpEyes = eyesOwnColour ? group.compoundPathItems.add() : cpCode;
    if (eyesOwnColour) cpEyes.name = "QR eyes";
    var fo = finderOrigins(n), fi, e0;
    for (fi = 0; fi < 3; fi++) {
        e0 = P(fo[fi][0], fo[fi][1]);
        if (opt.eye === "circle") {
            addCircle(cpEyes, e0[0] + 3.5 * m, e0[1] - 3.5 * m, 3.5 * m, false);
            addCircle(cpEyes, e0[0] + 3.5 * m, e0[1] - 3.5 * m, 2.5 * m, true);
            addCircle(cpEyes, e0[0] + 3.5 * m, e0[1] - 3.5 * m, 1.5 * m, false);
        } else {
            var rr = opt.eye === "rounded";
            addRoundRect(cpEyes, e0[0], e0[1], 7 * m, 7 * m, rr ? 2.2 * m : 0, false);
            addRoundRect(cpEyes, e0[0] + m, e0[1] - m, 5 * m, 5 * m, rr ? 1.4 * m : 0, true);
            addRoundRect(cpEyes, e0[0] + 2 * m, e0[1] - 2 * m, 3 * m, 3 * m, rr ? 0.9 * m : 0, false);
        }
    }
    if (eyesOwnColour) styleFill(cpEyes, makeColor(opt.eyeRGB, false));
}
styleFill(cpCode, codeColor);

if (opt.outline) {
    var ol = addRoundRect(group, outerL, outerT, outerW, outerW, mm2pt(opt.radiusMm) / SF, false);
    ol.name = "Cut outline";
    ol.filled = false;
    ol.stroked = true;
    var green = new RGBColor(); green.red = 0; green.green = 255; green.blue = 0;
    ol.strokeColor = green;
    ol.strokeWidth = 0.5 / SF;
}

if (opt.fit && opt.deletePh) {
    for (var pi = placeholders.length - 1; pi >= 0; pi--) { try { placeholders[pi].remove(); } catch (e) {} }
}

doc.selection = null;
group.selected = true;
app.redraw();

})();
