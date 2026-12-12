// Reads the in-game "active collections" panel from a screenshot and works out
// which set is active in each tier. Runs locally on canvas pixels.
// Icon references come from the collections table (panelrefs.js).
(function () {
  const N = 16;

  // Signature of one icon tile: background removed row by row (tiles have vertical
  // gradients), the count badge corner skipped, contrast normalised so faded
  // (already collected) icons still match.
  function sig(P, x, y, w, h) {
    const { W, d } = P;
    const x1 = x + w * 0.08, x2 = x + w * 0.92, y1 = y + h * 0.06, y2 = y + h * 0.86;
    const raw = [];
    for (let j = 0; j < N; j++) {
      const sy0 = Math.floor(y1 + ((y2 - y1) * j) / N), sy1 = Math.max(sy0 + 1, Math.floor(y1 + ((y2 - y1) * (j + 1)) / N));
      // row background: median of the tile's outer columns on these rows
      const edge = [];
      for (let yy = sy0; yy < sy1; yy++) for (const xx of [Math.floor(x + w * 0.04), Math.floor(x + w * 0.06), Math.floor(x + w * 0.94), Math.floor(x + w * 0.96)]) {
        const p = (yy * W + xx) * 4; edge.push([d[p], d[p + 1], d[p + 2]]);
      }
      const bg = [0, 1, 2].map((c) => { const v = edge.map((e) => e[c]).sort((a, b) => a - b); return v[v.length >> 1]; });
      for (let i = 0; i < N; i++) {
        const skip = i >= N * 0.6 && j >= N * 0.68; // count badge
        if (skip) { raw.push(null); continue; }
        const sx0 = Math.floor(x1 + ((x2 - x1) * i) / N), sx1 = Math.max(sx0 + 1, Math.floor(x1 + ((x2 - x1) * (i + 1)) / N));
        let r = 0, g = 0, b = 0, n = 0;
        for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) { const p = (yy * W + xx) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; n++; }
        r = r / n - bg[0]; g = g / n - bg[1]; b = b / n - bg[2];
        raw.push([(r + g + b) / 3, r - g, b - g]);
      }
    }
    const vals = raw.filter(Boolean);
    const m = [0, 1, 2].map((c) => vals.reduce((s, v) => s + v[c], 0) / vals.length);
    const sd = Math.sqrt(vals.reduce((s, v) => s + (v[0] - m[0]) ** 2 + 0.5 * (v[1] - m[1]) ** 2 + 0.5 * (v[2] - m[2]) ** 2, 0) / vals.length) || 1;
    return raw.map((v) => (v ? [(v[0] - m[0]) / sd, (v[1] - m[1]) / sd, (v[2] - m[2]) / sd].map((x) => Math.round(x * 100) / 100) : null));
  }
  function dist(a, b) {
    let s = 0, n = 0;
    for (let k = 0; k < a.length; k++) {
      if (!a[k] || !b[k]) continue;
      s += Math.abs(a[k][0] - b[k][0]) + 0.5 * Math.abs(a[k][1] - b[k][1]) + 0.5 * Math.abs(a[k][2] - b[k][2]); n++;
    }
    return n ? s / n : 9;
  }

  // Find icon tiles: square blocks that differ from the panel background.
  function findTiles(P) {
    const { W, H, d } = P;
    // The panel background is teal (green well above red, blue at least green).
    // Tiles, faded tiles and icons are not.
    const fg = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) { const r = d[p], g = d[p + 1], b = d[p + 2]; fg[i] = g - r > 28 && b >= g - 8 && r < 80 ? 0 : 1; }
    const seen = new Uint8Array(W * H), comps = [];
    for (let s = 0; s < W * H; s++) {
      if (!fg[s] || seen[s]) continue;
      let x1 = W, x2 = 0, y1 = H, y2 = 0, n = 0; const st = [s]; seen[s] = 1;
      while (st.length) {
        const i = st.pop(), x = i % W, y = (i / W) | 0; n++;
        if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
        for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && fg[j] && !seen[j] && Math.abs((j % W) - x) <= 1) { seen[j] = 1; st.push(j); }
      }
      const w = x2 - x1 + 1;
      let h = y2 - y1 + 1;
      if (h > w * 1.2) h = w; // tile joined to the count text or tick below it
      if (w < 16 || h < 16 || w / h < 0.8 || w / h > 1.25) continue;
      let f = 0;
      for (let yy = y1; yy < y1 + h; yy++) for (let xx = x1; xx <= x2; xx++) f += fg[yy * W + xx];
      if (f > 0.75 * w * h) comps.push({ x: x1, y: y1, w, h });
    }
    if (!comps.length) return [];
    const sizes = comps.map((c) => c.w).sort((a, b) => b - a);
    const big = sizes[Math.min(2, sizes.length - 1)];
    return comps.filter((c) => c.w > big * 0.7 && c.w < big * 1.4);
  }

  function rowsOf(tiles) {
    const rows = [];
    tiles.sort((a, b) => a.y - b.y || a.x - b.x).forEach((t) => {
      const r = rows.find((r) => Math.abs(r.y - t.y) < t.h * 0.5);
      if (r) r.tiles.push(t); else rows.push({ y: t.y, h: t.h, tiles: [t] });
    });
    rows.forEach((r) => r.tiles.sort((a, b) => a.x - b.x));
    return rows;
  }

  // Colour of the bar left of a row: white = Basic, lime = Uncommon, purple = Rare, gold = Unique.
  function tierBar(P, row) {
    const { W, d } = P, t0 = row.tiles[0], yy = Math.round(t0.y + t0.h / 2);
    for (let x = t0.x - 2; x >= 0; x--) {
      const p = (yy * W + x) * 4, r = d[p], g = d[p + 1], b = d[p + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > 200 && mx - mn < 40) return "basic";
      if (mx - mn > 90) {
        if (g > r && g > b) return "uncommon";
        if (b > g && r > g) return "rare";
        if (r > b && g > b) return "unique";
      }
    }
    return null;
  }

  function bestAssign(sigs, items) {
    // items: [[name, count]]; try every order (at most 4 icons)
    const refs = window.RR_PANEL_REFS || {};
    const cost = sigs.map((s) => items.map(([n]) => (refs[n] ? dist(s, refs[n]) : 3)));
    let best = Infinity;
    const perm = (i, used, acc) => {
      if (i === sigs.length) { if (acc < best) best = acc; return; }
      for (let k = 0; k < items.length; k++) if (!(used & (1 << k))) perm(i + 1, used | (1 << k), acc + cost[i][k]);
    };
    perm(0, 0, 0);
    return best / sigs.length;
  }

  // Returns [{slot, recipe, score, margin}]
  function readPanel(canvas) {
    const P = window.RR_SCAN.pixels(canvas);
    const rows = rowsOf(findTiles(P)).filter((r) => r.tiles.length >= 3 && r.tiles.length <= 4);
    const D = window.RR_DATA, out = [];
    let greenSeen = 0;
    rows.forEach((row) => {
      const sigs = row.tiles.map((t) => sig(P, t.x, t.y, t.w, t.h));
      const bar = tierBar(P, row);
      const tiers = row.tiles.length === 4 ? ["green"] : bar === "rare" ? ["rare"] : bar === "unique" ? ["unique"] : ["rare", "unique"];
      const scored = D.recipes.filter((r) => tiers.includes(r.tier) && r.items.length === row.tiles.length)
        .map((r) => ({ r, s: bestAssign(sigs, r.items) })).sort((a, b) => a.s - b.s);
      if (!scored.length) return;
      const r = scored[0].r;
      let slot = r.tier;
      if (r.tier === "green") slot = bar === "basic" || bar === "uncommon" ? bar : greenSeen ? "uncommon" : "basic";
      if (r.tier === "green") greenSeen++;
      out.push({ slot, recipe: r.name, score: scored[0].s, margin: scored[1] ? scored[1].s - scored[0].s : 1, runnerUp: scored[1] && scored[1].r.name });
    });
    return out;
  }

  window.RR_PANEL = { sig, dist, findTiles, rowsOf, tierBar, readPanel };
})();
