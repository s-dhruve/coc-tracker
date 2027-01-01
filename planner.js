const categoryNames = ["Buildings", "Lab", "Heroes", "Pets", "Guardians", "Walls"];
const builderCategories = ["Buildings", "Heroes", "Guardians"];
const builderCount = 6;

function categorySeconds(name, group) {
  return builderCategories.includes(name) ? group.seconds / builderCount : group.seconds;
}

const byId = id => document.getElementById(id);
const node = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
let boost = 0;
try {
  const old = JSON.parse(localStorage.getItem("clash-tracker-perks"));
  const value = old?.all ?? old?.builder;
  if ([10, 15, 20].includes(value)) boost = value;
} catch { /* Browser storage may be disabled. */ }

function timeLabel(seconds) {
  if (seconds > 0 && seconds < 3600) return "<1h";
  let hours = Math.floor(seconds / 3600);
  const parts = [];
  for (const [unit, size] of [["y", 8760], ["m", 720], ["d", 24], ["h", 1]]) {
    const value = Math.floor(hours / size);
    if (value) parts.push(value + unit);
    hours %= size;
  }
  return parts.join(" ") || "0h";
}

function addCosts(total, costs, count = 1) {
  for (const [resource, amount] of Object.entries(costs)) {
    total[resource] = (total[resource] || 0) + amount * count;
  }
}

function makePlan(village, target, hall) {
  const groups = Object.fromEntries(categoryNames.map(name => [name, {seconds: 0, full: 0, costs: {}, rows: []}]));
  const entries = categories.flatMap(([key]) => village[key] || []);
  const known = new Set(catalog.map(ref => ref.id));
  const issues = new Set();
  if (entries.some(item => !known.has(item.data))) issues.add("Some exported IDs have no upgrade reference.");
  if (["traps", "heroes", "units", "spells", "pets", "guardians", "siege_machines"].some(key => !Array.isArray(village[key]))) {
    issues.add("Missing export lists are treated as unbuilt or locked.");
  }
  const countOwned = id => entries.filter(item => item.data === id).reduce((n, item) => n + (item.cnt ?? 1), 0);
  const gearTower = countOwned(1000079);
  const consumed = {
    Cannon: 2 * countOwned(1000085) + gearTower,
    "Archer Tower": 2 * countOwned(1000084) + gearTower,
    "Wizard Tower": 2 * countOwned(1000102),
    "Eagle Artillery": hall >= 17 ? 1 : 0
  };
  for (const ref of catalog) {
    const group = groups[ref.category];
    const levels = ref.name === "Town Hall" ? ref.levels.slice(0, target) : ref.levels.filter(row => row[0] <= target);
    if (!levels.length) continue;
    const placements = Object.keys(ref.counts).length > 0;
    const allowedCount = th => placements ? ref.counts[th] || 0 : 1;
    let slots = Math.max(0, allowedCount(target) - (consumed[ref.name] || 0));
    if (!slots) continue;
    const owned = ref.id == null ? [] : entries.filter(item => item.data === ref.id).sort((a,b) => b.lvl - a.lvl);
    const built = owned.reduce((n,item) => n + (item.cnt ?? 1), 0);
    let availablePlacements = allowedCount(hall) - built - (consumed[ref.name] || 0);
    // A timer occupies one copy even if the export groups identical levels.
    const copies = owned.flatMap(item => item.timer > 0 && item.cnt > 1
      ? [{...item, cnt: 1}, {...item, cnt: item.cnt - 1, timer: 0}] : [item]);
    for (const item of [...copies, {lvl: 0, cnt: slots}]) {
      const count = Math.min(slots, item.cnt ?? 1);
      slots -= count;
      if (!count) break;
      if (!Number.isInteger(item.lvl) || item.lvl < 0 || !Number.isInteger(count) || count < 1) {
        issues.add("Some exported levels or quantities are unavailable.");
        continue;
      }
      let seconds = 0;
      const costs = {};
      const active = item.timer > 0;
      for (const [i, [,duration,amount,resource]] of levels.entries()) {
        const standard = discounted(duration || 0, boost);
        group.full += standard * count;
        if (i < item.lvl) continue;
        if (i === item.lvl && active) {
          seconds += Math.max(0, village.timestamp + item.timer - Date.now()/1000);
          continue;
        }
        seconds += standard;
        if (amount) {
          const currency = ref.category === "Walls" && i + 1 >= 8 ? "Gold or Elixir" : resource;
          addCosts(costs, {[currency]: discounted(amount, boost)});
        }
      }
      if (item.lvl >= levels.length) continue;
      group.seconds += seconds * count;
      addCosts(group.costs, costs, count);
      const nextTH = levels[item.lvl][0];
      const heroReady = ref.category !== "Heroes" || item.lvl < (heroTargetLevel(ref.id, currentHeroHall(village)) || 0);
      const placedOrBuildable = item.lvl > 0 || (placements && availablePlacements > 0);
      const facility = ref.category === "Pets" ? 1000068 : 1000007;
      const facilityLevel = village.buildings.find(b => b.data === facility)?.lvl || 0;
      const facilityReady = facilityLevel >= (ref.facilityLevels?.[item.lvl] || 0);
      const ready = facilityReady && !active && nextTH <= hall && heroReady && placedOrBuildable;
      group.rows.push({id: ref.id, name: ref.name, level: item.lvl, target: levels.length, count, seconds, costs, ready, active,
        readyCount: item.lvl ? count : Math.min(count, availablePlacements)});
    }
  }
  for (const [category, group] of Object.entries(groups)) {
    group.rows.sort((a,b) => category === "Walls"
      ? Object.values(b.costs).reduce((n,v)=>n+v,0)*b.count - Object.values(a.costs).reduce((n,v)=>n+v,0)*a.count
      : b.seconds - a.seconds || a.name.localeCompare(b.name));
  }
  return {groups, issues};
}

