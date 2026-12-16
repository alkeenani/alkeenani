// Zero-dependency renderer: profile/config.json -> animated SVG cards (light + dark),
// README.md and preview.html. Run: node profile/render.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'profile/config.json'), 'utf8'));
const cardsDir = join(root, 'profile/cards');
mkdirSync(cardsDir, { recursive: true });

const THEMES = {
  dark:  { bg: '#0B1220', card: '#0F1B2D', border: '#1E3A52', text: '#E6F1FF', muted: '#8BA3BF', accent: '#22D3EE', accent2: '#38BDF8', green: '#22C55E', tile: '#12263D' },
  light: { bg: '#F4F9FF', card: '#FFFFFF', border: '#C7DCEC', text: '#0B2239', muted: '#4B6478', accent: '#0284C7', accent2: '#0891B2', green: '#16A34A', tile: '#EAF3FB' },
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

function svg(w, h, t, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<style>
text{font-family:${FONT}}
.rise{animation:rise .7s ease both}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
.pulse{animation:pulse 3.2s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.35}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.rise,.pulse{animation:none}}
</style>
<rect width="${w}" height="${h}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>
${body}
</svg>
`;
}
const txt = (x, y, s, size, fill, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`;

// Deterministic contribution-style squares
function squares(x0, y0, cols, rows, cell, gap, t, seed = 7) {
  let out = '', n = seed;
  const rnd = () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648;
  const shades = [t.tile, t.border, t.accent2, t.accent, t.green];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v = rnd();
    const fill = shades[Math.min(shades.length - 1, Math.floor(v * v * shades.length + (v > .92 ? 2 : 0)))];
    const delay = ((c + r) * 0.06).toFixed(2);
    out += `<rect class="pulse" style="animation-delay:${delay}s" x="${x0 + c * (cell + gap)}" y="${y0 + r * (cell + gap)}" width="${cell}" height="${cell}" rx="4" fill="${fill}"/>`;
  }
  return out;
}

function header(t) {
  const body = `
${squares(880, 56, 12, 8, 24, 7, t)}
<g class="rise">
${txt(64, 92, '$ whoami', 24, t.green)}
${txt(64, 158, cfg.name, 56, t.text, 'font-weight="bold" letter-spacing="1"')}
${txt(64, 208, cfg.role + '  ·  ' + cfg.location, 30, t.accent, 'font-weight="bold"')}
${txt(64, 256, cfg.tagline, 21, t.muted)}
${txt(64, 308, 'github.com/' + cfg.username, 22, t.accent2)}
</g>`;
  return svg(1280, 360, t, body, cfg.name + ' - ' + cfg.role);
}

function about(t) {
  const rows = cfg.about.map((line, i) => {
    const y = 108 + i * 44;
    const hash = (0x9e3779b9 * (i + 3)).toString(16).slice(0, 7);
    return `<g class="rise" style="animation-delay:${(i * 0.12).toFixed(2)}s">
<circle cx="84" cy="${y - 7}" r="7" fill="${t.accent}"/>
${txt(112, y, hash, 20, t.green)}
${txt(228, y, line, 22, t.text)}
</g>`;
  }).join('\n');
  const body = `
<line x1="84" y1="86" x2="84" y2="${86 + cfg.about.length * 44}" stroke="${t.border}" stroke-width="3"/>
${txt(64, 58, '$ git log --oneline --graph', 24, t.accent, 'font-weight="bold"')}
${rows}`;
  return svg(1280, 120 + cfg.about.length * 44, t, body, 'About ' + cfg.name);
}

function stack(t) {
  const perRow = 8, tileW = 138, tileH = 74, gap = 12, x0 = 64, y0 = 84;
  const rows = Math.ceil(cfg.stack.length / perRow);
  const tiles = cfg.stack.map((name, i) => {
    const x = x0 + (i % perRow) * (tileW + gap), y = y0 + Math.floor(i / perRow) * (tileH + gap);
    return `<g class="rise" style="animation-delay:${(i * 0.05).toFixed(2)}s">
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${t.tile}" stroke="${t.border}"/>
<rect x="${x + 14}" y="${y + 14}" width="14" height="14" rx="4" fill="${i % 3 === 0 ? t.green : t.accent}"/>
${txt(x + tileW / 2, y + 52, name, name.length > 10 ? 17 : 20, t.text, 'text-anchor="middle" font-weight="bold"')}
</g>`;
  }).join('\n');
  const body = `${txt(64, 58, 'Tech Stack', 28, t.accent, 'font-weight="bold"')}\n${tiles}`;
  return svg(1280, y0 + rows * (tileH + gap) + 36, t, body, 'Tech stack');
}

