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

Set the number of columns in the grid (6 for Small Storage; it's remembered per container), choose screenshots and press Scan. The starter icon library in `refs.js` comes from the first Small Storage screenshot; everything you confirm is saved in your browser.

## Edit recipes

All recipes, loot spots and protected items live in `data.js`.
