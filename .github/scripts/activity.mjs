// Generates assets/activity-{dark,light}.svg — a contribution heatmap in the
// profile's own palette, built from the public contributions calendar.
// Runs in GitHub Actions with the default GITHUB_TOKEN (public data only).

import { writeFile } from "node:fs/promises";

const USER = "rdhamlnn";
const OUT = "assets";

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount weekday } }
      }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ query, variables: { login: USER } }),
});
if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
const json = await res.json();
if (json.errors) throw new Error(JSON.stringify(json.errors));

const cal = json.data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks;
const days = weeks.flatMap((w) => w.contributionDays);

// current streak: today (or yesterday if today has none) backwards
let idx = days.length - 1;
if (days[idx].contributionCount === 0) idx--;
let current = 0;
while (idx >= 0 && days[idx].contributionCount > 0) {
  current++;
  idx--;
}
// longest streak
let longest = 0;
let run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  if (run > longest) longest = run;
}

const CELL = 12, GAP = 3, PITCH = 15;
const GRID_X = 34, GRID_Y = 30;
const W = 1120, H = 196;

const level = (c) => (c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 9 ? 3 : 4);

const PALETTES = {
  dark: {
    style: "github-dark",
    empty: "#161b22",
    levels: ["#0d3319", "#1b6a31", "#2ea043", "#7ee787"],
    text: "#e6edf3",
    muted: "#8b949e",
    accent: "#7ee787",
  },
  light: {
    style: "github-light",
    empty: "#ebedf0",
    levels: ["#9be9a8", "#40c463", "#30a14e", "#216e39"],
    text: "#1f2328",
    muted: "#57606a",
    accent: "#1a7f37",
  },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function svg(pal) {
  let cells = "";
  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((w, col) => {
    const m = Number(w.contributionDays[0].date.slice(5, 7)) - 1;
    if (m !== lastMonth && col > 0) {
      if (col < weeks.length - 1) monthLabels.push([col, MONTHS[m]]);
      lastMonth = m;
    } else if (col === 0) {
      lastMonth = m;
    }
    for (const d of w.contributionDays) {
      const x = GRID_X + col * PITCH;
      const y = GRID_Y + d.weekday * PITCH;
      const lv = level(d.contributionCount);
      const fill = lv === 0 ? pal.empty : pal.levels[lv - 1];
      cells += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="3" fill="${fill}" style="animation:pop .35s ease both;animation-delay:${(col * 0.012).toFixed(2)}s"/>`;
    }
  });
  const months = monthLabels
    .map(([col, name]) => `<text x="${GRID_X + col * PITCH}" y="20" font-size="11" fill="${pal.muted}">${name}</text>`)
    .join("");
  const weekdays = [
    [1, "Mon"],
    [3, "Wed"],
    [5, "Fri"],
  ]
    .map(([row, name]) => `<text x="2" y="${GRID_Y + row * PITCH + 10}" font-size="10.5" fill="${pal.muted}">${name}</text>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="GitHub contributions: ${cal.totalContributions} in the last year">
  <style>
    text{font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace}
    .num{font-family:Helvetica, Arial, sans-serif;font-weight:700}
    @keyframes pop{from{opacity:0}to{opacity:1}}
    .fade{animation:pop .5s ease both;animation-delay:.3s}
  </style>
  <g>
${months}
${weekdays}
${cells}
  </g>
  <g class="fade">
    <text x="872" y="44" font-size="12.5" fill="${pal.muted}">contributions &#183; last 12 months</text>
    <text x="872" y="100" font-size="46" class="num" fill="${pal.text}">${cal.totalContributions}</text>
    <text x="872" y="136" font-size="12" fill="${pal.muted}">current streak</text>
    <text x="872" y="164" font-size="22" class="num" fill="${pal.accent}">${current} ${current === 1 ? "day" : "days"}</text>
    <text x="992" y="136" font-size="12" fill="${pal.muted}">longest streak</text>
    <text x="992" y="164" font-size="22" class="num" fill="${pal.accent}">${longest} ${longest === 1 ? "day" : "days"}</text>
    <text x="872" y="186" font-size="11" fill="${pal.muted}">updated daily by GitHub Actions</text>
  </g>
</svg>
`;
}

for (const [name, pal] of Object.entries(PALETTES)) {
  await writeFile(`${OUT}/activity-${name}.svg`, svg(pal), "utf8");
}
console.log(`activity: ${cal.totalContributions} contributions, current streak ${current}, longest ${longest}`);
