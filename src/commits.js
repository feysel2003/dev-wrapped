// Reads recent public commit messages (GitHub commit search) and builds a "roast"
const STOP = new Set(['the','a','an','and','to','of','in','for','on','with','is','it','this','that',
  'from','at','by','as','be','or','are','was','my','i','we','you','so','if','not','no']);
const LAZY = /^(fix(es|ed)?|update[ds]?|wip|tests?|changes?|commit|asdf+|stuff|misc|final|done|ok|minor|\.+|\w{1,3})$/i;

const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export async function fetchCommitInsights(username, year) {
  const range = year === 'all' ? '' : ` author-date:${year}-01-01..${year}-12-31`;
  const q = encodeURIComponent(`author:${username}${range}`);
  const headlines = [];
  try {
    for (let page = 1; page <= 3; page++) {
      const res = await fetch(
        `https://api.github.com/search/commits?q=${q}&sort=author-date&order=desc&per_page=100&page=${page}`,
        { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            Accept: 'application/vnd.github+json', 'User-Agent': 'dev-wrapped' } });
      if (!res.ok) break;
      const json = await res.json();
      for (const it of json.items || []) headlines.push((it.commit?.message || '').split('\n')[0].trim());
      if ((json.items?.length || 0) < 100) break;
    }
  } catch {
    return null;
  }
  return analyze(headlines);
}

export function analyze(all) {
  const msgs = all.filter((m) => m && !/^merge /i.test(m));
  const n = msgs.length;
  if (n < 10) return null; // not enough to roast

  const wordCount = {};
  const dupes = {};
  let lazy = 0, finals = 0, caps = 0, emoji = 0, totalLen = 0;
  for (const m of msgs) {
    totalLen += m.length;
    if (LAZY.test(m)) lazy++;
    if (/final/i.test(m)) finals++;
    const letters = m.replace(/[^a-z]/gi, '');
    if (letters.length >= 6 && letters === letters.toUpperCase()) caps++;
    emoji += (m.match(/\p{Extended_Pictographic}/gu) || []).length;
    dupes[m.toLowerCase()] = (dupes[m.toLowerCase()] || 0) + 1;
    for (const w of m.toLowerCase().match(/[a-z']{2,}/g) || []) {
      if (!STOP.has(w)) wordCount[w] = (wordCount[w] || 0) + 1;
    }
  }
  const [topWord, topCount] = Object.entries(wordCount).sort((a, b) => b[1] - a[1])[0] || ['commit', 0];
  const [dupMsg, dupCount] = Object.entries(dupes).sort((a, b) => b[1] - a[1])[0];
  const lazyPct = Math.round((lazy / n) * 100);
  const avgLen = Math.round(totalLen / n);

  // Letter grade
  let score = 100 - lazyPct * 1.2;
  score -= avgLen < 20 ? 20 : avgLen < 30 ? 10 : 0;
  score -= Math.min(15, Math.max(0, dupCount - 2) * 3);
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F';

  // Roast lines, most savage first
  const lines = [];
  if (dupCount >= 3) lines.push(`You wrote "${short(dupMsg, 28)}" ${dupCount} times. Creativity called; it wants its commits back.`);
  const wordAlreadyRoasted = dupCount >= 3 && dupMsg === topWord;
  if (wordAlreadyRoasted) { /* same word already roasted above */ }
  else if (/^fix/.test(topWord)) lines.push(`"${topWord}" shows up in ${topCount} of your commits. Bold of you to keep breaking things.`);
  else if (topCount >= 3) lines.push(`Your favorite word is "${topWord}" (${topCount}×). Shakespeare would be proud. Probably.`);
  if (lazyPct >= 25) lines.push(`${lazyPct}% of your messages are one-word shrugs. Future you is filing a complaint.`);
  if (avgLen < 20) lines.push(`Your average commit message is ${avgLen} characters. A tweet allows 280. Just saying.`);
  if (finals >= 1) lines.push(`You wrote "final" in ${finals} commit${finals > 1 ? 's' : ''}. Then kept committing. Optimistic.`);
  if (caps >= 2) lines.push(`${caps} commits were SHOUTING. Who hurt you?`);
  if (emoji >= 5) lines.push(`${emoji} emojis in commit messages. Your git log is basically a group chat.`);
  if (avgLen > 70) lines.push(`Average message: ${avgLen} characters. These are commit messages, not novels. (We respect it.)`);
  const fallbacks = [
    'Clear, descriptive messages? Suspicious. Did you write these yourself?',
    'Honestly hard to roast. Your teammates probably love you.',
    'Your git log reads like documentation. Please teach a class.'
  ];
  for (const f of fallbacks) if (lines.length < 3) lines.push(f);

  return { n, grade, lazyPct, avgLen, emoji, topWord, topCount, roast: lines.slice(0, 3) };
}
