import { readFileSync } from 'node:fs';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const font = (file) =>
  readFileSync(new URL(`../node_modules/@fontsource/inter/files/${file}`, import.meta.url));
const FONTS = [
  { name: 'Inter', data: font('inter-latin-400-normal.woff'), weight: 400, style: 'normal' },
  { name: 'Inter', data: font('inter-latin-700-normal.woff'), weight: 700, style: 'normal' }
];

export const THEMES = {
  dark:  { bg: '#0d1117', panel: '#161b22', fg: '#e6edf3', muted: '#8b949e', accent: '#39d353' },
  light: { bg: '#ffffff', panel: '#f3f4f6', fg: '#111827', muted: '#6b7280', accent: '#16a34a' },
  neon:  { bg: '#0b0221', panel: '#1a0b3d', fg: '#ffffff', muted: '#b79cff', accent: '#ff2e97' }
};

// Tiny element helper so we don't need a JSX build step
const h = (type, style, ...children) => ({
  type,
  props: { style, children: children.flat().filter((c) => c !== null && c !== false) }
});

const fmt = (n) => new Intl.NumberFormat('en-US').format(n);

function tile(label, value, t, last = false) {
  return h('div',
    { display: 'flex', flexDirection: 'column', background: t.panel, borderRadius: 18,
      padding: '14px 24px', boxSizing: 'border-box', flex: 1, marginRight: last ? 0 : 20 },
    h('div', { fontSize: 40, fontWeight: 700, color: t.fg }, String(value)),
    h('div', { fontSize: 20, color: t.muted, marginTop: 2 }, label));
}

// Mini bar chart of contributions per year (all-time cards)
function bars(s, t) {
  if (!s.perYear || s.perYear.length < 2) return null;
  const items = s.perYear.slice(-8);
  const max = Math.max(...items.map((i) => i.total), 1);
  return h('div', { display: 'flex', alignItems: 'flex-end' },
    ...items.map((i) =>
      h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', marginLeft: 12 },
        h('div', { width: 30, height: Math.max(6, Math.round((i.total / max) * 80)),
          background: t.accent, borderRadius: 6 }),
        h('div', { fontSize: 16, color: t.muted, marginTop: 6 }, `'${String(i.year).slice(2)}`))));
}

// GitHub-style contribution heatmap
const OPACITY = [1, 0.3, 0.5, 0.75, 1];
function heatmap(s, t) {
  if (!s.heat?.length) return null;
  return h('div', { display: 'flex' },
    ...s.heat.map((week) =>
      h('div', { display: 'flex', flexDirection: 'column', marginRight: 3 },
        ...week.map((lvl) =>
          h('div', { width: 11, height: 11, marginBottom: 3, borderRadius: 2,
            background: lvl < 0 ? 'transparent' : lvl === 0 ? t.panel : t.accent,
            opacity: lvl > 0 ? OPACITY[lvl] : 1 })))));
}

function persona(s, t) {
  if (!s.persona) return null;
  return h('div',
    { display: 'flex', flexDirection: 'column', justifyContent: 'center', background: t.panel,
      borderRadius: 18, padding: '12px 24px', boxSizing: 'border-box', width: 330, height: 100 },
    h('div', { fontSize: 15, color: t.muted }, 'YOUR CODING PERSONA'),
    h('div', { fontSize: 30, fontWeight: 700, color: t.accent, marginTop: 2 }, s.persona.title),
    h('div', { fontSize: 18, color: t.muted, marginTop: 2 }, s.persona.detail));
}

const trunc = (x, n) => (x.length > n ? x.slice(0, n - 1) + '…' : x);