function costLabel(costs) {
  const el = node("span", "");
  const colors = {Gold:"cost-gold", Elixir:"cost-elixir", "Dark Elixir":"cost-dark", Gems:"cost-gems"};
  for (const [resource, amount] of Object.entries(costs)) {
    if (!amount) continue;
    const line = node("span", amount.toLocaleString() + " ");
    if (resource === "Gold or Elixir") {
      const gold = node("span", "Gold");
      const elixir = node("span", "Elixir");
      gold.className = colors.Gold;
      elixir.className = colors.Elixir;
      line.append(gold, " or ", elixir);
    } else {
      line.append(resource);
    }
    line.className = "resource " + (colors[resource] || "");
    el.append(line);
  }
  if (!el.childElementCount) el.textContent = "0";
  return el;
}

// Project only the upgrades already started in the export.
function villageAtOpening(village, opening) {
  const projected = {...village};
  for (const [key] of categories) {
    if (!village[key]) continue;
    projected[key] = village[key].flatMap(item => {
      if (!(item.timer > 0) || village.timestamp + item.timer > opening || !Number.isInteger(item.lvl)) return [item];
      const completed = {...item, lvl: item.lvl + 1, cnt: 1, timer: 0};
      return item.cnt > 1 ? [completed, {...item, cnt: item.cnt - 1, timer: 0}] : [completed];
    });
  }
  return projected;
}

function renderNextUpgrades(plan, village, target) {
  plan.append(node("h3", "Next builder available"));
  const grid = node("div", "");
  grid.className = "next-upgrades";
  const now = Date.now() / 1000;
  const queues = [
    {name: "Builder", keys: ["buildings", "heroes", "traps", "guardians"], capacity: builderCount, groups: builderCategories},
    {name: "Laboratory", keys: ["units", "siege_machines", "spells", "squads"], capacity: 1, groups: ["Lab"], facility: 1000007},
    {name: "Pet House", keys: ["pets"], capacity: 1, groups: ["Pets"], facility: 1000068}
  ];
  for (const queue of queues) {
    const tile = node("div", "");
    tile.className = "builder-tile";
    tile.append(node("strong", queue.name));
    grid.append(tile);
    if (queue.facility && !village.buildings.some(item => item.data === queue.facility && item.lvl > 0)) {
      tile.append(node("span", "Facility unavailable in export."));
      continue;
    }
    const timers = queue.keys.flatMap(key => village[key] || [])
      .filter(item => Number.isFinite(item.timer) && item.timer > 0)
      .map(item => village.timestamp + item.timer).sort((a,b) => a - b);
    const opening = Math.max(now, timers[timers.length - queue.capacity] || now);
    const when = opening === now ? "Available now" : new Date(opening * 1000).toLocaleString(undefined, {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
    });
    tile.append(node("small", "Estimated · " + when));
    const projected = villageAtOpening(village, opening);
    const hall = projected.buildings.find(item => item.data === 1000001).lvl;
    const {groups} = makePlan(projected, target, hall);
    const next = queue.groups.flatMap(name => groups[name].rows).filter(row => row.ready)
      .sort((a,b) => b.seconds - a.seconds || a.name.localeCompare(b.name))[0];
    if (!next) {
      tile.append(node("span", "No eligible rush-fix upgrade."));
      continue;
    }
    tile.append(node("span", next.name + " · " + next.level + " → " + (next.level + 1)));
    const [, , amount, resource] = catalog.find(ref => ref.id === next.id).levels[next.level];
    tile.append(costLabel({[resource]: discounted(amount, boost)}));
  }
  plan.append(grid);
}

