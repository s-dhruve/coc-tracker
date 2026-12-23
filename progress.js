// A small, local history of exported levels; no village data is sent anywhere.
const PROGRESS_KEY = "clash-tracker-progress-v1";
const progressKeys = ["buildings", "heroes", "units", "spells", "siege_machines", "pets"];
const progressWeek = 7 * 24 * 60 * 60 * 1000;
let progressHistory = [];
let progressStorageError = false;

function loadProgressHistory() {
  try {
    const stored = localStorage.getItem(PROGRESS_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(parsed)) throw new Error("Invalid history");
    progressHistory = parsed.filter(item => item && typeof item.tag === "string" && Number.isFinite(item.timestamp));
  } catch (error) {
    progressStorageError = true;
  }
}

// Retain only fields needed for the chart, not the full village export.
function recordProgressSnapshot(village) {
  if (progressStorageError || typeof village.tag !== "string" || !village.tag.trim()) return;
  const now = Date.now();
  const exportTime = village.timestamp * 1000;
  // A future export would be plotted at the wrong point on the timeline.
  if (!Number.isFinite(exportTime) || exportTime > now || exportTime < now - 12 * progressWeek) return;
  const snapshot = { tag: village.tag, timestamp: village.timestamp };
  for (const key of progressKeys) {
    if (Array.isArray(village[key])) {
      snapshot[key] = village[key].map(item => ({ data: item.data, lvl: item.lvl, cnt: item.cnt }));
    }
  }
  const retained = progressHistory.filter(item => item.timestamp * 1000 >= now - 12 * progressWeek &&
    !(item.tag === snapshot.tag && item.timestamp === snapshot.timestamp));
  progressHistory = [...retained, snapshot].sort((a, b) => a.timestamp - b.timestamp).slice(-500);
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressHistory));
  } catch (error) {
    progressStorageError = true;
  }
}

// The chart compares owned levels with their known maximum, weighted by quantity.
function progressForSnapshot(snapshot, townHall) {
  function score(entries) {
    let current = 0;
    let maximum = 0;
    for (const { item, target } of entries) {
      const quantity = item.cnt === undefined ? 1 : item.cnt;
      if (!Number.isInteger(item.lvl) || item.lvl < 0 || !Number.isInteger(quantity) || quantity < 1 ||
          !Number.isInteger(target) || target <= 0) continue;
      current += Math.min(item.lvl, target) * quantity;
      maximum += target * quantity;
    }
    return maximum ? current / maximum * 100 : null;
  }
  const hall = Array.isArray(snapshot.buildings) ? currentHeroHall(snapshot) : null;
  let builders = null;
  if (Array.isArray(snapshot.buildings) && Array.isArray(snapshot.heroes) && hall !== null) {
    const structures = snapshot.buildings
      .filter(item => item.data !== 1000001 && item.data !== 1000010)
      .map(item => ({ item, target: targetLevel(buildingName(item, "Home building"), townHall) }));
    const heroes = snapshot.heroes.map(item => ({ item, target: heroTargetLevel(item.data, hall) }));
    builders = score([...structures, ...heroes]);
  }
  function researchScore(keys) {
    if (keys.some(key => !Array.isArray(snapshot[key]))) return null;
    const entries = keys.flatMap(key => snapshot[key].map(item => {
      const levels = researchLevelRequirements[item.data]?.levels || [];
      const allowed = levels.filter(([, requiredHall]) => requiredHall <= townHall);
      return { item, target: allowed.length ? Math.max(...allowed.map(([level]) => level)) : null };
    }));
    return score(entries);
  }
  return {
    builders,
    lab: researchScore(["units", "spells", "siege_machines"]),
    pets: researchScore(["pets"])
  };
}

function renderProgressChart() {
  const svg = document.getElementById("progress-chart");
  const table = document.getElementById("progress-chart-data");
  const message = document.getElementById("progress-chart-message");
  svg.replaceChildren();
  table.replaceChildren();
  const now = Date.now();
  const start = now - 12 * progressWeek;
  const left = 58, right = 936, top = 16, bottom = 294;
  const width = right - left, height = bottom - top;
  const ns = "http://www.w3.org/2000/svg";
  function element(tag, attrs, label) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (label !== undefined) node.textContent = label;
    svg.appendChild(node);
    return node;
  }
  for (let percent = 0; percent <= 100; percent += 25) {
    const y = bottom - height * percent / 100;
    element("line", { x1: left, y1: y, x2: right, y2: y, class: "chart-grid" });
    element("text", { x: left - 10, y: y + 5, "text-anchor": "end", class: "chart-axis" }, percent + "%");
  }
  for (let week = 0; week <= 12; week++) {
    const x = left + width * week / 12;
    const date = new Date(start + week * progressWeek);
    element("line", { x1: x, y1: bottom, x2: x, y2: bottom + 5, class: "chart-grid" });
    element("text", { x, y: bottom + 23, "text-anchor": "middle", class: "chart-axis" },
      date.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  }
  if (!currentVillage || typeof currentVillage.tag !== "string" || !currentVillage.tag.trim()) {
    message.textContent = "A player tag is needed to save progress history.";
    return;
  }
  const townHall = Number(recommendationTownHall.value);
  const rows = progressHistory.filter(item => item.tag === currentVillage.tag && item.timestamp * 1000 >= start && item.timestamp * 1000 <= now)
    .map(snapshot => ({ snapshot, values: progressForSnapshot(snapshot, townHall) }));
  if (progressStorageError) message.textContent = "Progress history could not be saved in this browser.";
  else if (!rows.length) message.textContent = "No exports in the past 12 weeks. Import a current export to begin.";
  else if (rows.length === 1) message.textContent = "One export saved. Import again later to build the chart.";
  else message.textContent = "Based on " + rows.length + " exports · Target: Town Hall " + townHall;

  const series = [
    { key: "builders", name: "Builders", color: "#f6d782" },
    { key: "lab", name: "Laboratory", color: "#90c9ff" },
    { key: "pets", name: "Pet House", color: "#f6a7df" }
  ];
  for (const item of series) {
    let segment = [];
    function drawSegment() {
      if (segment.length > 1) element("polyline", { points: segment.map(point => point.x + "," + point.y).join(" "), class: "chart-line", stroke: item.color });
      for (const point of segment) {
        const circle = element("circle", { cx: point.x, cy: point.y, r: 5, fill: item.color, class: "chart-point" });
        const title = document.createElementNS(ns, "title");
        title.textContent = item.name + ": " + point.value.toFixed(1) + "% · " + new Date(point.timestamp * 1000).toLocaleString();
        circle.appendChild(title);
      }
      segment = [];
    }
    for (const row of rows) {
      const value = row.values[item.key];
      if (value === null) { drawSegment(); continue; }
      segment.push({ x: left + (row.snapshot.timestamp * 1000 - start) / (12 * progressWeek) * width,
        y: bottom - height * value / 100, value, timestamp: row.snapshot.timestamp });
    }
    drawSegment();
  }
  for (const row of rows.slice().reverse()) {
    const tr = document.createElement("tr");
    const values = [new Date(row.snapshot.timestamp * 1000).toLocaleString(), ...series.map(item =>
      row.values[item.key] === null ? "—" : row.values[item.key].toFixed(1) + "%")];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      tr.appendChild(cell);
    }
    table.appendChild(tr);
  }
}