export async function renderCompareCard(a, b, themeName = 'dark') {
  const t = THEMES[themeName] || THEMES.dark;
  const metrics = [
    ['contributions', a.total, b.total, ''],
    ['commits', a.commits, b.commits, ''],
    ['pull requests', a.pullRequests, b.pullRequests, ''],
    ['longest streak', a.longestStreak, b.longestStreak, 'd'],
    ['busiest day', a.busiestDay.count, b.busiestDay.count, '']
  ];
  let aWins = 0, bWins = 0;
  for (const [, x, y] of metrics) { if (x > y) aWins++; else if (y > x) bWins++; }
  const winner = aWins > bWins ? a : bWins > aWins ? b : null;
  const ratio = Math.max(a.total, b.total) / Math.max(1, Math.min(a.total, b.total));
  const headline = winner
    ? `@${winner.login} wins ${Math.max(aWins, bWins)}\u2013${Math.min(aWins, bWins)}`
    : 'A perfect tie. Go touch grass together.';
  const tagline = !winner ? '' : ratio >= 2 ? "Wasn't even close." : 'Close one. Rematch?';
  const period = a.year === 'all' ? 'all time' : String(a.year);

  const person = (s, left) =>
    h('div', { display: 'flex', alignItems: 'center', flexDirection: left ? 'row' : 'row-reverse' },
      s.avatarUrl && { type: 'img', props: { src: s.avatarUrl, width: 76, height: 76,
          style: { borderRadius: 38, [left ? 'marginRight' : 'marginLeft']: 18 } } },
      h('div', { display: 'flex', flexDirection: 'column', alignItems: left ? 'flex-start' : 'flex-end' },
        h('div', { fontSize: 30, fontWeight: 700 }, trunc(s.name, 18)),
        h('div', { fontSize: 20, color: t.muted }, `@${s.login}`)));

  const side = (v, win, suffix, justify) =>
    h('div', { display: 'flex', width: 330, justifyContent: justify, fontSize: win ? 42 : 34,
        fontWeight: win ? 700 : 400, color: win ? t.accent : t.muted }, fmt(v) + suffix);

  const rows = metrics.map(([label, x, y, suffix], i) =>
    h('div', { display: 'flex', alignItems: 'center', background: t.panel, borderRadius: 14,
        height: 54, padding: '0 28px', boxSizing: 'border-box', marginBottom: i < metrics.length - 1 ? 8 : 0 },
      side(x, x > y, suffix, 'flex-end'),
      h('div', { display: 'flex', flex: 1, justifyContent: 'center', fontSize: 21, color: t.muted }, label),
      side(y, y > x, suffix, 'flex-start')));

  const tree = h('div',
    { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: t.bg,
      color: t.fg, fontFamily: 'Inter', padding: 48, boxSizing: 'border-box',
      justifyContent: 'space-between' },
    h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
      person(a, true),
      h('div', { fontSize: 46, fontWeight: 700, color: t.accent }, 'VS'),
      person(b, false)),
    h('div', { display: 'flex', flexDirection: 'column' }, ...rows),
    h('div', { display: 'flex', justifyContent: 'center', alignItems: 'baseline' },
      h('div', { fontSize: 36, fontWeight: 700, color: t.accent }, headline),
      tagline && h('div', { fontSize: 24, color: t.muted, marginLeft: 16 }, tagline)),
    h('div', { display: 'flex', justifyContent: 'space-between' },
      h('div', { fontSize: 20, color: t.muted }, `head to head · ${period}`),
      h('div', { fontSize: 20, color: t.muted }, 'devwrapped.app')));

  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

