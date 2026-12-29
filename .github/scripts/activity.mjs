// Generates assets/activity-{dark,light}.svg — a minimal 53-week contribution
// sparkline in the profile's palette, built from the public contributions calendar.
// Runs in GitHub Actions with the default GITHUB_TOKEN (public data only).

import { writeFile } from "node:fs/promises";

const USER = "rdhamlnn";
const OUT = "assets";

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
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

const weekly = weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
const maxWeek = Math.max(1, ...weekly);

const W = 1120;
const H = 150;
const BASE = 104;
const MAXH = 70;
const PITCH = 10;
const BARW = 6;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const fmt = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

const PALETTES = {
  dark: {
    text: "#fafafa",
    muted: "#a1a1aa",
    dim: "#71717a",
    hair: "#232329",
    empty: "#27272d",
    accent: "#ff6a3d",
  },
  light: {
    text: "#09090b",
    muted: "#52525b",
    dim: "#a1a1aa",
    hair: "#e4e4e7",
    empty: "#e4e4e7",
    accent: "#e5481f",
  },
};

const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";
const SANS = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function svg(p) {
  const bars = weekly
    .map((c, col) => {
      const h = c === 0 ? 3 : Math.max(6, Math.round((c / maxWeek) * MAXH));
      const x = col * PITCH;
      const y = BASE - h;
      const fill = c === 0 ? p.empty : p.accent;
      const begin = (0.15 + col * 0.012).toFixed(2);
      return `<rect x="${x}" y="${BASE}" width="${BARW}" height="0" rx="2" fill="${fill}"><animate attributeName="height" from="0" to="${h}" dur="0.45s" begin="${begin}s" fill="freeze"/><animate attributeName="y" from="${BASE}" to="${y}" dur="0.45s" begin="${begin}s" fill="freeze"/></rect>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="GitHub contributions: ${cal.totalContributions} in the last 12 months">
  <style>text{font-family:${MONO}}</style>
  <line x1="0" y1="${BASE}" x2="${weeks.length * PITCH - 4}" y2="${BASE}" stroke="${p.hair}" stroke-width="1"/>
  ${bars}
  <text x="0" y="130" font-size="11" fill="${p.dim}">${fmt(days[0].date)}</text>
  <text x="${weeks.length * PITCH - 4}" y="130" text-anchor="end" font-size="11" fill="${p.dim}">${fmt(days[days.length - 1].date)}</text>

  <text x="640" y="40" font-size="12" fill="${p.muted}">contributions</text>
  <text x="640" y="92" font-family="${SANS}" font-size="46" font-weight="700" fill="${p.text}">${cal.totalContributions}</text>

  <text x="820" y="40" font-size="12" fill="${p.muted}">current streak</text>
  <text x="820" y="84" font-family="${SANS}" font-size="24" font-weight="700" fill="${p.text}">${current} ${current === 1 ? "day" : "days"}</text>

  <text x="968" y="40" font-size="12" fill="${p.muted}">longest streak</text>
  <text x="968" y="84" font-family="${SANS}" font-size="24" font-weight="700" fill="${p.text}">${longest} ${longest === 1 ? "day" : "days"}</text>

  <text x="640" y="128" font-size="11" fill="${p.dim}">synced daily via github actions</text>
</svg>
`;
}

for (const [name, pal] of Object.entries(PALETTES)) {
  await writeFile(`${OUT}/activity-${name}.svg`, svg(pal), "utf8");
}
console.log(`activity: ${cal.totalContributions} contributions, current streak ${current}, longest ${longest}`);
