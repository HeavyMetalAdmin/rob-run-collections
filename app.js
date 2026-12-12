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
  const nameIndex = new Map(knownNames.map((n) => [norm(n), n]));
  const protectedNorm = D.protectedItems.map(norm);

  function canonicalItem(raw) {
    const k = norm(raw);
    if (!k) return null;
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
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.inv && s.sel) return { prices: {}, scans: {}, aliases: {}, looks: {}, icons: {}, packed: 0, ...s }; } catch (e) {}
    return { inv: {}, sel: [], packed: 0, prices: {}, scans: {}, aliases: {}, looks: {}, icons: {} };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function snapshot() { history.push(JSON.stringify(state)); if (history.length > 50) history.shift(); }
  function adjust(item, delta) {
    const n = Math.max(0, (state.inv[item] || 0) + delta);
    if (n === 0) delete state.inv[item]; else state.inv[item] = n;
  }
  const have = (item) => state.inv[item] || 0;
  const priceOf = (item) => state.prices[item];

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

  // ---------- render ----------
  function render() {
    const a = analyze();
    const readyTotal = a.ready.reduce((s, r) => s + r.value, 0);
    $("#readyValue").textContent = money(readyTotal) + " ready";
    const sellValue = a.sell.reduce((s, [n, q]) => s + (priceOf(n) || 0) * q, 0);
    const unpriced = a.sell.filter(([n]) => priceOf(n) == null).length;
    const invValue = Object.entries(state.inv).reduce((s, [n, q]) => s + (priceOf(n) || 0) * q, 0);
    $("#totals").innerHTML =
      `<div><small>Collections ready</small><b>${money(readyTotal)}</b></div>` +
      `<div><small>Can sell</small><b>${money(sellValue)}</b>${unpriced ? `<small>${unpriced} unpriced</small>` : ""}</div>` +
      `<div><small>Packed so far</small><b>${money(state.packed || 0)}</b></div>`;

    // status block
    const sel = a.selected.length ? a.selected.map((r) => r.name).join(", ") : "None selected";
    const rdy = a.ready.length ? countNames(a.ready).join(", ") : "None yet";
    const mis = a.missing.length ? a.missing.map((m) => `${m.item} x${m.need} -> ${m.loot.short}`).join("\n  ") : (a.selected.length ? "Nothing, active sets are complete" : "Select recipes to see what is missing");
    const sl = a.sell.length ? a.sell.map(([n, q]) => `${n} x${q}${priceOf(n) != null ? " (" + money(priceOf(n) * q) + ")" : ""}`).join(", ") + (sellValue ? ` = ${money(sellValue)}` : "") : "Nothing";
    $("#statusBlock").innerHTML =
      `<b>Active Recipes:</b> ${esc(sel)}\n<b>Ready to Pack:</b> ${esc(rdy)}\n<b>Missing for Active Recipes:</b>\n  ${esc(mis)}\n<b>Safe to Sell or Toss:</b> ${esc(sl)}\n<b>Inventory Value:</b> ${esc(money(invValue))} items, ${esc(money(readyTotal))} in ready sets`;
    $("#statusBlock").dataset.plain = `Active Recipes: ${sel}\nReady to Pack: ${rdy}\nMissing for Active Recipes:\n  ${mis}\nSafe to Sell or Toss: ${sl}\nInventory Value: ${money(invValue)} items, ${money(readyTotal)} in ready sets`;

    $("#readyList").innerHTML = a.ready.length ? countRecipes(a.ready).map(([r, k]) =>
      `<div class="item"><span class="name">${esc(r.name)}${k > 1 ? " x" + k : ""}<span class="sub">${money(r.value * k)}</span></span><button class="pack" data-pack="${esc(r.name)}">Pack</button></div>`).join("") : empty("No complete sets yet.");

    // group missing by loot spot
    const byLoot = {};
    a.missing.forEach((m) => { (byLoot[m.loot.label] = byLoot[m.loot.label] || { loot: m.loot, rows: [] }).rows.push(m); });
    $("#missingList").innerHTML = a.missing.length ? Object.values(byLoot).map((g) =>
      `<div class="loot"><b>${esc(g.loot.short)}</b>${g.rows.map((m) => `<div class="req"><span class="n">${esc(m.item)} <span class="tag">${esc(m.recipe.name)}</span></span><span class="c">need ${m.need}</span><button data-inc="${esc(m.item)}">+</button></div>`).join("")}</div>`).join("")
      : empty(a.selected.length ? "Active sets have everything they need." : "No active recipes. Pick some in the Recipes tab.");

    $("#savedList").innerHTML = a.saved.length ? a.saved.map(([n, q, sets]) => itemRow(n, q, sets.join(", "), "collection")).join("") : empty("Nothing extra.");
    $("#sellList").innerHTML = (a.sell.length ? `<div class="tiles">${a.sell.map(([n, q]) => sellTile(n, q)).join("")}</div>` : empty("Nothing to sell."))
      + (a.prot.length ? `<div class="note">Keep (protected): ${a.prot.map(([n, q]) => esc(n) + " x" + q).join(", ")}</div>` : "");
    $("#closestList").innerHTML = a.closest.length ? a.closest.map((x) =>
      `<div class="item"><span class="name">${esc(x.r.name)}<span class="sub">${x.got}/${x.need} pieces, ${money(x.r.value)}</span></span>${state.sel.includes(x.r.name) ? '<span class="tag collection">active</span>' : `<button data-select="${esc(x.r.name)}">Select</button>`}</div>`).join("") : empty("Add items to see progress.");

    renderInventory(); renderRecipes(); renderLoot();
    $("#allItems").innerHTML = knownNames.map((n) => `<option value="${esc(n)}">`).join("");
  }
  const empty = (t) => `<div class="empty">${esc(t)}</div>`;
  function countRecipes(list) { const m = new Map(); list.forEach((r) => m.set(r, (m.get(r) || 0) + 1)); return [...m]; }
  function countNames(list) { return countRecipes(list).map(([r, k]) => r.name + (k > 1 ? " x" + k : "")); }
  function tagFor(n) { return isSetItem(n) ? "collection" : isProtected(n) ? "protected" : "junk"; }
  const iconOf = (n) => (state.icons || {})[n];
  const iconImg = (n, cls) => iconOf(n) ? `<img class="${cls || "ico"}" src="${iconOf(n)}" alt="">` : "";
  function sellTile(n, q) {
    const p = priceOf(n);
    return `<div class="tile">${iconOf(n) ? iconImg(n, "big") : `<div class="noimg">no picture yet</div>`}
      <span class="cnt">x${q}</span><div class="tn">${esc(n)}</div>
      <button class="price" data-price="${esc(n)}">${p != null ? money(p * q) : "set value"}</button>
      <div class="tb"><button data-dec="${esc(n)}">−</button><button data-inc="${esc(n)}">+</button></div></div>`;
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
          ${done ? `<button class="pack" data-pack="${esc(r.name)}">Pack</button>` : ""}
          <button class="toggle ${on ? "on" : ""}" data-toggle="${esc(r.name)}">${on ? "Active" : "Select"}</button></div>
        <div class="bar"><i style="width:${(got / need) * 100}%"></i></div>
        ${r.items.map(([n, c]) => `<div class="req ${have(n) >= c ? "have" : ""}"><span class="n">${esc(n)}</span><span class="c">${have(n)}/${c}</span><button data-dec="${esc(n)}">−</button><button data-inc="${esc(n)}">+</button></div>`).join("")}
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
    change(() => { r.items.forEach(([n, c]) => adjust(n, -c)); state.packed = (state.packed || 0) + r.value; });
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
    else if (d.price) {
      const cur = priceOf(d.price);
      const v = prompt(`Sell value for one ${d.price} (blank to clear)`, cur != null ? cur : "");
      if (v === null) return;
      const num = parseInt(String(v).replace(/[^\d]/g, ""), 10);
      change(() => { if (isNaN(num)) delete state.prices[d.price]; else state.prices[d.price] = num; });
    }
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

  // ---------- screenshot scanning ----------
  const KEY_API = "rr-api-key", KEY_MODEL = "rr-model";
  $("#apiKey").value = localStorage.getItem(KEY_API) || "";
  $("#model").value = localStorage.getItem(KEY_MODEL) || "claude-opus-5-5";
  $("#saveKey").addEventListener("click", () => { localStorage.setItem(KEY_API, $("#apiKey").value.trim()); msg($("#apiKey").value.trim() ? "API key saved in this browser." : "API key removed."); });
  $("#model").addEventListener("change", () => localStorage.setItem(KEY_MODEL, $("#model").value));

  let scanImages = [];
  function scanMsg(t, err) { const m = $("#scanMsg"); m.textContent = t; m.className = "msg" + (err ? " err" : ""); }
  // Size Claude processes an image at (high-resolution tier), so returned pixel boxes match our canvas.
  function resizedSize(width, height, maxEdge, maxTokens) {
    const fits = (w, h) => Math.ceil(w / 28) * 28 <= maxEdge && Math.ceil(h / 28) * 28 <= maxEdge && Math.ceil(w / 28) * Math.ceil(h / 28) <= maxTokens;
    if (fits(width, height)) return [width, height];
    if (height > width) { const [h, w] = resizedSize(height, width, maxEdge, maxTokens); return [w, h]; }
    const aspect = width / height; let lo = 1, hi = width;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (fits(mid, Math.max(Math.round(mid / aspect), 1))) lo = mid; else hi = mid; }
    return [lo, Math.max(Math.round(lo / aspect), 1)];
  }
  function cropIcon(imgIndex, box) {
    const src = scanImages[imgIndex - 1]; if (!src || !box) return null;
    const W = src.canvas.width, H = src.canvas.height;
    const x1 = Math.max(0, Math.min(W, box.x1)), y1 = Math.max(0, Math.min(H, box.y1));
    const x2 = Math.max(0, Math.min(W, box.x2)), y2 = Math.max(0, Math.min(H, box.y2));
    if (x2 - x1 < 8 || y2 - y1 < 8) return null;
    const scale = Math.min(1, 96 / Math.max(x2 - x1, y2 - y1));
    const c = document.createElement("canvas");
    c.width = Math.round((x2 - x1) * scale); c.height = Math.round((y2 - y1) * scale);
    c.getContext("2d").drawImage(src.canvas, x1, y1, x2 - x1, y2 - y1, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  }
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const [w, h] = resizedSize(img.width, img.height, 2576, 4784);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL("image/jpeg", 0.9);
        URL.revokeObjectURL(img.src);
        resolve({ url, data: url.split(",")[1], canvas: c });
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  $("#scanFiles").addEventListener("change", async (e) => {
    const files = [...e.target.files].slice(0, 10);
    scanImages = await Promise.all(files.map(shrink));
    $("#scanPreview").innerHTML = scanImages.map((i) => `<img src="${i.url}" alt="">`).join("");
    $("#scanBtn").disabled = !scanImages.length;
    $("#scanResult").innerHTML = ""; scanMsg(scanImages.length ? `${scanImages.length} screenshot(s) ready.` : "");
  });

  const SCAN_SCHEMA = {
    type: "object", additionalProperties: false, required: ["items", "notes"],
    properties: {
      items: { type: "array", items: { type: "object", additionalProperties: false, required: ["image", "box", "looks_like", "name", "count", "confident", "unit_value"],
        properties: { image: { type: "integer" },
          box: { type: "object", additionalProperties: false, required: ["x1", "y1", "x2", "y2"], properties: { x1: { type: "integer" }, y1: { type: "integer" }, x2: { type: "integer" }, y2: { type: "integer" } } },
          looks_like: { type: "string" }, name: { type: "string" }, count: { type: "integer" }, confident: { type: "boolean" }, unit_value: { anyOf: [{ type: "integer" }, { type: "null" }] } } } },
      notes: { type: "string" }
    }
  };
  function scanPrompt(container) {
    const learned = Object.entries(state.looks || {});
    return `These are screenshots of a ${container} inventory grid from the game ROB RUN.
The grid shows item icons only, with no item names. The number in a slot's bottom-right corner is its stack count; a slot with no number is 1. Large items take up several grid cells but are still one slot. Blurred or empty cells are empty slots; skip them.
Slot background color shows rarity: green is a standard item, purple is rare, yellow or gold is unique, dark grey is a plain item such as ammo.

Screenshot sizes in pixels: ${scanImages.map((i, k) => `image ${k + 1} is ${i.canvas.width}x${i.canvas.height}`).join(", ")}.

Scan row by row, top to bottom, left to right. For every slot, return:
- image: which screenshot the slot is in, starting at 1.
- box: the slot's bounds in absolute pixels of that screenshot (x1,y1 top-left corner, x2,y2 bottom-right corner), covering the whole slot including multi-cell items.
- looks_like: a short plain description of the icon (for example "red phone", "bag of green crystals", "vodka bottle").
- name: your best match from the list below. Match by what the item is: a car stereo is "Cheap Car Stereo", a bag of mixed gadgets is "Electronics", a pile of gun parts is "Weapon Parts", ammo cartridges are "Ammo", a pill bottle is "Pills", a plain key is "Room Key" or "Safe Key". Only use a name from the list when the icon clearly is that item. If nothing on the list clearly fits, give a short generic name for the item (it will go on the player's sell list).
- count: the stack count.
- confident: true if you are sure of the name, false if it is a guess between similar list items.
- unit_value: a per-unit sell value only if one is printed on screen, otherwise null. Never guess a value.
List each slot separately, even if two slots hold the same item.

Known item names (collection recipe items and protected items):
${knownNames.join("; ")}
Icon hints from the player:
${Object.entries(D.iconHints || {}).map(([l, n]) => `- ${l} = ${n}`).join("\n")}
${learned.length ? "\nThe player has confirmed these icons before:\n" + learned.map(([n, l]) => `- ${l} = ${n}`).join("\n") + "\n" : ""}
Use notes for anything unclear, such as a slot you could not read.`;
  }

  async function runScan() {
    const key = localStorage.getItem(KEY_API);
    if (!key) { scanMsg("Add your Anthropic API key under More first.", true); showTab("settings"); return; }
    const model = localStorage.getItem(KEY_MODEL) || "claude-opus-5-5";
    $("#scanBtn").disabled = true; scanMsg("Scanning… this can take up to a minute.");
    const body = {
      model, max_tokens: 16000,
      output_config: { format: { type: "json_schema", schema: SCAN_SCHEMA } },
      messages: [{ role: "user", content: [
        ...scanImages.map((i) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.data } })),
        { type: "text", text: scanPrompt($("#scanContainer").value) }
      ] }]
    };
    const headers = { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
    if (model !== "claude-haiku-5-5") { body.fallbacks = "default"; headers["anthropic-beta"] = "server-side-fallback-2026-07-01"; }
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers, body: JSON.stringify(body) });
      const out = await res.json();
      if (!res.ok) throw new Error((out.error && out.error.message) || `HTTP ${res.status}`);
      if (out.stop_reason === "refusal") throw new Error("Claude declined to read this image.");
      if (out.stop_reason === "max_tokens") throw new Error("The answer was cut off. Try fewer screenshots at once.");
      const text = (out.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
      const parsed = JSON.parse(text);
      showScanResult(parsed);
    } catch (err) {
      scanMsg("Scan failed: " + err.message, true);
    } finally { $("#scanBtn").disabled = !scanImages.length; }
  }
  $("#scanBtn").addEventListener("click", runScan);

  let pending = [];
  function showScanResult(parsed) {
    const merged = new Map();
    (parsed.items || []).forEach((it) => {
      if (!(it.count > 0)) return;
      const guess = canonicalItem(it.name); if (!guess) return;
      const n = (state.aliases || {})[guess] || guess;
      const cur = merged.get(n) || { name: n, guess, count: 0, unit_value: null, looks: [], confident: true, icon: cropIcon(it.image, it.box) };
      cur.count += it.count; if (it.unit_value != null) cur.unit_value = it.unit_value;
      if (it.looks_like && !cur.looks.includes(it.looks_like)) cur.looks.push(it.looks_like);
      if (it.confident === false && !(state.aliases || {})[guess]) cur.confident = false;
      merged.set(n, cur);
    });
    const order = { collection: 0, junk: 1, protected: 2 };
    pending = [...merged.values()].sort((a, b) => order[tagFor(a.name)] - order[tagFor(b.name)] || a.confident - b.confident);
    const unsure = pending.filter((p) => !p.confident).length;
    scanMsg(`Found ${pending.length} item type(s)${unsure ? `, ${unsure} marked "check" are guesses` : ""}. Fix any wrong names, then add. Corrections are remembered for next time.` + (parsed.notes ? " Note: " + parsed.notes : ""));
    renderPending();
  }
  function renderPending() {
    let lastGroup = null;
    $("#scanResult").innerHTML = pending.length ? pending.map((p, i) => {
      const t = tagFor(p.name), label = { protected: "keep", collection: "collection", junk: "sell" }[t];
      const head = t !== lastGroup ? `<h2>${{ collection: "Collection items", junk: "Sell list", protected: "Keep (protected)" }[t]}</h2>` : "";
      lastGroup = t;
      return head + `<div class="scanrow ${p.confident ? "" : "unsure"}" data-i="${i}"><input type="checkbox" ${p.skip ? "" : "checked"} data-f="on">${p.icon ? `<img class="ico" src="${p.icon}" alt="">` : ""}
        <input type="text" list="allItems" value="${esc(p.name)}" data-f="name"><span class="tag ${t}">${label}</span>
        <input type="number" min="0" value="${p.count}" data-f="count">
        <span class="looks">${p.confident ? "" : '<b>check</b> '}${esc(p.looks.join(", "))}</span></div>`;
    }).join("") + `<button id="applyScan" class="pack wide">Add to inventory</button>` : empty("No items found.");
  }
  $("#scanResult").addEventListener("change", (e) => {
    const row = e.target.closest(".scanrow"); if (!row) return;
    const p = pending[+row.dataset.i], f = e.target.dataset.f;
    if (f === "on") p.skip = !e.target.checked;
    if (f === "count") p.count = Math.max(0, parseInt(e.target.value, 10) || 0);
    if (f === "name") { p.name = canonicalItem(e.target.value) || p.name; p.renamed = true; p.confident = true; renderPending(); }
  });
  $("#scanResult").addEventListener("click", (e) => {
    if (e.target.id !== "applyScan") return;
    const container = $("#scanContainer").value, mode = $("#scanMode").value;
    const items = {};
    pending.filter((p) => !p.skip && p.count > 0).forEach((p) => (items[p.name] = (items[p.name] || 0) + p.count));
    change(() => {
      if (mode === "replace" && state.scans[container]) Object.entries(state.scans[container]).forEach(([n, q]) => adjust(n, -q));
      Object.entries(items).forEach(([n, q]) => adjust(n, q));
      pending.forEach((p) => { if (p.unit_value != null && state.prices[p.name] == null) state.prices[p.name] = p.unit_value; });
      // remember corrections: the model's guess maps to the player's name, and what the icon looks like
      state.aliases = state.aliases || {}; state.looks = state.looks || {}; state.icons = state.icons || {};
      pending.filter((p) => !p.skip && p.icon).forEach((p) => (state.icons[p.name] = p.icon));
      pending.filter((p) => !p.skip).forEach((p) => {
        if (p.renamed && p.guess !== p.name) state.aliases[p.guess] = p.name;
        if (p.renamed && p.looks.length) state.looks[p.name] = p.looks[0];
      });
      if (mode === "replace") state.scans[container] = items;
      else { const prev = state.scans[container] || {}; Object.entries(items).forEach(([n, q]) => (prev[n] = (prev[n] || 0) + q)); state.scans[container] = prev; }
    });
    pending = []; $("#scanResult").innerHTML = ""; $("#scanPreview").innerHTML = ""; scanImages = []; $("#scanFiles").value = ""; $("#scanBtn").disabled = true;
    scanMsg(`${container} added to inventory.` + (state.sel.length ? "" : " Pick target recipes from Closest sets."));
    showTab("status");
  });

  render();
  window.RR_TEST = { showScanResult };
  window.RR = { runCommand, analyze, get state() { return state; } }; // for testing
})();
