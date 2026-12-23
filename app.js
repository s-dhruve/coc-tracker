// The browser saves the most recent export under this name.
const STORAGE_KEY = "clash-tracker-village";
const PERKS_KEY = "clash-tracker-perks";
const form = document.getElementById("import-form");
const input = document.getElementById("village-data");
const message = document.getElementById("message");
const dashboard = document.getElementById("dashboard");
const importDetails = document.getElementById("import-details");
let currentVillage = null;

// The selected discount applies independently to each future upgrade level.
function discounted(value, percent) {
  return Math.round(value * (100 - percent) / 100);
}

// Names are community-maintained; unknown IDs stay visible for future updates.
// Source: https://gist.github.com/rahulkhatri137/a8449943df45100c5f1e1359cd9ec67a
const names = {
  1000000: "Army Camp", 1000001: "Town Hall", 1000002: "Elixir Collector",
  1000003: "Elixir Storage", 1000004: "Gold Mine", 1000005: "Gold Storage",
  1000006: "Barracks", 1000007: "Laboratory", 1000008: "Cannon",
  1000009: "Archer Tower", 1000010: "Wall", 1000011: "Wizard Tower",
  1000012: "Air Defense", 1000013: "Mortar", 1000014: "Clan Castle",
  1000015: "Builder's Hut", 1000019: "Hidden Tesla", 1000020: "Spell Factory",
  1000021: "X-Bow", 1000023: "Dark Elixir Drill", 1000024: "Dark Elixir Storage",
  1000026: "Dark Barracks", 1000027: "Inferno Tower", 1000028: "Air Sweeper",
  1000029: "Dark Spell Factory", 1000031: "Eagle Artillery", 1000032: "Bomb Tower",
  1000059: "Workshop", 1000064: "B.O.B's Hut", 1000067: "Scattershot",
  1000068: "Pet House", 1000070: "Blacksmith", 1000071: "Hero Hall",
  1000072: "Spell Tower", 1000077: "Monolith", 1000079: "Multi-Gear Tower",
  1000084: "Multi-Archer Tower", 1000085: "Ricochet Cannon", 1000086: "Revenge Tower",
  1000089: "Firespitter", 1000093: "Helper Hut", 1000097: "Crafting Station",
  1000102: "Super Wizard Tower", 1000106: "Squad Barracks",
  28000000: "Barbarian King", 28000001: "Archer Queen",
  28000002: "Grand Warden", 28000004: "Royal Champion",
  28000006: "Minion Prince", 28000007: "Dragon Duke",
  4000008: "Dragon", 73000016: "Sneezy",
  12000000: "Bomb", 12000001: "Spring Trap", 12000002: "Giant Bomb",
  12000005: "Air Bomb", 12000006: "Seeking Air Mine", 12000008: "Skeleton Trap",
  12000016: "Tornado Trap", 12000020: "Giga Bomb"
};
const categories = [
  ["buildings", "Home building"], ["traps", "Home trap"],
  ["heroes", "Home hero"], ["units", "Home troop"],
  ["spells", "Spell"], ["pets", "Pet"], ["siege_machines", "Siege machine"], ["guardians", "Guardian"], ["squads", "Squad"]
];

function validateVillage(village) {
  if (!village || typeof village !== "object" || Array.isArray(village) ||
      !Array.isArray(village.buildings) || !Number.isFinite(village.timestamp) || village.timestamp <= 0 ||
      !Number.isFinite(new Date(village.timestamp * 1000).getTime())) {
    throw new Error("The export needs a buildings list and a valid timestamp.");
  }
  for (const [key] of categories) {
    if (village[key] !== undefined && (!Array.isArray(village[key]) ||
        village[key].some(item => !item || typeof item !== "object" || Array.isArray(item)))) {
      throw new Error("The " + key + " list is not in the expected format.");
    }
  }
  return village;
}

function buildingName(item, category) {
  return names[item.data] || catalog.find(entry => entry.id === item.data)?.name || category + " #" + (item.data ?? "unknown");
}

// Maximum levels by Hero Hall, in the order King, Queen, Prince, Warden, Champion, Duke.
// Source: https://clash-of-clans.1337wiki.com/hero-hall/
const heroHallCaps = {
  1: [10, 0, 0, 0, 0, 0], 2: [20, 10, 0, 0, 0, 0],
  3: [30, 30, 10, 0, 0, 0], 4: [40, 40, 20, 0, 0, 0],
  5: [50, 50, 30, 20, 0, 0], 6: [65, 65, 40, 40, 0, 0],
  7: [75, 75, 50, 50, 25, 0], 8: [85, 85, 60, 60, 30, 0],
  9: [90, 90, 70, 65, 40, 10], 10: [95, 95, 80, 70, 45, 15],
  11: [100, 100, 90, 75, 50, 20], 12: [110, 110, 95, 85, 55, 25],
  13: [115, 115, 100, 90, 60, 30]
};
const heroCapIndex = { 28000000: 0, 28000001: 1, 28000006: 2, 28000002: 3, 28000004: 4, 28000007: 5 };

