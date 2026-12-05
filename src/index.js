import { fileURLToPath } from 'node:url';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { getStats, countHit } from './stats.js';
import { renderCard, renderRoastCard, renderCompareCard, THEMES } from './card.js';

const app = express();
app.set('trust proxy', 1);
const PUBLIC_URL = process.env.PUBLIC_URL || 'http://localhost:3000';
const USERNAME_RE = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

app.use(rateLimit({ windowMs: 60_000, limit: 60 }));

// Production: serve the built React app (run `npm run build` first)
app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));

function parse(req) {
  const username = req.params.username.replace(/\.png$/, '');
  if (!USERNAME_RE.test(username)) {
    const err = new Error('Invalid GitHub username');
    err.status = 400;
    throw err;
  }
  const year = req.query.year === 'all' ? 'all' : Number(req.query.year) || new Date().getFullYear();
  const theme = THEMES[req.query.theme] ? req.query.theme : 'dark';
  const vs = req.query.vs ? String(req.query.vs).replace(/^@/, '') : null;
  if (vs && !USERNAME_RE.test(vs)) {
    const err = new Error('Invalid friend username');
    err.status = 400;
    throw err;
  }
  const type = vs ? 'compare' : req.query.type === 'roast' ? 'roast' : 'stats';
  return { username, year, theme, type, vs };
}

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// JSON stats (for the React frontend)
app.get('/api/stats/:username', wrap(async (req, res) => {
  const { username, year } = parse(req);
  res.json(await getStats(username, year));
}));

// PNG card: /card/octocat.png?theme=neon&year=2026
app.get('/card/:username', wrap(async (req, res) => {
  const { username, year, theme, type, vs } = parse(req);
  let png;
  if (type === 'compare') {
    const [a, b] = await Promise.all([getStats(username, year), getStats(vs, year)]);
    png = await renderCompareCard(a, b, theme);
  } else {
    const stats = await getStats(username, year);
    png = await (type === 'roast' ? renderRoastCard : renderCard)(stats, theme);
  }
  countHit(username, year);
  res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }).send(png);
}));

// Shareable page with Open Graph tags so the link itself previews as the card.
// Needs a PUBLIC https PUBLIC_URL: LinkedIn/X crawlers cannot reach localhost.
app.get('/u/:username', (req, res) => {
  const { username, year, theme, type, vs } = parse(req);
  const q = `year=${year}&theme=${theme}&type=${type}${vs ? `&vs=${vs}` : ''}`;
  const img = `${PUBLIC_URL}/card/${username}.png?${q}`;
  const page = `${PUBLIC_URL}/u/${username}?${q}`;
  const label = type === 'compare' ? `showdown vs @${vs}` : type === 'roast' ? 'commit message roast' : year === 'all' ? 'all-time GitHub stats' : `${year} in code`;
  const title = `${username}'s ${label} | DevWrapped`;
  const desc = 'See your GitHub year as a shareable card. Free, no login.';
  const esc = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DevWrapped">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(page)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<style>body{margin:0;background:#0d1117;color:#e6edf3;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;gap:20px;padding:24px;text-align:center}
img{max-width:min(960px,100%);border-radius:14px}a{background:#39d353;color:#04200c;padding:12px 20px;border-radius:10px;font-weight:600;text-decoration:none}</style>
</head><body><img src="${esc(img)}" alt="${esc(title)}"><a href="/">Make your own DevWrapped</a></body></html>`);
});

app.use((err, _req, res, _next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

app.listen(process.env.PORT || 3000, () => console.log('Listening on', PUBLIC_URL));
