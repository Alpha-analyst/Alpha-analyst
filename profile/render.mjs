// Draws every profile card as an animated SVG (light + dark) into profile/cards/ and writes README.md.
// No dependencies: run with `node profile/render.mjs`.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const config = JSON.parse(await readFile(join(here, "config.json"), "utf8"));
const avatar = JSON.parse(await readFile(join(here, "avatar-grid.json"), "utf8"));
const dataPath = join(here, "data", "github.json");
const data = existsSync(dataPath) ? JSON.parse(await readFile(dataPath, "utf8")) : sampleData();

// ---------- theme ----------
const THEMES = {
  light: {
    bg: "#FFFFFF", border: "#D0D7DE", text: "#1F2328", muted: "#59636E", tile: "#F6F8FA",
    sq: ["#EBEDF0", "#9BE9A8", "#40C463", "#30A14E", "#216E39"],
    face: ["#E3F7E7", "#BDEFC6", "#8FDD9F", "#5CC775", "#33A253", "#1C7A3A", "#0E4A23"],
    accent: "#1A7F37", head: "#9A6700", hl: "#FFFFFF",
  },
  dark: {
    bg: "#0D1117", border: "#30363D", text: "#E6EDF3", muted: "#8B949E", tile: "#161B22",
    sq: ["#161B22", "#0E4429", "#006D32", "#26A641", "#39D353"],
    face: ["#0F2A19", "#0E4429", "#0B5A2E", "#13803A", "#26A641", "#39D353", "#8CF2A4"],
    accent: "#3FB950", head: "#D29922", hl: "#FFFFFF",
  },
};
const FONT = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`;
const P = 12; // seconds per build-hold-clear loop

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (n) => Math.round(n * 100) / 100;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0").slice(0, 7);
}
function wrap(text, max) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if ((line + " " + word).trim().length > max) { lines.push(line); line = word; }
    else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

// Each animated element gets a class for its delay; the classes are collected per card.
function animator(name) {
  const delays = new Map();
  return {
    cls(delay) {
      const d = r1(delay);
      const key = `${name}${String(d).replace(".", "_")}`;
      delays.set(key, d);
      return `${name} ${key}`;
    },
    css() {
      return [...delays].map(([k, d]) => `.${k}{animation-delay:${d}s}`).join("");
    },
  };
}

const KEYFRAMES = `
@keyframes pop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0;transform:translateY(6px)}5%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}5%{opacity:1;transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}92%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-90px)}5%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(0)}}
@keyframes sweep{0%{opacity:0;transform:translateX(-260px)}3%{opacity:.55}22%{opacity:.55;transform:translateX(860px)}24%,100%{opacity:0;transform:translateX(860px)}}
@keyframes draw{0%{stroke-dashoffset:var(--len)}30%{stroke-dashoffset:0}86%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:var(--len)}}
.pop,.fade,.flip,.drop{transform-box:fill-box;transform-origin:center;animation-duration:${P}s;animation-iteration-count:infinite;animation-fill-mode:backwards;animation-timing-function:cubic-bezier(.2,.8,.2,1)}
.pop{animation-name:pop}.fade{animation-name:fade}.flip{animation-name:flip}.drop{animation-name:drop;transform-origin:bottom}
.sweep{animation:sweep ${P}s infinite backwards}
.draw{animation:draw ${P}s infinite backwards}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
`;

function svg(w, h, t, body, extraCss = "", { sample = false, title = "" } = {}) {
  const label = sample
    ? `<g><rect x="${w - 128}" y="14" width="112" height="22" rx="4" fill="${t.tile}" stroke="${t.border}"/><text x="${w - 72}" y="29" text-anchor="middle" font-size="12" fill="${t.muted}">Sample data</text></g>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${KEYFRAMES}${extraCss}text{font-family:${FONT}}</style>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>
${body}
${label}
</svg>`;
}
const prompt = (t, x, y, cmd, size = 15) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${t.muted}"><tspan fill="${t.accent}">$</tspan> ${esc(cmd)}</text>`;

// ---------- 5x7 pixel font ----------
const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"], B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"], D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"], F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10011", "10001", "10001", "01111"], H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"], J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"], L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"], N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"], P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"], R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"], T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"], V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"], X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"], Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"], " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

