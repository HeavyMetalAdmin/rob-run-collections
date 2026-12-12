(function () {
  "use strict";
  const D = window.RR_DATA;
  const KEY = "rr-collections-v1";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n.toLocaleString("en-US");
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9#]/g, "");

  // ---------- name lookup ----------
  const recipeItems = new Set();
  D.recipes.forEach((r) => r.items.forEach(([n]) => recipeItems.add(n)));
  const extraSet = new Set(D.extraSetItems || []);
  const knownNames = [...recipeItems, ...extraSet, ...D.protectedItems];
  const nameIndex = new Map([...Object.keys(window.RR_ITEM_PRICES || {}), ...knownNames].map((n) => [norm(n), n]));
  const protectedNorm = D.protectedItems.map(norm);
  const aliasIndex = new Map(Object.entries(D.itemAliases || {}).map(([a, n]) => [norm(a), n]));
  const gameName = {};
  Object.entries(D.itemAliases || {}).forEach(([a, n]) => (gameName[n] = gameName[n] ? gameName[n] + ", " + a : a));

  function canonicalItem(raw) {
    const k = norm(raw);
    if (!k) return null;
    if (aliasIndex.has(k)) return aliasIndex.get(k);
    if (nameIndex.has(k)) return nameIndex.get(k);
    // allow singular/plural slips
    for (const v of [k + "s", k.replace(/s$/, ""), k + "es", k.replace(/es$/, "")]) if (nameIndex.has(v)) return nameIndex.get(v);
    const partial = knownNames.filter((n) => norm(n).includes(k));
    if (partial.length === 1) return partial[0];
    return raw.trim();
  }
  function canonicalRecipe(raw) {
    const k = norm(raw);
    const exact = D.recipes.find((r) => norm(r.name) === k);
    if (exact) return exact;
    const partial = D.recipes.filter((r) => norm(r.name).includes(k));
    return partial.length === 1 ? partial[0] : null;
  }
  const isProtected = (n) => {
    if (recipeItems.has(n) || extraSet.has(n)) return false;
    if ((state.keep || []).includes(n)) return true;
    const k = norm(n);
    return protectedNorm.some((p) => k.includes(p)) || /key|pill|cash|ammo|lockpick|armou?rplate|decoder|actioncam/.test(k);
  };
  const isSetItem = (n) => recipeItems.has(n) || extraSet.has(n);
  const lootFor = (item, recipe) => D.loot[D.itemLoot[item] || recipe.loot];

  // ---------- state ----------
  let state = load();
  let history = [];
  // Move items saved under an in-game label onto the collections-table name.
  function migrate(s) {
    const to = (n) => (aliasIndex.has(norm(n)) ? aliasIndex.get(norm(n)) : n);
    const inv = {};
    Object.entries(s.inv || {}).forEach(([n, q]) => { const m = to(n); inv[m] = (inv[m] || 0) + q; });
    s.inv = inv;
    const prices = {};
    Object.entries(s.prices || {}).forEach(([n, p]) => { if (prices[to(n)] == null) prices[to(n)] = p; });
    s.prices = prices;
    Object.keys(s.aliases || {}).forEach((k) => (s.aliases[k] = to(s.aliases[k])));
    (s.lib || []).forEach((e) => e && e.name && (e.name = to(e.name)));
    return s;
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.inv && s.sel) return migrate({ prices: {}, scans: {}, aliases: {}, looks: {}, icons: {}, lib: [], digits: {}, marked: {}, packed: 0, ...s }); } catch (e) {}
    return { inv: {}, sel: [], packed: 0, prices: {}, scans: {}, aliases: {}, looks: {}, icons: {}, lib: [], digits: {}, marked: {} };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function snapshot() { history.push(JSON.stringify(state)); if (history.length > 50) history.shift(); }
  function adjust(item, delta) {
    const n = Math.max(0, (state.inv[item] || 0) + delta);
    if (n === 0) delete state.inv[item]; else state.inv[item] = n;
  }
  const have = (item) => state.inv[item] || 0;
  const LIST = window.RR_ITEM_PRICES || {};
  // ---------- MetaForge data (pictures, type, rarity, prices) ----------
  const MF_KEY = "rr-metaforge";
  const MF_IMG = "https://static.metaforge.app/rob-run/items/";
  const RARITY = { 1: "Common", 2: "Uncommon", 3: "Rare", 4: "Epic", 5: "Legendary", 6: "Exotic" };
  let mf = null, mfIndex = new Map();
  function setMF(data) {
    mf = data && data.items && data.items.length ? data : null;
    mfIndex = new Map();
    (mf ? mf.items : []).forEach((i) => { const k = norm(i.name || ""); if (!mfIndex.has(k)) mfIndex.set(k, []); mfIndex.get(k).push(i); });
  }
  (function loadMF() {
    let local = null;
    try { local = JSON.parse(localStorage.getItem(MF_KEY)); } catch (e) {}
    const file = window.RR_METAFORGE;
    setMF(local && (!file || (local.at || 0) >= (file.at || 0)) ? local : file);
  })();
  const baseName = (n) => n.replace(/\s*\[.*\]$/, "");
  const mfFor = (n) => mfIndex.get(norm(baseName(n))) || [];
  // One MetaForge sell price, only when the item has a single entry there.
  const mfPrice = (n) => { const m = mfFor(n); return m.length === 1 && m[0].sell != null ? m[0].sell : null; };
  const mfIcon = (n) => { const m = mfFor(n).find((i) => i.icon); return m ? (/^https?:/.test(m.icon) ? m.icon : MF_IMG + m.icon.replace(/^\//, "") + (/\.\w+$/.test(m.icon) ? "" : ".webp")) : null; };
  const listPrice = (item) => (LIST[item] != null ? LIST[item] : null);
  const unsellable = (item) => item in LIST && LIST[item] == null;
  // Your own value wins; otherwise the price list.
  const priceOf = (item) => (state.prices[item] != null ? state.prices[item] : listPrice(item) != null ? listPrice(item) : item in LIST ? null : mfPrice(item));
  const mfDiff = (n) => { const a = listPrice(n), b = mfPrice(n); return a != null && b != null && a !== b; };

  // ---------- analysis ----------
  function analyze() {
    const pool = { ...state.inv };
    const selected = D.recipes.filter((r) => state.sel.includes(r.name));
    const others = D.recipes.filter((r) => !state.sel.includes(r.name));
    const fits = (r) => r.items.every(([n, c]) => (pool[n] || 0) >= c);
    const take = (r) => r.items.forEach(([n, c]) => (pool[n] -= c));

    // Ready to pack: selected first, then any other set, without double counting items.
    const ready = [];
    for (const r of [...selected, ...others]) {
      while (fits(r)) { take(r); ready.push(r); if (r.items.every(([, c]) => c === 0)) break; }
    }
    // Missing for active (not ready) selected recipes, allocating what is left.
    const missing = [];
    const readyNames = new Set(ready.map((r) => r.name));
    for (const r of selected) {
      if (readyNames.has(r.name)) continue;
      r.items.forEach(([n, c]) => {
        const use = Math.min(pool[n] || 0, c);
        pool[n] = (pool[n] || 0) - use;
        if (use < c) missing.push({ item: n, need: c - use, recipe: r, loot: lootFor(n, r) });
      });
    }
    // Saved for other sets and sell list from what is left.
    const saved = [], sell = [], prot = [];
    for (const [n, q] of Object.entries(pool)) {
      if (q <= 0) continue;
      if (isProtected(n)) prot.push([n, q]);
      else if (extraSet.has(n)) saved.push([n, q, ["Collection set item"]]);
      else if (recipeItems.has(n)) {
        const sets = others.filter((r) => r.items.some(([x]) => x === n)).map((r) => r.name);
        const selSets = selected.filter((r) => r.items.some(([x]) => x === n)).map((r) => r.name);
        saved.push([n, q, sets.length ? sets : selSets]);
      } else sell.push([n, q]);
    }
    // Closest sets overall (percent of required pieces owned).
    const closest = D.recipes.map((r) => {
      const need = r.items.reduce((a, [, c]) => a + c, 0);
      const got = r.items.reduce((a, [n, c]) => a + Math.min(have(n), c), 0);
      return { r, pct: got / need, got, need };
    }).filter((x) => x.got > 0 && x.pct < 1).sort((a, b) => b.pct - a.pct || b.r.value - a.r.value).slice(0, 6);

    return { ready, missing, saved, sell, prot, closest, selected };
  }

  // ---------- active collections (random per tier, refresh every 10 minutes) ----------
  const SLOTS = [["basic", "Basic", "green"], ["uncommon", "Uncommon", "green"], ["rare", "Rare", "rare"], ["unique", "Unique", "unique"]];
  const REFRESH_MS = 10 * 60 * 1000;
  function renderActive() {
    const act = {};
    Object.entries(state.active || {}).forEach(([k, n]) => { if (n && state.sel.includes(n)) act[k] = n; });
    $("#activePanel").innerHTML = `<div class="active-panel"><div class="ap-head"><b>Active collections in game</b><span id="apTimer"></span><button id="apRefreshed" class="ghost">Just refreshed</button><button id="apCapture" class="ap-scan">Capture from game</button><label class="ap-scan">Scan panel screenshot<input id="apFile" type="file" accept="image/*" hidden></label></div>
      <div class="ap-slots">${SLOTS.map(([k, label, tier]) => `<label class="ap-slot ${tier}"><small>${label}</small><select data-slot="${k}"><option value="">None</option>${D.recipes.filter((r) => r.tier === tier).map((r) => `<option ${act[k] === r.name ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label>`).join("")}</div>
      <div class="note">The game picks these at random for each tier and swaps them every 10 minutes. Pick what the game shows, or scan (or paste with Ctrl+V) a screenshot of the in-game collections panel. The lists below follow it.</div><div id="apMsg" class="note"></div></div>`;
    tickTimer();
  }
  function tickTimer() {
    const el = $("#apTimer"); if (!el) return;
    if (!state.activeAt) { el.textContent = ""; return; }
    const left = state.activeAt + REFRESH_MS - Date.now();
    if (left > 0) { const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000); el.textContent = `next refresh in about ${m}:${String(sec).padStart(2, "0")}`; el.className = ""; }
    else { el.textContent = "may have refreshed: check the game and update"; el.className = "due"; }
  }
  setInterval(tickTimer, 1000);
  function setActive(slot, name) { setActiveMany({ [slot]: name }); }
  function setActiveMany(picks) {
    change(() => {
      const act = (state.active = { ...(state.active || {}) });
      let sel = [...state.sel];
      Object.entries(picks).forEach(([slot, name]) => {
        const prev = act[slot];
        act[slot] = name || "";
        sel = sel.filter((n) => n !== prev);
        if (name && !sel.includes(name)) sel.push(name);
      });
      state.sel = sel;
      state.activeAt = Date.now();
    });
  }
  async function scanPanel(file, fromCanvas) {
    try {
      const canvas = fromCanvas || (await window.RR_SCAN.loadFile(file));
      const found = window.RR_PANEL.readPanel(canvas);
      if (!found.length) { $("#apMsg").textContent = "Couldn't find the collections panel in that picture. Open the collections panel in game (or crop the screenshot to it) and try again."; return; }
      const picks = {};
      found.forEach((f) => (picks[f.slot] = f.recipe));
      setActiveMany(picks);
      const label = { basic: "Basic", uncommon: "Uncommon", rare: "Rare", unique: "Unique" };
      $("#apMsg").innerHTML = "Read from screenshot: " + found.map((f) => `${label[f.slot]} = <b>${esc(f.recipe)}</b>` + (f.margin < 0.08 ? ` <span class="tag junk">check, could be ${esc(f.runnerUp)}</span>` : "")).join(", ") + ". Timer reset to 10 minutes.";
    } catch (e) { $("#apMsg").textContent = "Couldn't read that picture."; }
  }

  // Where to loot next: group missing pieces by loot spot, rank by crate value at stake.
  function keysFor(loot) {
    const t = loot.text + " " + loot.short, out = [];
    if (/Room Key/.test(t)) out.push("Room Key");
    if (/Safe Key/.test(t)) out.push("Safe Key");
    if (/Drill/i.test(t)) out.push(/Mini Drill/.test(t) ? "Mini Drill" : "Drill");
    return out;
  }
  function renderLootPlan(a) {
    if (!a.missing.length) {
      $("#missingList").innerHTML = empty(a.selected.length ? "Active sets have everything they need. Pack them!" : "Set the active collections at the top of this page (or pick sets in the Recipes tab) to get loot suggestions.");
      return;
    }
    const groups = {};
    a.missing.forEach((m) => {
      const g = (groups[m.loot.label] = groups[m.loot.label] || { loot: m.loot, rows: [], pieces: 0, worth: 0, sets: new Set() });
      const total = m.recipe.items.reduce((s, [, c]) => s + c, 0);
      g.rows.push(m); g.pieces += m.need; g.worth += (m.recipe.value * m.need) / total; g.sets.add(m.recipe.name);
    });
    const list = Object.values(groups).sort((x, y) => y.worth - x.worth || y.pieces - x.pieces);
    $("#missingList").innerHTML = list.map((g, i) => {
      const keys = keysFor(g.loot).map((k) => { const n = Object.entries(state.inv).filter(([x]) => norm(x).includes(norm(k))).reduce((s, [, q]) => s + q, 0); if (/Drill/.test(k)) return `<span class="tag">${esc(k)} (only for drill safes)</span>`; return `<span class="tag ${n ? "collection" : "junk"}">${esc(k)}${n ? " x" + n : ": none"}</span>`; }).join(" ");
      return `<div class="loot plan ${i === 0 ? "best" : ""}"><div class="plan-head"><span class="rank">${i + 1}</span><b>${esc(g.loot.label)}</b><span class="sub">${g.pieces} piece${g.pieces > 1 ? "s" : ""} for ${esc([...g.sets].join(", "))}</span></div>
        <div class="plan-where">${esc(g.loot.text)}</div>${keys ? `<div class="plan-keys">Bring: ${keys}</div>` : ""}
        ${g.rows.map((m) => `<div class="req"><span class="n">${esc(m.item)} <span class="tag">${esc(m.recipe.name)}</span></span><span class="c">need ${m.need}</span><button data-inc="${esc(m.item)}">+</button></div>`).join("")}</div>`;
    }).join("");
  }


  // ---------- wipe cash tracker ----------
  const WIPE_GOAL = 20000000; // $20M maxes the jail sentence at 40 years
  function wipe() { if (!state.wipe) state.wipe = { start: Date.now(), log: [] }; return state.wipe; }
  function logCash(amount, kind, note) { if (amount > 0) wipe().log.push({ t: Date.now(), amount, kind, note: note || "" }); }
  const wipeTotal = () => (state.wipe ? state.wipe.log.reduce((s, e) => s + e.amount, 0) : 0);
  function wipeBarHtml() {
    const tot = wipeTotal(), pct = Math.min(100, (tot / WIPE_GOAL) * 100);
    return `<div class="wipebar"><div class="wb-head"><b>Wipe cash</b><span>${money(tot)} of ${money(WIPE_GOAL)}</span><span class="wb-pct">${pct.toFixed(pct < 10 ? 1 : 0)}%</span></div>
      <div class="wb-track"><i style="width:${pct}%"></i></div>
      <div class="wb-sub">${tot >= WIPE_GOAL ? "Goal reached: 40-year max sentence." : money(WIPE_GOAL - tot) + " to go to the 40-year max sentence."}</div></div>`;
  }
  function renderWipe() {
    $("#wipeBar").innerHTML = wipeBarHtml();
    const w = wipe(), by = {};
    w.log.forEach((e) => (by[e.kind] = (by[e.kind] || 0) + e.amount));
    const fmtT = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    $("#wipeSummary").innerHTML = wipeBarHtml() + `<div class="note">Wipe started ${fmtT(w.start)}. ${Object.entries(by).map(([k, v]) => `${esc(k)}: ${money(v)}`).join(" · ")}</div>`;
    $("#wipeLog").innerHTML = w.log.length ? w.log.slice().reverse().map((e) => { const i = w.log.indexOf(e);
      return `<div class="item"><span class="name">${money(e.amount)} <span class="tag">${esc(e.kind)}</span><span class="sub">${esc(e.note)}${e.note ? " · " : ""}${fmtT(e.t)}</span></span><button data-wipedel="${i}" title="Remove">✕</button></div>`; }).join("") : empty("Nothing yet this wipe.");
    const h = state.wipeHistory || [];
    $("#wipeHistory").innerHTML = h.length ? h.slice().reverse().map((x) => `<div class="item"><span class="name">${money(x.total)}<span class="sub">${fmtT(x.start)} to ${fmtT(x.end)}, ${x.count} entries</span></span></div>`).join("") : empty("No past wipes.");
  }

  // ---------- item database ----------
  function allItemNames() {
    const listKeys = Object.keys(LIST);
    const mfNames = mf ? mf.items.map((i) => i.name).filter((n) => n && !(n in LIST) && !listKeys.some((k) => k.startsWith(n + " ["))) : [];
    const s = new Set([...recipeItems, ...D.protectedItems, ...listKeys, ...mfNames, ...Object.keys(state.inv), ...Object.keys(state.prices), ...(state.customItems || []),
      ...((window.RR_REFS || {}).items || []).map((x) => canonicalItem(x.name))]);
    return [...s].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }
  function renderItems() {
    const f = norm($("#itemFilter").value || ""), kind = $("#itemKind").value;
    const setsOf = (n) => D.recipes.filter((r) => r.items.some(([x]) => x === n));
    const list = allItemNames().filter((n) => {
      if (f && !norm(n).includes(f) && !norm(gameName[n] || "").includes(f)) return false;
      if (kind === "owned") return have(n) > 0;
      if (kind === "noprice") return priceOf(n) == null && !unsellable(n);
      if (kind === "mfdiff") return mfDiff(n);
      if (kind !== "all") return tagFor(n) === kind;
      return true;
    });
    const label = { protected: "keep", collection: "set item", junk: "sell" };
    $("#itemDb").innerHTML = list.length ? list.map((n) => {
      const sets = setsOf(n), t = tagFor(n), p = priceOf(n), q = have(n);
      const tier = sets.length ? sets[0].tier : "";
      const est = sets.length && sets[0].sellFor ? sets[0].sellFor / sets[0].items.reduce((s, [, c]) => s + c, 0) : null;
      return `<div class="dbcard ${tier}">${iconOf(n) ? `<img src="${iconOf(n)}" alt="">` : `<div class="noimg">no picture</div>`}
        <div class="dbname">${esc(n)}${gameName[n] ? `<small>${esc(gameName[n])}</small>` : ""}</div>
        <div><span class="tag ${t}">${label[t]}</span>${q ? ` <span class="have">have ${q}</span>` : ""}</div>
        ${unsellable(n) && state.prices[n] == null ? `<span class="sub">can't be sold</span>` : `<button class="price" data-price="${esc(n)}">${p != null ? money(p) + " each" + (state.prices[n] != null && listPrice(n) != null && state.prices[n] !== listPrice(n) ? ` (list ${money(listPrice(n))})` : "") : est ? "about " + money(Math.round(est)) + "?" : "set value"}</button>`}
        ${(() => { const m = mfFor(n)[0]; if (!m) return ""; const r = RARITY[m.rarity] || ""; return `<div class="dbsets">${esc([r, m.type].filter(Boolean).join(" · "))}</div>`; })()}
        ${mfDiff(n) ? `<span class="tag mfdiff">MetaForge says ${money(mfPrice(n))}</span>` : !(n in LIST) && state.prices[n] == null && mfPrice(n) != null ? `<span class="sub">price from MetaForge</span>` : ""}
        ${sets.length ? `<div class="dbsets">${sets.map((r) => esc(r.name)).join(", ")}</div>` : ""}</div>`;
    }).join("") : empty("No items match.");
  }

  // ---------- render ----------
  function render() {
    const a = analyze();
    const readyTotal = a.ready.reduce((s, r) => s + r.value, 0);
    $("#readyValue").textContent = money(readyTotal) + " ready";
    const sellValue = a.sell.reduce((s, [n, q]) => s + (priceOf(n) || 0) * q, 0);
    const unpriced = a.sell.filter(([n]) => priceOf(n) == null).length;
    const setRows = Object.entries(state.inv).filter(([n]) => tagFor(n) === "collection");
    const setValue = setRows.reduce((s, [n, q]) => s + (priceOf(n) || 0) * q, 0);
    const setPieces = setRows.reduce((s, [, q]) => s + q, 0);
    const sellPieces = a.sell.reduce((s, [, q]) => s + q, 0);
    $("#totals").innerHTML =
      `<div class="tot-set"><small>Collections</small><b>${money(readyTotal)}</b><small>ready crates</small><small>${setPieces} pieces${setValue ? " · items " + money(setValue) : ""}</small></div>` +
      `<div class="tot-sell"><small>Sellables</small><b>${money(sellValue)}</b><small>${sellPieces} pieces</small>${unpriced ? `<small>${unpriced} unpriced</small>` : ""}</div>` +
      `<div><small>Packed so far</small><b>${money(state.packed || 0)}</b></div>`;

    // status block
    const sel = a.selected.length ? a.selected.map((r) => r.name).join(", ") : "None selected";
    const rdy = a.ready.length ? countNames(a.ready).join(", ") : "None yet";
    const mis = a.missing.length ? a.missing.map((m) => `${m.item} x${m.need} -> ${m.loot.short}`).join("\n  ") : (a.selected.length ? "Nothing, active sets are complete" : "Select recipes to see what is missing");
    const sl = a.sell.length ? a.sell.map(([n, q]) => `${n} x${q}${priceOf(n) != null ? " (" + money(priceOf(n) * q) + ")" : ""}`).join(", ") + (sellValue ? ` = ${money(sellValue)}` : "") : "Nothing";
    $("#statusBlock").innerHTML =
      `<b>Active Recipes:</b> ${esc(sel)}\n<b>Ready to Pack:</b> ${esc(rdy)}\n<b>Missing for Active Recipes:</b>\n  ${esc(mis)}\n<b>Safe to Sell or Toss:</b> ${esc(sl)}\n<b>Collections Total:</b> ${esc(money(readyTotal))} in ready crates, ${setPieces} set pieces${setValue ? " worth " + esc(money(setValue)) : ""}\n<b>Sellables Total:</b> ${esc(money(sellValue))} for ${sellPieces} pieces${unpriced ? ` (${unpriced} unpriced)` : ""}`;
    $("#statusBlock").dataset.plain = `Active Recipes: ${sel}\nReady to Pack: ${rdy}\nMissing for Active Recipes:\n  ${mis}\nSafe to Sell or Toss: ${sl}\nCollections Total: ${money(readyTotal)} in ready crates, ${setPieces} set pieces${setValue ? " worth " + money(setValue) : ""}\nSellables Total: ${money(sellValue)} for ${sellPieces} pieces${unpriced ? ` (${unpriced} unpriced)` : ""}`;

    $("#readyList").innerHTML = a.ready.length ? countRecipes(a.ready).map(([r, k]) =>
      `<div class="item"><span class="name">${esc(r.name)}${k > 1 ? " x" + k : ""}<span class="sub">${money(r.value * k)}</span></span><button class="pack" data-pack="${esc(r.name)}">Pack</button></div>`).join("") : empty("No complete sets yet.");

    // group missing by loot spot
    renderLootPlan(a);

    $("#savedList").innerHTML = a.saved.length ? a.saved.map(([n, q, sets]) => itemRow(n, q, sets.join(", "), "collection")).join("") : empty("Nothing extra.");
    $("#sellList").innerHTML = (a.sell.length ? `<div class="tiles">${a.sell.map(([n, q]) => sellTile(n, q)).join("")}</div>` : empty("Nothing to sell."))
      + (a.prot.length ? `<div class="note">Keep (protected): ${a.prot.map(([n, q]) => esc(n) + " x" + q).join(", ")}</div>` : "");
    $("#closestList").innerHTML = a.closest.length ? a.closest.map((x) =>
      `<div class="item"><span class="name">${esc(x.r.name)}<span class="sub">${x.got}/${x.need} pieces, ${money(x.r.value)}</span></span>${state.sel.includes(x.r.name) ? '<span class="tag collection">active</span>' : `<button data-select="${esc(x.r.name)}">Select</button>`}</div>`).join("") : empty("Add items to see progress.");

    if (window.RR_CAPTURE) window.RR_CAPTURE.update();
    renderMFStatus();
    renderActive(); renderWipe(); renderItems(); renderInventory(); renderRecipes(); renderLoot(); renderMarked();
    $("#allItems").innerHTML = knownNames.map((n) => `<option value="${esc(n)}">`).join("");
  }
  const empty = (t) => `<div class="empty">${esc(t)}</div>`;
  function countRecipes(list) { const m = new Map(); list.forEach((r) => m.set(r, (m.get(r) || 0) + 1)); return [...m]; }
  function countNames(list) { return countRecipes(list).map(([r, k]) => r.name + (k > 1 ? " x" + k : "")); }
  function tagFor(n) { return isSetItem(n) ? "collection" : isProtected(n) ? "protected" : "junk"; }
  const iconOf = (n) => (state.icons || {})[n] || (window.RR_ITEM_PICS || {})[n] || mfIcon(n);
  const iconImg = (n, cls) => iconOf(n) ? `<img class="${cls || "ico"}" src="${iconOf(n)}" alt="">` : "";
  function sellTile(n, q) {
    const p = priceOf(n);
    return `<div class="tile">${iconOf(n) ? iconImg(n, "big") : `<div class="noimg">no picture yet</div>`}
      <span class="cnt">x${q}</span><div class="tn">${esc(n)}</div>
      <button class="price" data-price="${esc(n)}">${p != null ? money(p * q) : "set value"}</button>
      <div class="tb"><button data-dec="${esc(n)}">−</button><button data-inc="${esc(n)}">+</button><button class="sold" data-sold="${esc(n)}">Sold</button></div></div>`;
  }
  function itemRow(n, q, sub, tag) {
    tag = tag || tagFor(n);
    const label = { protected: "keep", collection: "collection", junk: "sell" }[tag];
    const p = priceOf(n);
    const priceBtn = `<button class="price" data-price="${esc(n)}">${p != null ? money(p) + " ea" + (q > 1 ? " · " + money(p * q) : "") : "set value"}</button>`;
    return `<div class="item">${iconImg(n)}<span class="name">${esc(n)} <span class="tag ${tag}">${label}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}${priceBtn}</span>
      <button data-dec="${esc(n)}">−</button><span class="qty">${q}</span><button data-inc="${esc(n)}">+</button></div>`;
  }

  function renderInventory() {
    const f = norm($("#invFilter").value || "");
    const rows = Object.entries(state.inv).filter(([n]) => !f || norm(n).includes(f)).sort((x, y) => x[0].localeCompare(y[0]));
    const row = ([n, q]) => {
      const sets = D.recipes.filter((r) => r.items.some(([x]) => x === n)).map((r) => r.name);
      return itemRow(n, q, sets.length ? sets.join(", ") : isProtected(n) ? "Protected, never sell" : "Not in any collection, sell");
    };
    const groups = [["Collection items", rows.filter(([n]) => tagFor(n) === "collection")], ["Sell list", rows.filter(([n]) => tagFor(n) === "junk")], ["Protected", rows.filter(([n]) => tagFor(n) === "protected")]];
    $("#invList").innerHTML = rows.length ? groups.filter(([, r]) => r.length).map(([t, r]) => {
      const v = r.reduce((s, [n, q]) => s + (priceOf(n) || 0) * q, 0);
      return `<h2>${t} (${r.reduce((s, [, q]) => s + q, 0)})${v ? " · " + money(v) : ""}</h2>` + r.map(row).join("");
    }).join("") : empty("Inventory is empty. Scan a screenshot, add items above, or tap + on a recipe.");
  }

  let tierFilter = "all";
  function renderRecipes() {
    const list = D.recipes.filter((r) => tierFilter === "all" || (tierFilter === "active" ? state.sel.includes(r.name) : r.tier === tierFilter));
    $("#recipeList").innerHTML = list.length ? list.map((r) => {
      const on = state.sel.includes(r.name);
      const need = r.items.reduce((a, [, c]) => a + c, 0);
      const got = r.items.reduce((a, [n, c]) => a + Math.min(have(n), c), 0);
      const done = got === need;
      return `<div class="recipe ${r.tier} ${on ? "active" : ""}">
        <div class="head"><span class="title">${esc(r.name)}</span><span class="val">${money(r.value)}</span>
          ${r.sellFor ? `<span class="sellfor">items sell for ${money(r.sellFor)} · gain +${money(r.value - r.sellFor)}</span>` : ""}
          ${done ? `<button class="pack" data-pack="${esc(r.name)}">Pack</button>` : ""}
          <button class="toggle ${on ? "on" : ""}" data-toggle="${esc(r.name)}">${on ? "Active" : "Select"}</button></div>
        <div class="bar"><i style="width:${(got / need) * 100}%"></i></div>
        ${r.items.map(([n, c]) => `<div class="req ${have(n) >= c ? "have" : ""}"><span class="n">${esc(n)}${gameName[n] ? ` <small>(${esc(gameName[n])})</small>` : ""}</span><span class="c">${have(n)}/${c}</span><button data-dec="${esc(n)}">−</button><button data-inc="${esc(n)}">+</button></div>`).join("")}
        <div class="note">${esc(D.loot[r.loot].short)}</div></div>`;
    }).join("") : empty("No recipes here yet.");
  }

  function renderLoot() {
    $("#lootList").innerHTML = Object.values(D.loot).map((l) => `<div class="loot"><b>${esc(l.label)}</b>${esc(l.text)}</div>`).join("");
  }

  // ---------- actions ----------
  function msg(t, err) { const m = $("#cmdMsg"); m.textContent = t; m.className = "msg" + (err ? " err" : ""); }
  function change(fn) { snapshot(); fn(); save(); render(); }
  function select(r, on) { change(() => { state.sel = state.sel.filter((x) => x !== r.name); if (on) state.sel.push(r.name); }); }
  function pack(r) {
    if (!r.items.every(([n, c]) => have(n) >= c)) return msg(`${r.name} is not complete.`, true);
    change(() => { r.items.forEach(([n, c]) => adjust(n, -c)); state.packed = (state.packed || 0) + r.value; logCash(r.value, "Crate payout", r.name); });
    msg(`Packed ${r.name} for ${money(r.value)}.`);
  }
  function selectTier(t) {
    if (t === "clear") { change(() => (state.sel = [])); return msg("Selection cleared."); }
    change(() => { D.recipes.filter((r) => r.tier === t).forEach((r) => { if (!state.sel.includes(r.name)) state.sel.push(r.name); }); });
    msg(`Selected all ${t} recipes.`);
  }
  function showTab(t) {
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("on", s.id === "tab-" + t));
  }

  function runCommand(raw) {
    const s = raw.trim();
    if (!s) return;
    let m;
    const lower = s.toLowerCase();
    if (lower === "status") { showTab("status"); return msg("Showing status."); }
    if (lower === "undo") { if (!history.length) return msg("Nothing to undo.", true); state = JSON.parse(history.pop()); save(); render(); return msg("Undone."); }
    if (/^select all green$/i.test(s) || /^select green$/i.test(s)) return selectTier("green");
    if (/^select (all )?rare$/i.test(s)) return selectTier("rare");
    if (/^select (all )?unique$/i.test(s)) return selectTier("unique");
    if (/^clear( selection)?$/i.test(s)) return selectTier("clear");
    if ((m = s.match(/^(de)?select\s+(.+)$/i))) {
      const r = canonicalRecipe(m[2]);
      if (!r) return msg(`No recipe matches "${m[2]}".`, true);
      select(r, !m[1]); return msg(`${m[1] ? "Deselected" : "Selected"} ${r.name}.`);
    }
    if ((m = s.match(/^\+?cash\s+\$?([\d,]+)(?:\s+(.+))?$/i))) {
      const v = +m[1].replace(/,/g, ""); change(() => logCash(v, "Cash found", m[2] || "")); return msg(`Added ${money(v)} to this wipe. Total ${money(wipeTotal())}.`);
    }
    if ((m = s.match(/^pack\s+(.+)$/i))) { const r = canonicalRecipe(m[1]); return r ? pack(r) : msg(`No recipe matches "${m[1]}".`, true); }
    if ((m = s.match(/^set\s+(.+?)\s+(\d+)$/i))) {
      const n = canonicalItem(m[1]); const q = +m[2];
      change(() => { if (q) state.inv[n] = q; else delete state.inv[n]; }); return msg(`${n} set to ${q}.`);
    }
    if ((m = s.match(/^(un)?keep\s+(.+)$/i))) {
      const n = canonicalItem(m[2]);
      change(() => { state.keep = (state.keep || []).filter((x) => x !== n); if (!m[1]) state.keep.push(n); });
      return msg(m[1] ? `${n} can be sold again.` : `${n} will always be kept.`);
    }
    if ((m = s.match(/^(?:price|value)\s+(.+?)\s+\$?([\d,]+)$/i))) {
      const n = canonicalItem(m[1]); const v = +m[2].replace(/,/g, "");
      change(() => (state.prices[n] = v)); return msg(`${n} worth ${money(v)} each.`);
    }
    // quantity forms: "+3 Name", "-1 Name", "3 Name", "Name x3", "3x Name", "Name"
    let qty = 1, name = s;
    if ((m = s.match(/^([+-]?\d+)\s*x?\s+(.+)$/i))) { qty = +m[1]; name = m[2]; }
    else if ((m = s.match(/^(.+?)\s*[x×]\s*(\d+)$/i))) { qty = +m[2]; name = m[1]; }
    const n = canonicalItem(name);
    if (!n) return msg("Type a command or an item name.", true);
    change(() => adjust(n, qty));
    msg(`${n}: ${have(n)}${recipeItems.has(n) || isProtected(n) ? "" : " (not in any recipe)"}`);
  }

  // ---------- events ----------
  $("#cmdForm").addEventListener("submit", (e) => { e.preventDefault(); runCommand($("#cmd").value); $("#cmd").value = ""; });
  $("#addForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = canonicalItem($("#addName").value); const q = parseInt($("#addQty").value, 10) || 1;
    if (!n) return;
    change(() => adjust(n, q)); msg(`${n}: ${have(n)}`);
    $("#addName").value = ""; $("#addQty").value = 1; $("#addName").focus();
  });
  $("#invFilter").addEventListener("input", renderInventory);
  document.querySelector("nav").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showTab(b.dataset.tab); });
  $("#tierFilter").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    tierFilter = b.dataset.tier;
    document.querySelectorAll("#tierFilter button").forEach((x) => x.classList.toggle("on", x === b));
    renderRecipes();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.inc) change(() => adjust(d.inc, 1));
    else if (d.dec) change(() => adjust(d.dec, -1));
    else if (d.toggle) { const r = canonicalRecipe(d.toggle); select(r, !state.sel.includes(r.name)); }
    else if (d.select) select(canonicalRecipe(d.select), true);
    else if (d.pack) pack(canonicalRecipe(d.pack));
    else if (d.sel) selectTier(d.sel);
    else if (d.sold) {
      const n = d.sold, q = have(n), p = priceOf(n);
      let total = p != null ? p * q : null;
      if (total == null) { const v = prompt(`How much did you get for ${q} ${n}?`, ""); if (v === null) return; total = parseInt(String(v).replace(/[^\d]/g, ""), 10) || 0; }
      change(() => { delete state.inv[n]; logCash(total, "Item sale", `${n} x${q}`); });
      msg(`Sold ${n} x${q} for ${money(total)}. Wipe total ${money(wipeTotal())}.`);
    }
    else if (d.wipedel != null) change(() => wipe().log.splice(+d.wipedel, 1));
    else if (d.price) {
      const cur = priceOf(d.price);
      const v = prompt(`Sell value for one ${d.price} (blank = use the price list)`, cur != null ? cur : "");
      if (v === null) return;
      const num = parseInt(String(v).replace(/[^\d]/g, ""), 10);
      change(() => { if (isNaN(num)) delete state.prices[d.price]; else state.prices[d.price] = num; });
    }
  });
  document.addEventListener("change", (e) => {
    const sl = e.target.closest("select[data-slot]"); if (sl) setActive(sl.dataset.slot, sl.value);
    if (e.target.id === "apFile" && e.target.files[0]) scanPanel(e.target.files[0]);
  });
  document.addEventListener("paste", (e) => {
    if (!$("#tab-status").classList.contains("on")) return;
    const it = [...(e.clipboardData || {}).items || []].find((i) => i.type.startsWith("image/"));
    if (it) { e.preventDefault(); scanPanel(it.getAsFile()); }
  });
  document.addEventListener("click", (e) => { if (e.target.id === "apRefreshed") { state.activeAt = Date.now(); save(); tickTimer(); msg("Timer reset to 10 minutes. Update the sets if they changed."); } });
  async function capture(kind) {
    try {
      const c = await window.RR_CAPTURE.grab();
      if (kind === "panel") scanPanel(null, c);
      else { window.RR_SCAN.addCanvas(c); msg("Captured. Capture more storage views or press Scan screenshots."); }
    } catch (e) {
      msg(e && e.name === "NotAllowedError" ? "Screen sharing was cancelled." : "Capture didn't work: " + ((e && e.message) || e), true);
    }
  }
  document.addEventListener("click", (e) => {
    if (e.target.id === "apCapture") capture("panel");
    else if (e.target.id === "capInv") capture("inv");
    else if (e.target.classList && e.target.classList.contains("capstop")) window.RR_CAPTURE.stop();
  });
  function renderMFStatus() {
    const el = $("#mfStatus"); if (!el) return;
    if (!mf) { el.textContent = "No MetaForge data loaded yet."; return; }
    const diffs = Object.keys(LIST).filter(mfDiff).length;
    el.textContent = `${mf.items.length} MetaForge items loaded${mf.at ? ", updated " + new Date(mf.at).toLocaleString() : ""}. ${diffs} price${diffs === 1 ? " differs" : "s differ"} from your price list.`;
  }
  function useMF(items, how) {
    const data = { at: Date.now(), items: items.map((i) => ({ slug: i.slug, name: i.name, category: i.category, type: i.type, tier: i.tier, rarity: i.rarity, note: i.note, icon: i.icon, size: i.size, stack: i.stack, sell: i.sell, buy: i.buy })) };
    try { localStorage.setItem(MF_KEY, JSON.stringify(data)); } catch (e) {}
    setMF(data); render();
    msg(`${how}: ${data.items.length} items from MetaForge.`);
  }
  const mfItemsOf = (p) => (Array.isArray(p) ? p : (p && (p.items || p.data)) || []);
  $("#mfRefresh").addEventListener("click", async () => {
    msg("Asking MetaForge...");
    try {
      let all = [], seen = new Set();
      for (let page = 1; page <= 20; page++) {
        const r = await fetch(`https://metaforge.app/api/rob-run/items?limit=500&page=${page}`);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const batch = mfItemsOf(await r.json());
        const fresh = batch.filter((i) => !seen.has(i.slug || i.name));
        fresh.forEach((i) => seen.add(i.slug || i.name));
        all = all.concat(fresh);
        if (!fresh.length || batch.length < 500) break;
      }
      if (!all.length) throw new Error("no items");
      useMF(all, "Refreshed");
    } catch (e) {
      msg("The browser couldn't reach MetaForge from this page (" + (e.message || e) + "). Run python tools/update_metaforge.py in the app folder, then reload.", true);
    }
  });
  document.addEventListener("change", async (e) => {
    if (e.target.id !== "mfFile" || !e.target.files[0]) return;
    try {
      let t = await e.target.files[0].text();
      t = t.replace(/^[\s\S]*?window\.RR_METAFORGE\s*=\s*/, "").replace(/;\s*$/, "");
      const items = mfItemsOf(JSON.parse(t));
      if (!items.length) throw 0;
      useMF(items, "Imported");
    } catch (err) { msg("That file isn't MetaForge item data.", true); }
    e.target.value = "";
  });
  $("#wipeAdd").addEventListener("click", () => {
    const v = parseInt(($("#wipeAmt").value || "").replace(/[^\d]/g, ""), 10);
    if (!v) return msg("Type an amount first.", true);
    change(() => logCash(v, $("#wipeKind").value, $("#wipeNote").value.trim()));
    $("#wipeAmt").value = ""; $("#wipeNote").value = ""; msg(`Added ${money(v)}. Wipe total ${money(wipeTotal())}.`);
  });
  $("#wipeReset").addEventListener("click", () => {
    if (!confirm(`Start a new wipe? This wipe's ${money(wipeTotal())} moves to Past wipes.`)) return;
    change(() => { const w = wipe(); (state.wipeHistory = state.wipeHistory || []).push({ start: w.start, end: Date.now(), total: wipeTotal(), count: w.log.length }); state.wipe = { start: Date.now(), log: [] }; state.packed = 0; });
    msg("New wipe started.");
  });
  $("#itemFilter").addEventListener("input", renderItems);
  $("#itemKind").addEventListener("change", renderItems);
  $("#newItemAdd").addEventListener("click", () => {
    const n = canonicalItem($("#newItemName").value || ""); if (!n) return msg("Type an item name.", true);
    const v = parseInt(($("#newItemValue").value || "").replace(/[^\d]/g, ""), 10);
    change(() => { state.customItems = [...new Set([...(state.customItems || []), n])]; if (v) state.prices[n] = v; });
    $("#newItemName").value = ""; $("#newItemValue").value = ""; msg(`${n} added to the item list.`);
  });
  $("#copyStatus").addEventListener("click", () => {
    const t = $("#statusBlock").dataset.plain;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => msg("Status copied."), () => msg("Could not copy.", true));
  });
  $("#exportBtn").addEventListener("click", () => {
    const t = JSON.stringify(state); $("#backupBox").value = t;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => msg("Backup copied."), () => msg("Backup shown below."));
  });
  $("#importBtn").addEventListener("click", () => {
    try { const s = JSON.parse($("#backupBox").value); if (!s.inv || !s.sel) throw 0; change(() => (state = { packed: 0, ...s })); msg("Backup restored."); }
    catch (e) { msg("That backup is not valid.", true); }
  });
  $("#clearInv").addEventListener("click", () => { if (confirm("Clear all inventory counts? Selection is kept.")) { change(() => (state.inv = {})); msg("Inventory cleared. Type Undo to revert."); } });

  // Status: marked-up pictures of the last scan of each container
  function renderMarked() {
    const m = state.marked || {};
    $("#markedList").innerHTML = Object.entries(m).map(([c, urls]) => [].concat(urls).map((url) =>
      `<figure class="marked"><img src="${url}" alt="${esc(c)} scan"><figcaption>${esc(c)}: red = sell, green = set, blue = keep</figcaption></figure>`).join("")).join("");
  }

  render();
  // shared with scan.js
  window.RR = { scanPanel, runCommand, analyze, canonicalItem, tagFor, adjust, change, showTab, msg, knownNames, esc,
    get state() { return state; } };
})();
