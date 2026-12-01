#!/usr/bin/env node
/*
================================================================================
 nest.js — Contour nesting engine (runs in Node.js, outside Illustrator)
================================================================================
 Reads  nest_input.json  (written by 1_ExportForNest.jsx)
 Writes nest_result.json (read by  3_ApplyNest.jsx)

 Top-left extreme-point placement with contour-true spacing, contour
 candidates, grid probing and gravity slide.

 HOLES: a closed green cut that sits directly inside a pink outline is a hole.
 Its inside counts as free sheet, so smaller parts can be nested into it
 (and into holes of those parts, and so on). Loose green outlines that sit
 inside another object's pink outline are paired with it and move along.
 Colours are read by depth (pink → green → pink → green…); a mismatch still
 counts as a hole (it's a through-cut either way) but is reported.

 Usage:  node nest.js <input.json> <output.json>
================================================================================
*/
"use strict";
const fs = require("fs");

const inPath  = process.argv[2];
const outPath = process.argv[3];
if (!inPath || !outPath) { console.error("usage: node nest.js input.json output.json"); process.exit(1); }

const IN = JSON.parse(fs.readFileSync(inPath, "utf8"));

// ---------------------------------------------------------------------------
// CONFIG (millimetres). Values in the input file (spacing/margin) win.
// ---------------------------------------------------------------------------
const CFG = {
  SPACING_MM:      IN.spacingMM   ?? 2.0,
  MARGIN_MM:       IN.marginMM    ?? 5.0,
  ROTATION_STEP:   IN.rotationStep ?? 45,   // degrees; 360 = none
  ALIGN_TO_EDGES:  true,
  CAND_TOL_MM:     2.0,
  PROBE_GRID_MM:   3.0,
  SLIDE_MAX_MM:    8.0,
  SLIDE_MIN_MM:    0.1,
  NUDGE_MM:        1.0, NUDGE_TRIES: 4,
  HASH_CELL_MM:    10.0,
  TIME_LIMIT_S:    IN.timeLimitS ?? 60,
  SORT_BY:         "area",
};
// Large Canvas documents (artboards over 5.77 m) store every size at 1/10.
// SF is 10 there and 1 in normal documents (sent by step 1), so mm values are divided by it.
const SF = IN.scaleFactor > 0 ? IN.scaleFactor : 1;
const PT = 2.834645669291339 / SF;   // mm -> document units
const SPACING = CFG.SPACING_MM * PT, MARGIN = CFG.MARGIN_MM * PT, SP2 = SPACING * SPACING;
const CANDTOL = CFG.CAND_TOL_MM * PT, GRID = CFG.PROBE_GRID_MM * PT;
const SLMAX = CFG.SLIDE_MAX_MM * PT, SLMIN = CFG.SLIDE_MIN_MM * PT;
const NUDGE = CFG.NUDGE_MM * PT, HCELL = CFG.HASH_CELL_MM * PT;
const T0 = Date.now();
const timeUp = () => Date.now() - T0 > CFG.TIME_LIMIT_S * 1000;

// ---------------------------------------------------------------------------
// Geometry on flat rings [x0,y0,x1,y1,...]
// ---------------------------------------------------------------------------
function ringBB(r) {
  let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12;
  for (let i = 0; i < r.length; i += 2) {
    if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i];
    if (r[i+1] < y0) y0 = r[i+1]; if (r[i+1] > y1) y1 = r[i+1];
  }
  return [x0, y0, x1, y1];
}
// A shape = material outlines (first nOut rings) + free holes (the rest).
function makeShape(rings, nOut) {
  const bbs = rings.map(ringBB);
  let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12;
  for (let i = 0; i < nOut; i++) { const b = bbs[i];
    if (b[0] < x0) x0 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > y1) y1 = b[3]; }
  return { rings, bbs, nOut, bb: [x0, y0, x1, y1] };
}
function translatedShape(S, dx, dy) {
  return makeShape(S.rings.map(r => { const n = new Array(r.length);
    for (let j = 0; j < r.length; j += 2) { n[j] = r[j] + dx; n[j+1] = r[j+1] + dy; } return n; }), S.nOut);
}
function rotateRings(rings, deg) {
  const c = Math.cos(deg*Math.PI/180), s = Math.sin(deg*Math.PI/180);
  return rings.map(r => { const n = new Array(r.length);
    for (let j = 0; j < r.length; j += 2) { n[j] = r[j]*c - r[j+1]*s; n[j+1] = r[j]*s + r[j+1]*c; } return n; });
}
function normaliseRings(rings) {
  let x0 = 1e12, y0 = 1e12;
  for (const r of rings) for (let j = 0; j < r.length; j += 2) { if (r[j] < x0) x0 = r[j]; if (r[j+1] < y0) y0 = r[j+1]; }
  for (const r of rings) for (let j = 0; j < r.length; j += 2) { r[j] -= x0; r[j+1] -= y0; }
  return rings;
}
function ringArea(r) { let a = 0, n = r.length;
  for (let i = 0; i < n; i += 2) { const k = (i+2)%n; a += r[i]*r[k+1] - r[k]*r[i+1]; } return Math.abs(a/2); }
