# ROB RUN Collection Tracker

A phone-friendly web app for tracking Collection Table recipes in ROB RUN during live runs.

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

## Edit recipes

All recipes, loot spots and protected items live in `data.js`.