export async function renderRoastCard(s, themeName = 'dark') {
  const t = THEMES[themeName] || THEMES.dark;
  const r = s.insights || {
    n: 0, grade: '?', lazyPct: 0, avgLen: 0, emoji: 0, topWord: 'n/a',
    roast: ['Not enough public commits to roast you.',
            'Either you write flawless code, or it all lives in private repos. Suspicious.',
            'Come back after a few more commits.']
  };
  const sub = s.year === 'all' ? 'latest commits' : `${s.year} commits`;

  const tree = h('div',
    { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: t.bg,
      color: t.fg, fontFamily: 'Inter', padding: 48, boxSizing: 'border-box',
      justifyContent: 'space-between' },

    h('div', { display: 'flex', alignItems: 'center' },
      s.avatarUrl && { type: 'img', props: { src: s.avatarUrl, width: 76, height: 76,
          style: { borderRadius: 38, marginRight: 22 } } },
      h('div', { display: 'flex', flexDirection: 'column' },
        h('div', { fontSize: 32, fontWeight: 700 }, s.name),
        h('div', { fontSize: 21, color: t.muted }, `@${s.login} · commit message roast · ${sub}`))),

    h('div', { display: 'flex' },
      h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          width: 270, height: 270, background: t.panel, borderRadius: 24, marginRight: 24 },
        h('div', { fontSize: 15, color: t.muted }, 'COMMIT MESSAGE GRADE'),
        h('div', { fontSize: 150, fontWeight: 700, color: t.accent, lineHeight: 1.1 }, r.grade),
        h('div', { fontSize: 18, color: t.muted }, `${r.n} commits analyzed`)),
      h('div', { display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' },
        ...r.roast.map((line) =>
          h('div', { display: 'flex', alignItems: 'center', background: t.panel, borderRadius: 18,
              padding: '0 24px', height: 82, fontSize: 23, lineHeight: 1.3 }, line)))),

    h('div', { display: 'flex' },
      tile('favorite word', trunc(r.topWord, 10), t),
      tile('one-word shrugs', `${r.lazyPct}%`, t),
      tile('avg message', `${r.avgLen} chars`, t),
      tile('emojis used', String(r.emoji), t, true)),

    h('div', { display: 'flex', justifyContent: 'flex-end' },
      h('div', { fontSize: 20, color: t.muted }, 'devwrapped.app')));

  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

export async function renderCard(s, themeName = 'dark') {
  const t = THEMES[themeName] || THEMES.dark;
  const busiest = new Date(s.busiestDay.date + 'T00:00:00Z')
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const sub = s.year === 'all' ? `all time since ${s.firstYear}` : `${s.year} in code`;

  const tree = h('div',
    { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: t.bg,
      color: t.fg, fontFamily: 'Inter', padding: 48, boxSizing: 'border-box',
      justifyContent: 'space-between' },

    // Header
    h('div', { display: 'flex', alignItems: 'center' },
      s.avatarUrl && { type: 'img', props: { src: s.avatarUrl, width: 76, height: 76,
          style: { borderRadius: 38, marginRight: 22 } } },
      h('div', { display: 'flex', flexDirection: 'column' },
        h('div', { fontSize: 32, fontWeight: 700 }, s.name),
        h('div', { fontSize: 21, color: t.muted }, `@${s.login} · ${sub}`))),

    // Hero number (+ per-year bars on all-time cards)
    h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' },
      h('div', { display: 'flex', alignItems: 'baseline' },
        h('div', { fontSize: 84, fontWeight: 700, color: t.accent }, fmt(s.total)),
        h('div', { fontSize: 32, color: t.muted, marginLeft: 18 }, 'contributions')),
      bars(s, t)),

    // Heatmap + persona
    h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
      heatmap(s, t),
      persona(s, t)),

    // Stat tiles
    h('div', { display: 'flex' },
      tile('commits', fmt(s.commits), t),
      tile('pull requests', fmt(s.pullRequests), t),
      tile('longest streak', `${s.longestStreak}d`, t),
      tile(`busiest · ${busiest}`, fmt(s.busiestDay.count), t, true)),

    // Footer: languages + watermark
    h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
      h('div', { display: 'flex', alignItems: 'center' },
        ...s.topLanguages.map((l) =>
          h('div', { display: 'flex', alignItems: 'center', marginRight: 28, fontSize: 22 },
            h('div', { width: 14, height: 14, borderRadius: 7, background: l.color, marginRight: 10 }),
            l.name))),
      h('div', { fontSize: 20, color: t.muted }, 'devwrapped.app')));

  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