function stats(t) {
  const max = Math.max(...cfg.stats.map(s => s.value));
  const bars = cfg.stats.map((s, i) => {
    const x = 56 + i * 112;
    const h = 36 + Math.round(120 * Math.log10(s.value + 1) / Math.log10(max + 1));
    const y = 250 - h;
    return `<g class="rise" style="animation-delay:${(i * 0.1).toFixed(2)}s">
<rect x="${x}" y="${y}" width="64" height="${h}" rx="8" fill="${i === 0 ? t.accent : t.accent2}"/>
${txt(x + 32, y - 12, s.value, 26, t.text, 'text-anchor="middle" font-weight="bold"')}
${txt(x + 32, 282, s.label, 15, t.muted, 'text-anchor="middle"')}
</g>`;
  }).join('\n');
  const body = `${txt(40, 54, 'GitHub Stats', 27, t.accent, 'font-weight="bold"')}\n${bars}`;
  return svg(630, 320, t, body, 'GitHub stats');
}

function languages(t) {
  // 10x10 grid, 1% per square, filled in rank order
  let idx = 0, cells = '';
  const order = [];
  cfg.languages.forEach(l => { for (let i = 0; i < l.percent; i++) order.push(l.color); });
  while (order.length < 100) order.push(t.tile);
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++, idx++) {
    cells += `<rect class="rise" style="animation-delay:${(idx * 0.012).toFixed(2)}s" x="${40 + c * 27}" y="${84 + r * 21}" width="21" height="15" rx="4" fill="${order[idx]}"/>`;
  }
  const legend = cfg.languages.map((l, i) => {
    const y = 104 + i * 34;
    return `<rect x="340" y="${y - 15}" width="16" height="16" rx="4" fill="${l.color}"/>
${txt(368, y, `${l.name} ${l.percent}%`, 20, t.text)}`;
  }).join('\n');
  const body = `${txt(40, 54, 'Top Languages', 27, t.accent, 'font-weight="bold"')}
${cells}
${legend}
${txt(40, 308, 'share by primary language', 15, t.muted)}`;
  return svg(630, 320, t, body, 'Top languages');
}

function projectsHeading(t) {
  const body = `<g class="rise">
${txt(64, 76, 'Featured Projects', 34, t.accent, 'font-weight="bold"')}
${txt(64, 104, 'Real projects from github.com/' + cfg.username + ' — click a card to open the repository.', 19, t.muted)}
</g>
${squares(1030, 30, 6, 3, 24, 7, t, 21)}`;
  return svg(1280, 130, t, body, 'Featured projects');
}

function wrap(s, max) {
  const words = s.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > max) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 3);
}

function project(p, t, i) {
  const desc = wrap(p.description, 47).map((l, j) =>
    txt(36, 104 + j * 27, l, 19, t.muted)).join('\n');
  const body = `<g class="rise" style="animation-delay:${(i * 0.08).toFixed(2)}s">
<rect x="36" y="34" width="18" height="18" rx="5" fill="${t.green}"/>
${txt(68, 52, p.name, 27, t.text, 'font-weight="bold"')}
${desc}
${txt(36, 196, p.meta, 18, t.accent2)}
</g>`;
  return svg(630, 220, t, body, p.name);
}

function linkCard(l, t, i) {
  const body = `<g class="rise" style="animation-delay:${(i * 0.08).toFixed(2)}s">
<rect x="28" y="28" width="20" height="20" rx="6" fill="${t.accent}"/>
${txt(62, 48, l.label, 26, t.text, 'font-weight="bold"')}
${txt(28, 92, l.sub, 19, t.muted)}
</g>`;
  return svg(300, 120, t, body, l.label);
}