function decimate(r, tol) {
  if (tol <= 0 || r.length <= 8) return r;
  const t2 = tol*tol, out = [r[0], r[1]]; let lx = r[0], ly = r[1];
  for (let i = 2; i < r.length; i += 2) { const dx = r[i]-lx, dy = r[i+1]-ly;
    if (dx*dx+dy*dy >= t2) { out.push(r[i], r[i+1]); lx = r[i]; ly = r[i+1]; } }
  return out.length >= 6 ? out : r;
}
function hullCross(o,a,b){ return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]); }
function convexHull(pts) {
  pts.sort((a,b)=> a[0]===b[0] ? a[1]-b[1] : a[0]-b[0]);
  const n = pts.length; if (n < 3) return pts;
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length>=2 && hullCross(lower[lower.length-2],lower[lower.length-1],p)<=0) lower.pop(); lower.push(p); }
  for (let i = n-1; i >= 0; i--) { const p = pts[i]; while (upper.length>=2 && hullCross(upper[upper.length-2],upper[upper.length-1],p)<=0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop(); return lower.concat(upper);
}
function straightenAngle(rings) {
  const pts = []; for (const r of rings) for (let j = 0; j < r.length; j += 2) pts.push([r[j], r[j+1]]);
  const h = convexHull(pts); if (h.length < 3) return 0;
  let bestArea = 1e30, bestDeg = 0;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i+1)%h.length], ang = Math.atan2(b[1]-a[1], b[0]-a[0]);
    const c = Math.cos(-ang), s = Math.sin(-ang);
    let x0=1e12,y0=1e12,x1=-1e12,y1=-1e12;
    for (const p of h) { const x = p[0]*c-p[1]*s, y = p[0]*s+p[1]*c;
      if (x<x0)x0=x; if (x>x1)x1=x; if (y<y0)y0=y; if (y>y1)y1=y; }
    const area = (x1-x0)*(y1-y0);
    if (area < bestArea-1e-9) { bestArea = area; bestDeg = -ang*180/Math.PI; }
  }
  while (bestDeg > 45) bestDeg -= 90; while (bestDeg <= -45) bestDeg += 90;
  return bestDeg;
}
function orient(ax,ay,bx,by,cx,cy){ const v=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax); return v>1e-9?1:v<-1e-9?-1:0; }
function segsCross(ax,ay,bx,by,cx,cy,dx,dy){
  return orient(ax,ay,bx,by,cx,cy)!==orient(ax,ay,bx,by,dx,dy) && orient(cx,cy,dx,dy,ax,ay)!==orient(cx,cy,dx,dy,bx,by); }
function ptSegD2(px,py,ax,ay,bx,by){ const vx=bx-ax,vy=by-ay,wx=px-ax,wy=py-ay,L2=vx*vx+vy*vy;
  let t = L2>0?(wx*vx+wy*vy)/L2:0; t = t<0?0:t>1?1:t; const dx=px-(ax+t*vx),dy=py-(ay+t*vy); return dx*dx+dy*dy; }
