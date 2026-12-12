# ROB RUN Collection Tracker

A phone-friendly web app for tracking Collection Table recipes in ROB RUN during live runs.

- **Screenshot scan, all on your computer**: no account or API key. It finds the grid, splits it into items, matches each icon to ones it has learned and reads the stack counts. Anything unsure is marked "check"; your fixes teach it. After a scan you get a marked-up picture (red = sell, green = set, blue = keep).
- Every item that isn't in a collection recipe is marked **can sell**; protected items are marked **keep**
- **Values**: set a sell value per item (tap "set value" or `price Alcohol 1200`); see collections ready, can-sell value, inventory value and total packed so far
- Running inventory ledger with quick + / − buttons, saved in your browser
- Recipe selector: Select / Deselect, Select All Green, Select Rare, Select Unique, Clear Selection
- Status block: Active Recipes, Ready to Pack, Missing (with the best Looty Bay loot spot), Safe to Sell or Toss
- Saved-for-other-sets list, closest-to-complete sets, and a Pack button that removes a finished set's items
- Protected items (keys, pills, cash, ammo, lockpicks, armor plates) are never listed as sellable
- Command bar: `Select Meds Set A`, `+3 Electronics`, `Alcohol x10`, `set Alcohol 4`, `Pack Meds Set A`, `Undo`, `Status`
- Backup / restore as JSON

## Use it

Open `index.html` in any browser. No build step and no server needed.
To use it on your phone, turn on GitHub Pages for this repo (Settings > Pages > Deploy from branch `main`).

## Screenshot scanning

Add screenshots (tap ✕ to drop one), then press Scan. The grid size is found automatically. The starter icon library in `refs.js` comes from the first Small Storage screenshot; everything you confirm is saved in your browser.

## Edit recipes

All recipes, loot spots and protected items live in `data.js`.

## Item names

Recipes use the names from the collections table at https://metaforge.app/rob-run/collections, which match the game's collection screen.
Some items show a different label in your inventory (for example the Jack Jenkins whiskey is the Black Pirate Bottle, and the green energy can is the 10x Alcohol item).
`itemAliases` in data.js maps those labels to the table names. Old saved inventories are moved over automatically.
Each recipe card also shows what its items sell for and the gain from packing the crate instead.

## Active collections and where to loot

The game picks one active collection per tier (Basic, Uncommon, Rare, Unique) at random and swaps them every 10 minutes.
At the top of the Status page, pick the sets the game is showing, or click "Scan panel screenshot" (or paste a screenshot with Ctrl+V) to read them from the in-game collections panel. panel.js matches each icon against panelrefs.js, which holds icon signatures for every collection item taken from the collections table. The app makes those your active recipes, starts a 10-minute timer, and ranks loot spots under "Where to loot next" by how much crate value the missing pieces there are worth. Each spot lists the keys to bring and how many you have.

## Items database

The Items tab lists every item the app knows with its picture, tag (set item, sell, keep), how many you have, its value and the sets it belongs to.
Pictures come from itemdb.js (taken from the collections table) or from your own scans. Sell prices for 481 items come from itemprices.js (Michael's price list). A value you set yourself overrides the list; clear it to go back to the list price. Items marked N/A on the list (ammo, cash, evidence, eviction rights, fragile figurines) can't be sold and are always kept. You can add items by name. Everything is stored in this browser; use More > Copy backup to save it to a file.

## Wipe cash

The Wipe cash tab keeps a running total of all cash that passes through your hands this wipe, against the $20,000,000 goal that maxes the jail sentence at 40 years. The bar also shows on the Status page.
Packing a set logs its crate value, "Sold" on a Sell list tile logs the sale, and you can add cash found by hand or with `cash 25000` in the command box. "New wipe" moves the total to Past wipes and starts from $0.

## Capture from the game

"Capture game window" (Scan tab) and "Capture from game" (active collections box) use the browser's own screen-share picker. You pick the ROB RUN window once; each press copies a single frame, which is then scanned like an uploaded screenshot. Nothing runs continuously, and the app never reads game memory, injects anything or sends keys or clicks, so there is nothing for Easy Anti-Cheat to detect. Works from the index.html file in Chrome or Edge; use borderless windowed mode.

## MetaForge item data

`tools/update_metaforge.py` downloads every item from the MetaForge API (`https://metaforge.app/api/rob-run/items`) into `metaforge.js`, which the app loads on start. Run it from the app folder with `python tools/update_metaforge.py` (Python 3, no extra packages). More > "Refresh from MetaForge" tries the same from the browser, and "Import API file" loads a saved API response.

Each item has: slug, name, category, type, rarity (1 Common, 2 Uncommon, 4 Epic, ...), icon (a code such as `alcohol_1`; the picture is `https://static.metaforge.app/rob-run/items/<icon>.webp`), size, stack, sell and buy. Variants such as the 13 Room Keys are separate entries with the same name.

The app uses it for pictures, type and rarity. Prices: your own value first, then the price list (itemprices.js), then MetaForge for items the list doesn't have. When MetaForge disagrees with the price list, the Items tab shows "MetaForge says $X" (filter: Price differs from MetaForge).
