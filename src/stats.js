import { pool } from './db.js';
import { fetchGithubStats } from './github.js';
import { fetchCommitInsights } from './commits.js';

const TTL_MS = 6 * 60 * 60 * 1000; // refresh at most every 6 hours per user

const yearKey = (year) => (year === 'all' ? 0 : year);

export async function getStats(username, year) {
  const key = username.toLowerCase();
  const yk = yearKey(year);
  const { rows } = await pool.query(
    'SELECT data, updated_at FROM stats_cache WHERE username = $1 AND year = $2',
    [key, yk]
  );
  if (rows[0]?.data?.v === 3 && Date.now() - new Date(rows[0].updated_at).getTime() < TTL_MS) {
    return rows[0].data;
  }

  const [data, insights] = await Promise.all([
    fetchGithubStats(username, year),
    fetchCommitInsights(username, year) // never throws; null if not enough commits
  ]);
  data.insights = insights;
  data.v = 3;
  await pool.query(
    `INSERT INTO stats_cache (username, year, data, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (username, year)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [key, yk, data]
  );
  return data;
}

export function countHit(username, year) {
  return pool
    .query('UPDATE stats_cache SET hits = hits + 1 WHERE username = $1 AND year = $2',
      [username.toLowerCase(), yearKey(year)])
    .catch(() => {});
}