// ---------- cards ----------
function header(t, mode) {
  const W = 1280, a = animator("h");
  let body = "";
  // face
  const N = avatar.size, pitch = 9, cell = 7.6, fx = 40, fy = 30;
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const lv = avatar.levels[r][c];
      const x = fx + c * pitch, y = fy + r * pitch;
      if (lv < 0) { body += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.6" fill="${t.sq[0]}"/>`; continue; }
      const shade = mode === "light" ? t.face[lv] : t.face[6 - lv];
      body += `<rect class="${a.cls(0.2 + (r + c) * 0.028)}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.6" fill="${shade}"/>`;
    }
  // name on a contribution grid
  const name = config.headerName.toUpperCase().slice(0, 8);
  const letters = name.length;
  const cols = letters * 6 + 1, rows = 11, gx = 440, gy = 34;
  const np = Math.min(16, Math.floor(800 / cols)), nc = np - 3;
  const lit = new Set();
  [...name].forEach((ch, i) => (GLYPHS[ch] || GLYPHS[" "]).forEach((row, ry) =>
    [...row].forEach((bit, rx) => { if (bit === "1") lit.add(`${2 + ry},${1 + i * 6 + rx}`); })));
  const rand = rng(42);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = gx + c * np, y = gy + r * np;
      const q = rand(), lv = q < 0.72 ? 0 : 1;
      body += `<rect x="${x}" y="${y}" width="${nc}" height="${nc}" rx="2.5" fill="${t.sq[lv]}"/>`;
      if (lit.has(`${r},${c}`))
        body += `<rect class="${a.cls(0.6 + c * 0.055 + r * 0.01)}" x="${x}" y="${y}" width="${nc}" height="${nc}" rx="2.5" fill="${t.sq[4]}"/>`;
    }
  const gw = cols * np, gh = rows * np;
  body += `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${t.hl}" stop-opacity="0"/><stop offset=".5" stop-color="${t.hl}" stop-opacity=".9"/><stop offset="1" stop-color="${t.hl}" stop-opacity="0"/></linearGradient><clipPath id="nameclip"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}"/></clipPath></defs>`;
  body += `<g clip-path="url(#nameclip)" style="mix-blend-mode:${mode === "light" ? "soft-light" : "overlay"}"><rect class="sweep" style="animation-delay:3.6s" x="${gx}" y="${gy}" width="200" height="${gh}" fill="url(#sw)"/></g>`;
  // role + location
  let y = gy + gh + 40;
  (config.intro || [config.role]).forEach((para, pi) => {
    for (const line of wrap(para, pi === 0 ? 56 : 64)) {
      const style = pi === 0 ? `font-size="21" font-weight="700" fill="${t.text}"` : `font-size="18" fill="${t.muted}"`;
      body += `<text class="${a.cls(1.2 + pi * 0.35)}" x="${gx}" y="${y}" ${style}>${esc(line)}</text>`;
      y += pi === 0 ? 29 : 25;
    }
    y += 8;
  });
  y += 6;
  body += `<g class="${a.cls(1.4)}"><rect x="${gx}" y="${y - 3}" width="10" height="10" rx="2" fill="${t.accent}" transform="translate(0,-9)"/><text x="${gx + 18}" y="${y}" font-size="17" fill="${t.muted}">${esc(config.location)}  ·  @${esc(config.username)}</text></g>`;
  const H = Math.max(420, y + 30);
  return svg(W, H, t, body, a.css(), { title: `${config.fullName}: ${(config.intro || [config.role]).join(" ")} ${config.location}` });
}

function about(t) {
  const items = config.about, W = 1280, lh = 46, top = 84, H = top + items.length * lh + 22, a = animator("a");
  let body = prompt(t, 40, 46, "git log --graph --oneline --decorate");
  const gx = 62, y0 = top, y1 = top + (items.length - 1) * lh, len = y1 - y0 + 2;
  body += `<line class="draw" x1="${gx}" y1="${y0}" x2="${gx}" y2="${y1}" stroke="${t.sq[3]}" stroke-width="3" stroke-dasharray="${len}" style="--len:${len};animation-delay:0.3s"/>`;
  items.forEach((it, i) => {
    const y = y0 + i * lh, d = 0.3 + i * 0.42 * (y1 - y0 ? 1 : 0);
    body += `<rect class="${a.cls(d)}" x="${gx - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${i === 0 ? t.sq[4] : t.sq[2]}"/>`;
    const head = i === 0 ? `<tspan fill="${t.head}">(HEAD -&gt; main) </tspan>` : "";
    body += `<g class="${a.cls(d + 0.08)}"><text x="${gx + 30}" y="${y + 6}" font-size="18" fill="${t.text}"><tspan fill="${t.accent}">${hash(it.message)}</tspan>  ${head}${esc(it.message)}</text>`;
    body += `<text x="${W - 40}" y="${y + 6}" font-size="16" text-anchor="end" fill="${t.muted}">${esc(it.when)}</text></g>`;
  });
  return svg(W, H, t, body, a.css(), { title: "About: " + items.map((i) => i.message).join("; ") });
}