const plannerGoals = {
  Balanced: [45, 25, 30],
  "War Power": [25, 15, 60],
  "Max ASAP": [65, 30, 5]
};
let plannerGoal = "Balanced";

// War relevance is a planning estimate for the next level, independent of cost.
function warRelevance(category, name) {
  if (["Heroes", "Lab", "Pets"].includes(category)) return 1;
  if (["Army Camp", "Clan Castle", "Laboratory", "Hero Hall", "Pet House", "Blacksmith",
       "Barracks", "Dark Barracks", "Spell Factory", "Dark Spell Factory", "Workshop", "Squad Barracks"].includes(name)) return 1;
  if (category === "Walls") return 0.35;
  if (/Storage|Collector|Gold Mine|Elixir Drill/.test(name)) return 0.15;
  return 0.7;
}

function bestMoves(groups, goal, categories) {
  const [impactWeight, speedWeight, warWeight] = plannerGoals[goal];
  const moves = [];
  for (const category of categories) {
    for (const row of groups[category].rows) {
      if (!row.ready) continue;
      const [, duration, amount, resource] = catalog.find(ref => ref.id === row.id).levels[row.level];
      const seconds = discounted(duration || 0, boost);
      const impact = (row.target - row.level) / row.target;
      const speed = 1 / (1 + seconds / (7 * 86400));
      const war = warRelevance(category, row.name);
      const score = impact * impactWeight + speed * speedWeight + war * warWeight;
      const currency = category === "Walls" && row.level + 1 >= 8 ? "Gold or Elixir" : resource;
      moves.push({row, category, score, impact, speed, war, seconds, cost: {[currency]: discounted(amount || 0, boost)}});
    }
  }
  moves.sort((a,b) => b.score - a.score || b.row.seconds - a.row.seconds || a.row.name.localeCompare(b.row.name));
  // Multiple copies of the same building share a recommendation.
  const seen = new Set();
  return moves.filter(({row}) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  }).slice(0, 5);
}

function recommendationItem(move) {
  const {row} = move;
  const item = node("li", "");
  item.append(node("strong", row.name + " · Level " + row.level + " → " + (row.level + 1)),
    node("small", move.category + " · " + (move.seconds ? timeLabel(move.seconds) : "Instant") + " · Score " + Math.round(move.score) + "/100"),
    costLabel(move.cost));
  item.append(node("small", (row.target - row.level) + " of " + row.target + " levels remaining · " +
    (move.war === 1 ? "High" : move.war >= 0.7 ? "Moderate" : "Low") + " war value"));
  return item;
}

function renderBestMoves(plan, groups, expanded) {
  const label = node("label", "Planning goal");
  label.htmlFor = "planner-goal";
  const select = node("select", "");
  select.id = label.htmlFor;
  for (const goal of Object.keys(plannerGoals)) select.append(node("option", goal));
  select.value = plannerGoal;
  select.addEventListener("change", () => {
    plannerGoal = select.value;
    renderPlan();
    byId("planner-goal").focus();
  });
  const [impact, speed, war] = plannerGoals[plannerGoal];
  plan.append(label, select, node("small", "Score weights · Progress gap " + impact + "% · Speed " + speed + "% · War value " + war + "%"));
  plan.append(node("h3", "Recommended upgrades"));
  const queues = [
    ["Builder", [...builderCategories, "Walls"]],
    ["Laboratory", ["Lab"]],
    ["Pet House", ["Pets"]]
  ];
  for (const [title, categories] of queues) {
    plan.append(node("h4", title));
    const [first, ...alternatives] = bestMoves(groups, plannerGoal, categories);
    if (!first) {
      plan.append(node("p", "No eligible upgrades in this queue."));
      continue;
    }
    const list = node("ol", "");
    list.className = "best-moves";
    list.append(recommendationItem(first));
    plan.append(list);
    if (alternatives.length) {
      const details = node("details", "");
      details.dataset.group = "alternatives-" + title;
      details.open = expanded.has(details.dataset.group);
      const remaining = node("ol", "");
      remaining.className = "best-moves";
      remaining.start = 2;
      for (const move of alternatives) remaining.append(recommendationItem(move));
      details.append(node("summary", "Show alternatives (" + alternatives.length + ")"), remaining);
      plan.append(details);
    }
  }
}