function focus(t) {
  const cols = cfg.focus.map((f, i) => {
    const x = 64 + i * 400;
    const lines = f.lines.map((l, j) => txt(x, 132 + j * 34, '▸ ' + l, 20, t.muted)).join('\n');
    return `<g class="rise" style="animation-delay:${(i * 0.12).toFixed(2)}s">
<rect x="${x}" y="52" width="18" height="18" rx="5" fill="${i === 1 ? t.green : t.accent}"/>
${txt(x + 32, 68, f.title, 25, t.text, 'font-weight="bold"')}
${lines}
</g>`;
  }).join('\n');
  const body = `${cols}
${txt(64, 238, cfg.quote, 20, t.accent2)}`;
  return svg(1280, 270, t, body, 'Current focus');
}

function footer(t) {
  const body = `<g class="rise">
${txt(64, 66, '$ git push origin main', 26, t.green, 'font-weight="bold"')}
${txt(64, 112, 'Everything up-to-date — thanks for visiting. Happy coding!', 21, t.muted)}
</g>
${squares(880, 36, 12, 3, 24, 7, t, 42)}`;
  return svg(1280, 150, t, body, 'Thanks for visiting');
}

const cards = [
  ['header', header], ['about', about], ['focus', focus], ['stack', stack],
  ['stats', stats], ['languages', languages], ['projects', projectsHeading],
  ...cfg.projects.map((p, i) => [`project-${i + 1}`, t => project(p, t, i)]),
  ...cfg.links.map((l, i) => [`link-${l.key}`, t => linkCard(l, t, i)]),
  ['footer', footer],
];

for (const [name, fn] of cards) {
  for (const [theme, t] of Object.entries(THEMES)) {
    writeFileSync(join(cardsDir, `${name}-${theme}.svg`), fn(t));
  }
}

const pic = (name, alt, width = '100%') => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">
  <img alt="${esc(alt)}" src="profile/cards/${name}-dark.svg" width="${width}">
</picture>`;

const projectRows = [];
for (let i = 0; i < cfg.projects.length; i += 2) {
  const pair = cfg.projects.slice(i, i + 2).map((p, j) =>
    `<a href="${p.url}">${pic(`project-${i + j + 1}`, p.name, '49%')}</a>`).join('\n');
  projectRows.push(pair);
}
const linkRow = cfg.links.map(l =>
  `<a href="${l.url}">${pic(`link-${l.key}`, l.label, '24%')}</a>`).join('\n');

const readme = `<div align="center">

${pic('header', cfg.name + ' - ' + cfg.role)}

${pic('about', 'About me')}

${pic('focus', 'Current focus')}

${pic('stack', 'Tech stack')}

${pic('stats', 'GitHub stats', '49%')}
${pic('languages', 'Top languages', '49%')}

${pic('projects', 'Featured projects')}

${projectRows.join('\n\n')}

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/alkeenani/alkeenani/gh-pages/github-contribution-grid-snake-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/alkeenani/alkeenani/gh-pages/github-contribution-grid-snake.svg">
  <img alt="Contribution snake" src="https://raw.githubusercontent.com/alkeenani/alkeenani/gh-pages/github-contribution-grid-snake.svg" width="100%">
</picture>

${linkRow}

${pic('footer', 'Thanks for visiting')}

</div>
`;
writeFileSync(join(root, 'README.md'), readme);

const preview = `<!doctype html><meta charset="utf-8"><title>${esc(cfg.name)} - profile preview</title>
<body style="margin:0;font-family:monospace">
<section style="background:#0B1220;padding:24px"><h2 style="color:#E6F1FF">Dark</h2>
${cards.map(([n]) => `<img src="profile/cards/${n}-dark.svg" style="width:100%;max-width:1000px;display:block;margin:12px auto">`).join('\n')}
</section>
<section style="background:#F4F9FF;padding:24px"><h2 style="color:#0B2239">Light</h2>
${cards.map(([n]) => `<img src="profile/cards/${n}-light.svg" style="width:100%;max-width:1000px;display:block;margin:12px auto">`).join('\n')}
</section></body>
`;
writeFileSync(join(root, 'preview.html'), preview);
console.log(`Rendered ${cards.length} cards x 2 themes = ${cards.length * 2} SVGs, README.md, preview.html`);