function stack(t, mode) {
  const items = config.stack.slice(0, 16), W = 1280, per = 8, a = animator("s");
  const rows = Math.ceil(items.length / per), tw = 136, th = 118, pitchX = 150, pitchY = 134;
  const H = 74 + rows * pitchY + 16;
  let body = prompt(t, 40, 46, "cat stack.txt");
  items.forEach((it, i) => {
    const r = Math.floor(i / per), c = i % per;
    const x = 40 + c * pitchX + (pitchX - tw) / 2 - 7, y = 70 + r * pitchY;
    const color = mode === "dark" && it.darkColor ? it.darkColor : it.color;
    const fg = /F2C811|F7DF1E/i.test(color) ? "#1F2328" : "#FFFFFF";
    const abbr = it.abbr || it.name.slice(0, 2);
    const fs = abbr.length > 2 ? 17 : 22;
    body += `<g class="${a.cls(0.3 + i * 0.13)}"><rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="10" fill="${t.tile}" stroke="${t.border}"/>`;
    body += `<rect x="${x + tw / 2 - 25}" y="${y + 16}" width="50" height="50" rx="11" fill="${color}"/>`;
    body += `<text x="${x + tw / 2}" y="${y + 48}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="${fg}">${esc(abbr)}</text>`;
    body += `<text x="${x + tw / 2}" y="${y + 96}" font-size="15" text-anchor="middle" fill="${t.text}">${esc(it.name)}</text></g>`;
  });
  return svg(W, H, t, body, a.css().replace(/\.(s[\d_]+)\{/g, ".$1{"), { title: "Tech stack: " + items.map((i) => i.name).join(", ") }).replace(/class="s /g, 'class="flip ');
}

function stats(t) {
  const W = 630, H = 340, a = animator("st");
  const s = data.stats;
  const towers = [["commits", s.commits], ["PRs", s.prs], ["issues", s.issues], ["stars", s.stars], ["repos", s.repos]];
  let body = prompt(t, 30, 44, "git stats --year");
  const base = 286, bw = 64, bh = 13, gap = 3, x0 = 46, step = 112;
  towers.forEach(([label, v], i) => {
    const n = Math.max(1, Math.min(13, Math.round(1 + Math.log10(v + 1) * 4.2)));
    const x = x0 + i * step;
    for (let j = 0; j < n; j++) {
      const y = base - (j + 1) * (bh + gap);
      const shade = t.sq[Math.min(4, 1 + Math.floor((j / Math.max(1, n - 1)) * 3.99))];
      body += `<rect class="${a.cls(0.3 + i * 0.3 + j * 0.07)}" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" fill="${shade}"/>`;
    }
    const topY = base - n * (bh + gap) - 12, d = 0.3 + i * 0.3 + n * 0.07;
    body += `<text class="${a.cls(d)}" x="${x + bw / 2}" y="${topY}" font-size="20" font-weight="700" text-anchor="middle" fill="${t.text}">${v.toLocaleString("en-US")}</text>`;
    body += `<text x="${x + bw / 2}" y="${base + 24}" font-size="15" text-anchor="middle" fill="${t.muted}">${label}</text>`;
  });
  const out = svg(W, H, t, body, a.css(), { sample: data.sample, title: towers.map(([l, v]) => `${v} ${l}`).join(", ") });
  return out.replace(/class="st /g, 'class="drop ');
}

function languages(t) {
  const W = 630, H = 340, a = animator("l");
  const langs = data.languages.slice(0, 6);
  const others = data.languages.slice(6).reduce((n, l) => n + l.size, 0);
  if (others) langs.push({ name: "Other", size: others, color: t.muted });
  const total = langs.reduce((n, l) => n + l.size, 0) || 1;
  // largest-remainder: 100 squares in total
  const raw = langs.map((l) => (l.size / total) * 100);
  const cnt = raw.map(Math.floor);
  let left = 100 - cnt.reduce((x, y) => x + y, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((p, q) => q[0] - p[0]).forEach(([, i]) => { if (left-- > 0) cnt[i]++; });
  let body = prompt(t, 30, 44, "linguist --breakdown");
  const cell = 20, pitch = 24, gx = 34, gy = 64;
  let k = 0;
  langs.forEach((l, li) => {
    for (let j = 0; j < cnt[li]; j++, k++) {
      const r = Math.floor(k / 10), c = k % 10;
      body += `<rect class="${a.cls(0.3 + k * 0.03)}" x="${gx + c * pitch}" y="${gy + r * pitch}" width="${cell}" height="${cell}" rx="4" fill="${l.color}"/>`;
    }
  });
  for (; k < 100; k++) {
    const r = Math.floor(k / 10), c = k % 10;
    body += `<rect x="${gx + c * pitch}" y="${gy + r * pitch}" width="${cell}" height="${cell}" rx="4" fill="${t.sq[0]}"/>`;
  }
  langs.forEach((l, i) => {
    const y = gy + 14 + i * 33, x = 316;
    body += `<g class="${a.cls(0.5 + i * 0.25)}"><rect x="${x}" y="${y - 13}" width="16" height="16" rx="4" fill="${l.color}"/>`;
    body += `<text x="${x + 28}" y="${y}" font-size="16" fill="${t.text}">${esc(l.name)}</text>`;
    body += `<text x="${W - 30}" y="${y}" font-size="16" text-anchor="end" fill="${t.muted}">${((l.size / total) * 100).toFixed(1)}%</text></g>`;
  });
  return svg(W, H, t, body, a.css(), { sample: data.sample, title: "Languages: " + langs.map((l) => `${l.name} ${((l.size / total) * 100).toFixed(1)}%`).join(", ") })
    .replace(/class="l /g, 'class="pop ');
}

function streakInfo(days) {
  let longest = { len: 0, start: -1 }, run = 0, start = 0;
  days.forEach((d, i) => {
    if (d.count > 0) { if (run === 0) start = i; run++; if (run > longest.len) longest = { len: run, start }; }
    else run = 0;
  });
  let cur = 0, i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // today may not have activity yet
  while (i >= 0 && days[i].count > 0) { cur++; i--; }
  return { longest, current: cur, curStart: i + 1 };
}
const fmt = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function streak(t) {
  const W = 1280, H = 268, a = animator("k"), b = animator("kk");
  const days = data.calendar;
  const firstDow = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  const max = Math.max(1, ...days.map((d) => d.count));
  const level = (n) => (n === 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3.999)));
  const cell = 12, pitch = 16, gx = 66, gy = 90;
  const info = streakInfo(days);
  let body = prompt(t, 40, 46, "git log --since='1 year ago' | streak");
  const months = new Set();
  days.forEach((d, i) => {
    const idx = i + firstDow, w = Math.floor(idx / 7), dow = idx % 7;
    const x = gx + w * pitch, y = gy + dow * pitch;
    const m = d.date.slice(0, 7);
    if (d.date.endsWith("-01") || i === 0) {
      if (!months.has(m) && w < 51) body += `<text x="${x}" y="${gy - 12}" font-size="13" fill="${t.muted}">${new Date(d.date + "T00:00:00Z").toLocaleString("en-US", { month: "short", timeZone: "UTC" })}</text>`;
      months.add(m);
    }
    body += `<rect class="${a.cls(0.2 + w * 0.025)}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${t.sq[level(d.count)]}"/>`;
    const L = info.longest;
    if (L.len > 0 && i >= L.start && i < L.start + L.len) {
      const k = i - L.start, step = Math.min(0.12, 3.2 / L.len);
      body += `<rect class="${b.cls(2 + k * step)}" x="${x - 1.5}" y="${y - 1.5}" width="${cell + 3}" height="${cell + 3}" rx="3.5" fill="${t.sq[4]}" stroke="${t.hl}" stroke-opacity=".8" stroke-width="1.2"/>`;
    }
  });
  ["Mon", "Wed", "Fri"].forEach((d, i) => (body += `<text x="${gx - 40}" y="${gy + (1 + i * 2) * pitch + 10}" font-size="12" fill="${t.muted}">${d}</text>`));
  const px = 960, L = info.longest;
  const lRange = L.len ? `${fmt(days[L.start].date)} – ${fmt(days[L.start + L.len - 1].date)}` : "no streak yet";
  const cRange = info.current ? `${fmt(days[info.curStart].date)} – ${fmt(days[info.curStart + info.current - 1].date)}` : "start one today";
  const panel = [
    ["contributions", data.totalContributions.toLocaleString("en-US"), "in the last year"],
    ["current streak", `${info.current} day${info.current === 1 ? "" : "s"}`, cRange],
    ["longest streak", `${L.len} day${L.len === 1 ? "" : "s"}`, lRange],
  ];
  panel.forEach(([label, value, sub], i) => {
    const y = 92 + i * 56;
    body += `<g class="${a.cls(0.6 + i * 0.3)}"><text x="${px}" y="${y}" font-size="13" fill="${t.muted}">${label.toUpperCase()}</text>`;
    body += `<text x="${px}" y="${y + 24}" font-size="22" font-weight="700" fill="${i === 2 ? t.accent : t.text}">${esc(value)}</text>`;
    body += `<text x="${px + 150}" y="${y + 24}" font-size="13" fill="${t.muted}">${esc(sub)}</text></g>`;
  });
  body += `<text x="${gx}" y="${H - 30}" font-size="13" fill="${t.muted}">Less</text>`;
  t.sq.forEach((c, i) => (body += `<rect x="${gx + 42 + i * 16}" y="${H - 41}" width="12" height="12" rx="2.5" fill="${c}"/>`));
  body += `<text x="${gx + 128}" y="${H - 30}" font-size="13" fill="${t.muted}">More</text>`;
  return svg(W, H, t, body, a.css() + b.css(), {
    sample: data.sample,
    title: `${data.totalContributions} contributions in the last year; current streak ${info.current} day${info.current === 1 ? "" : "s"}; longest streak ${L.len} day${L.len === 1 ? "" : "s"}`,
  }).replace(/class="k /g, 'class="pop ').replace(/class="kk /g, 'class="pop ');
}

function projectsHeading(t) {
  const W = 1280, H = 96, a = animator("ph");
  let body = prompt(t, 40, 54, "ls ~/projects --featured", 18);
  for (let i = 0; i < 12; i++)
    body += `<rect class="${a.cls(0.2 + i * 0.08)}" x="${W - 40 - (12 - i) * 20}" y="38" width="15" height="15" rx="3" fill="${t.sq[1 + (i % 4)]}"/>`;
  return svg(W, H, t, body, a.css(), { title: "Featured projects" }).replace(/class="ph /g, 'class="pop ');
}

const LANG_COLORS = { Python: "#3572A5", JavaScript: "#F1E05A", TypeScript: "#3178C6", "Jupyter Notebook": "#DA5B0B", HTML: "#E34C26", Rust: "#DEA584", SQL: "#E38C00" };
function project(t, p, idx) {
  const W = 630, H = 210, a = animator("p");
  let body = "";
  body += `<g class="${a.cls(0.2)}"><rect x="30" y="30" width="22" height="22" rx="5" fill="${t.sq[3]}"/><rect x="34" y="34" width="6" height="6" rx="1" fill="${t.bg}"/><rect x="42" y="34" width="6" height="6" rx="1" fill="${t.bg}"/><rect x="34" y="42" width="6" height="6" rx="1" fill="${t.bg}"/></g>`;
  body += `<text class="${a.cls(0.3)}" x="64" y="48" font-size="21" font-weight="700" fill="${t.accent}">${esc(p.name)}</text>`;
  wrap(p.description, 58).slice(0, 3).forEach((line, i) =>
    (body += `<text class="${a.cls(0.45 + i * 0.12)}" x="30" y="${88 + i * 24}" font-size="15.5" fill="${t.text}">${esc(line)}</text>`));
  let x = 30;
  const y = H - 30;
  body += `<g class="${a.cls(0.9)}"><circle cx="${x + 7}" cy="${y - 5}" r="7" fill="${LANG_COLORS[p.language] || t.muted}"/><text x="${x + 22}" y="${y}" font-size="14" fill="${t.muted}">${esc(p.language)}</text></g>`;
  x += 40 + p.language.length * 9;
  p.tags.forEach((tag, i) => {
    const w = tag.length * 8.6 + 20;
    body += `<g class="${a.cls(1 + i * 0.12)}"><rect x="${x}" y="${y - 18}" width="${w}" height="24" rx="12" fill="${t.tile}" stroke="${t.border}"/><text x="${x + w / 2}" y="${y - 1}" font-size="13" text-anchor="middle" fill="${t.accent}">${esc(tag)}</text></g>`;
    x += w + 8;
  });
  for (let i = 0; i < 5; i++)
    body += `<rect class="${a.cls(0.3 + i * 0.1)}" x="${W - 30 - (5 - i) * 14}" y="34" width="10" height="10" rx="2" fill="${t.sq[1 + ((i + idx) % 4)]}"/>`;
  return svg(W, H, t, body, a.css(), { title: `${p.name}: ${p.description}` }).replace(/class="p /g, 'class="fade ');
}

function linkIcon(type, x, y, c, bg) {
  const s = 30;
  switch (type) {
    case "instagram":
      return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="9" fill="none" stroke="${c}" stroke-width="3"/><circle cx="${x + s / 2}" cy="${y + s / 2}" r="7" fill="none" stroke="${c}" stroke-width="3"/><circle cx="${x + s - 7}" cy="${y + 7}" r="2" fill="${c}"/>`;
    case "github":
      return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="15" fill="${c}"/><path d="M${x + 8} ${y + 9} l3 4 h8 l3 -4 v7 a7 7 0 0 1 -14 0 z" fill="${bg}"/><rect x="${x + 12}" y="${y + 21}" width="6" height="7" rx="2" fill="${bg}"/>`;
    case "linkedin":
      return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="5" fill="${c}"/><text x="${x + s / 2}" y="${y + 23}" font-size="19" font-weight="700" text-anchor="middle" fill="${bg}">in</text>`;
    case "story":
      return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="7" fill="${c}"/><text x="${x + s / 2}" y="${y + 23}" font-size="22" font-family="serif" text-anchor="middle" fill="${bg}">α</text>`;
    default:
      return `<rect x="${x}" y="${y + 4}" width="${s}" height="${s - 8}" rx="4" fill="none" stroke="${c}" stroke-width="3"/><path d="M${x + 2} ${y + 7} L${x + s / 2} ${y + 19} L${x + s - 2} ${y + 7}" fill="none" stroke="${c}" stroke-width="3"/>`;
  }
}
function linkButton(t, l, i) {
  const W = 290, H = 84, a = animator("b");
  let body = `<g class="${a.cls(0.2 + i * 0.2)}">${linkIcon(l.type, 30, 27, t.accent, t.bg)}</g>`;
  body += `<text class="${a.cls(0.35 + i * 0.2)}" x="78" y="49" font-size="19" font-weight="700" fill="${t.text}">${esc(l.label)}</text>`;
  body += `<text x="${W - 30}" y="49" font-size="18" text-anchor="end" fill="${t.muted}">↗</text>`;
  return svg(W, H, t, body, a.css(), { title: `${l.label}: ${l.url.replace("mailto:", "")}` }).replace(/class="b /g, 'class="pop ');
}

function footer(t) {
  const W = 1280, H = 170, a = animator("f");
  let body = `<g class="${a.cls(0.2)}">${prompt(t, 40, 50, "git push origin main", 17)}</g>`;
  body += `<text class="${a.cls(0.6)}" x="40" y="82" font-size="15" fill="${t.muted}">Enumerating objects: 100, done. Writing objects:</text>`;
  const n = 50, x0 = 40, pitch = 18;
  for (let i = 0; i < n; i++)
    body += `<rect x="${x0 + i * pitch}" y="98" width="14" height="14" rx="3" fill="${t.sq[0]}"/><rect class="${a.cls(0.9 + i * 0.045)}" x="${x0 + i * pitch}" y="98" width="14" height="14" rx="3" fill="${t.sq[1 + Math.floor((i / n) * 3.99)]}"/>`;
  body += `<text class="${a.cls(0.9 + n * 0.045)}" x="${x0 + n * pitch + 14}" y="111" font-size="15" fill="${t.text}">100%</text>`;
  body += `<text class="${a.cls(1.3 + n * 0.045)}" x="40" y="146" font-size="17" font-weight="700" fill="${t.accent}">Everything up-to-date</text>`;
  return svg(W, H, t, body, a.css(), { title: "git push origin main: Everything up-to-date" }).replace(/class="f /g, 'class="fade ');
}

// header/about use generic classes too
const fix = (s, from, to) => s.replace(new RegExp(`class="${from} `, "g"), `class="${to} `);

// ---------- sample data (only used before the first fetch) ----------
function sampleData() {
  const rand = rng(7);
  const today = new Date();
  const calendar = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    const active = rand() < 0.45 || (i > 40 && i < 58);
    calendar.push({ date: d.toISOString().slice(0, 10), count: active ? 1 + Math.floor(rand() * 9) : 0 });
  }
  return {
    sample: true,
    stats: { commits: 214, prs: 12, issues: 5, stars: 18, repos: 14, followers: 20 },
    totalContributions: calendar.reduce((n, d) => n + d.count, 0),
    calendar,
    languages: [
      { name: "Python", size: 62, color: "#3572A5" }, { name: "Jupyter Notebook", size: 18, color: "#DA5B0B" },
      { name: "JavaScript", size: 11, color: "#F1E05A" }, { name: "HTML", size: 6, color: "#E34C26" }, { name: "CSS", size: 3, color: "#563D7C" },
    ],
  };
}

// ---------- write ----------
const outDir = join(here, "cards");
await mkdir(outDir, { recursive: true });
const files = [];
for (const mode of ["light", "dark"]) {
  const t = THEMES[mode];
  const cards = {
    header: fix(header(t, mode), "h", "pop"),
    about: fix(about(t), "a", "fade"),
    stack: stack(t, mode),
    stats: stats(t),
    languages: languages(t),
    streak: streak(t),
    projects: projectsHeading(t),
    footer: footer(t),
  };
  config.projects.slice(0, 4).forEach((p, i) => (cards[`project-${i + 1}`] = project(t, p, i)));
  config.links.slice(0, 5).forEach((l, i) => (cards[`link-${l.type}`] = linkButton(t, l, i)));
  for (const [name, content] of Object.entries(cards)) {
    await writeFile(join(outDir, `${name}-${mode}.svg`), content);
    files.push(`${name}-${mode}.svg`);
  }
}

// ---------- README ----------
const pic = (name, alt, width, href) => {
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${name}-dark.svg" width="${width}"></picture>`;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
};
const p = config.projects.slice(0, 4);
const readme = `<!-- Generated by profile/render.mjs: edit profile/config.json, not this file. -->
<div align="center">

<a href="https://alpha-analyst.github.io/"><img alt="Alpha Analyst: my portfolio, told as a manga. Read the story." src="assets/alpha-story-banner.svg" width="100%"></a>

${pic("header", `${config.fullName}: ${config.role}, ${config.location}`, "100%")}

${pic("about", "About me, as a git log", "100%")}

${pic("stack", "Tech stack: " + config.stack.map((s) => s.name).join(", "), "100%")}

${pic("stats", "GitHub stats: commits, pull requests, issues, stars and repositories", "49%")} ${pic("languages", "Languages I write, by share of code", "49%")}

${pic("streak", "Contribution calendar for the last year with my longest streak", "100%")}

${pic("projects", "Featured projects", "100%")}

${p.slice(0, 2).map((x, i) => pic(`project-${i + 1}`, `${x.name}: ${x.description}`, "49%", x.url)).join(" ")}
${p.slice(2, 4).map((x, i) => pic(`project-${i + 3}`, `${x.name}: ${x.description}`, "49%", x.url)).join(" ")}

${config.links.slice(0, 5).map((l) => pic(`link-${l.type}`, l.label, "18%", l.url)).join(" ")}

${pic("footer", "git push origin main: Everything up-to-date", "100%")}

</div>
`;
await writeFile(join(root, "README.md"), readme);
console.log(`Rendered ${files.length} cards (${data.sample ? "sample data" : "real data from " + data.fetchedAt}).`);
