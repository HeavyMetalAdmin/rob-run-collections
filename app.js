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
  const knownNames = [...recipeItems, ...D.protectedItems];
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
  const isProtected = (n) => { const k = norm(n); return protectedNorm.some((p) => k.includes(p) || p.includes(k)) || /key|pill|cash|ammo|lockpick|armou?rplate/.test(k); };
  const lootFor = (item, recipe) => D.loot[D.itemLoot[item] || recipe.loot];

  // ---------- state ----------
  let state = load();
  let history = [];
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.inv && s.sel) return s; } catch (e) {}
    return { inv: {}, sel: [], packed: 0 };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function snapshot() { history.push(JSON.stringify(state)); if (history.length > 50) history.shift(); }
  function adjust(item, delta) {
    const n = Math.max(0, (state.inv[item] || 0) + delta);
    if (n === 0) delete state.inv[item]; else state.inv[item] = n;
  }
  const have = (item) => state.inv[item] || 0;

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

    // status block
    const sel = a.selected.length ? a.selected.map((r) => r.name).join(", ") : "None selected";
    const rdy = a.ready.length ? countNames(a.ready).join(", ") : "None yet";
    const mis = a.missing.length ? a.missing.map((m) => `${m.item} x${m.need} -> ${m.loot.short}`).join("\n  ") : (a.selected.length ? "Nothing, active sets are complete" : "Select recipes to see what is missing");
    const sl = a.sell.length ? a.sell.map(([n, q]) => `${n} x${q}`).join(", ") : "Nothing";
    $("#statusBlock").innerHTML =
      `<b>Active Recipes:</b> ${esc(sel)}\n<b>Ready to Pack:</b> ${esc(rdy)}\n<b>Missing for Active Recipes:</b>\n  ${esc(mis)}\n<b>Safe to Sell or Toss:</b> ${esc(sl)}`;
    $("#statusBlock").dataset.plain = `Active Recipes: ${sel}\nReady to Pack: ${rdy}\nMissing for Active Recipes:\n  ${mis}\nSafe to Sell or Toss: ${sl}`;

    $("#readyList").innerHTML = a.ready.length ? countRecipes(a.ready).map(([r, k]) =>
      `<div class="item"><span class="name">${esc(r.name)}${k > 1 ? " x" + k : ""}<span class="sub">${money(r.value * k)}</span></span><button class="pack" data-pack="${esc(r.name)}">Pack</button></div>`).join("") : empty("No complete sets yet.");

    // group missing by loot spot
    const byLoot = {};
    a.missing.forEach((m) => { (byLoot[m.loot.label] = byLoot[m.loot.label] || { loot: m.loot, rows: [] }).rows.push(m); });
    $("#missingList").innerHTML = a.missing.length ? Object.values(byLoot).map((g) =>
      `<div class="loot"><b>${esc(g.loot.short)}</b>${g.rows.map((m) => `<div class="req"><span class="n">${esc(m.item)} <span class="tag">${esc(m.recipe.name)}</span></span><span class="c">need ${m.need}</span><button data-inc="${esc(m.item)}">+</button></div>`).join("")}</div>`).join("")
      : empty(a.selected.length ? "Active sets have everything they need." : "No active recipes. Pick some in the Recipes tab.");

    $("#savedList").innerHTML = a.saved.length ? a.saved.map(([n, q, sets]) => itemRow(n, q, sets.join(", "), "collection")).join("") : empty("Nothing extra.");
    $("#sellList").innerHTML = (a.sell.length ? a.sell.map(([n, q]) => itemRow(n, q, "Not in any recipe", "junk")).join("") : empty("Nothing to sell."))
      + (a.prot.length ? `<div class="note">Keep (protected): ${a.prot.map(([n, q]) => esc(n) + " x" + q).join(", ")}</div>` : "");
    $("#closestList").innerHTML = a.closest.length ? a.closest.map((x) =>
      `<div class="item"><span class="name">${esc(x.r.name)}<span class="sub">${x.got}/${x.need} pieces, ${money(x.r.value)}</span></span>${state.sel.includes(x.r.name) ? '<span class="tag collection">active</span>' : `<button data-select="${esc(x.r.name)}">Select</button>`}</div>`).join("") : empty("Add items to see progress.");

    renderInventory(); renderRecipes(); renderLoot();
    $("#allItems").innerHTML = knownNames.map((n) => `<option value="${esc(n)}">`).join("");
  }
  const empty = (t) => `<div class="empty">${esc(t)}</div>`;
  function countRecipes(list) { const m = new Map(); list.forEach((r) => m.set(r, (m.get(r) || 0) + 1)); return [...m]; }
  function countNames(list) { return countRecipes(list).map(([r, k]) => r.name + (k > 1 ? " x" + k : "")); }
  function tagFor(n) { return isProtected(n) ? "protected" : recipeItems.has(n) ? "collection" : "junk"; }
  function itemRow(n, q, sub, tag) {
    tag = tag || tagFor(n);
    const label = { protected: "keep", collection: "set", junk: "sell" }[tag];
    return `<div class="item"><span class="name">${esc(n)} <span class="tag ${tag}">${label}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}</span>
      <button data-dec="${esc(n)}">−</button><span class="qty">${q}</span><button data-inc="${esc(n)}">+</button></div>`;
  }

  function renderInventory() {
    const f = norm($("#invFilter").value || "");
    const rows = Object.entries(state.inv).filter(([n]) => !f || norm(n).includes(f)).sort((x, y) => x[0].localeCompare(y[0]));
    $("#invList").innerHTML = rows.length ? rows.map(([n, q]) => {
      const sets = D.recipes.filter((r) => r.items.some(([x]) => x === n)).map((r) => r.name);
      return itemRow(n, q, sets.join(", "));
    }).join("") : empty("Inventory is empty. Add items above or tap + on a recipe.");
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

  render();
  window.RR = { runCommand, analyze, get state() { return state; } }; // for testing
})();