function renderPlan() {
  const planner = location.hash === "#planner";
  const rush = location.hash === "#rush-fixer";
  const hall = currentVillage.buildings.find(item => item.data === 1000001)?.lvl;
  const target = rush ? hall - 1 : planner ? hall : 19;
  const plan = byId("plan");
  const expanded = new Set([...plan.querySelectorAll("details[open]")].map(d => d.dataset.group));
  plan.replaceChildren();
  byId("plan-title").textContent = (planner ? "Planner" : rush ? "Rush Fixer" : "Left to Max") + (target > 0 ? " · TH" + target : "");
  for (const link of document.querySelectorAll("nav a")) link.setAttribute("aria-current", link.hash === (planner ? "#planner" : rush ? "#rush-fixer" : "#left-to-max") ? "page" : "false");
  for (const button of document.querySelectorAll("[data-boost]")) button.setAttribute("aria-pressed", String(+button.dataset.boost === boost));
  if (!Number.isInteger(hall) || hall < 1 || hall > 19 || target < 1) {
    plan.append(node("p", hall === 1 && rush ? "No previous Town Hall." : "A supported Town Hall level is needed."));
    return;
  }
  const {groups, issues} = makePlan(currentVillage, target, hall);
  if (planner) {
    renderBestMoves(plan, groups, expanded);
    if (issues.size) plan.append(node("small", [...issues].join(" ")));
    return;
  }
  if (rush) {
    renderNextUpgrades(plan, currentVillage, target);
    plan.append(node("h3", "Rush Fix Summary"));
    const totals = {};
    for (const key of categoryNames.filter(k => k !== "Walls")) addCosts(totals, groups[key].costs);
    const summary = node("div", ""); summary.className = "rush-summary";
    for (const [name, value] of [
      ["Builder time (6 builders)", timeLabel(builderCategories.reduce((total, name) => total + categorySeconds(name, groups[name]), 0))],
      ["Lab time", timeLabel(groups.Lab.seconds)], ["Upgrade resources", costLabel(totals)], ["Wall resources", costLabel(groups.Walls.costs)]
    ]) {
      const tile = node("div",""); tile.append(node("strong",name), value); summary.append(tile);
    }
    plan.append(summary);
  } else {
    plan.append(node("h3", "Time by Category"));
    for (const name of categoryNames.slice(0,5)) {
      const group = groups[name];
      const percent = group.full ? Math.max(0, Math.round(100*(1-group.seconds/group.full))) : 100;
      const bar = node("div", ""); bar.className = "time-bar";
      bar.style.setProperty("--fill", percent + "%");
      bar.append(node("strong",name), node("span", timeLabel(categorySeconds(name, group)) + " left"));
      bar.setAttribute("role","meter"); bar.setAttribute("aria-label",name + " completion");
      bar.setAttribute("aria-valuenow",percent); bar.setAttribute("aria-valuemin",0); bar.setAttribute("aria-valuemax",100);
      plan.append(bar);
    }
  }
  plan.append(node("h3", "Upgrade Breakdown"));
  const head = node("div",""); head.className = "breakdown-row column-head";
  for (const title of ["Category","Time","Cost"]) head.append(node("span",title));
  plan.append(head);
  for (const name of categoryNames) {
    const g = groups[name];
    const detail = node("details",""); detail.dataset.group = name; detail.open = expanded.has(name);
    const summary = node("summary",""); summary.className = "breakdown-row";
    summary.append(node("strong",name), node("span",timeLabel(categorySeconds(name, g))), costLabel(g.costs));
    detail.append(summary);
    const rows = rush ? g.rows : g.rows.filter(row => row.ready).slice(0,6);
    const list = node("ul",""); list.className = "item-list";
    for (const row of rows) {
      const count = rush ? row.count : row.readyCount;
      const item = node("li",row.name + (count > 1 ? " × " + count : "") + " · Level " + row.level + " → " + row.target);
      const meta = node("small",timeLabel(row.seconds) + " each" + (row.active ? " · In progress" : ""));
      meta.append(costLabel(row.costs)); item.append(meta); list.append(item);
    }
    detail.append(rows.length ? list : node("p",g.rows.length ? "No available recommendations." : "No remaining recorded work."));
    plan.append(detail);
  }
  if (issues.size) plan.append(node("small","Partial totals. " + [...issues].join(" ")));
}

window.addEventListener("hashchange", () => { if (currentVillage) renderPlan(); });
for (const button of document.querySelectorAll("[data-boost]")) button.addEventListener("click", () => {
  boost = Number(button.dataset.boost);
  try { localStorage.setItem("clash-tracker-perks",JSON.stringify({all:boost})); }
  catch { byId("message").textContent = "Boost applied for this visit only."; }
  renderPlan();
});
