// Refresh stats + languages in profile/config.json from the GitHub REST API.
// Uses the workflow's built-in GITHUB_TOKEN when present; no personal token needed.
// Run: node profile/fetch.mjs   (then: node profile/render.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = join(root, 'profile/config.json');
const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
const user = cfg.username;

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': `${user}-profile-refresh` };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${path} -> ${res.status} ${res.statusText}`);
  return res.json();
}

const profile = await get(`/users/${user}`);

const repos = [];
for (let page = 1; ; page++) {
  const batch = await get(`/users/${user}/repos?per_page=100&type=owner&page=${page}`);
  repos.push(...batch);
  if (batch.length < 100) break;
}

const stars = repos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
cfg.stats = [
  { label: 'Repos', value: profile.public_repos },
  { label: 'Followers', value: profile.followers },
  { label: 'Following', value: profile.following },
  { label: 'Stars', value: stars },
  { label: 'Joined', value: new Date(profile.created_at).getUTCFullYear() },
];

// Language share by primary language across repos with a detected language.
const counts = new Map();
for (const r of repos) if (r.language) counts.set(r.language, (counts.get(r.language) || 0) + 1);
const total = [...counts.values()].reduce((a, b) => a + b, 0);
const COLORS = { JavaScript: '#F1E05A', CSS: '#A074C4', HTML: '#E34C26', TypeScript: '#3178C6', PHP: '#4F5D95', 'C++': '#F34B7D', Python: '#3572A5', Java: '#B07219', 'C#': '#178600', Shell: '#89E051' };
const previous = new Map((cfg.languages || []).map(l => [l.name, l.color]));
let languages = [...counts.entries()]
  .sort((a, b) => b[1] - a[1])
  .map(([name, n]) => ({ name, percent: Math.round((n / total) * 100), color: previous.get(name) || COLORS[name] || '#8BA3BF' }))
  .filter(l => l.percent > 0);
const drift = 100 - languages.reduce((a, l) => a + l.percent, 0);
if (languages.length) languages[0].percent += drift;
cfg.languages = languages;

cfg.dataNote = `Stats and languages auto-refreshed from the GitHub API; last fetch ${new Date().toISOString().slice(0, 10)}. Language share is by primary language across public repositories with a detected language.`;
writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n');
console.log(`Refreshed: ${profile.public_repos} repos, ${profile.followers} followers, ${stars} stars, languages: ${languages.map(l => `${l.name} ${l.percent}%`).join(', ')}`);
