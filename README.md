# ROB RUN Collection Tracker

A phone-friendly web app for tracking Collection Table recipes in ROB RUN during live runs.

- **Screenshot scan**: upload storage/bag/trunk screenshots and Claude reads every item and count; you review the list before it's added. A rescan of the same container replaces its last scan instead of double counting.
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

Open **More**, paste your Anthropic API key (from console.anthropic.com) and save. The key stays in your browser and is sent only to api.anthropic.com. Each scan is billed to that key.

## Edit recipes

All recipes, loot spots and protected items live in `data.js`.