function segSegD2(ax,ay,bx,by,cx,cy,dx,dy){
  if (segsCross(ax,ay,bx,by,cx,cy,dx,dy)) return 0;
  return Math.min(ptSegD2(ax,ay,cx,cy,dx,dy), ptSegD2(bx,by,cx,cy,dx,dy), ptSegD2(cx,cy,ax,ay,bx,by), ptSegD2(dx,dy,ax,ay,bx,by)); }
function pointInRing(px,py,r,ox,oy){ let inside=false; const n=r.length;
  for (let i=0,j=n-2;i<n;j=i,i+=2){ const ax=r[i]+ox,ay=r[i+1]+oy,bx=r[j]+ox,by=r[j+1]+oy;
    if ((ay>py)!==(by>py) && px < (bx-ax)*(py-ay)/(by-ay)+ax) inside=!inside; } return inside; }
const inBB = (x,y,b) => x>=b[0] && x<=b[2] && y>=b[1] && y<=b[3];
const bbInside = (a,b) => a[0]>=b[0] && a[1]>=b[1] && a[2]<=b[2] && a[3]<=b[3];
function allInside(p, k) { for (let i = 0; i < p.length; i += 2) if (!pointInRing(p[i], p[i+1], k, 0, 0)) return false; return true; }

// Is (x,y) on solid material of shape S? (inside an outline, not inside a free hole)
function inMaterial(S, x, y) {
  if (!inBB(x, y, S.bb)) return false;
  let inside = false;
  for (let i = 0; i < S.nOut; i++) if (inBB(x, y, S.bbs[i]) && pointInRing(x, y, S.rings[i], 0, 0)) { inside = true; break; }
  if (!inside) return false;
  for (let i = S.nOut; i < S.rings.length; i++) if (inBB(x, y, S.bbs[i]) && pointInRing(x, y, S.rings[i], 0, 0)) return false;
  return true;
}
// Is (x,y) inside one of S's free holes?
function inHoleOf(S, x, y) {
  if (!inBB(x, y, S.bb)) return false;
  for (let i = S.nOut; i < S.rings.length; i++) if (inBB(x, y, S.bbs[i]) && pointInRing(x, y, S.rings[i], 0, 0)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Turn exported objects into nestable parts (pairing outlines with holes)
// ---------------------------------------------------------------------------
const isCut = r => r.z && (r.c === "pink" || r.c === "green");
function buildGroups(items) {
  const R = [], byItem = items.map(() => []);
  items.forEach((it, ii) => (it.rings || []).forEach(raw => {
    const r = Array.isArray(raw) ? { p: raw, c: "other", z: 1 } : raw;   // old-format fallback
    if (!r.p || r.p.length < 6) return;
    const ring = { p: r.p, c: r.c || "other", z: !!r.z, item: ii, bb: ringBB(r.p), area: ringArea(r.p), parent: null };
    R.push(ring); byItem[ii].push(ring);
  }));
  // Each cut ring's direct container = smallest cut ring that fully encloses it.
  const cut = R.filter(isCut);
  for (const r of cut) { let best = null;
    for (const k of cut) {
      if (k === r || k.area <= r.area || (best && k.area >= best.area)) continue;
      if (!bbInside(r.bb, k.bb) || !allInside(r.p, k.p)) continue;
      best = k; }
    r.parent = best; }
  // Pair loose green-only objects with the pink outline they sit directly inside.
  const par = items.map((_, i) => i);
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const greenOnly = byItem.map(rs => rs.length > 0 && rs.every(r => r.z && r.c === "green"));
  for (const r of cut)
    if (r.c === "green" && r.parent && r.parent.c === "pink" && r.parent.item !== r.item && greenOnly[r.item])
      par[find(r.item)] = find(r.parent.item);

  const groups = new Map();
  items.forEach((_, ii) => { const k = find(ii); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(ii); });
  const out = [];
  for (const [root, members] of groups) {
    if (members.every(ii => items[ii].opt)) continue;           // unpaired loose extras: ignore
    const RG = []; for (const ii of members) RG.push(...byItem[ii]);
    if (!RG.length) continue;
    const mine = r => find(r.item) === root;
    const depth = r => { let d = 0, k = r.parent; while (k && mine(k)) { d++; k = k.parent; } return d; };
    const outers = [], holes = []; let warn = false;
    for (const r of RG) { if (!isCut(r)) continue;
      const d = depth(r);
      if (d === 0) outers.push(r);
      else if (d % 2 === 1 && !RG.some(o => o.parent === r)) {     // empty hole = free space
        holes.push(r); if (r.c !== "green" || r.parent.c !== "pink") warn = true; }
    }
    // Everything else (scores, perforations, engraving, unknown colours) only
    // matters if it isn't already inside an outline.
    for (const r of RG) { if (isCut(r)) continue;
      if (!outers.some(o => bbInside(r.bb, o.bb) && pointInRing(r.p[0], r.p[1], o.p, 0, 0))) outers.push(r); }
    if (!outers.length) continue;
    if (!holes.length && outers.some(o => o.c === "pink")) warn = true;
    out.push({ ids: members.map(ii => items[ii].id), outers: outers.map(r => r.p), holes: holes.map(r => r.p), warn });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Spatial hash of placed segments
// ---------------------------------------------------------------------------
const HASH = new Map();
const hcell = v => Math.floor(v / HCELL);
function hashInsertShape(S) {
  for (const r of S.rings) { const n = r.length;
    for (let s = 0; s < n; s += 2) { const sn=(s+2)%n, ax=r[s],ay=r[s+1],bx=r[sn],by=r[sn+1];
      const x0=hcell(Math.min(ax,bx)), x1=hcell(Math.max(ax,bx)), y0=hcell(Math.min(ay,by)), y1=hcell(Math.max(ay,by));
      for (let cy=y0;cy<=y1;cy++) for (let cx=x0;cx<=x1;cx++) { const k=cx*100003+cy;
        let a = HASH.get(k); if (!a) { a = []; HASH.set(k, a); } a.push(ax,ay,bx,by); } } }
}
function segmentsTooClose(V, dx, dy) {
  for (const ra of V.rings) { const na = ra.length;
    for (let s = 0; s < na; s += 2) { const sn=(s+2)%na, ax=ra[s]+dx,ay=ra[s+1]+dy,bx=ra[sn]+dx,by=ra[sn+1]+dy;
      const x0=hcell(Math.min(ax,bx)-SPACING), x1=hcell(Math.max(ax,bx)+SPACING), y0=hcell(Math.min(ay,by)-SPACING), y1=hcell(Math.max(ay,by)+SPACING);
      for (let cy=y0;cy<=y1;cy++) for (let cx=x0;cx<=x1;cx++) { const segs = HASH.get(cx*100003+cy); if (!segs) continue;
        for (let t=0;t<segs.length;t+=4) if (segSegD2(ax,ay,bx,by,segs[t],segs[t+1],segs[t+2],segs[t+3]) < SP2) return true; } } }
  return false;
}
// With no edges crossing, one point per outline tells us if a shape sits on
// the other's material (bad) or in a hole / outside (fine).
function overlapsEitherWay(V, dx, dy, P) {
  if (V.bb[0]+dx > P.bb[2] || V.bb[2]+dx < P.bb[0] || V.bb[1]+dy > P.bb[3] || V.bb[3]+dy < P.bb[1]) return false;
  for (let i = 0; i < V.nOut; i++) { const r = V.rings[i]; if (inMaterial(P, r[0]+dx, r[1]+dy)) return true; }
  for (let i = 0; i < P.nOut; i++) { const r = P.rings[i]; if (inMaterial(V, r[0]-dx, r[1]-dy)) return true; }
  return false;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
const [abL, abT, abR, abB] = IN.artboard;      // [L, T, R, B], y-up
const usableW = (abR - abL) - 2*MARGIN, usableH = (abT - abB) - 2*MARGIN;
if (usableW <= 0 || usableH <= 0) { fs.writeFileSync(outPath, JSON.stringify({ error: "Margins larger than artboard." })); process.exit(0); }
const ORG_X = abL + MARGIN, ORG_Y = abT - MARGIN;

const placed = [];
for (const g of buildGroups(IN.obstacles || [])) placed.push(makeShape(g.outers.concat(g.holes), g.outers.length));

let rotations = [0];
if (CFG.ROTATION_STEP > 0 && CFG.ROTATION_STEP < 360) { rotations = []; for (let d = 0; d < 360; d += CFG.ROTATION_STEP) rotations.push(d); }

function makeProbes(sh, w, h) {   // quick-reject points that are on this part's own material
  const out = [];
  for (const p of [[w*0.5, h*0.5], [SPACING, h-SPACING]]) if (inMaterial(sh, p[0], p[1])) out.push(p);
  return out;
}
const parts = [];
let holesFound = 0, colourWarnings = 0;
for (const g of buildGroups(IN.parts || [])) {
  const all = g.outers.concat(g.holes), nOut = g.outers.length;
  const baseDeg = CFG.ALIGN_TO_EDGES ? straightenAngle(g.outers) : 0;
  const variants = rotations.map(rd => { const ang = baseDeg + rd;
    const sh = makeShape(normaliseRings(rotateRings(all, ang)), nOut);
    const w = sh.bb[2]-sh.bb[0], h = sh.bb[3]-sh.bb[1];
    return { angle: ang, shape: sh, w, h, probes: makeProbes(sh, w, h) }; });
  const area = g.outers.reduce((s, r) => s + ringArea(r), 0);
  holesFound += g.holes.length; if (g.warn) colourWarnings++;
  parts.push({ id: g.ids[0], ids: g.ids, variants, area, w: variants[0].w, h: variants[0].h });
}
parts.sort((a,b) => CFG.SORT_BY==="height" ? b.h-a.h : CFG.SORT_BY==="width" ? b.w-a.w : b.area-a.area);

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------
const candidates = [], candKeys = new Set();
const CAND_Q = 0.5 / SF;   // 0.5 pt rounding grid for spotting duplicate candidates
const candKey = (px,pt) => Math.round(px/CAND_Q)*1e6 + Math.round(pt/CAND_Q);
function addCandidate(px, pt) {
  if (px < 0) px = 0; if (pt < 0) pt = 0;
  if (px > usableW-1e-6 || pt > usableH-1e-6) return;
  const k = candKey(px, pt); if (candKeys.has(k)) return;
  candKeys.add(k); candidates.push({ px, pt, key: k });
}
function removeCandidate(i) { candKeys.delete(candidates[i].key); candidates.splice(i, 1); }
addCandidate(0, 0);
function seedFromShape(S) {
  const bb = S.bb;
  addCandidate((bb[2]+SPACING)-ORG_X, ORG_Y-bb[3]);
  addCandidate(bb[0]-ORG_X, (ORG_Y-bb[1])+SPACING);
  for (const ring of S.rings) { const r = decimate(ring, CANDTOL);
    for (let j = 0; j < r.length; j += 2) { const px = r[j]-ORG_X, pt = ORG_Y-r[j+1];
      addCandidate(px+SPACING, pt); addCandidate(px, pt+SPACING); addCandidate(px+SPACING, pt+SPACING); } }
}
let envR = 0, envB = 0;
function growEnvelope(S) { envR = Math.max(envR, S.bb[2]-ORG_X); envB = Math.max(envB, ORG_Y-S.bb[1]); }
for (const S of placed) { seedFromShape(S); hashInsertShape(S); growEnvelope(S); }

function pointBlocked(x, y) { for (const P of placed) if (inMaterial(P, x, y)) return true; return false; }
function fits(v, px, pt) {
  if (px < -1e-6 || pt < -1e-6) return false;
  if (px+v.w > usableW+1e-6 || pt+v.h > usableH+1e-6) return false;
  const dx = ORG_X+px, dy = (ORG_Y-pt)-v.h;
  for (const q of v.probes) if (pointBlocked(dx+q[0], dy+q[1])) return false;
  if (segmentsTooClose(v.shape, dx, dy)) return false;
  for (const P of placed) if (overlapsEitherWay(v.shape, dx, dy, P)) return false;
  return true;
}
function fitsNudged(v, px, pt, out) {
  if (fits(v,px,pt)) { out.px=px; out.pt=pt; return true; }
  for (let n = 1; n <= CFG.NUDGE_TRIES; n++) {
    if (fits(v,px+n*NUDGE,pt)) { out.px=px+n*NUDGE; out.pt=pt; return true; }
    if (fits(v,px,pt+n*NUDGE)) { out.px=px; out.pt=pt+n*NUDGE; return true; } }
  return false;
}
function slide(v, pos) {
  let moved = true, guard = 0, st;
  while (moved && guard++ < 60) { moved = false;
    st = SLMAX; while (st >= SLMIN) { if (pos.pt-st >= -1e-6 && fits(v,pos.px,pos.pt-st)) { pos.pt-=st; moved=true; } else st*=0.5; }
    st = SLMAX; while (st >= SLMIN) { if (pos.px-st >= -1e-6 && fits(v,pos.px-st,pos.pt)) { pos.px-=st; moved=true; } else st*=0.5; } }
  if (pos.pt<0) pos.pt=0; if (pos.px<0) pos.px=0;
}
function addGridProbes() {
  if (GRID <= 0 || envR <= 0 || envB <= 0) return;
  const maxX = Math.min(envR, usableW), maxY = Math.min(envB, usableH);
  for (let gy = 0; gy <= maxY; gy += GRID) for (let gx = 0; gx <= maxX; gx += GRID) addCandidate(gx, gy);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const result = { placed: [], unfitted: [], timedOut: false, holesFound, colourWarnings, inHoles: 0 };
const spot = { px: 0, pt: 0 }, SLACK = 2*SLMAX;

for (let pi = 0; pi < parts.length; pi++) {
  const part = parts[pi];
  if (timeUp()) { result.timedOut = true; for (let k = pi; k < parts.length; k++) result.unfitted.push(parts[k].ids); break; }
  process.stderr.write(`\rPlacing part ${pi+1} of ${parts.length}   `);
  addGridProbes();
  candidates.sort((a,b) => (a.px*a.px+a.pt*a.pt)-(b.px*b.px+b.pt*b.pt));

  let best=null, bestVar=null, bestIdx=-1, bestScore=1e18, bestFar=1e18, bestDist=1e18;
  for (let ci = 0; ci < candidates.length; ci++) {
    const c = candidates[ci], cd = Math.hypot(c.px, c.pt);
    if (cd > bestDist + SLACK) break;
    for (const v of part.variants) {
      if (!fitsNudged(v, c.px, c.pt, spot)) continue;
      slide(v, spot);
      const sc = spot.px*spot.px+spot.pt*spot.pt, far = (spot.px+v.w)**2 + (spot.pt+v.h)**2;
      if (sc < bestScore-1e-6 || (Math.abs(sc-bestScore)<=1e-6 && far < bestFar)) {
        bestScore=sc; bestDist=Math.sqrt(sc); bestFar=far; best={px:spot.px,pt:spot.pt}; bestVar=v; bestIdx=ci; }
    }
  }
  if (best) {
    const dx = ORG_X+best.px, dy = (ORG_Y-best.pt)-bestVar.h;
    const S = translatedShape(bestVar.shape, dx, dy);
    const ref = S.rings[0];
    if (placed.some(P => inHoleOf(P, ref[0], ref[1]))) result.inHoles++;
    placed.push(S); hashInsertShape(S); if (bestIdx>=0) removeCandidate(bestIdx); seedFromShape(S); growEnvelope(S);
    result.placed.push({ id: part.id, items: part.ids, angle: bestVar.angle, minX: dx, minY: dy, maxX: dx+bestVar.w, maxY: dy+bestVar.h });
  } else result.unfitted.push(part.ids);
}
process.stderr.write("\n");
result.seconds = (Date.now()-T0)/1000;
fs.writeFileSync(outPath, JSON.stringify(result));
console.log(`Placed ${result.placed.length} of ${parts.length} in ${result.seconds.toFixed(1)} s` +
  (result.inHoles ? `, ${result.inHoles} inside holes` : "") +
  (result.unfitted.length ? `, ${result.unfitted.length} unfitted` : ""));