function currentHeroHall(village) {
  const entry = village.buildings.find(item => item.data === 1000071);
  return Number.isInteger(entry?.lvl) && heroHallCaps[entry.lvl] ? entry.lvl : null;
}

function heroTargetLevel(id, heroHall) {
  const index = heroCapIndex[id];
  const cap = heroHallCaps[heroHall]?.[index];
  return Number.isInteger(cap) && cap > 0 ? cap : null;
}

function formatRemaining(seconds) {
  if (seconds <= 0) return "Estimated complete — refresh export to confirm";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return (days ? days + "d " : "") + hours + "h " + minutes + "m remaining";
}

// Builder numbers are display slots, not identities supplied by the game.
function renderBuilders(village) {
  const builderUpgrades = [];
  for (const [key, category] of [["buildings", "Home building"], ["traps", "Home trap"], ["heroes", "Home hero"], ["guardians", "Guardian"]]) {
    for (const item of village[key] || []) {
      if (Number.isFinite(item.timer) && item.timer > 0) builderUpgrades.push({ item, category });
    }
  }
  builderUpgrades.sort((a, b) => a.item.timer - b.item.timer);
  const tiles = document.getElementById("builder-tiles");
  tiles.replaceChildren();
  for (let i = 0; i < 6; i++) {
    const tile = document.createElement("div");
    tile.className = "builder-tile";
    const label = document.createElement("strong");
    label.textContent = "Builder " + (i + 1);
    const name = document.createElement("span");
    const time = document.createElement("small");
    const upgrade = builderUpgrades[i];
    if (upgrade) {
      name.textContent = buildingName(upgrade.item, upgrade.category);
      time.textContent = formatRemaining(village.timestamp + upgrade.item.timer - Date.now() / 1000);
    } else {
      name.textContent = "No upgrade in export";
      time.textContent = "Availability not confirmed";
    }
    tile.append(label, name, time);
    tiles.appendChild(tile);
  }
  document.getElementById("builder-notice").textContent = builderUpgrades.length > 6
    ? "More than six builder timers found."
    : "";
}

function renderResearch(village) {
  const groups = [
    ["Laboratory", [["units", "Home troop"], ["spells", "Spell"], ["siege_machines", "Siege machine"], ["squads", "Squad"]]],
    ["Pet House", [["pets", "Pet"]]]
  ];
  const tiles = document.getElementById("research-tiles");
  tiles.replaceChildren();
  for (const [title, sources] of groups) {
    const tile = document.createElement("div");
    tile.className = "builder-tile";
    const label = document.createElement("strong");
    label.textContent = title;
    tile.appendChild(label);
    const upgrades = [];
    for (const [key, category] of sources) {
      for (const item of village[key] || []) {
        if (Number.isFinite(item.timer) && item.timer > 0) upgrades.push({ item, category });
      }
    }
    upgrades.sort((a, b) => a.item.timer - b.item.timer);
    if (!upgrades.length) {
      const empty = document.createElement("span");
      empty.textContent = "No upgrade in export";
      tile.appendChild(empty);
    }
    for (const { item, category } of upgrades) {
      const name = document.createElement("span");
      const time = document.createElement("small");
      name.textContent = buildingName(item, category);
      time.textContent = formatRemaining(village.timestamp + item.timer - Date.now() / 1000);
      tile.append(name, time);
    }
    tiles.appendChild(tile);
  }
}

function renderVillage() {
  const village = currentVillage;
  if (!village) return;
  dashboard.hidden = false;
  document.getElementById("last-imported").textContent =
    "Exported: " + new Date(village.timestamp * 1000).toLocaleString();
  renderBuilders(village);
  renderResearch(village);
  renderPlan();
}

form.addEventListener("submit", function (event) {
  event.preventDefault();
  let village;
  try {
    village = validateVillage(JSON.parse(input.value));
  } catch (error) {
    message.textContent = "Could not import: " + (error instanceof SyntaxError ? "Check that you pasted complete, valid JSON." : error.message);
    return;
  }
  currentVillage = village;
  renderVillage();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(village));
    message.textContent = "Village imported and saved on this device.";
  } catch (error) {
    message.textContent = "Village imported, but this browser could not save it. It will be lost when you leave this page.";
  }
  input.value = "";
  importDetails.open = false;
});

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    currentVillage = validateVillage(JSON.parse(saved));
    renderVillage();
    message.textContent = "Loaded your saved village from this browser.";
  } else {
    importDetails.open = true;
  }
} catch (error) {
  message.textContent = "Could not load saved village data. Please import your export again.";
  importDetails.open = true;
}

// Update countdowns once a minute; no server or API is needed.
setInterval(renderVillage, 60000);
