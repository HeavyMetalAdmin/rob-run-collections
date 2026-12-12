"""Download every ROB RUN item from the MetaForge API into metaforge.js.

Run from the app folder:   python tools/update_metaforge.py
Needs Python 3 only (no extra packages). The app loads metaforge.js on start.
"""
import json
import os
import time
import urllib.request

URL = "https://metaforge.app/api/rob-run/items?limit={limit}&page={page}"
LIMIT = 500
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "metaforge.js")


def get(page):
    req = urllib.request.Request(URL.format(limit=LIMIT, page=page), headers={"User-Agent": "RobRunCollections/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def items_of(payload):
    # The API answers {"categories": [...], "items": [...]}; older versions used "data".
    if isinstance(payload, list):
        return payload
    return payload.get("items") or payload.get("data") or []


def main():
    items, seen, page = [], set(), 1
    while page <= 20:
        batch = items_of(get(page))
        new = [i for i in batch if (i.get("slug") or i.get("name")) not in seen]
        if not new:
            break
        for i in new:
            seen.add(i.get("slug") or i.get("name"))
        items += new
        if len(batch) < LIMIT:
            break
        page += 1
    keep = ("slug", "name", "category", "type", "tier", "rarity", "note", "icon", "size", "stack", "sell", "buy")
    slim = [{k: i.get(k) for k in keep} for i in items]
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// Downloaded from metaforge.app/api/rob-run/items by tools/update_metaforge.py\n")
        f.write("window.RR_METAFORGE = " + json.dumps({"at": int(time.time() * 1000), "items": slim}, ensure_ascii=False) + ";\n")
    print(f"Saved {len(slim)} items to {os.path.normpath(OUT)}")


if __name__ == "__main__":
    main()
