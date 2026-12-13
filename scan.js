// Local screenshot scanner: no API key, nothing leaves this computer.
// 1. Finds the grid and splits it into item tiles (a tile can span several cells).
// 2. Matches each tile's picture against a library of learned icons.
// 3. Reads the stack count by matching digit shapes.
// It learns from every correction you make in the review list.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const A = window.RR;
  const esc = A.esc;
  const REFS = window.RR_REFS || { items: [], digits: {} };
  const FEAT = 16;           // icon fingerprint is FEAT x FEAT x RGB
  const MATCH_OK = 0.05;     // fingerprint distance below this counts as a sure match
  const MATCH_MAX = 0.09;    // above this the tile is "unknown"

  // ---------- image helpers ----------
  function loadFile(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(img.src);
        resolve(c);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  function pixels(canvas) {
    const { width: W, height: H } = canvas;
    const d = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const L = new Float32Array(W * H);
    for (let i = 0, p = 0; i < L.length; i++, p += 4) L[i] = (d[p] + d[p + 1] + d[p + 2]) / 3;
    return { W, H, d, L };
  }
  const median = (arr) => { if (!arr.length) return 0; const a = Float32Array.from(arr).sort(); return a[a.length >> 1]; };

  // ---------- grid detection ----------
  const cdiff = (P, i, j) => { const d = P.d, a = i * 4, b = j * 4; return (Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2])) / 3; };
  // A grid line is a thin strip that differs from the pixels on BOTH sides of it.
  function lineScoreX(P, x, y0, y1) {
    const { W } = P, out = [];
    if (x < 4 || x > W - 5) return 0;
    for (let y = y0; y < y1; y++) {
      const i = y * W + x;
      // thin lines (2 px) and thicker ones on bigger screenshots (4 px)
      out.push(Math.max(Math.min(cdiff(P, i, i - 2), cdiff(P, i, i + 2)), Math.min(cdiff(P, i, i - 3), cdiff(P, i, i + 3)), Math.min(cdiff(P, i, i - 4), cdiff(P, i, i + 4))));
    }
    return median(out);
  }
  function lineScoreY(P, y, x0, x1) {
    const { W, H } = P, out = [];
    if (y < 4 || y > H - 5) return 0;
    for (let x = x0; x < x1; x++) {
      const i = y * W + x;
      out.push(Math.max(Math.min(cdiff(P, i, i - 2 * W), cdiff(P, i, i + 2 * W)), Math.min(cdiff(P, i, i - 3 * W), cdiff(P, i, i + 3 * W)), Math.min(cdiff(P, i, i - 4 * W), cdiff(P, i, i + 4 * W))));
    }
    return median(out);
  }
  function profile(P, axis) {
    const n = axis === "x" ? P.W : P.H, prof = new Float32Array(n);
    for (let k = 0; k < n; k++) prof[k] = axis === "x" ? lineScoreX(P, k, 0, P.H) : lineScoreY(P, k, 0, P.W);
    return prof;
  }
  function bestComb(prof, Pmin, Pmax, fixedP) {
    let best = { s: -1, P: 0, o: 0 };
    const peak = (i) => Math.max(prof[i] || 0, prof[i + 1] || 0, prof[i - 1] || 0);
    for (let P = fixedP || Pmin; P <= (fixedP || Pmax); P += fixedP ? 1 : 0.25) {
      for (let o = 0; o < P; o++) {
        let s = 0, k = 0;
        for (let x = o; x < prof.length; x += P) { s += peak(Math.round(x)); k++; }
        s /= k;
        if (s > best.s) best = { s, P, o };
      }
    }
    return best;
  }
  // Finds the slot size on its own: tries every size and keeps the one whose lines fall on the grid
  // while the points half way between them do not.
  function bestCombs(prof, Pmin, Pmax) {
    // soft "is there a line here" (0..1), so the strong outer frame does not outweigh the thin slot lines
    const peak = (i) => Math.max(0, Math.min(1, (Math.max(prof[i] || 0, prof[i + 1] || 0, prof[i - 1] || 0) - 5) / 7));
    const out = [];
    for (let P = Pmin; P <= Pmax; P += 0.5) {
      let best = { s: -1, P, o: 0 };
      for (let o = 0; o < P; o++) {
        // lines at the slot edges and none half way between them: only the true slot size does both
        let s = 0, k = 0;
        for (let x = o; x < prof.length; x += P) { s += peak(Math.round(x)) - peak(Math.round(x + P / 2)); k++; }
        if (k < 4) continue;
        s /= k;
        if (s > best.s) best = { s, P, o };
      }
      out.push(best);
    }
    return out;
  }
  function slotSize(P, px, py) {
    const short = Math.min(P.W, P.H);
    // slots are square, so the same size has to fit across and down; grids are 4 to 20 slots across
    // A whole-screen capture (1080p and up) holds the full inventory window: slots are 1/20 to 1/9 of the height.
    // A cropped screenshot can be a single small panel, so allow bigger slots there.
    const full = P.W >= 1600 && P.H >= 900 && P.W / P.H > 1.5;
    const Pmin = Math.max(24, short / 20), Pmax = full ? short / 9 : short / 3.5;
    const cx = bestCombs(px, Pmin, Pmax), cy = bestCombs(py, Pmin, Pmax);
    let pick = cx[0], ps = -Infinity;
    cx.forEach((c, i) => { const sc = c.s + (cy[i] ? cy[i].s : 0); if (sc > ps) { ps = sc; pick = c; } });
    const fine = bestComb(px, pick.P - 1, pick.P + 1);
    return (fine.s >= pick.s ? fine : pick).P;
  }
  // A clear change of color across the expected edge, along most of its length.
  function stepAt(P, axis, pos, from, to) {
    const { W } = P;
    const at = (u, v) => (axis === "x" ? v * W + u : u * W + v);
    const max = axis === "x" ? P.W : P.H;
    from = Math.round(from); to = Math.round(to);
    for (let q = Math.round(pos) - 3; q <= Math.round(pos) + 3; q++) {
      if (q < 3 || q > max - 4) continue;
      const d = [];
      for (let v = from; v < to; v += 2) d.push(cdiff(P, at(q - 2, v), at(q + 2, v)));
      if (median(d) > 8) return true;
    }
    return false;
  }
  // Grid lines found in a profile, as chains of lines one slot apart. Each long chain is one panel.
  function chains(prof, S, minLen) {
    const peaks = [], win = Math.max(2, Math.round(S * 0.12));
    for (let i = 1; i < prof.length - 1; i++) {
      if (prof[i] < 6) continue;
      let top = true;
      for (let k = Math.max(0, i - win); k <= Math.min(prof.length - 1, i + win); k++) if (prof[k] > prof[i] || (prof[k] === prof[i] && k < i)) { top = false; break; }
      if (top) peaks.push(i);
    }
    const tol = Math.max(3, S * 0.04), out = [];
    const used = new Set();
    for (const start of peaks) {
      if (used.has(start)) continue;
      const ch = [start];
      let last = start, miss = 0;
      while (miss <= 1) {
        const want = last + S * (miss + 1);
        const hit = peaks.find((q) => Math.abs(q - want) <= tol * (miss + 1));
        if (hit === undefined) { miss++; continue; }
        ch.push(hit); last = hit; miss = 0;
      }
      ch.forEach((q) => used.add(q));
      if (ch.length >= minLen) out.push(ch);
    }
    return out;
  }
  // Finds every grid in the picture (for example Small Storage and Bag side by side).
  function detectGrids(P) {
    const px = profile(P, "x"), py = profile(P, "y");
    const S = slotSize(P, px, py);
    const grids = [];
    // longest chains first; a chain inside a panel already taken is noise (item edges), skip it
    const taken = [];
    for (const cx of chains(px, S, 3).sort((a, b) => b.length - a.length)) {
      const lo = cx[0], hi = cx[cx.length - 1];
      if (taken.some(([a, b]) => Math.min(hi, b) - Math.max(lo, a) > (hi - lo) * 0.3)) continue;
      taken.push([lo, hi]);
      let xa = cx[0], xb = cx[cx.length - 1];
      // The outer edge of a panel is often a step (slots against the panel background), not a line,
      // and a grid cut off by the picture edge has nothing there: extend over both.
      while (xa - S > -S * 0.12 && (stepAt(P, "x", xa - S, 0, P.H) || xa - S < S * 0.12)) xa = Math.max(0, xa - S);
      while (xb + S < P.W + S * 0.12 && (stepAt(P, "x", xb + S, 0, P.H) || P.W - (xb + S) < S * 0.12)) xb = Math.min(P.W - 1, xb + S);
      const cols = Math.round((xb - xa) / S);
      // rows: grid lines measured only inside this panel's columns
      const pyLocal = new Float32Array(P.H);
      for (let y = 0; y < P.H; y++) pyLocal[y] = lineScoreY(P, y, Math.round(xa + 4), Math.round(xb - 4));
      const cys = chains(pyLocal, S, 3);
      if (!cys.length) continue;
      const cy = cys.reduce((a, b) => (b.length > a.length ? b : a));
      let ya = cy[0], yb = cy[cy.length - 1];
      while (ya - S > -S * 0.12 && (stepAt(P, "y", ya - S, xa, xb) || ya - S < S * 0.12)) ya = Math.max(0, ya - S);
      while (yb + S < P.H + S * 0.12 && (stepAt(P, "y", yb + S, xa, xb) || P.H - (yb + S) < S * 0.12)) yb = Math.min(P.H - 1, yb + S);
      const rows = Math.round((yb - ya) / S);
      if (cols < 2 || rows < 2) continue;
      grids.push({ x0: xa, y0: ya, Px: (xb - xa) / cols, Py: (yb - ya) / rows, P: S, cols, rows });
    }
    grids.sort((a, b) => a.x0 - b.x0);
    // a lone grid whose outer border was not a clear line: fall back to the whole-picture fit
    if (!grids.length) grids.push(detectGrid(P, px, py, S));
    return grids;
  }
  function detectGrid(P, px, py, S) {
    const bx = bestComb(px, 0, 0, S), by = bestComb(py, 0, 0, S);
    let x0 = bx.o, y0 = by.o;
    const slack = S * 0.08;
    while (x0 - S >= -slack) x0 -= S;
    while (y0 - S >= -slack) y0 -= S;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    return { x0, y0, P: S, Px: S, Py: S, cols: Math.floor((P.W - x0 + slack) / S), rows: Math.floor((P.H - y0 + slack) / S) };
  }

  // ---------- tiles ----------
  // A border between two slots is a thin strip of steady color that stands out from at least one side.
  // Inside one big item there is no such strip: either the picture crosses it or the background just continues.
  function gapAt(P, axis, pos, from, to) {
    const { W } = P;
    const at = (u, v) => (axis === "x" ? v * W + u : u * W + v); // u along the normal, v along the border
    from = Math.round(from); to = Math.round(to);
    const reach = Math.max(3, Math.round((to - from) * 0.05)); // lines get thicker on bigger screenshots
    for (let q = Math.round(pos) - reach - 1; q <= Math.round(pos) + reach + 1; q++) {
      if (q < reach + 2 || q > (axis === "x" ? P.W : P.H) - reach - 3) continue;
      const lum = [], edge = [];
      for (let v = from; v < to; v++) {
        const i = at(q, v), p4 = i * 4;
        lum.push((P.d[p4] + P.d[p4 + 1] + P.d[p4 + 2]) / 3);
        edge.push(Math.max(cdiff(P, i, at(q - reach, v)), cdiff(P, i, at(q + reach, v))));
      }
      const mean = lum.reduce((x, y) => x + y, 0) / lum.length;
      const sd = Math.sqrt(lum.reduce((x, y) => x + (y - mean) * (y - mean), 0) / lum.length);
      if (sd < 8 && median(edge) > 5) return true;
    }
    return false;
  }
  function cellBox(g, c, r) { return { x1: g.x0 + c * g.Px, y1: g.y0 + r * g.Py, x2: g.x0 + (c + 1) * g.Px, y2: g.y0 + (r + 1) * g.Py }; }
  function edgeEnergy(P, b) {
    const { W, L } = P; let s = 0, n = 0;
    const m = (b.x2 - b.x1) * 0.15, k = Math.max(1, Math.round(Math.min(b.x2 - b.x1, b.y2 - b.y1) / 50)); // same measure at any screenshot size
    for (let y = Math.round(b.y1 + m); y < b.y2 - m; y += 2)
      for (let x = Math.round(b.x1 + m); x < b.x2 - m; x += 2) { const i = y * W + x; s += Math.abs(L[i] - L[i + k]) + Math.abs(L[i] - L[i + k * W]); n++; }
    return n ? s / n : 0;
  }
  function findTiles(P, g) {
    const parent = [], id = (c, r) => r * g.cols + c;
    for (let i = 0; i < g.cols * g.rows; i++) parent[i] = i;
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (a, b) => (parent[find(a)] = find(b));
    // crossed-out (locked) slots never join an item
    const locked = [];
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const b = cellBox(g, c, r);
      locked[id(c, r)] = lockedSlot(P, { x1: b.x1 + 2, y1: b.y1 + 2, x2: b.x2 - 2, y2: b.y2 - 2 });
    }
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const b = cellBox(g, c, r);
      if (locked[id(c, r)]) continue;
      if (c + 1 < g.cols && !locked[id(c + 1, r)] && !gapAt(P, "x", b.x2, b.y1 + g.Py * 0.15, b.y2 - g.Py * 0.15)) union(id(c, r), id(c + 1, r));
      if (r + 1 < g.rows && !locked[id(c, r + 1)] && !gapAt(P, "y", b.y2, b.x1 + g.Px * 0.15, b.x2 - g.Px * 0.15)) union(id(c, r), id(c, r + 1));
    }
    const groups = new Map();
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const k = find(id(c, r));
      const t = groups.get(k) || { c1: c, r1: r, c2: c, r2: r, n: 0 };
      t.c1 = Math.min(t.c1, c); t.r1 = Math.min(t.r1, r); t.c2 = Math.max(t.c2, c); t.r2 = Math.max(t.r2, r); t.n++;
      groups.set(k, t);
    }
    const tiles = [];
    for (const t of groups.values()) {
      const w = t.c2 - t.c1 + 1, h = t.r2 - t.r1 + 1;
      // A merge that is not a filled rectangle, or a big blob, is a run of empty cells: split back to single cells.
      const parts = (t.n !== w * h || w * h > 4) ? cellsOf(t) : [t];
      parts.forEach((p) => {
        const box = { x1: g.x0 + p.c1 * g.Px + 2, y1: g.y0 + p.r1 * g.Py + 2, x2: g.x0 + (p.c2 + 1) * g.Px - 2, y2: g.y0 + (p.r2 + 1) * g.Py - 2 };
        const e = edgeEnergy(P, box);
        if (e < 3.2) return; // empty or blurred slot
        if (p.c1 === p.c2 && p.r1 === p.r2 && locked[id(p.c1, p.r1)]) return; // crossed-out (locked) slot
        tiles.push({ ...p, w: p.c2 - p.c1 + 1, h: p.r2 - p.r1 + 1, box, energy: e });
      });
    }
    tiles.sort((a, b) => a.r1 - b.r1 || a.c1 - b.c1);
    return tiles.filter((t, i) => !i || t.c1 !== tiles[i - 1].c1 || t.r1 !== tiles[i - 1].r1);
  }
  // A locked slot shows a big light X on a dark background: both diagonals are lighter than the pixels beside them.
  function lockedSlot(P, b) {
    const { W, L } = P, w = b.x2 - b.x1, h = b.y2 - b.y1, off = Math.max(3, w * 0.09);
    const lum = (x, y) => L[Math.round(y) * W + Math.round(x)];
    // share of points along a diagonal that are clearly lighter than both points beside them
    const diag = (flip) => {
      let hit = 0, n = 0;
      for (let t = 0.3; t <= 0.7; t += 0.02) {
        const x = b.x1 + t * w, y = flip ? b.y2 - t * h : b.y1 + t * h;
        const on = Math.max(lum(x - 1, y), lum(x, y), lum(x + 1, y));
        if (on - lum(x + off, y) > 8 && on - lum(x - off, y) > 8) hit++;
        n++;
      }
      return hit / n;
    };
    let mean = 0, n = 0;
    for (let y = b.y1 + h * 0.1; y < b.y2 - h * 0.1; y += 3) for (let x = b.x1 + w * 0.1; x < b.x2 - w * 0.1; x += 3) { mean += lum(x, y); n++; }
    mean /= n;
    return diag(false) > 0.7 && diag(true) > 0.7 && mean < 110;
  }
  function cellsOf(t) { const out = []; for (let r = t.r1; r <= t.r2; r++) for (let c = t.c1; c <= t.c2; c++) out.push({ c1: c, r1: r, c2: c, r2: r }); return out; }

  // ---------- icon fingerprint ----------
  function fingerprint(P, box) {
    const { W, d } = P, f = [];
    const bw = box.x2 - box.x1, bh = box.y2 - box.y1;
    for (let j = 0; j < FEAT; j++) for (let i = 0; i < FEAT; i++) {
      // skip the stack-count corner (bottom right) and the bottom strip
      const inCount = (i >= FEAT * 0.55 && j >= FEAT * 0.62) || j >= FEAT * 0.9;
      if (inCount) { f.push(-1, -1, -1); continue; }
      let r = 0, gg = 0, b = 0, n = 0;
      const xa = box.x1 + (i / FEAT) * bw, xb = box.x1 + ((i + 1) / FEAT) * bw;
      const ya = box.y1 + (j / FEAT) * bh, yb = box.y1 + ((j + 1) / FEAT) * bh;
      for (let y = Math.floor(ya); y < yb; y += 2) for (let x = Math.floor(xa); x < xb; x += 2) {
        const p = (y * W + x) * 4; r += d[p]; gg += d[p + 1]; b += d[p + 2]; n++;
      }
      f.push(Math.round(r / n), Math.round(gg / n), Math.round(b / n));
    }
    return f;
  }
  // Compare shapes more than overall brightness: each fingerprint is centered on its own average color.
  function centered(f) {
    if (f._c) return f._c;
    const m = [0, 0, 0], n = [0, 0, 0];
    for (let i = 0; i < f.length; i++) if (f[i] >= 0) { m[i % 3] += f[i]; n[i % 3]++; }
    for (let k = 0; k < 3; k++) m[k] /= n[k] || 1;
    const c = f.map((v, i) => (v < 0 ? null : v - m[i % 3]));
    Object.defineProperty(f, "_c", { value: c, enumerable: false });
    return c;
  }
  function distance(a, b) {
    const ca = centered(a), cb = centered(b);
    let s = 0, n = 0;
    for (let i = 0; i < ca.length; i++) { if (ca[i] === null || cb[i] === null) continue; s += Math.abs(ca[i] - cb[i]); n++; }
    return n ? s / n / 255 : 1;
  }
  const library = () => [...REFS.items, ...(A.state.lib || [])];
  function match(f, shape) {
    const byName = new Map();
    for (const e of library()) {
      if (e.shape !== shape) continue;
      const dd = distance(f, e.f), cur = byName.get(e.name);
      if (!cur) byName.set(e.name, { name: e.name, d: dd, guess: !!e.guess });
      else { if (dd < cur.d) cur.d = dd; if (!e.guess) cur.guess = false; } // one confirmed picture is enough
    }
    const ranked = [...byName.values()].sort((a, b) => a.d - b.d);
    if (!ranked.length) return null;
    return { ...ranked[0], second: ranked[1] ? ranked[1].d : 1 };
  }

  // ---------- stack count ----------
  const GW = 8, GH = 12;
  // The count sits in the bottom-right corner of a slot: light grey digits with a dark outline.
  function digitGlyphs(P, box, pitch) {
    const { W, d } = P, U = pitch || (box.x2 - box.x1);
    const rx1 = Math.round(box.x2 - 0.6 * U), rx2 = Math.round(box.x2 - 1), ry1 = Math.round(box.y2 - 0.34 * U), ry2 = Math.round(box.y2 - 1);
    const white = (x, y) => { const p = (y * W + x) * 4; const mx = Math.max(d[p], d[p + 1], d[p + 2]), mn = Math.min(d[p], d[p + 1], d[p + 2]); return mn > 175 && mx - mn < 40; };
    // white blobs (4-connected); the count is the row of digit-sized blobs sitting lowest, at the right
    const RW = rx2 - rx1 + 1, RH = ry2 - ry1 + 1, lab = new Int32Array(RW * RH).fill(-1), comps = [];
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
      if (lab[y * RW + x] !== -1 || !white(rx1 + x, ry1 + y)) continue;
      const c = { x1: x, x2: x, y1: y, y2: y, n: 0 }, st = [y * RW + x]; lab[y * RW + x] = comps.length;
      while (st.length) {
        const k = st.pop(), kx = k % RW, ky = (k - kx) / RW; c.n++;
        c.x1 = Math.min(c.x1, kx); c.x2 = Math.max(c.x2, kx); c.y1 = Math.min(c.y1, ky); c.y2 = Math.max(c.y2, ky);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = kx + dx, ny = ky + dy;
          if (nx < 0 || ny < 0 || nx >= RW || ny >= RH) continue;
          const nk = ny * RW + nx;
          if (lab[nk] === -1 && white(rx1 + nx, ry1 + ny)) { lab[nk] = comps.length; st.push(nk); }
        }
      }
      comps.push(c);
    }
    const digitLike = comps.filter((c) => { const h = c.y2 - c.y1 + 1; return h >= 0.1 * U && h <= 0.2 * U && c.n >= 5; });
    if (!digitLike.length) return [];
    const bottom = Math.max(...digitLike.map((c) => c.y2));
    let row = digitLike.filter((c) => bottom - c.y2 <= Math.max(2, 0.03 * U)).sort((a, b) => a.x1 - b.x1);
    // keep the right-most run of blobs that sit close together
    const keepC = [];
    for (let k = row.length - 1; k >= 0; k--) { if (keepC.length && keepC[0].x1 - row[k].x2 > 0.09 * U) break; keepC.unshift(row[k]); }
    const top = ry1 + Math.min(...keepC.map((c) => c.y1)), bot = ry1 + bottom, h = bot - top + 1;
    // touching digits form one wide blob: split it into digit-wide pieces
    const pieces = [];
    keepC.forEach((c) => {
      const a = c.x1, b2 = c.x2, w = b2 - a + 1, k = w > h * 0.85 ? Math.max(2, Math.round(w / (h * 0.62))) : 1;
      for (let i = 0; i < k; i++) pieces.push([Math.round(a + (i * w) / k), Math.round(a + ((i + 1) * w) / k) - 1]);
    });
    const glyphs = [];
    pieces.forEach(([a, b]) => {
      const xa = rx1 + a, xb = rx1 + b, w = xb - xa + 1;
      let n = 0; for (let y = top; y <= bot; y++) for (let x = xa; x <= xb; x++) if (white(x, y)) n++;
      if (n < 5 || w > h * 1.1) return;
      const v = [];
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
        let k = 0, t = 0;
        for (let y = top + (j / GH) * h; y < top + ((j + 1) / GH) * h; y++) for (let x = xa + (i / GW) * w; x < xa + ((i + 1) / GW) * w; x++) { t++; if (white(Math.floor(x), Math.floor(y))) k++; }
        v.push(t ? k / t : 0);
      }
      v.push(Math.min(1, w / h)); // width matters: tells 1 from 7
      glyphs.push({ v, h, x: xa });
    });
    return glyphs;
  }
  const allDigits = () => {
    const out = {};
    const add = (src, synth) => Object.entries(src || {}).forEach(([k, arr]) => (out[k] = (out[k] || []).concat(arr.map((v) => ({ v, synth })))));
    add(REFS.digits, false); add(REFS.synthDigits, true); add(A.state.digits, false);
    return out;
  };
  function readCount(P, box, pitch) {
    const gl = digitGlyphs(P, box, pitch);
    if (!gl.length) return { count: 1, sure: true, glyphs: [] };
    const T = allDigits(); let sure = true, str = "";
    for (const g of gl) {
      let best = null, runner = 1;
      for (const [dg, list] of Object.entries(T)) for (const { v: t, synth } of list) {
        let s = 0; for (let i = 0; i < t.length; i++) s += Math.abs(t[i] - g.v[i]);
        s /= t.length;
        if (!best || s < best.s) { if (best && best.dg !== dg) runner = best.s; best = { dg, s, synth }; }
        else if (dg !== best.dg && s < runner) runner = s;
      }
      if (!best) { sure = false; str += "?"; continue; }
      if (best.s > 0.2 || best.synth || runner - best.s < 0.04) sure = false; // 7 and 9 start as stand-ins until you confirm one
      str += best.dg;
    }
    if (gl.length > 4) return { count: 1, sure: false, glyphs: [] }; // a price tag (like $4.968), not a stack count
    const n = parseInt(str.replace(/\?/g, ""), 10);
    return { count: isNaN(n) ? 1 : n, sure: sure && !str.includes("?"), glyphs: gl };
  }

  // ---------- scan flow ----------
  let shots = []; // {canvas, P, grid, tiles}
  let pending = []; // one per tile
  function scanMsg(t, err) { const m = $("#scanMsg"); m.textContent = t; m.className = "msg" + (err ? " err" : ""); }

  $("#scanFiles").addEventListener("change", async (e) => {
    const files = [...e.target.files].slice(0, 10);
    const canvases = await Promise.all(files.map(loadFile));
    shots = shots.concat(canvases.map((canvas) => ({ canvas, thumb: canvas.toDataURL("image/jpeg", 0.6) })));
    e.target.value = "";
    resetScan();
  });
  function addCanvas(canvas) {
    shots.push({ canvas, thumb: canvas.toDataURL("image/jpeg", 0.6) });
    resetScan();
  }
  function resetScan() {
    pending = [];
    $("#scanPreview").innerHTML = shots.map((s, i) => `<div class="thumb"><img src="${s.thumb}" alt=""><button class="del" data-del="${i}" title="Remove this screenshot">✕</button></div>`).join("");
    $("#scanBtn").disabled = !shots.length;
    $("#scanResult").innerHTML = ""; $("#scanMarked").hidden = true;
    scanMsg(shots.length ? `${shots.length} screenshot(s) ready. Tap ✕ to remove one, or add more.` : "");
  }
  $("#scanPreview").addEventListener("click", (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    e.stopPropagation();
    shots.splice(+b.dataset.del, 1);
    resetScan();
  });

  function scanAll() {
    pending = [];
    shots.forEach((s, si) => {
      s.P = pixels(s.canvas);
      s.grids = detectGrids(s.P);
      s.grid = s.grids[0];
      s.tiles = [].concat(...s.grids.map((g) => findTiles(s.P, g).map((t) => ({ ...t, g }))));
      s.tiles.forEach((t) => {
        const f = fingerprint(s.P, t.box);
        const shape = t.w + "x" + t.h;
        const m = match(f, shape);
        const cnt = readCount(s.P, t.box, t.g.P);
        const known = m && m.d < MATCH_MAX;
        pending.push({
          shot: si, box: t.box, shape, f, glyphs: cnt.glyphs,
          name: known ? (A.state.aliases[m.name] || A.canonicalItem(m.name)) : "Unknown item",
          matched: known ? m.name : null,
          sure: !!(known && m.d < MATCH_OK && m.d < m.second * 0.6 && !m.guess), dist: m ? m.d : 1, second: m ? m.second : 1, count: cnt.count, countSure: cnt.sure,
          icon: cropIcon(s.canvas, t.box)
        });
      });
    });
    const unsure = pending.filter((p) => !p.sure || !p.countSure).length;
    scanMsg(`Found ${pending.length} item(s)` + (unsure ? `. ${unsure} marked "check" need a look: fix the name or count and it learns.` : ". Check the list, then add it."));
    renderPending(); drawMarked();
  }
  $("#scanBtn").addEventListener("click", () => {
    scanMsg("Scanning…");
    setTimeout(() => { try { scanAll(); } catch (err) { console.error(err); scanMsg("Scan failed: " + err.message, true); } }, 20);
  });

  function cropIcon(canvas, b) {
    const c = document.createElement("canvas"), w = b.x2 - b.x1, h = b.y2 - b.y1, k = Math.min(1, 96 / Math.max(w, h));
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(canvas, b.x1, b.y1, w, h, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  }

  const COLORS = { junk: "#e5534b", collection: "#4cc26a", protected: "#4a9bff" };
  const LABEL = { junk: "SELL", collection: "SET", protected: "KEEP" };
  function markShot(si) {
    const s = shots[si], c = document.createElement("canvas");
    c.width = s.canvas.width; c.height = s.canvas.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(s.canvas, 0, 0);
    const fs = Math.max(11, Math.round(s.grid.P * 0.15));
    pending.filter((p) => p.shot === si && !p.skip).forEach((p) => {
      const t = A.tagFor(p.name), col = COLORS[t], b = p.box;
      if (t !== "junk") { ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1); }
      ctx.lineWidth = t === "junk" ? Math.max(4, fs * 0.35) : Math.max(2, fs * 0.2);
      ctx.strokeStyle = col; ctx.strokeRect(b.x1 + 1, b.y1 + 1, b.x2 - b.x1 - 2, b.y2 - b.y1 - 2);
      ctx.font = `bold ${fs}px system-ui, sans-serif`;
      const lab = LABEL[t] + (p.sure && p.countSure ? "" : " ?");
      const tw = ctx.measureText(lab).width;
      ctx.fillStyle = col; ctx.fillRect(b.x1 + 3, b.y1 + 3, tw + 8, fs + 6);
      ctx.fillStyle = "#111"; ctx.fillText(lab, b.x1 + 7, b.y1 + fs + 4);
    });
    return c;
  }
  function drawMarked() {
    const out = $("#scanMarked");
    out.innerHTML = "";
    if (!shots.length || !shots[0].grid) { out.hidden = true; return; }
    shots.forEach((s, i) => { const m = markShot(i); m.className = "markedcanvas"; out.appendChild(m); });
    out.hidden = false;
  }

  function renderPending() {
    const tagLabel = { protected: "keep", collection: "set", junk: "sell" };
    $("#scanResult").innerHTML = pending.length ? pending.map((p, i) => {
      const t = A.tagFor(p.name);
      return `<div class="scanrow ${p.sure && p.countSure ? "" : "unsure"}" data-i="${i}"><input type="checkbox" ${p.skip ? "" : "checked"} data-f="on">
        <img class="ico" src="${p.icon}" alt="">
        <input type="text" list="allItems" value="${esc(p.name)}" data-f="name" class="${p.sure ? "" : "unsure"}"><span class="tag ${t}">${tagLabel[t]}</span>
        <input type="number" min="0" value="${p.count}" data-f="count" class="${p.countSure ? "" : "unsure"}">
        ${p.sure && p.countSure ? "" : `<span class="looks"><b>check</b> ${!p.sure ? (p.matched ? "looks like " + esc(p.matched) + ", not sure" : "new item, type its name") : ""}${!p.countSure ? (p.sure ? "" : " · ") + "count unclear" : ""}</span>`}</div>`;
    }).join("") + `<button id="applyScan" class="pack wide">Add to inventory</button>` : '<div class="empty">No items found. Check the column count above.</div>';
  }
  $("#scanResult").addEventListener("change", (e) => {
    const row = e.target.closest(".scanrow"); if (!row) return;
    const p = pending[+row.dataset.i], f = e.target.dataset.f;
    if (f === "on") p.skip = !e.target.checked;
    if (f === "count") { p.count = Math.max(0, parseInt(e.target.value, 10) || 0); p.countFixed = true; p.countSure = true; }
    if (f === "name") { p.name = A.canonicalItem(e.target.value) || p.name; p.renamed = true; p.sure = true; }
    renderPending(); drawMarked();
  });

  function learn(state) {
    state.lib = state.lib || []; state.digits = state.digits || {};
    pending.filter((p) => !p.skip && p.name !== "Unknown item").forEach((p) => {
      // learn the icon when it was new, unsure or renamed
      if (p.renamed || !p.sure || p.matched !== p.name) {
        state.lib.push({ name: p.name, shape: p.shape, f: p.f });
        if (p.renamed && p.matched && p.matched !== p.name) state.aliases[p.matched] = p.name;
      }
      // learn digit shapes from a corrected count
      if (p.countFixed) {
        const str = String(p.count);
        if (p.glyphs.length === str.length) p.glyphs.forEach((g, k) => { (state.digits[str[k]] = state.digits[str[k]] || []).push(g.v.map((x) => Math.round(x * 100) / 100)); });
      }
    });
    if (state.lib.length > 400) state.lib = state.lib.slice(-400);
    Object.keys(state.digits).forEach((k) => { if (state.digits[k].length > 12) state.digits[k] = state.digits[k].slice(-12); });
  }

  $("#scanResult").addEventListener("click", (e) => {
    if (e.target.id !== "applyScan") return;
    const unknown = pending.filter((p) => !p.skip && p.name === "Unknown item").length;
    if (unknown) { scanMsg(`Name the ${unknown} unknown item(s) first, or untick them.`, true); return; }
    const container = $("#scanContainer").value, mode = $("#scanMode").value;
    const items = {};
    pending.filter((p) => !p.skip && p.count > 0).forEach((p) => (items[p.name] = (items[p.name] || 0) + p.count));
    const urls = shots.map((s, i) => {
      const marked = markShot(i), k = Math.min(1, 700 / marked.width), c = document.createElement("canvas");
      c.width = marked.width * k; c.height = marked.height * k; c.getContext("2d").drawImage(marked, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.75);
    });
    A.change(() => {
      const state = A.state;
      if (mode === "replace" && state.scans[container]) Object.entries(state.scans[container]).forEach(([n, q]) => A.adjust(n, -q));
      Object.entries(items).forEach(([n, q]) => A.adjust(n, q));
      if (mode === "replace") state.scans[container] = items;
      else { const prev = state.scans[container] || {}; Object.entries(items).forEach(([n, q]) => (prev[n] = (prev[n] || 0) + q)); state.scans[container] = prev; }
      state.icons = state.icons || {};
      pending.filter((p) => !p.skip).forEach((p) => { if (!state.icons[p.name]) state.icons[p.name] = p.icon; });
      state.marked = state.marked || {};
      if (urls.length) state.marked[container] = mode === "replace" ? urls : [].concat(state.marked[container] || [], urls).slice(-4);
      learn(state);
    });
    pending = []; shots = [];
    $("#scanResult").innerHTML = ""; $("#scanPreview").innerHTML = ""; $("#scanFiles").value = ""; $("#scanBtn").disabled = true; $("#scanMarked").hidden = true;
    scanMsg(`${container} added to inventory. Its marked-up picture is on the Status tab.`);
    A.showTab("status");
  });

  // exposed for building the starter library and for tests
  window.RR_SCAN = { addCanvas, detectGrids, bestCombs, profile, loadFile, pixels, detectGrid, findTiles, fingerprint, digitGlyphs, readCount, match, get pending() { return pending; }, get shots() { return shots; }, scanAll };
})();
