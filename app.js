// The browser saves the most recent export under this name.
const STORAGE_KEY = "clash-tracker-village";
const PERKS_KEY = "clash-tracker-perks";
const form = document.getElementById("import-form");
const input = document.getElementById("village-data");
const message = document.getElementById("message");
const dashboard = document.getElementById("dashboard");
const buildingList = document.getElementById("building-list");
const needsUpgrades = document.getElementById("needs-upgrades");
const importDetails = document.getElementById("import-details");
const recommendationTownHall = document.getElementById("recommendation-town-hall");
let currentVillage = null;
const perks = { builder: 0, research: 0 };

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
  ["spells", "Spell"], ["pets", "Pet"], ["siege_machines", "Siege machine"]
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
  return names[item.data] || researchLevelRequirements[item.data]?.name || category + " #" + (item.data ?? "unknown");
}

function levelText(item) {
  return Number.isFinite(item.lvl) ? "Level " + item.lvl : "Level not provided";
}

// Find the highest building level whose Town Hall requirement is met.
function targetLevel(name, townHall) {
  const levels = buildingLevelRequirements[name];
  if (!levels || !townHall) return null;
  const available = levels.filter(([level, requiredHall]) => requiredHall <= townHall);
  return available.length ? Math.max(...available.map(([level]) => level)) : null;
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

function addItem(list, title, details) {
  const item = document.createElement("li");
  const heading = document.createElement("strong");
  const description = document.createElement("small");
  heading.textContent = title;
  description.textContent = details;
  item.append(heading, description);
  list.appendChild(item);
  return item;
}

// Show the standard cost of the next single level, not all remaining levels.
function addTimelineCost(element, name, item, startingLevel, inProgress = false, perk = 0) {
  const detail = document.createElement("small");
  if (!Number.isInteger(startingLevel) || startingLevel < 0) {
    detail.textContent = "Next-level cost unavailable";
    element.appendChild(detail);
    return;
  }
  const rows = heroData[item.data]?.levels || upgradeData[name] || {};
  const cost = rows[startingLevel + 1]?.cost;
  if (!cost || !Number.isFinite(cost.amount) || typeof cost.resource !== "string") {
    detail.textContent = "Level " + startingLevel + " → " + (startingLevel + 1) + ": cost unavailable" +
      (inProgress ? " · Already started" : "");
  } else {
    detail.appendChild(document.createTextNode("Level " + startingLevel + " → " + (startingLevel + 1) + ": "));
    const amount = document.createElement("span");
    amount.className = ({ Gold: "cost-gold", Elixir: "cost-elixir", "Dark Elixir": "cost-dark" })[cost.resource] || "";
    amount.textContent = (inProgress ? cost.amount : discounted(cost.amount, perk)).toLocaleString() + " " + cost.resource;
    detail.appendChild(amount);
    detail.appendChild(document.createTextNode(inProgress ? " · Standard cost; already started" : perk ? " · " + perk + "% perk applied" : " · Standard cost"));
  }
  element.appendChild(detail);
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
  for (const [key, category] of [["buildings", "Home building"], ["traps", "Home trap"], ["heroes", "Home hero"]]) {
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
    ? "More than six possible builder timers found; the overview shows the first six."
    : "";
}

// Add up each remaining level. Active upgrades have already been paid for.
function remainingWork(name, item, target, timestamp, perk = 0) {
  const rows = heroData[item.data]?.levels || upgradeData[name] || {};
  const costs = { Gold: 0, Elixir: 0, "Dark Elixir": 0 };
  let seconds = 0;
  let timeKnown = true;
  let costKnown = true;
  const active = Number.isFinite(item.timer) && item.timer > 0;
  for (let level = item.lvl + 1; level <= target; level++) {
    const row = rows[level];
    const underway = active && level === item.lvl + 1;
    if (underway) {
      seconds += Math.max(0, timestamp + item.timer - Date.now() / 1000);
    } else {
      if (Number.isFinite(row?.time) && row.time >= 0) seconds += discounted(row.time, perk);
      else timeKnown = false;
      if (row?.cost && Object.hasOwn(costs, row.cost.resource) && Number.isFinite(row.cost.amount)) {
        costs[row.cost.resource] += discounted(row.cost.amount, perk);
      } else costKnown = false;
    }
  }
  return { seconds, costs, timeKnown, costKnown, active };
}

function durationText(seconds) {
  const minutes = Math.ceil(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  return ((days ? days + "d " : "") + (hours ? hours + "h " : "") + (rest || (!days && !hours) ? rest + "m" : "")).trim();
}

function sortCandidates(items) {
  items.sort((a, b) => Number(b.work.timeKnown) - Number(a.work.timeKnown) ||
    b.work.seconds - a.work.seconds || a.name.localeCompare(b.name));
}

function candidateDetails(candidate, targetTownHall) {
  const work = candidate.work;
  const time = work.timeKnown ? durationText(work.seconds) : "Time unavailable";
  const targetLabel = candidate.isHero ? "Hero Hall " + candidate.heroHall : "TH" + targetTownHall;
  return "Level " + candidate.item.lvl + " / " + candidate.target + " at " + targetLabel +
    " · " + time + " to max per item" + (candidate.quantity > 1 ? " · Quantity: " + candidate.quantity : "") +
    (work.active ? " · Upgrade in progress at export" : "");
}

function renderBuilderCandidates(village) {
  const list = document.getElementById("builder-candidates");
  const targetTownHall = Number(recommendationTownHall.value);
  const heroHall = currentHeroHall(village);
  const totals = { Gold: 0, Elixir: 0, "Dark Elixir": 0 };
  let totalTime = 0;
  let unknown = 0;
  let incomplete = 0;
  const candidates = [];
  list.replaceChildren();
  for (const building of village.buildings) {
    // Walls do not use a builder; the Town Hall itself is outside this view.
    if (building.data === 1000010 || building.data === 1000001) continue;
    const name = buildingName(building, "Home building");
    const target = targetLevel(name, targetTownHall);
    const quantity = building.cnt === undefined ? 1 : building.cnt;
    if (!Number.isInteger(building.lvl) || building.lvl < 0 || !Number.isInteger(quantity) || quantity < 1 || target === null) { unknown++; continue; }
    if (quantity > 1 && Number.isFinite(building.timer) && building.timer > 0) { unknown++; continue; }
    if (building.lvl >= target) continue;
    const work = remainingWork(name, building, target, village.timestamp, perks.builder);
    if (!work.costKnown || !work.timeKnown) incomplete++;
    totalTime += work.seconds * quantity;
    for (const resource of Object.keys(totals)) totals[resource] += work.costs[resource] * quantity;
    candidates.push({ name, item: building, target, quantity, work, isHero: false });
  }
  for (const hero of village.heroes || []) {
    const data = heroData[hero.data];
    if (!data || !Number.isInteger(hero.lvl) || hero.lvl < 0) { unknown++; continue; }
    const target = heroTargetLevel(hero.data, heroHall);
    if (target === null) { unknown++; continue; }
    if (hero.lvl >= target) continue;
    const work = remainingWork(data.name, hero, target, village.timestamp, perks.builder);
    if (!work.costKnown || !work.timeKnown) incomplete++;
    totalTime += work.seconds;
    for (const resource of Object.keys(totals)) totals[resource] += work.costs[resource];
    candidates.push({ name: data.name, item: hero, target, quantity: 1, work, isHero: true, heroHall });
  }
  sortCandidates(candidates);
  const heroes = candidates.filter(candidate => candidate.isHero);
  const buildings = candidates.filter(candidate => !candidate.isHero);
  const currentHeroCount = (village.heroes || []).filter(hero => Number.isFinite(hero.timer) && hero.timer > 0 &&
    village.timestamp + hero.timer > Date.now() / 1000).length;
  const availableHeroSlots = Math.max(0, 2 - currentHeroCount);
  const nextHeroes = heroes.filter(candidate => !candidate.work.active).slice(0, availableHeroSlots);
  const heroNotice = document.getElementById("hero-priority-notice");
  const recommendedHero = nextHeroes.find(candidate => candidate.work.timeKnown);
  heroNotice.hidden = false;
  if (!Array.isArray(village.heroes) || heroHall === null) {
    heroNotice.textContent = "Hero recommendations unavailable: the export is missing a known Hero Hall level or hero data.";
  } else if (currentHeroCount >= 2) {
    heroNotice.hidden = true;
    heroNotice.textContent = "";
  } else if (recommendedHero) {
    heroNotice.textContent = "Not upgrading 2 heroes, recommend upgrading " + recommendedHero.name + ". Hero Hall " + heroHall + "; ranked by remaining upgrade time.";
  } else {
    heroNotice.textContent = "Fewer than 2 heroes are upgrading. No additional known hero can be recommended at Hero Hall " + heroHall + "; check the export and reference data.";
  }
  renderBuilderTimeline(village, [...heroes, ...buildings]);
  for (const candidate of [...nextHeroes, ...buildings]) addItem(list, candidate.name, candidateDetails(candidate, targetTownHall));
  document.getElementById("total-gold").textContent = totals.Gold.toLocaleString();
  document.getElementById("total-elixir").textContent = totals.Elixir.toLocaleString();
  document.getElementById("total-dark-elixir").textContent = totals["Dark Elixir"].toLocaleString();
  document.getElementById("total-builder-time").textContent = durationText(totalTime);
  document.getElementById("building-totals-note").textContent =
    "Known work only, multiplied by quantity. Builder time is combined work across builders, not calendar time. " +
    "Walls, traps, unbuilt buildings, unlisted heroes and the Town Hall are excluded. Hero targets use the exported Hero Hall level. Active upgrades use estimated remaining time and exclude their paid cost. " +
    unknown + " entries have no usable target; " + incomplete + " candidates have incomplete cost or time data. " +
    (Array.isArray(village.heroes) ? "" : "The heroes category is missing from the export. ") + "Totals may be incomplete.";
  document.getElementById("builder-candidates-message").textContent = candidates.length
    ? "Prioritizes up to two heroes, ranked by total time; " + currentHeroCount + " hero " + (currentHeroCount === 1 ? "upgrade is" : "upgrades are") + " estimated in progress. Other hero recommendations are hidden while those slots are occupied. Buildings follow by total time. Eligibility is not checked; refresh the export to confirm finished timers."
    : "No known building or hero candidates found for this target.";
}

// Assign ranked work to the next free builder, respecting an item's active upgrade.
function renderBuilderTimeline(village, rankedCandidates) {
  const timeline = document.getElementById("builder-timeline");
  const message = document.getElementById("builder-timeline-message");
  timeline.replaceChildren();
  const categories = [["buildings", "Home building"], ["traps", "Home trap"], ["heroes", "Home hero"]];
  if (categories.some(([key]) => !Array.isArray(village[key]))) {
    message.textContent = "The export is missing building, trap, or hero data; builder availability cannot be projected.";
    return;
  }
  const now = Date.now();
  const active = [];
  for (const [key, category] of categories) {
    for (const item of village[key]) {
      if (Number.isFinite(item.timer) && item.timer > 0) {
        const finish = (village.timestamp + item.timer) * 1000;
        if (!Number.isFinite(new Date(finish).getTime()) || (item.cnt !== undefined && item.cnt !== 1)) {
          message.textContent = "An active builder timer or quantity is invalid; import a fresh export to project the timeline.";
          return;
        }
        active.push({ item, category, finish });
      }
    }
  }
  if (active.length > 6) {
    message.textContent = "More than six builder timers were found; import a fresh export to confirm availability.";
    return;
  }
  active.sort((a, b) => a.finish - b.finish);
  const slots = Array.from({ length: 6 }, (_, index) => ({ number: index + 1, freeAt: active[index] ? Math.max(now, active[index].finish) : now,
    heroUntil: active[index]?.category === "Home hero" ? Math.max(now, active[index].finish) : now }));
  let notice = "Prioritizes up to two simultaneous hero upgrades. Assumes six unlocked builders, immediate starts, sufficient resources, selected perks stay active, and uninterrupted upgrades to each target. Builder numbers are display slots.";
  addItem(timeline, "Now", "Projection starts: " + new Date(now).toLocaleString());
  if (active.some(entry => entry.finish <= now)) notice += " One or more exported timers have expired and need confirmation.";

  const pending = [];
  for (const candidate of rankedCandidates) {
    const entry = active.find(current => current.item === candidate.item);
    const startingLevel = candidate.item.lvl + (entry ? 1 : 0);
    if (startingLevel >= candidate.target) continue;
    const activeRemaining = entry ? Math.max(0, (entry.finish - now) / 1000) : 0;
    const seconds = Math.max(0, candidate.work.seconds - activeRemaining);
    // At most five copies can appear in a five-assignment timeline.
    for (let copy = 0; copy < Math.min(candidate.quantity, 5); copy++) {
      pending.push({ candidate, startingLevel, seconds, readyAt: entry ? Math.max(now, entry.finish) : now });
    }
  }
  let displayed = 0;
  while (pending.length && displayed < 5) {
    slots.sort((a, b) => a.freeAt - b.freeAt || a.number - b.number);
    const slot = slots[0];
    const activeHeroCount = slots.filter(current => current.heroUntil > slot.freeAt).length;
    let index = pending.findIndex(item => item.readyAt <= slot.freeAt && (!item.candidate.isHero || activeHeroCount < 2));
    if (index < 0) {
      const nextEvents = [...pending.map(item => item.readyAt), ...slots.map(current => current.heroUntil)].filter(time => time > slot.freeAt);
      if (!nextEvents.length) { notice += " No further upgrades can be scheduled with the current hero limit."; break; }
      slot.freeAt = Math.min(...nextEvents);
      continue;
    }
    const assignment = pending[index];
    if (!assignment.candidate.work.timeKnown) {
      notice += " The timeline stops because a ranked item has missing upgrade time data.";
      break;
    }
    const finish = slot.freeAt + assignment.seconds * 1000;
    if (!Number.isFinite(new Date(finish).getTime())) {
      notice += " The timeline stops because an upgrade finish date is outside the supported range.";
      break;
    }
    const candidate = assignment.candidate;
    const row = addItem(timeline, "Builder " + slot.number + " · " + candidate.name + " · Level " + assignment.startingLevel + " → " + candidate.target,
      "Starts: " + new Date(slot.freeAt).toLocaleString() + " · Estimated finish: " + new Date(finish).toLocaleString());
    addTimelineCost(row, candidate.name, candidate.item, assignment.startingLevel, false, perks.builder);
    slot.freeAt = finish;
    slot.heroUntil = candidate.isHero ? finish : 0;
    pending.splice(index, 1);
    displayed++;
  }
  if (!displayed) notice += " No further known builder upgrades are available for this target.";
  message.textContent = notice;
}

function renderResearchCandidates(village) {
  const targetTownHall = Number(recommendationTownHall.value);
  const groups = [
    { prefix: "lab", list: "lab-candidates", message: "lab-candidates-message", keys: ["units", "spells", "siege_machines"] },
    { prefix: "pet", list: "pet-candidates", message: "pet-candidates-message", keys: ["pets"] }
  ];
  for (const group of groups) {
    const list = document.getElementById(group.list);
    list.replaceChildren();
    let unknown = 0;
    let absent = 0;
    const candidates = [];
    const totals = { Gold: 0, Elixir: 0, "Dark Elixir": 0 };
    let totalTime = 0;
    let incomplete = 0;
    for (const key of group.keys) {
      if (!Array.isArray(village[key])) { absent++; continue; }
      for (const item of village[key]) {
        const data = researchLevelRequirements[item.data];
        if (!data || !Number.isInteger(item.lvl) || item.lvl < 0) { unknown++; continue; }
        const allowed = data.levels.filter(([level, hall]) => hall <= targetTownHall);
        if (!allowed.length) continue;
        const target = Math.max(...allowed.map(([level]) => level));
        if (item.lvl >= target) continue;
        const work = remainingWork(data.name, item, target, village.timestamp, perks.research);
        if (!work.timeKnown || !work.costKnown) incomplete++;
        totalTime += work.seconds;
        for (const resource of Object.keys(totals)) totals[resource] += work.costs[resource];
        candidates.push({ name: data.name, item, target, quantity: 1, work });
      }
    }
    sortCandidates(candidates);
    renderResearchTimeline(village, candidates, group);
    for (const candidate of candidates) addItem(list, candidate.name, candidateDetails(candidate, targetTownHall));
    document.getElementById(group.prefix + "-total-gold").textContent = totals.Gold.toLocaleString();
    document.getElementById(group.prefix + "-total-elixir").textContent = totals.Elixir.toLocaleString();
    document.getElementById(group.prefix + "-total-dark-elixir").textContent = totals["Dark Elixir"].toLocaleString();
    document.getElementById(group.prefix + "-total-time").textContent = durationText(totalTime);
    document.getElementById(group.prefix + "-totals-note").textContent =
      "Known exported work only. Active upgrades use estimated remaining time and exclude their paid cost. " +
      unknown + " entries have unknown data; " + incomplete + " candidates have incomplete cost or time data" +
      (absent ? "; " + absent + " export categories are missing" : "") + ". Totals may be incomplete.";
    const parts = [candidates.length ? "Ranked by total time to the selected target; active upgrades use estimated remaining time." : "No known candidates in the export for this target."];
    if (unknown) parts.push(unknown + " " + (unknown === 1 ? "entry has" : "entries have") + " unknown reference data or level.");
    if (absent) parts.push("Some export categories are missing.");
    parts.push("Unlisted items are not included; current eligibility is not checked.");
    document.getElementById(group.message).textContent = parts.join(" ");
  }
}

// Project the next five ranked items, finishing each one's remaining levels in turn.
function renderResearchTimeline(village, rankedCandidates, group) {
  const isPet = group.prefix === "pet";
  const itemLabel = isPet ? "pet" : "laboratory";
  const timeline = document.getElementById(group.prefix + "-timeline");
  const message = document.getElementById(group.prefix + "-timeline-message");
  timeline.replaceChildren();
  if (group.keys.some(key => !Array.isArray(village[key]))) {
    message.textContent = "The export is missing " + itemLabel + " data, so a timeline cannot be calculated.";
    return;
  }
  const active = group.keys.flatMap(key => village[key].filter(item => Number.isFinite(item.timer) && item.timer > 0));
  if (active.length > 1) {
    message.textContent = "Multiple " + itemLabel + " timers were found. Import a fresh export to confirm the current upgrade before projecting a timeline.";
    return;
  }
  const now = Date.now();
  let nextStart = now;
  let notice = "Times are estimates and assume immediate upgrades, enough resources, and selected perks stay active. Refresh the export after changes.";
  addItem(timeline, "Now", "Projection starts: " + new Date(now).toLocaleString());
  if (active.length === 1) {
    const item = active[0];
    const finish = (village.timestamp + item.timer) * 1000;
    if (!Number.isFinite(finish) || !Number.isFinite(new Date(finish).getTime())) {
      timeline.replaceChildren();
      message.textContent = "The active " + itemLabel + " timer is invalid. Import a fresh export to calculate a timeline.";
      return;
    }
    nextStart = Math.max(now, finish);
    const status = finish > now ? "Estimated completion: " + new Date(finish).toLocaleString()
      : "Estimated complete — refresh the export to confirm; assuming it is complete for this projection.";
    const name = buildingName(item, isPet ? "Pet" : "Research");
    const row = addItem(timeline, "In progress: " + name, status);
    addTimelineCost(row, name, item, item.lvl, true);
    if (finish <= now) notice += " The last exported timer has expired and has not been confirmed.";
  }
  let displayed = 0;
  for (const candidate of rankedCandidates) {
    const currentUpgrade = active.length === 1 && candidate.item === active[0];
    const startingLevel = candidate.item.lvl + (currentUpgrade ? 1 : 0);
    if (startingLevel >= candidate.target) continue;
    if (!candidate.work.timeKnown) {
      notice += " The timeline stops because a ranked item has missing upgrade time data.";
      break;
    }
    // Its in-progress level was already accounted for before the first future start.
    const activeRemaining = currentUpgrade ? Math.max(0, village.timestamp + candidate.item.timer - now / 1000) : 0;
    const seconds = Math.max(0, candidate.work.seconds - activeRemaining);
    const finish = nextStart + seconds * 1000;
    if (!Number.isFinite(new Date(finish).getTime())) {
      notice += " The timeline stops because an upgrade finish date is outside the supported range.";
      break;
    }
    const row = addItem(timeline, candidate.name + " · Level " + startingLevel + " → " + candidate.target,
      "Starts: " + new Date(nextStart).toLocaleString() + " · Estimated finish: " + new Date(finish).toLocaleString());
    addTimelineCost(row, candidate.name, candidate.item, startingLevel, false, perks.research);
    nextStart = finish;
    if (++displayed === 5) break;
  }
  if (!displayed) notice += " No further known " + itemLabel + " upgrades are available for this target.";
  message.textContent = notice;
}

// Research and pets have their own upgrade queues, separate from builders.
function renderResearch(village) {
  const groups = [
    ["Laboratory", [["units", "Home troop"], ["spells", "Spell"], ["siege_machines", "Siege machine"]]],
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
  renderBuilderCandidates(village);
  renderResearchCandidates(village);
  const hall = village.buildings.find(item => item.data === 1000001 && Number.isInteger(item.lvl));
  const townHall = hall?.lvl;
  const heroHall = currentHeroHall(village);
  document.getElementById("town-hall-status").textContent = townHall
    ? "Current Town Hall: level " + townHall + " · Reference data: game build 19.32.5"
    : "Town Hall level not found in this export; targets are unavailable.";
  buildingList.replaceChildren();
  let remainingLevels = 0;
  let unknownEntries = 0;
  let shownEntries = 0;
  for (const building of village.buildings) {
    const quantity = Number.isFinite(building.cnt) ? " · Quantity: " + building.cnt : "";
    const active = Number.isFinite(building.timer) && building.timer > 0 ? " · Upgrade at export" : "";
    const name = buildingName(building, "Home building");
    const target = targetLevel(name, townHall);
    const hasLevel = Number.isInteger(building.lvl) && building.lvl >= 0;
    const quantityKnown = building.cnt === undefined || (Number.isInteger(building.cnt) && building.cnt > 0);
    const comparable = target !== null && hasLevel && quantityKnown && building.lvl <= target;
    const remaining = comparable ? target - building.lvl : null;
    if (comparable) remainingLevels += remaining * (building.cnt ?? 1);
    else unknownEntries++;
    if (needsUpgrades.checked && !(remaining > 0)) continue;
    shownEntries++;
    let progress = " · Target unavailable";
    if (target !== null && Number.isFinite(building.lvl)) {
      const remaining = target - building.lvl;
      progress = " / " + target + (remaining === 0 ? " · At Town Hall maximum" :
        remaining > 0 ? " · " + remaining + " level" + (remaining === 1 ? "" : "s") + " to go per building" :
        " · Above reference target; check game data");
    }
    addItem(buildingList, name, levelText(building) + progress + quantity + active);
  }
  const heroList = document.getElementById("hero-list");
  heroList.replaceChildren();
  let shownHeroes = 0;
  for (const hero of village.heroes || []) {
    const data = heroData[hero.data];
    const target = heroTargetLevel(hero.data, heroHall);
    const comparable = target !== null && Number.isInteger(hero.lvl) && hero.lvl >= 0 && hero.lvl <= target;
    const remaining = comparable ? target - hero.lvl : null;
    if (comparable) remainingLevels += remaining;
    else unknownEntries++;
    if (needsUpgrades.checked && !(remaining > 0)) continue;
    shownHeroes++;
    let progress = " · Target unavailable";
    if (target !== null && Number.isInteger(hero.lvl) && hero.lvl >= 0) {
      const gap = target - hero.lvl;
      progress = " / " + target + (gap === 0 ? " · At Hero Hall maximum" :
        gap > 0 ? " · " + gap + " levels to go" : " · Above reference target; check game data");
    }
    const active = Number.isFinite(hero.timer) && hero.timer > 0 ? " · Upgrade at export" : "";
    addItem(heroList, data?.name || buildingName(hero, "Home hero"), levelText(hero) + progress + active);
  }
  document.getElementById("hero-progress-message").textContent = !Array.isArray(village.heroes)
    ? "No heroes category was provided in the export."
    : heroHall === null ? "Hero Hall level not found or unsupported; hero targets are unavailable."
    : shownHeroes ? "Hero Hall " + heroHall + " · Showing " + shownHeroes + " hero entries." : "No hero entries to show with the current filter.";
  document.getElementById("remaining-levels").textContent = townHall ? remainingLevels : "—";
  document.getElementById("unknown-entries").textContent = unknownEntries;
  document.getElementById("building-filter-message").textContent = needsUpgrades.checked
    ? (shownEntries ? "Showing entries with known remaining levels. Other entries are hidden." : "No entries with known remaining levels to show.")
    : "Showing all " + shownEntries + " building entries.";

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

needsUpgrades.addEventListener("change", renderVillage);
recommendationTownHall.addEventListener("change", () => {
  if (currentVillage) {
    renderBuilderCandidates(currentVillage);
    renderResearchCandidates(currentVillage);
  }
});

const perkButtons = document.querySelectorAll("[data-perk]");
function updatePerkButtons() {
  for (const button of perkButtons) {
    button.setAttribute("aria-pressed", String(perks[button.dataset.perk] === Number(button.dataset.discount)));
  }
}
try {
  const savedPerks = JSON.parse(localStorage.getItem(PERKS_KEY) || "{}");
  for (const group of ["builder", "research"]) {
    if ([0, 10, 15, 20].includes(savedPerks?.[group])) perks[group] = savedPerks[group];
  }
} catch (error) {
  document.getElementById("perks-status").textContent = "Saved perks could not be loaded; both boosts are off.";
}
updatePerkButtons();
for (const button of perkButtons) {
  button.addEventListener("click", () => {
    const group = button.dataset.perk;
    const value = Number(button.dataset.discount);
    perks[group] = perks[group] === value ? 0 : value;
    updatePerkButtons();
    try {
      localStorage.setItem(PERKS_KEY, JSON.stringify(perks));
      document.getElementById("perks-status").textContent = "Perks saved in this browser.";
    } catch (error) {
      document.getElementById("perks-status").textContent = "Perks applied, but could not be saved in this browser.";
    }
    renderVillage();
  });
}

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
