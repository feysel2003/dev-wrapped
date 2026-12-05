const FIELDS = `
  totalCommitContributions
  totalPullRequestContributions
  totalIssueContributions
  totalPullRequestReviewContributions
  contributionCalendar {
    totalContributions
    weeks { contributionDays { date contributionCount } }
  }`;

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'dev-wrapped'
    },
    body: JSON.stringify({ query, variables })
  });
  const json = await res.json();
  if (json.errors?.some((e) => e.type === 'NOT_FOUND')) throw httpError('GitHub user not found', 404);
  if (!res.ok || json.errors) {
    throw httpError(json.message || json.errors?.[0]?.message || 'GitHub API error', 502);
  }
  return json.data;
}


const dow = (date) => new Date(date + 'T00:00:00Z').getUTCDay(); // 0 = Sunday

// Heatmap: last 53 weeks as columns of 7 cells; each cell is a level 0-4 (-1 = outside range)
function buildHeat(days) {
  const nonZero = days.map((d) => d[1]).filter((c) => c > 0).sort((a, b) => a - b);
  const p90 = nonZero.length ? nonZero[Math.floor(nonZero.length * 0.9)] : 1;
  const top = Math.max(p90, 4);
  const level = (c) => (c === 0 ? 0 : Math.min(4, Math.ceil((c / top) * 4)));
  const weeks = [];
  let cur = null;
  for (const [date, c] of days) {
    const d = dow(date);
    if (!cur || d === 0) { cur = Array(7).fill(-1); weeks.push(cur); }
    cur[d] = level(c);
  }
  return weeks.slice(-53);
}

// A fun label based on when and how someone codes
function buildPersona(days, total, longest, busiestCount) {
  if (!total) return { title: 'Mystery Coder', detail: 'No public activity. Suspicious.' };
  let weekend = 0, active = 0;
  for (const [date, c] of days) {
    const d = dow(date);
    if (d === 0 || d === 6) weekend += c;
    if (c > 0) active++;
  }
  const weekendShare = weekend / total;
  const activeRatio = active / days.length;
  if (total >= 20 && busiestCount / total > 0.2)
    return { title: 'The Crammer', detail: `${Math.round((busiestCount / total) * 100)}% of it on a single day` };
  if (total >= 20 && weekendShare >= 0.4)
    return { title: 'Weekend Warrior', detail: `${Math.round(weekendShare * 100)}% of activity on weekends` };
  if (longest >= 30)
    return { title: 'Streak Machine', detail: `${longest} days in a row at best` };
  if (activeRatio >= 0.5)
    return { title: 'The Daily Grinder', detail: `active on ${Math.round(activeRatio * 100)}% of days` };
  if (weekendShare <= 0.1)
    return { title: 'Nine-to-Fiver', detail: 'weekends off. Healthy!' };
  return { title: 'Steady Builder', detail: `active on ${active} different days` };
}

// One request, one aliased contributionsCollection per year (GitHub allows max 1 year each)
function buildQuery(years) {
  const now = new Date();
  const blocks = years.map((y) => {
    const from = new Date(Date.UTC(y, 0, 1));
    const end = new Date(Date.UTC(y, 11, 31, 23, 59, 59));
    const to = end > now ? now : end;
    return `y${y}: contributionsCollection(from: "${from.toISOString()}", to: "${to.toISOString()}") { ${FIELDS} }`;
  });
  return `
  query ($login: String!) {
    user(login: $login) {
      login
      name
      avatarUrl(size: 200)
      followers { totalCount }
      ${blocks.join('\n')}
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false,
                   orderBy: { field: PUSHED_AT, direction: DESC }) {
        nodes { stargazerCount primaryLanguage { name color } }
      }
    }
  }`;
}

// year: a number like 2026, or 'all' for every year since the account was created
export async function fetchGithubStats(username, year) {
  const current = new Date().getUTCFullYear();
  let years = [year];

  if (year === 'all') {
    const d = await gql('query ($login: String!) { user(login: $login) { createdAt } }', { login: username });
    const first = new Date(d.user.createdAt).getUTCFullYear();
    years = Array.from({ length: current - first + 1 }, (_, i) => first + i).slice(-20);
  }

  const { user: u } = await gql(buildQuery(years), { login: username });
  const cols = years.map((y) => ({ year: y, c: u[`y${y}`] }));
  const sum = (key) => cols.reduce((acc, { c }) => acc + c[key], 0);

  // Merge all calendars (dedupe by date, sorted) so streaks can span year boundaries
  const byDate = new Map();
  for (const { c } of cols) {
    for (const w of c.contributionCalendar.weeks) {
      for (const d of w.contributionDays) byDate.set(d.date, d.contributionCount);
    }
  }
  const days = [...byDate].sort((a, b) => (a[0] < b[0] ? -1 : 1));

  let busiest = days[0];
  let longest = 0, run = 0;
  for (const day of days) {
    if (day[1] > busiest[1]) busiest = day;
    run = day[1] > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    const l = r.primaryLanguage;
    if (l) langs[l.name] = { count: (langs[l.name]?.count || 0) + 1, color: l.color };
  }
  const topLanguages = Object.entries(langs)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3)
    .map(([name, v]) => ({ name, color: v.color || '#888' }));

  const total = cols.reduce((a, { c }) => a + c.contributionCalendar.totalContributions, 0);

  return {
    v: 2,
    login: u.login,
    name: u.name || u.login,
    avatarUrl: u.avatarUrl,
    year,
    firstYear: years[0],
    perYear: cols.map(({ year: y, c }) => ({ year: y, total: c.contributionCalendar.totalContributions })),
    total,
    heat: buildHeat(days),
    persona: buildPersona(days, total, longest, busiest[1]),
    commits: sum('totalCommitContributions'),
    pullRequests: sum('totalPullRequestContributions'),
    issues: sum('totalIssueContributions'),
    reviews: sum('totalPullRequestReviewContributions'),
    stars,
    followers: u.followers.totalCount,
    longestStreak: longest,
    busiestDay: { date: busiest[0], count: busiest[1] },
    topLanguages
  };
}
