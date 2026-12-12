// ROB RUN Collection Table data. Edit this file to add or fix recipes.
// Each requirement is [itemName, count]. sellFor = what the set's items sell for (from the collections table).

window.RR_DATA = {
  // Never sold. Any item with "key" in its name is also kept (unless it is a recipe item).
  protectedItems: ["Room Key", "Safe Key", "Car Keys", "Pills", "Cash", "Ammo", "Lockpick", "Armor Plate", "Decoder", "Action Camera", "Eviction Right", "Evidence", "Fragile Figurine"],

  // Kept for a collection set, though not in a recipe above.
  extraSetItems: [],

  // In-game label -> name used by the collections table (metaforge.app/rob-run/collections).
  // Matched by comparing icons from the table with your inventory screenshots.
  itemAliases: {
    "Green Energy Can": "Alcohol",
    "Jack Jenkins Whiskey": "Black Pirate Bottle",
    "Russkaya Vodka": "Severka Bottle",
    "Chopin Vodka": "Happy Forester Bottle",
    "Precious Sapphire Gin": "Diamond Breeze Bottle",
    "Almara Silver Tequila": "Omega Bottle",
    "Red Anchor Cognac": "Eclipse Bottle",
    "Blazeburn Whiskey": "Old Pocket Bottle",
    "Green Crystals": "Crystalline Powder [Uncommon]",
    "Ornate Knife": "Aeron Collectible Knife",
    "Graphics Card": "HD X900 Graphics Card",
    "Gold Chain": "GUDDI Necklace"
  },

  // Hints for the screenshot scanner: what an icon looks like -> item name.
  iconHints: {
    "keys of any kind, including car keys on a keychain": "Car Keys (or Room Key / Safe Key for a single plain key)",
    "black box with a small screen and a cable (looks like a charger)": "Decoder",
    "small camera on a chest-mount harness": "Action Camera",
    "green energy drink can": "Green Energy Can",
    "small green bottle with a white label": "Gun Grease",
    "tall ribbed silver bottle, \"Chopin\"": "Chopin Vodka",
    "orange whiskey bottle, \"Blazeburn\" (purple slot)": "Blazeburn Whiskey",
    "orange box, \"Contex Lights\"": "Burex Condoms",
    "black game console with blue light strips and a controller (purple slot)": "ZTX Console",
    "jar with a gun on the label and a pile of powder": "Basic Gunpowder Kit (not sure)",
    "square black-label whiskey bottle, \"Jack Jenkins\"": "Jack Jenkins Whiskey",
    "blue gin bottle with a diamond, \"Precious Sapphire\"": "Precious Sapphire Gin",
    "twisted red decanter with an anchor emblem": "Red Anchor Cognac",
    "clear vodka bottle, \"Russkaya Vodka\"": "Russkaya Vodka",
    "square patterned glass bottle, \"Almara Tequila Silver\"": "Almara Silver Tequila"
  },

  recipes: [
    // ---- Green, $50,000 ----
    { name: "Meds Set A", sellFor: 1126, tier: "green", value: 50000, loot: "meds", items: [["Vial With Supplements",1],["Vial With Vaccine",1],["Ophthalmoscope",1],["Medications",10]] },
    { name: "Meds Set B", sellFor: 1230, tier: "green", value: 50000, loot: "meds", items: [["Thermometer",1],["Vial With Illegal Drug",1],["Burex Condoms",1],["Medications",10]] },
    { name: "Electronics Set A", sellFor: 1266, tier: "green", value: 50000, loot: "electronics", items: [["AIR-P Laptop",1],["G-FLOW Smartphone",1],["AIRHEADS Headphones",1],["Electronics",10]] },
    { name: "Electronics Set B", sellFor: 1506, tier: "green", value: 50000, loot: "electronics", items: [["Key-Ten-Do Console",1],["MS MIC Headphones",1],["D-MAX Smartphone",1],["Electronics",10]] },
    { name: "Car Parts Set A", sellFor: 1356, tier: "green", value: 50000, loot: "car", items: [["Spark Plugs",1],["Car Headlight",1],["DW-04",1],["Car Parts",10]] },
    { name: "Car Parts Set B", sellFor: 1380, tier: "green", value: 50000, loot: "car", items: [["Cheap Car Stereo",1],["Affordable Dashcam",1],["Hanging Dice",1],["Car Parts",10]] },
    { name: "Alcohol Set A", sellFor: 1440, tier: "green", value: 50000, loot: "alcohol", items: [["Black Pirate Bottle",1],["Severka Bottle",1],["Happy Forester Bottle",1],["Alcohol",10]] },
    { name: "Alcohol Set B", sellFor: 1458, tier: "green", value: 50000, loot: "alcohol", items: [["Fine Wine Bottle",1],["Diamond Breeze Bottle",1],["Omega Bottle",1],["Alcohol",10]] },
    { name: "Camping Set A", sellFor: 1494, tier: "green", value: 50000, loot: "outdoor", items: [["Camping Stove",1],["Snap-Snap Lighter",1],["Steel Carabiner",1],["Carabiner Set",10]] },
    { name: "Survival Set B", sellFor: 2116, tier: "green", value: 50000, loot: "outdoor", items: [["Field Ration",1],["Laser Rangefinder",1],["Binoculars",1],["Carabiner Set",10]] },
    { name: "Weapon Parts Set A", sellFor: 1570, tier: "green", value: 50000, loot: "weapons", items: [["Gun Cleaning Kit",1],["Gun Grease",1],["Basic Gunpowder Kit",1],["Weapon Parts",10]] },
    { name: "Weapon Parts Set B", sellFor: 1840, tier: "green", value: 50000, loot: "weapons", items: [["Gyroscope",1],["Modern Compass",1],["Imperial Collectible Knife",1],["Weapon Parts",10]] },
    { name: "Jewelry Set A", sellFor: 2548, tier: "green", value: 50000, loot: "jewelry", items: [["SUGI Earrings",1],["PEGIUET Watch",1],["CHIPARDI Necklace",1],["Costume Jewelry",10]] },
    { name: "Jewelry Set B", sellFor: 2578, tier: "green", value: 50000, loot: "jewelry", items: [["MAFFI Earrings",1],["ALON GIA Ring",1],["ALON GIA Necklace",1],["Costume Jewelry",10]] },

    // ---- Rare, $150,000 ----
    { name: "Rare Auto A", sellFor: 9060, tier: "rare", value: 150000, loot: "car", items: [["Deity Statue",1],["Car Perfume",1],["Racer Keychain",1]] },
    { name: "Rare Auto B", sellFor: 15316, tier: "rare", value: 150000, loot: "car", items: [["Steering Wheel",1],["Dashcam",1],["HUBRID Laptop",1]] },
    { name: "Rare Weapons", sellFor: 10104, tier: "rare", value: 150000, loot: "weapons", items: [["Professional Gun Cleaning Kit",1],["Professional Gun Grease",1],["Ballistic Chronograph",1]] },
    { name: "Rare Tactical", sellFor: 13228, tier: "rare", value: 150000, loot: "weapons", items: [["Cyber Collectible Knife",1],["Standard Gunpowder Kit",1],["Reinforced Carabiner",1]] },
    { name: "Rare Meds", sellFor: 11406, tier: "rare", value: 150000, loot: "meds", items: [["Deity Statue",1],["Vial With Liquid",1],["Glucometer",1]] },
    { name: "Rare Cards & Cigars", sellFor: 13326, tier: "rare", value: 150000, loot: "collectibles", items: [["CollectiToy #3 Figure",1],["Old Huba Cigars",1],["Mystic Card Chronicles Deck",1]] },
    { name: "Rare Comics & Perfume", sellFor: 11282, tier: "rare", value: 150000, loot: "collectibles", items: [["DIGITAL SOUL Comic Book",1],["LACROCAS Perfume",1],["Zipit Condoms",1]] },
    { name: "Rare Jewelry", sellFor: 15528, tier: "rare", value: 150000, loot: "jewelry", items: [["Eclipse Bottle",1],["PENARAI Watch",1],["REFIER Necklace",1]] },
    { name: "Rare Electronics", sellFor: 17974, tier: "rare", value: 150000, loot: "electronics", items: [["ZTX Console",1],["DS MAX Headphones",1],["MAFFI Ring",1]] },
    { name: "Rare Pocket & Lighters", sellFor: 27632, tier: "rare", value: 150000, loot: "alcohol", items: [["Old Pocket Bottle",4],["Premium Multitool",1],["RedOlive Lighter",2]] },

    // ---- Unique, $500,000 ----
    { name: "Unique Knife & Lighter", sellFor: 68830, tier: "unique", value: 500000, loot: "collectibles", items: [["Nightfall Collectible Knife",1],["SkyDragon Lighter",1],["DUCHEE Perfume",1]] },
    { name: "Unique Stove & Gunpowder", sellFor: 75460, tier: "unique", value: 500000, loot: "weapons", items: [["High-precision Stove",1],["Joker's Choice Deck",1],["Refined Gunpowder Kit",1]] },
    { name: "Unique Comic & Jewelry", sellFor: 77390, tier: "unique", value: 500000, loot: "collectibles", items: [["MASK Comic Book",1],["PENARAI Necklace",1],["Royal Motors Emblem",1]] },
    { name: "Unique Car & Optics", sellFor: 77660, tier: "unique", value: 500000, loot: "car", items: [["Premium Car Compressor",1],["Tuver Phone",1],["Modern Tactical Binoculars",1]] },
    { name: "Unique Toy & Card", sellFor: 77732, tier: "unique", value: 500000, loot: "collectibles", items: [["CollectiToy x TA",1],["Premium Dashcam",1],["Eason McKinley Card",1]] },
    { name: "Unique Alcohol & Watch", sellFor: 79762, tier: "unique", value: 500000, loot: "alcohol", items: [["Krystal Authority Bottle",1],["POLEX Watch",1],["Playgirl Condoms",1]] },
    { name: "Unique Audio & Drone", sellFor: 82806, tier: "unique", value: 500000, loot: "electronics", items: [["Beat Head Headphones",1],["Tactical Carabiner",1],["Drone Controller",1]] },
    { name: "Unique PD & Bobblehead", sellFor: 84592, tier: "unique", value: 500000, loot: "collectibles", items: [["PD STATION Laptop",1],["Pit Bull Bobblehead",1],["PRIDE Ring",1]] },
    { name: "Unique Medical & Tool", sellFor: 87464, tier: "unique", value: 500000, loot: "meds", items: [["Dental Loupes",1],["Synthetic Gun Grease",1],["Collectible Multitool",1]] },
    { name: "Unique Magazine & Cosmetic", sellFor: 91282, tier: "unique", value: 500000, loot: "collectibles", items: [["OPALINE Magazine",1],["AMINA Earrings",1],["Cosmetic Ampule",1]] }
  ],

  // Per-item loot category, where it differs from its recipe's category.
  itemLoot: {
    "Burex Condoms": "meds", "Zipit Condoms": "meds", "Playgirl Condoms": "meds",
    "Deity Statue": "collectibles", "Racer Keychain": "collectibles", "Car Perfume": "car",
    "HUBRID Laptop": "electronics", "Dashcam": "car", "Steering Wheel": "car",
    "Reinforced Carabiner": "outdoor", "Tactical Carabiner": "outdoor", "Steel Carabiner": "outdoor",
    "Modern Compass": "outdoor", "Gyroscope": "weapons",
    "Eclipse Bottle": "alcohol", "PENARAI Watch": "jewelry", "REFIER Necklace": "jewelry",
    "MAFFI Ring": "jewelry", "PENARAI Necklace": "jewelry", "POLEX Watch": "jewelry",
    "AMINA Earrings": "jewelry", "PRIDE Ring": "jewelry", "Krystal Authority Bottle": "alcohol",
    "Premium Multitool": "outdoor", "Collectible Multitool": "collectibles", "RedOlive Lighter": "outdoor",
    "SkyDragon Lighter": "outdoor", "High-precision Stove": "outdoor", "Joker's Choice Deck": "collectibles",
    "Refined Gunpowder Kit": "weapons", "Synthetic Gun Grease": "weapons", "Dental Loupes": "meds",
    "Cosmetic Ampule": "meds", "Premium Dashcam": "car", "Royal Motors Emblem": "car",
    "Tuver Phone": "electronics", "Modern Tactical Binoculars": "outdoor", "Premium Car Compressor": "car",
    "PD STATION Laptop": "electronics", "Beat Head Headphones": "electronics", "Drone Controller": "electronics",
    "Nightfall Collectible Knife": "collectibles", "Cyber Collectible Knife": "collectibles",
    "Imperial Collectible Knife": "collectibles", "DUCHEE Perfume": "collectibles", "LACROCAS Perfume": "collectibles",
    "Binoculars": "outdoor", "Laser Rangefinder": "outdoor", "Field Ration": "outdoor"
  },

  loot: {
    jewelry: { label: "Jewelry", short: "West Jewelry (Sunny Beach) / East Jewelry (Downtown)", text: "West Jewelry Store in Sunny Beach and East Jewelry Store in Downtown. 22 jewelry spots each, no keys or drills. Grand Hotel for high-tier jewelry." },
    electronics: { label: "Electronics", short: "Sunny Beach Electronics / Downtown Electronics", text: "Sunny Beach Electronics Store: 17 electronics spots plus 1 Safe Key safe. Downtown Electronics Store: 9 spots, no keys. Extra electronics at Ocean Breeze and Rusty Burgers Cafes." },
    car: { label: "Car Parts", short: "Downtown Gas Station", text: "Downtown Gas Station: 10 Car Parts spots, 3 Drill safes, 1 Safe Key safe, 2 Room Key doors." },
    alcohol: { label: "Alcohol", short: "Sunny Beach / North Downtown Convenience", text: "Sunny Beach and North Downtown Convenience Stores: about 9 Alcohol spots, 1 Drill safe, 1 Safe Key safe each. Central Downtown Convenience: 7 spots, 1 Safe Key safe. Downtown Gas Station: 6 spots." },
    meds: { label: "Meds", short: "Sunny Beach / Downtown Pharmacy (Safe Key + Room Key)", text: "Sunny Beach Pharmacy and Downtown Pharmacy: 12 medicine spots, 1 Drill safe, 1 Safe Key safe each. Bring a Safe Key and Room Key for full access." },
    weapons: { label: "Weapon Parts", short: "West / East Gun Shop (Room Key)", text: "West Gun Shop and East Gun Shop: 19 weapon spots, 5 Weapon Parts spots, 2 Drill safes each. Needs a Room Key." },
    outdoor: { label: "Outdoor Gear", short: "West / East Equipment Store (Room Key)", text: "West Equipment Store and East Equipment Store: 9 gear spots, 7 Carabiner Set spots, 2 Drill safes each. Needs a Room Key." },
    collectibles: { label: "Collectibles", short: "Hotels, Cottages, Mansions (Safe Key, Room Key, Mini Drill)", text: "Reef Hotel, Seasons Hotel, Grand Hotel, Cottages and Mansions. Bring Safe Keys, Room Keys and Mini Drills." }
  }
};
