#target illustrator
/*
    QR & Barcode Generator for Adobe Illustrator  -  v2.0
    -------------------------------------------------------
    Generates static QR codes and EAN-13 barcodes as clean vector artwork.

    QR codes:   web link, text, phone, email, SMS, Wi-Fi, contact card (vCard),
                map location, calendar event; square / rounded / dot modules,
                square / rounded / circle eyes, colours, background, logo space
    Barcodes:   EAN-13 with automatic check digit, optional 2- or 5-digit add-on,
                OCR-B digits (outlined), quiet-zone marker, bar width reduction,
                magnification 80-200% or a width in mm,
                several numbers at once laid out in a grid
    Purposes:   Print (K100 black in CMYK docs) or Laser engraving
                (RGB 0,0,0 fill, no stroke, optional green cut outline)

    The preview updates as you type. The result lands in the middle of the
    current view. Works in Large Canvas documents too.
    Everything is generated locally - no internet needed.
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

// ===== EAN CORE START =====
var EAN = (function () {
    var L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
    var G = [], R = [], i, j, s, inv;
    for (i = 0; i < 10; i++) {
        inv = "";
        for (j = 0; j < 7; j++) inv += L[i].charAt(j) === "0" ? "1" : "0";
        R.push(inv);
        s = "";
        for (j = 6; j >= 0; j--) s += inv.charAt(j);
        G.push(s);
    }
    var PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
    var ADD5 = ["GGLLL", "GLGLL", "GLLGL", "GLLLG", "LGGLL", "LLGGL", "LLLGG", "LGLGL", "LGLLG", "LLGLG"];
    var ADD2 = ["LL", "LG", "GL", "GG"];

    function check(d12) {
        var sum = 0, k;
        for (k = 0; k < 12; k++) sum += (+d12.charAt(k)) * (k % 2 === 0 ? 1 : 3);
        return (10 - sum % 10) % 10;
    }

    // Cleans and checks one number. Returns { ok, code (13 digits), added (bool), check, msg }
    function parse(str) {
        var t = String(str).replace(/[\s\-\.]/g, "");
        if (t === "") return { ok: false, empty: true, msg: "Type 12 digits (or 13 with the check digit)." };
        if (!/^[0-9]+$/.test(t)) return { ok: false, msg: "Only digits, please." };
        if (t.length < 12) return { ok: false, msg: "Too short: " + t.length + " digits, EAN-13 needs 12 (or 13)." };
        if (t.length > 13) return { ok: false, msg: "Too long: " + t.length + " digits, EAN-13 needs 12 (or 13)." };
        var c = check(t.substr(0, 12));
        if (t.length === 12) return { ok: true, code: t + c, added: true, check: c };
        if (+t.charAt(12) !== c) return { ok: false, check: c, msg: "Check digit should be " + c + ", not " + t.charAt(12) + "." };
        return { ok: true, code: t, added: false, check: c };
    }

    function modules(code) {
        var first = +code.charAt(0), out = "101", k;
        for (k = 1; k <= 6; k++) out += (PARITY[first].charAt(k - 1) === "L" ? L : G)[+code.charAt(k)];
        out += "01010";
        for (k = 7; k <= 12; k++) out += R[+code.charAt(k)];
        return out + "101";
    }

    function addonModules(digits) {
        var pat, k, out = "1011";
        if (digits.length === 2) {
            pat = ADD2[parseInt(digits, 10) % 4];
        } else {
            var d = [];
            for (k = 0; k < 5; k++) d.push(+digits.charAt(k));
            pat = ADD5[(3 * (d[0] + d[2] + d[4]) + 9 * (d[1] + d[3])) % 10];
        }
        for (k = 0; k < digits.length; k++) {
            if (k > 0) out += "01";
            out += (pat.charAt(k) === "L" ? L : G)[+digits.charAt(k)];
        }
        return out;
    }

    // Layout in module units (X), y down from the top of the bars.
    // opt: { barH (in X), digits (bool), marker (bool), addon ("" | 2 or 5 digits) }
    function layout(code, opt) {
        var bars = [], texts = [], m = modules(code), k, a;
        var guard = { 0: 1, 1: 1, 2: 1, 45: 1, 46: 1, 47: 1, 48: 1, 49: 1, 92: 1, 93: 1, 94: 1 };
        var x0 = 11, barH = opt.barH, digitH = 8.33, textRow = barH + 9;
        for (k = 0; k < 95; ) {
            if (m.charAt(k) === "1") {
                a = k;
                while (k < 95 && m.charAt(k) === "1" && (!!guard[k]) === (!!guard[a])) k++;
                bars.push({ x: x0 + a, w: k - a, y0: 0, y1: guard[a] ? barH + 5 : barH });
            } else k++;
        }
        if (opt.digits) {
            texts.push({ ch: code.charAt(0), cx: 6.5, bottom: textRow, h: digitH });
            for (k = 0; k < 6; k++) texts.push({ ch: code.charAt(k + 1), cx: x0 + 3 + k * 7 + 3.5, bottom: textRow, h: digitH });
            for (k = 0; k < 6; k++) texts.push({ ch: code.charAt(k + 7), cx: x0 + 50 + k * 7 + 3.5, bottom: textRow, h: digitH });
        }
        var width = x0 + 95 + 7, height = opt.digits ? barH + 9.33 : barH + 5;
        var markerX = x0 + 95 + 3.5, markerBottom = textRow;
        if (opt.addon) {
            var am = addonModules(opt.addon), ax = x0 + 95 + 9, top = opt.digits ? 9.33 : 0;
            for (k = 0; k < am.length; ) {
                if (am.charAt(k) === "1") {
                    a = k;
                    while (k < am.length && am.charAt(k) === "1") k++;
                    bars.push({ x: ax + a, w: k - a, y0: top, y1: barH + 5 });
                } else k++;
            }
            if (opt.digits) {
                for (k = 0; k < opt.addon.length; k++) texts.push({ ch: opt.addon.charAt(k), cx: ax + 4 + k * 9 + 3.5, bottom: 8.6, h: digitH });
            }
            width = ax + am.length + 5;
            markerX = ax + am.length + 2.5;
            markerBottom = 8.6;
        }
        if (opt.digits && opt.marker) texts.push({ ch: ">", cx: markerX, bottom: markerBottom, h: digitH, marker: true });
        return { bars: bars, texts: texts, width: width, height: height, code: code };
    }

    function prefixInfo(code) {
        var p = +code.substr(0, 3);
        var table = [
            [0, 19, "USA / Canada"], [20, 29, "in-store number (not for retail)"], [30, 39, "USA (drugs)"], [40, 49, "in-store number (not for retail)"],
            [50, 59, "coupons"], [60, 139, "USA / Canada"], [200, 299, "in-store number (not for retail)"], [300, 379, "GS1 France"],
            [380, 380, "GS1 Bulgaria"], [383, 383, "GS1 Slovenia"], [385, 385, "GS1 Croatia"], [400, 440, "GS1 Germany"],
            [450, 459, "GS1 Japan"], [490, 499, "GS1 Japan"], [500, 509, "GS1 UK"], [520, 521, "GS1 Greece"], [540, 549, "GS1 Belgium / Luxembourg"],
            [560, 560, "GS1 Portugal"], [570, 579, "GS1 Denmark"], [590, 590, "GS1 Poland"], [594, 594, "GS1 Romania"], [599, 599, "GS1 Hungary"],
            [640, 649, "GS1 Finland"], [690, 699, "GS1 China"], [700, 709, "GS1 Norway"], [730, 739, "GS1 Sweden"], [760, 769, "GS1 Switzerland"],
            [800, 839, "GS1 Italy"], [840, 849, "GS1 Spain"], [858, 858, "GS1 Slovakia"], [859, 859, "GS1 Czechia"], [860, 860, "GS1 Serbia"],
            [868, 869, "GS1 Türkiye"], [870, 879, "GS1 Netherlands"], [900, 919, "GS1 Austria"], [930, 939, "GS1 Australia"],
            [977, 977, "magazines (ISSN)"], [978, 979, "books (ISBN)"]
        ];
        for (var t = 0; t < table.length; t++) if (p >= table[t][0] && p <= table[t][1]) return table[t][2];
        return null;
    }

    return { check: check, parse: parse, modules: modules, addonModules: addonModules, layout: layout, prefixInfo: prefixInfo };
})();
// ===== EAN CORE END =====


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
if (app.documents.length === 0) { alert("Open or create a document first, then run the QR & Barcode Generator again."); return; }
var doc = app.activeDocument;
var isCMYK = doc.documentColorSpace === DocumentColorSpace.CMYK;
// Large Canvas documents store every size at 1/scaleFactor (10 there, 1 normally).
var SF = 1;
try { if (doc.scaleFactor > 0) SF = doc.scaleFactor; } catch (eSF) {}

var X100 = 0.33;  // EAN-13 module width at 100%, mm

var S = loadSettings();
var FONT = ScriptUI.newFont("dialog", "REGULAR", 15);
var FONT_B = ScriptUI.newFont("dialog", "BOLD", 16);
var LABEL_W = 210, FIELD_W = 380, ROW_H = 32;
var ctrls = {};   // key -> control (for saving and reading)

var win = new Window("dialog", "QR & Barcode Generator");
win.orientation = "row";
win.alignChildren = ["fill", "top"];
win.margins = 18;
win.spacing = 18;

var leftCol = win.add("group");
leftCol.orientation = "column";
leftCol.alignChildren = ["fill", "top"];
leftCol.spacing = 12;

// ---------- QR / Barcode switch ----------
var gMode = leftCol.add("group");
gMode.orientation = "row";
gMode.alignChildren = ["left", "center"];
gMode.spacing = 18;
gMode.add("statictext", undefined, "Make a");
var rbModeQR = gMode.add("radiobutton", undefined, "QR code");
var rbModeBar = gMode.add("radiobutton", undefined, "Barcode");
rbModeBar.value = S.mode === "bar";
rbModeQR.value = !rbModeBar.value;
function isBar() { return rbModeBar.value; }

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
function editIn(r, key, def, width, multi, height) {
    var e = multi ? r.add("edittext", undefined, "", { multiline: true, scrolling: true }) : r.add("edittext", undefined, "");
    e.preferredSize = [width || FIELD_W, multi ? (height || 96) : ROW_H];
    e.text = S[key] !== undefined ? S[key] : (def || "");
    ctrls[key] = e;
    return e;
}
function addEdit(parent, key, label, def, width, multi, height) {
    return editIn(row(parent, label), key, def, width, multi, height);
}
function dropIn(r, key, items, def, width) {
    var d = r.add("dropdownlist", undefined, items);
    d.preferredSize = [width || FIELD_W, ROW_H];
    var idx = S[key] !== undefined ? parseInt(S[key], 10) : (def || 0);
    if (isNaN(idx) || idx < 0 || idx >= items.length) idx = 0;
    d.selection = idx;
    ctrls[key] = d;
    return d;
}
function addDrop(parent, key, label, items, def, width) {
    return dropIn(row(parent, label), key, items, def, width);
}
function addCheck(parent, key, label, def) {
    var r = row(parent, "");
    var c = r.add("checkbox", undefined, label);
    c.value = S[key] !== undefined ? S[key] === "1" : !!def;
    ctrls[key] = c;
    return c;
}
function grey(st) {
    try { st.graphics.foregroundColor = st.graphics.newPen(st.graphics.PenType.SOLID_COLOR, [0.45, 0.45, 0.45], 1); } catch (e) {}
    return st;
}
function addHint(parent, text, noIndent) {
    var r = noIndent ? parent.add("group") : row(parent, "");
    var h = r.add("statictext", undefined, text);
    return grey(h);
}
function stack(parent) {
    var g = parent.add("group");
    g.orientation = "stack";
    g.alignChildren = ["fill", "top"];
    return g;
}
function column(parent) {
    var g = parent.add("group");
    g.orientation = "column";
    g.alignChildren = ["fill", "top"];
    g.spacing = 8;
    return g;
}
function panelIn(parent, title) {
    var p = parent.add("panel", undefined, title);
    p.alignChildren = ["fill", "top"];
    p.margins = [12, 18, 12, 12];
    p.spacing = 8;
    return p;
}

// =====================================================================
//  Content tab
// =====================================================================
var contentStack = stack(tabContent);

// ----- QR content -----
var cQR = column(contentStack);
var typeNames = [];
for (var t = 0; t < TYPES.length; t++) typeNames.push(TYPES[t].name);
var ddType = addDrop(cQR, "type", "QR code type", typeNames, 0);
cQR.add("panel").preferredSize.height = 2;
var typeStack = stack(cQR);
var typeGroups = [];
for (t = 0; t < TYPES.length; t++) {
    var tg = column(typeStack);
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

// ----- Barcode content -----
var cBar = column(contentStack);
addDrop(cBar, "barType", "Barcode type", ["EAN-13 (retail products)"], 0);
addHint(cBar, "More types (EAN-8, UPC-A, ITF-14, Code 128...) can join this list later.");
cBar.add("panel").preferredSize.height = 2;
var cbBatch = addCheck(cBar, "barBatch", "Several numbers at once (one per line)", false);
var barStack = stack(cBar);

var gSingle = column(barStack);
var rNum = row(gSingle, "Number (12 digits)");
var etNum = editIn(rNum, "barNum", "", 200);
var stCheck = rNum.add("statictext", undefined, "");
stCheck.preferredSize.width = 170;
addHint(gSingle, "Type 12 digits and the 13th is calculated. Type all 13 and it's checked instead.");
var rAdd = row(gSingle, "Add-on");
var ddAddon = dropIn(rAdd, "barAddonType", ["None", "2-digit", "5-digit"], 0, 130);
var etAddon = editIn(rAdd, "barAddon", "", 100);
addHint(gSingle, "2- or 5-digit add-on for magazines and books (issue number, price).");

var gBatch = column(barStack);
var rNums = row(gBatch, "Numbers");
rNums.alignChildren = ["left", "top"];
var etNums = editIn(rNums, "barNums", "", 230, true, 150);
var stNumsCheck = rNums.add("statictext", undefined, "", { multiline: true });
stNumsCheck.preferredSize = [150, 150];
addHint(gBatch, "Paste straight from Excel. Empty lines and spaces are ignored.");
var rGrid = row(gBatch, "Columns");
editIn(rGrid, "barCols", "2", 70);
rGrid.add("statictext", undefined, "   Gap");
editIn(rGrid, "barGap", "5", 70);
rGrid.add("statictext", undefined, "mm");
addCheck(gBatch, "barNameEach", "Name each barcode after its number (Layers panel)", true);

// =====================================================================
//  Style tab
// =====================================================================
var styleStack = stack(tabStyle);

// ----- QR style -----
var sQR = column(styleStack);
var ddPurpose = addDrop(sQR, "purpose", "Made for", ["Print / screen", "Laser engraving"], 0);
addDrop(sQR, "shape", "Module shape", ["Square", "Rounded square", "Dot"], 0);
addEdit(sQR, "scale", "Module size (%)", "100", 80);
addHint(sQR, "100% = modules touch. Lower it for separated dots/squares.");
addDrop(sQR, "eye", "Corner eyes", ["Square", "Rounded", "Circle"], 0);
addEdit(sQR, "quiet", "Quiet zone (modules)", "4", 80);
addDrop(sQR, "gap", "Logo space in middle", ["None", "Small (15%)", "Medium (20%)", "Large (25%)"], 0);
addDrop(sQR, "ecc", "Error correction", ["Auto (best that fits)", "L - 7% damage", "M - 15% damage", "Q - 25% damage", "H - 30% damage"], 0);
var purposeStack = stack(sQR);
var pPrint = panelIn(purposeStack, "Colours");
var ddCodeCol = addDrop(pPrint, "codeCol", "Code colour", [isCMYK ? "Black (K 100)" : "Black (0,0,0)", "Custom (hex)"], 0);
var etCodeHex = addEdit(pPrint, "codeHex", "      Hex", "#1A1A1A", 130);
var ddEyeCol = addDrop(pPrint, "eyeCol", "Eye colour", ["Same as code", "Custom (hex)"], 0);
var etEyeHex = addEdit(pPrint, "eyeHex", "      Hex", "#E4002B", 130);
var ddBg = addDrop(pPrint, "bg", "Background", ["None (transparent)", "White", "Custom (hex)"], 0);
var etBgHex = addEdit(pPrint, "bgHex", "      Hex", "#FFF4D6", 130);
addHint(pPrint, "Keep the code dark on a light background.");
var pLaser = panelIn(purposeStack, "Laser");
addHint(pLaser, "Code = engraving: RGB 0,0,0 fill, no stroke, one compound path.");
var cbOutline = addCheck(pLaser, "outline", "Add a cut outline around the quiet zone (green)", false);
var etRadius = addEdit(pLaser, "outlineRadius", "Outline corner radius (mm)", "0", 80);

// ----- Barcode style -----
var sBar = column(styleStack);
var ddBarPurpose = addDrop(sBar, "barPurpose", "Made for", ["Print / screen", "Laser engraving"], 0);
var rBH = row(sBar, "Bar height (mm)");
editIn(rBH, "barHeight", "22.85", 100);
grey(rBH.add("statictext", undefined, "at 100% size (22.85 = standard)"));
var ddDigits = addDrop(sBar, "barDigits", "Digits under the bars", ["OCR-B, outlined", "Arial, outlined", "No digits"], 0, 260);
var stFontNote = addHint(sBar, "Outlined text never goes missing at the printer. Uses Arial if OCR-B isn't installed.");
var cbMarker = addCheck(sBar, "barMarker", "Quiet-zone marker ( > ) on the right", true);
var rBWR = row(sBar, "Bar width reduction (mm)");
editIn(rBWR, "barBwr", "0", 100);
grey(rBWR.add("statictext", undefined, "ink spread, ask the printer"));
var barPurposeStack = stack(sBar);
var pBarPrint = panelIn(barPurposeStack, "Colours");
var ddBarCol = addDrop(pBarPrint, "barCol", "Bar colour", [isCMYK ? "Black (K 100)" : "Black (0,0,0)", "Custom (hex)"], 0, 260);
var etBarHex = addEdit(pBarPrint, "barHex", "      Hex", "#1A1A1A", 130);
var ddBarBg = addDrop(pBarPrint, "barBg", "Background", ["None (transparent)", "White", "Custom (hex)"], 0, 260);
var etBarBgHex = addEdit(pBarPrint, "barBgHex", "      Hex", "#FFFFFF", 130);
addHint(pBarPrint, "Barcodes need dark bars on a light background. Red or light bars won't scan.");
var pBarLaser = panelIn(barPurposeStack, "Laser");
addHint(pBarLaser, "Bars and digits = engraving: one RGB 0,0,0 compound path, no stroke.");
var cbBarOutline = addCheck(pBarLaser, "barOutline", "Add a cut outline around the quiet zones (green)", false);
var etBarRadius = addEdit(pBarLaser, "barOutlineRadius", "Outline corner radius (mm)", "0", 80);

// =====================================================================
//  Size & placement tab
// =====================================================================
var outStack = stack(tabOut);

var oQR = column(outStack);
addEdit(oQR, "size", "Code size (mm)", "30", 100);
addHint(oQR, "Size = the code itself. The quiet zone is added around it.");

var oBar = column(outStack);
var rMag = oBar.add("group");
rMag.spacing = 10;
var rbMag = rMag.add("radiobutton", undefined, "Magnification");
rbMag.preferredSize.width = LABEL_W - 10;
editIn(rMag, "barMag", "100", 80);
var stMagInfo = rMag.add("statictext", undefined, "%");
stMagInfo.preferredSize.width = 240;
var rWid = oBar.add("group");
rWid.spacing = 10;
var rbWidth = rWid.add("radiobutton", undefined, "Width");
rbWidth.preferredSize.width = LABEL_W - 10;
var etBarWidth = editIn(rWid, "barWidth", "37.29", 80);
rWid.add("statictext", undefined, "mm (height follows)");
rbWidth.value = S.barSizeBy === "width";
rbMag.value = !rbWidth.value;
addHint(oBar, "EAN-13 is allowed from 80% to 200%. Below 80% many shop scanners fail.", true);
addHint(oBar, "Size includes the quiet zones (11 bars left, 7 right), as in the GS1 standard.", true);

tabOut.add("panel").preferredSize.height = 2;
var pPlace = panelIn(tabOut, "Placement");
pPlace.add("statictext", undefined, "In the middle of your current view");
grey(pPlace.add("statictext", undefined, "Scroll or zoom to the right spot first, then click Create."));

tabs.selection = tabContent;

// =====================================================================
//  Right column: preview
// =====================================================================
var rightCol = win.add("group");
rightCol.orientation = "column";
rightCol.alignChildren = ["fill", "top"];
rightCol.spacing = 12;

var pPrev = rightCol.add("panel", undefined, "Preview");
pPrev.margins = [12, 18, 12, 12];
pPrev.alignChildren = ["center", "top"];
var PREV = 270;
var previewBox = pPrev.add("group");
previewBox.preferredSize = [PREV, PREV];
var stInfo = pPrev.add("statictext", undefined, "", { multiline: true });
stInfo.preferredSize = [PREV + 20, 160];
grey(pPrev.add("statictext", undefined, "Live: updates as you type"));

var gBtns = rightCol.add("group");
gBtns.orientation = "row";
gBtns.alignChildren = ["fill", "center"];
var btnCancel = gBtns.add("button", undefined, "Cancel", { name: "cancel" });
var btnOk = gBtns.add("button", undefined, "Create barcode", { name: "ok" });
btnCancel.preferredSize = [120, 44];
btnOk.preferredSize = [180, 44];

// =====================================================================
//  Reading the window
// =====================================================================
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

// ----- QR options -----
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
    o.sizeMm = num(v.size);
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

// ----- Barcode options -----
function barOptions(v) {
    var o = {};
    o.laser = v.barPurpose === 1;
    o.barHmm = num(v.barHeight);
    if (isNaN(o.barHmm) || o.barHmm <= 0) o.barHmm = 22.85;
    o.digits = v.barDigits !== 2;
    o.font = v.barDigits === 1 ? "arial" : "ocrb";
    o.marker = v.barMarker;
    o.bwrMm = Math.max(0, num(v.barBwr) || 0);
    o.barRGB = (!o.laser && v.barCol === 1) ? parseHex(v.barHex) : null;
    o.bg = o.laser ? 0 : v.barBg;
    o.bgRGB = o.bg === 2 ? parseHex(v.barBgHex) : (o.bg === 1 ? [255, 255, 255] : null);
    o.outline = o.laser && v.barOutline;
    o.radiusMm = Math.max(0, num(v.barOutlineRadius) || 0);
    o.batch = v.barBatch;
    o.cols = Math.max(1, parseInt(v.barCols, 10) || 1);
    o.gapMm = Math.max(0, num(v.barGap) || 0);
    o.nameEach = v.barNameEach;
    o.byWidth = rbWidth.value;
    o.magPct = num(v.barMag);
    o.widthMm = num(v.barWidth);
    return o;
}
function layoutOpts(o, addon) {
    return { barH: o.barHmm / X100, digits: o.digits, marker: o.marker, addon: addon || "" };
}

var current = null;   // QR:  { mode:"qr", q, payload, opt, grid }
                      // Bar: { mode:"bar", items:[layout], opt, mag, errors }

function fmt(v, d) {
    var s = String(roundTo(v, d));
    if (d > 0) {
        if (s.indexOf(".") < 0) s += ".";
        while (s.length - s.indexOf(".") - 1 < d) s += "0";
    }
    return s;
}
function spaced(code) { return code.charAt(0) + " " + code.substr(1, 6) + " " + code.substr(7); }

function refreshQR(msg) {
    var v = values(), o = styleOptions(v);
    var payload = buildPayload(v.type, v);
    var q = encodeWith(payload.data, o);
    current = { mode: "qr", q: q, payload: payload, opt: o, grid: makeDrawGrid(q, o) };
    msg.push("Version " + q.version + "  (" + q.size + " x " + q.size + " modules)");
    msg.push("Error correction " + q.ecl + "  -  " + q.dataBytes + " bytes, " + q.modeName);
    if (!isNaN(o.sizeMm) && o.sizeMm > 0) {
        var modMm = o.sizeMm / q.size;
        msg.push("Code " + roundTo(o.sizeMm, 1) + " mm, module " + roundTo(modMm, 2) + " mm");
        if (modMm < (o.laser ? 0.4 : 0.3)) msg.push("Warning: modules are very small - may not scan. Make it bigger or shorten the content.");
    } else {
        msg.push("Type a code size on the Size & placement tab.");
    }
    if (o.gapFrac > 0 && q.ecl !== "H") msg.push("Tip: logo space works best with error correction H.");
    if (o.gapFrac > 0 || o.shape !== "square" || o.eye !== "square" || o.scale < 1) msg.push("Styled code: test-scan it with a phone before printing.");
    if ((!o.laser && v.codeCol === 1 && !o.codeRGB) || (!o.laser && v.eyeCol === 1 && !o.eyeRGB) || (o.bg === 2 && !o.bgRGB)) msg.push("Check the hex colour - use e.g. #1A1A1A.");
    if (o.laser && isCMYK) msg.push("Warning: this document is CMYK. Laser files must be RGB.");
}

function refreshBar(msg) {
    var v = values(), o = barOptions(v), items = [], errors = [], i, p;
    stCheck.text = "";
    if (!o.batch) {
        p = EAN.parse(v.barNum);
        if (p.ok) stCheck.text = p.added ? "+ check digit " + p.check : "\u2713 check digit OK";
        else if (p.check !== undefined) stCheck.text = "\u2717 should be " + p.check;
        if (!p.ok) throw new Error(p.msg);
        var addon = "";
        if (v.barAddonType > 0) {
            addon = String(v.barAddon).replace(/\s/g, "");
            var need = v.barAddonType === 1 ? 2 : 5;
            if (!new RegExp("^[0-9]{" + need + "}$").test(addon)) throw new Error("The add-on needs exactly " + need + " digits.");
        }
        items.push(EAN.layout(p.code, layoutOpts(o, addon)));
    } else {
        var lines = nl(v.barNums).split("\n"), res = [], n = 0;
        for (i = 0; i < lines.length; i++) {
            if (trim(lines[i]) === "") { res.push(""); continue; }
            n++;
            p = EAN.parse(lines[i]);
            if (p.ok) {
                res.push("\u2713 " + (p.added ? "+ " + p.check : "checked"));
                items.push(EAN.layout(p.code, layoutOpts(o, "")));
            } else {
                res.push("\u2717 " + (p.check !== undefined ? "should end " + p.check : "not valid"));
                errors.push("Line " + (i + 1) + ": " + p.msg);
            }
        }
        stNumsCheck.text = res.join("\n");
        if (n === 0) throw new Error("Paste or type the numbers, one per line.");
    }
    var w = items.length ? items[0].width : 113;
    var mag = o.byWidth ? (o.widthMm / (w * X100)) : (o.magPct / 100);
    if (isNaN(mag) || mag <= 0) throw new Error(o.byWidth ? "Type a width in mm." : "Type a magnification in %.");
    current = { mode: "bar", items: items, opt: o, mag: mag, errors: errors };

    var X = X100 * mag, it = items[0];
    if (!o.batch && it) {
        msg.push("EAN-13  -  " + spaced(it.code));
        var pre = EAN.prefixInfo(it.code);
        if (pre) msg.push("Prefix " + it.code.substr(0, 3) + " = " + pre);
        msg.push(fmt(it.width * X, 2) + " x " + fmt(it.height * X, 2) + " mm at " + roundTo(mag * 100, 1) + "% (bar " + fmt(X, 3) + " mm)");
        var pp = EAN.parse(v.barNum);
        msg.push(pp.added ? "\u2713 Check digit " + pp.check + " added automatically" : "\u2713 Check digit OK");
    } else if (o.batch) {
        var rowsN = Math.ceil(items.length / o.cols), colsN = Math.min(o.cols, items.length);
        msg.push(items.length + " barcode" + (items.length === 1 ? "" : "s") + (errors.length ? ", " + errors.length + " line(s) need fixing" : ", all valid"));
        if (items.length) {
            msg.push(colsN + " column" + (colsN === 1 ? "" : "s") + " x " + rowsN + " row" + (rowsN === 1 ? "" : "s") + ", " + roundTo(o.gapMm, 2) + " mm gap");
            msg.push("Grid " + fmt(colsN * it.width * X + (colsN - 1) * o.gapMm, 2) + " x " + fmt(rowsN * it.height * X + (rowsN - 1) * o.gapMm, 2) + " mm at " + roundTo(mag * 100, 1) + "%");
        }
        for (i = 0; i < Math.min(2, errors.length); i++) msg.push(errors[i]);
    }
    stMagInfo.text = it ? "%  \u2192  " + fmt(it.width * X, 2) + " x " + fmt(it.height * X, 2) + " mm" : "%";
    if (mag < 0.8 || mag > 2.0) msg.push("Warning: " + roundTo(mag * 100, 1) + "% is outside the allowed 80-200%.");
    if (o.digits && o.font === "ocrb" && !findOCRB()) msg.push("OCR-B isn't installed - Arial will be used.");
    if ((!o.laser && v.barCol === 1 && !o.barRGB) || (o.bg === 2 && !o.bgRGB)) msg.push("Check the hex colour - use e.g. #1A1A1A.");
    if (o.laser && isCMYK) msg.push("Warning: this document is CMYK. Laser files must be RGB.");
}

function refresh() {
    var msg = [];
    try {
        if (isBar()) refreshBar(msg); else refreshQR(msg);
    } catch (e) {
        current = null;
        msg.push(e.message);
    }
    stInfo.text = msg.join("\n");
    updateOkText();
    previewBox.hide();
    previewBox.show();
}

function updateOkText() {
    if (!isBar()) { btnOk.text = "Create QR"; return; }
    if (current && current.mode === "bar" && current.opt.batch && current.items.length > 1) btnOk.text = "Create " + current.items.length + " barcodes";
    else btnOk.text = "Create barcode";
}

// ----- preview drawing -----
function rgbA(rgb, fallback) { return rgb ? [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1] : fallback; }

function drawQRPreview(g, W, H, c) {
    var bgc = rgbA(c.opt.bgRGB, [1, 1, 1, 1]);
    g.newPath(); g.rectPath(0, 0, W, H); g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, bgc));
    var n = c.q.size, qz = c.opt.quiet, cell = Math.min(W, H) / (n + 2 * qz);
    var off = qz * cell, x, y, s = c.opt.scale, inset = cell * (1 - s) / 2;
    var colA = rgbA(c.opt.codeRGB, [0, 0, 0, 1]);
    var colE = c.opt.eyeRGB ? rgbA(c.opt.eyeRGB) : colA;
    var al = activeAligns(c.q, c.grid);
    g.newPath();
    for (y = 0; y < n; y++) {
        for (x = 0; x < n; x++) {
            if (!c.grid[y][x] || inFinder(x, y, n)) continue;
            if (inAligns(al, x, y)) { g.rectPath(off + x * cell, off + y * cell, cell + 0.6, cell + 0.6); continue; }
            if (c.opt.shape === "dot") g.ellipsePath(off + x * cell + inset, off + y * cell + inset, cell * s, cell * s);
            else g.rectPath(off + x * cell + inset, off + y * cell + inset, cell * s + (s === 1 ? 0.6 : 0), cell * s + (s === 1 ? 0.6 : 0));
        }
    }
    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, colA));
    var fo = finderOrigins(n), i, fx, fy, k, sizes = [[0, 7, colE], [1, 5, bgc], [2, 3, colE]];
    for (k = 0; k < 3; k++) {
        g.newPath();
        for (i = 0; i < 3; i++) {
            fx = off + (fo[i][0] + sizes[k][0]) * cell; fy = off + (fo[i][1] + sizes[k][0]) * cell;
            if (c.opt.eye === "circle") g.ellipsePath(fx, fy, sizes[k][1] * cell, sizes[k][1] * cell);
            else g.rectPath(fx, fy, sizes[k][1] * cell, sizes[k][1] * cell);
        }
        g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, sizes[k][2]));
    }
}

function drawOneBarcode(g, L, ox, oy, s, brush, pen, withText) {
    var i, b;
    g.newPath();
    for (i = 0; i < L.bars.length; i++) {
        b = L.bars[i];
        g.rectPath(ox + b.x * s, oy + b.y0 * s, Math.max(0.6, b.w * s), (b.y1 - b.y0) * s);
    }
    g.fillPath(brush);
    if (!withText || s < 1.1) return;
    try { g.font = ScriptUI.newFont("Courier New", "REGULAR", Math.max(6, Math.round(8.33 * s / 0.72))); } catch (e) {}
    for (i = 0; i < L.texts.length; i++) {
        var tx = L.texts[i], sz = g.measureString(tx.ch);
        g.drawString(tx.ch, pen, ox + tx.cx * s - sz[0] / 2, oy + tx.bottom * s - sz[1] * 0.92);
    }
}

function drawBarPreview(g, W, H, c) {
    var bgc = rgbA(c.opt.bgRGB, [1, 1, 1, 1]);
    g.newPath(); g.rectPath(0, 0, W, H); g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, bgc));
    if (!c.items.length) return;
    var col = rgbA(c.opt.barRGB, [0, 0, 0, 1]);
    var brush = g.newBrush(g.BrushType.SOLID_COLOR, col), pen = g.newPen(g.PenType.SOLID_COLOR, col, 1);
    var L0 = c.items[0], pad = 10;
    if (!c.opt.batch) {
        var s = Math.min((W - 2 * pad) / L0.width, (H - 2 * pad) / L0.height);
        drawOneBarcode(g, L0, (W - L0.width * s) / 2, (H - L0.height * s) / 2, s, brush, pen, true);
        return;
    }
    var shown = Math.min(c.items.length, 24);
    var cols = Math.min(c.opt.cols, shown), rows = Math.ceil(shown / cols);
    var gapX = c.opt.gapMm / (X100 * c.mag);
    var gw = cols * L0.width + (cols - 1) * gapX, gh = rows * L0.height + (rows - 1) * gapX;
    var s2 = Math.min((W - 2 * pad) / gw, (H - 2 * pad) / gh);
    var ox = (W - gw * s2) / 2, oy = (H - gh * s2) / 2, i;
    for (i = 0; i < shown; i++) {
        var cI = i % cols, rI = Math.floor(i / cols);
        drawOneBarcode(g, c.items[i], ox + cI * (L0.width + gapX) * s2, oy + rI * (L0.height + gapX) * s2, s2, brush, pen, true);
    }
}

previewBox.onDraw = function () {
    var g = this.graphics, W = this.size[0], H = this.size[1], c = current;
    if (!c) {
        g.newPath(); g.rectPath(0, 0, W, H); g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [1, 1, 1, 1]));
        g.newPath();
        g.moveTo(W * 0.3, H * 0.3); g.lineTo(W * 0.7, H * 0.7);
        g.moveTo(W * 0.7, H * 0.3); g.lineTo(W * 0.3, H * 0.7);
        g.strokePath(g.newPen(g.PenType.SOLID_COLOR, [0.8, 0.8, 0.8, 1], 3));
        return;
    }
    if (c.mode === "qr") drawQRPreview(g, W, H, c);
    else drawBarPreview(g, W, H, c);
};

// ----- showing the right parts -----
function updateUI() {
    var bar = isBar(), i;
    cQR.visible = !bar; cBar.visible = bar;
    sQR.visible = !bar; sBar.visible = bar;
    oQR.visible = !bar; oBar.visible = bar;
    var tIdx = ddType.selection ? ddType.selection.index : 0;
    for (i = 0; i < typeGroups.length; i++) typeGroups[i].visible = (i === tIdx);
    var laser = ddPurpose.selection.index === 1;
    pPrint.visible = !laser; pLaser.visible = laser;
    etCodeHex.enabled = ddCodeCol.selection.index === 1;
    etEyeHex.enabled = ddEyeCol.selection.index === 1;
    etBgHex.enabled = ddBg.selection.index === 2;
    etRadius.enabled = cbOutline.value;
    gSingle.visible = !cbBatch.value; gBatch.visible = cbBatch.value;
    etAddon.enabled = ddAddon.selection.index > 0;
    var bl = ddBarPurpose.selection.index === 1;
    pBarPrint.visible = !bl; pBarLaser.visible = bl;
    etBarHex.enabled = ddBarCol.selection.index === 1;
    etBarBgHex.enabled = ddBarBg.selection.index === 2;
    etBarRadius.enabled = cbBarOutline.value;
    cbMarker.enabled = ddDigits.selection.index !== 2;
    ctrls.barMag.enabled = rbMag.value;
    etBarWidth.enabled = rbWidth.value;
}

(function wire() {
    var k, c;
    function both() { updateUI(); refresh(); }
    for (k in ctrls) {
        if (!ctrls.hasOwnProperty(k)) continue;
        c = ctrls[k];
        if (c.type === "edittext") { c.onChanging = refresh; c.onChange = refresh; }
        else c.onChange = c.onClick = both;
    }
    rbModeQR.onClick = rbModeBar.onClick = both;
    rbMag.onClick = function () { rbMag.value = true; rbWidth.value = false; both(); };
    rbWidth.onClick = function () { rbWidth.value = true; rbMag.value = false; both(); };
})();

btnOk.onClick = function () {
    refresh();
    if (!current) { alert(stInfo.text); return; }
    var v = values();
    if (current.mode === "qr") {
        var o = current.opt;
        if (isNaN(o.sizeMm) || o.sizeMm <= 0) { alert("Type a code size in mm on the Size & placement tab."); return; }
        if (!o.laser && ((v.codeCol === 1 && !o.codeRGB) || (v.eyeCol === 1 && !o.eyeRGB) || (o.bg === 2 && !o.bgRGB))) { alert("One of the hex colours isn't valid. Use e.g. #1A1A1A."); return; }
        if (o.laser && isCMYK && !confirm("This document is CMYK, but laser files must be RGB.\nCreate the QR code anyway?")) return;
    } else {
        var b = current.opt;
        if (current.errors.length) {
            alert("Some numbers need fixing first:\n\n" + current.errors.slice(0, 10).join("\n") + (current.errors.length > 10 ? "\n..." : ""));
            return;
        }
        if (!current.items.length) { alert("There's no number to make a barcode from."); return; }
        if (!b.laser && ((v.barCol === 1 && !b.barRGB) || (b.bg === 2 && !b.bgRGB))) { alert("One of the hex colours isn't valid. Use e.g. #1A1A1A."); return; }
        if (b.laser && isCMYK && !confirm("This document is CMYK, but laser files must be RGB.\nCreate the barcode anyway?")) return;
    }
    win.close(1);
};

// fonts and show
(function setFonts(c) {
    try { c.graphics.font = FONT; } catch (e) {}
    if (c.children) for (var i = 0; i < c.children.length; i++) setFonts(c.children[i]);
})(win);
try { btnOk.graphics.font = FONT_B; rbModeQR.graphics.font = FONT_B; rbModeBar.graphics.font = FONT_B; } catch (e) {}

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
    o.mode = isBar() ? "bar" : "qr";
    o.barSizeBy = rbWidth.value ? "width" : "mag";
    saveSettings(o);
})();

if (result !== 1 || !current) return;

// =====================================================================
//  Drawing in Illustrator (shared helpers)
// =====================================================================
var layer = doc.activeLayer;
if (layer.locked || !layer.visible) { alert("The active layer is locked or hidden - unlock/show it and try again."); return; }

function makeColor(rgb, kBlack, laser) {
    if (kBlack) {
        if (isCMYK && !laser) { var k = new CMYKColor(); k.cyan = 0; k.magenta = 0; k.yellow = 0; k.black = 100; return k; }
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
function greenRGB() { var g = new RGBColor(); g.red = 0; g.green = 255; g.blue = 0; return g; }

// centre of what's on screen right now (document coordinates)
var viewCentre;
try { viewCentre = doc.activeView.centerPoint; } catch (eV) { viewCentre = null; }
if (!viewCentre) {
    var abr = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
    viewCentre = [(abr[0] + abr[2]) / 2, (abr[1] + abr[3]) / 2];
}

function addPoly(parent, pts) {
    var p = parent.pathItems.add();
    p.setEntirePath(pts);
    p.closed = true;
    return p;
}
function addRect(parent, L, T, w, h) { return addPoly(parent, [[L, T], [L + w, T], [L + w, T - h], [L, T - h]]); }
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
function addCircle(parent, Xc, Yc, rad, reverse) {
    var k = rad * KAPPA;
    return addBez(parent, [
        [Xc, Yc + rad, Xc - k, Yc + rad, Xc + k, Yc + rad],
        [Xc + rad, Yc, Xc + rad, Yc + k, Xc + rad, Yc - k],
        [Xc, Yc - rad, Xc + k, Yc - rad, Xc - k, Yc - rad],
        [Xc - rad, Yc, Xc - rad, Yc - k, Xc - rad, Yc + k]
    ], reverse);
}
function styleFill(cp, col) {
    if (!cp.pathItems.length) return;
    var p = cp.pathItems[0];
    p.filled = true;
    p.fillColor = col;
    p.stroked = false;
}
function addOutline(parent, L, T, w, h, radiusMm) {
    var ol = addRoundRect(parent, L, T, w, h, mm2pt(radiusMm) / SF, false);
    ol.name = "Cut outline";
    ol.filled = false;
    ol.stroked = true;
    ol.strokeColor = greenRGB();
    ol.strokeWidth = 0.5 / SF;
    return ol;
}

var lastGroup = null;
if (current.mode === "qr") drawQR(); else drawBarcodes();
doc.selection = null;
try { lastGroup.selected = true; } catch (eSel) {}
app.redraw();

// =====================================================================
//  QR drawing
// =====================================================================
function drawQR() {
    var q = current.q, opt = current.opt, grid = current.grid, n = q.size;
    var codePt = mm2pt(opt.sizeMm) / SF;
    var cx = viewCentre[0], cy = viewCentre[1];
    var m = codePt / n;
    var ox = cx - codePt / 2, oy = cy + codePt / 2;
    function P(gx, gy) { return [ox + gx * m, oy - gy * m]; }

    var group = layer.groupItems.add();
    lastGroup = group;
    var label = current.payload.label.replace(/[\r\n]+/g, " ");
    if (label.length > 40) label = label.substr(0, 40) + "...";
    group.name = "QR - " + TYPES[ddType.selection.index].name + " - " + label;

    var qzPt = opt.quiet * m;
    var outerL = ox - qzPt, outerT = oy + qzPt, outerW = codePt + 2 * qzPt;
    if (opt.bgRGB) {
        var bgRect = addRect(group, outerL, outerT, outerW, outerW);
        bgRect.name = "QR background";
        bgRect.filled = true;
        bgRect.fillColor = makeColor(opt.bgRGB, false, false);
        bgRect.stroked = false;
    }

    var codeColor = opt.codeRGB ? makeColor(opt.codeRGB, false, opt.laser) : makeColor(null, true, opt.laser);
    var eyesOwnColour = !!opt.eyeRGB;
    var eyesInGrid = opt.shape === "square" && opt.scale >= 1 && opt.eye === "square" && !eyesOwnColour;
    var cpCode = group.compoundPathItems.add();
    cpCode.name = "QR modules";

    var x, y, s = opt.scale, inset = m * (1 - s) / 2;
    var traced = opt.shape === "square" && s >= 1;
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
        ac = P(aligns[ai][0] + 0.5, aligns[ai][1] + 0.5);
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
        if (eyesOwnColour) styleFill(cpEyes, makeColor(opt.eyeRGB, false, false));
    }
    styleFill(cpCode, codeColor);
    if (opt.outline) addOutline(group, outerL, outerT, outerW, outerW, opt.radiusMm);
}

// =====================================================================
//  Barcode drawing
// =====================================================================
var _ocrb;   // undefined = not looked up yet, null = not installed
function findOCRB() {
    if (_ocrb !== undefined) return _ocrb;
    _ocrb = null;
    var names = ["OCRB", "OCR-B", "OCRBStd", "OCR-B-Regular", "OCRB-Regular", "OCR-B10BT-Regular", "OCRB10PitchBT-Regular", "OCRBStd-Regular", "OCR-B-10BT"], i;
    for (i = 0; i < names.length; i++) {
        try { _ocrb = app.textFonts.getByName(names[i]); if (_ocrb) return _ocrb; } catch (e) { _ocrb = null; }
    }
    try {
        var tf = app.textFonts, n = tf.length, f;
        for (i = 0; i < n; i++) {
            f = tf[i];
            if (/ocr[\s\-_]?b/i.test(f.name) || /ocr[\s\-_]?b/i.test(f.family)) { _ocrb = f; return _ocrb; }
        }
    } catch (e2) {}
    return _ocrb;
}
function arialFont() {
    var names = ["ArialMT", "Arial-Regular", "Arial"], i;
    for (i = 0; i < names.length; i++) { try { return app.textFonts.getByName(names[i]); } catch (e) {} }
    return null;
}

// Moves every path inside an outlined text group into a compound path (for laser files).
function mergePathsInto(item, cp) {
    var i;
    if (item.typename === "PathItem") { item.move(cp, ElementPlacement.PLACEATEND); return; }
    if (item.typename === "CompoundPathItem") {
        for (i = item.pathItems.length - 1; i >= 0; i--) item.pathItems[i].move(cp, ElementPlacement.PLACEATEND);
        try { item.remove(); } catch (e) {}
        return;
    }
    if (item.typename === "GroupItem") {
        for (i = item.pageItems.length - 1; i >= 0; i--) mergePathsInto(item.pageItems[i], cp);
        try { if (item.pageItems.length === 0) item.remove(); } catch (e2) {}
    }
}

// Draws one barcode with its top-left corner (quiet zones included) at L, T. Returns its group.
function drawOneBarcodeAI(parent, Lay, L, T, Xpt, o, name) {
    var grp = parent.groupItems.add();
    grp.name = name;
    var W = Lay.width * Xpt, H = Lay.height * Xpt, i, b;
    if (o.bgRGB) {
        var bg = addRect(grp, L, T, W, H);
        bg.name = "Background";
        bg.filled = true;
        bg.fillColor = makeColor(o.bgRGB, false, false);
        bg.stroked = false;
    }
    var col = o.barRGB ? makeColor(o.barRGB, false, o.laser) : makeColor(null, true, o.laser);
    var cp = grp.compoundPathItems.add();
    cp.name = "Bars";
    var bwr = mm2pt(o.bwrMm) / SF;
    for (i = 0; i < Lay.bars.length; i++) {
        b = Lay.bars[i];
        var bw = Math.max(b.w * Xpt - bwr, b.w * Xpt * 0.3);
        addRect(cp, L + b.x * Xpt + (b.w * Xpt - bw) / 2, T - b.y0 * Xpt, bw, (b.y1 - b.y0) * Xpt);
    }
    styleFill(cp, col);

    if (Lay.texts.length) {
        var font = (o.font === "ocrb" ? findOCRB() : null) || arialFont();
        var outlines = [], refH = 0, gb;
        for (i = 0; i < Lay.texts.length; i++) {
            var tf = grp.textFrames.add();
            tf.contents = Lay.texts[i].ch;
            var ca = tf.textRange.characterAttributes;
            if (font) ca.textFont = font;
            ca.size = 12 / SF;
            ca.fillColor = col;
            try { ca.strokeColor = new NoColor(); } catch (eNC) {}
            var og = tf.createOutline();
            outlines.push(og);
            if (!Lay.texts[i].marker) {
                gb = og.geometricBounds;
                refH = Math.max(refH, gb[1] - gb[3]);
            }
        }
        var targetH = 8.33 * Xpt, sc = refH > 0 ? targetH / refH * 100 : 100;
        for (i = 0; i < outlines.length; i++) {
            var t = Lay.texts[i], og2 = outlines[i];
            var scI = t.marker ? sc * 0.7 : sc;   // the > marker is drawn a bit smaller so it stays inside the quiet zone
            og2.resize(scI, scI, true, true, true, true, 100, Transformation.CENTER);
            gb = og2.geometricBounds;
            var cxT = L + t.cx * Xpt, bottomT = T - t.bottom * Xpt;
            var dy = t.marker ? (bottomT + targetH / 2) - (gb[1] + gb[3]) / 2 : bottomT - gb[3];
            og2.translate(cxT - (gb[0] + gb[2]) / 2, dy);
            og2.name = t.marker ? "Quiet-zone marker" : "Digit " + t.ch;
            if (o.laser) { try { mergePathsInto(og2, cp); } catch (eM) {} }
        }
        if (o.laser) styleFill(cp, col);
    }
    if (o.outline) addOutline(grp, L, T, W, H, o.radiusMm);
    return grp;
}

function drawBarcodes() {
    var o = current.opt, items = current.items, Xpt = mm2pt(X100 * current.mag) / SF;
    var W = items[0].width * Xpt, H = items[0].height * Xpt, i;
    if (!o.batch) {
        lastGroup = drawOneBarcodeAI(layer, items[0], viewCentre[0] - W / 2, viewCentre[1] + H / 2, Xpt, o, "EAN-13 " + items[0].code);
        return;
    }
    var cols = Math.min(o.cols, items.length), rows = Math.ceil(items.length / cols);
    var gap = mm2pt(o.gapMm) / SF;
    var gw = cols * W + (cols - 1) * gap, gh = rows * H + (rows - 1) * gap;
    var L0 = viewCentre[0] - gw / 2, T0 = viewCentre[1] + gh / 2;
    var outer = layer.groupItems.add();
    outer.name = "Barcodes (" + items.length + ")";
    for (i = 0; i < items.length; i++) {
        var cI = i % cols, rI = Math.floor(i / cols);
        var nm = o.nameEach ? items[i].code : "EAN-13";
        var g = drawOneBarcodeAI(outer, items[i], L0 + cI * (W + gap), T0 - rI * (H + gap), Xpt, o, nm);
        g.move(outer, ElementPlacement.PLACEATEND);   // keep reading order in the Layers panel
    }
    lastGroup = outer;
}

})();
