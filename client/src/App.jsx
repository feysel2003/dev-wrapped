import { useState } from 'react';

const CURRENT = new Date().getFullYear();
const YEARS = [CURRENT, CURRENT - 1, CURRENT - 2, CURRENT - 3, 'all'];
const THEMES = ['dark', 'light', 'neon'];
const TYPES = [
  ['stats', 'Stats card'],
  ['roast', 'Roast my commits'],
  ['compare', 'Versus a friend']
];

const LOADING = [
  'Counting your commits…',
  'Judging your commit messages (fix fix final FINAL)…',
  'Asking GitHub nicely…',
  'Politely ignoring the 3 a.m. pushes…',
  'Removing "console.log(here)" from the evidence…'
];

function caption(total, all) {
  if (all) {
    if (total < 500) return 'Just getting warmed up.';
    if (total < 3000) return 'A solid body of work. Your keyboard has stories.';
    if (total < 10000) return 'Veteran status unlocked.';
    return 'GitHub should name a feature after you.';
  }
  if (total < 100) return 'Quality over quantity. We hope.';
  if (total < 1000) return 'Respectable. Your keyboard is warm.';
  if (total < 2500) return 'Touch grass? Optional. Commits? Clearly not.';
  return 'Do you sleep, or just git push?';
}

const clean = (v) => v.trim().replace(/^@/, '');

async function loadStats(user, year) {
  const res = await fetch(`/api/stats/${encodeURIComponent(user)}?year=${year}`);
  const data = await res.json();
  if (!res.ok) throw new Error(`${user}: ${data.error || 'Something broke'}`);
  return data;
}

export default function App() {
  const [username, setUsername] = useState('');
  const [friend, setFriend] = useState('');
  const [theme, setTheme] = useState('dark');
  const [year, setYear] = useState(CURRENT);
  const [cardType, setCardType] = useState('stats');
  const [state, setState] = useState({ status: 'idle' });
  const [copied, setCopied] = useState(false);

  const comparing = cardType === 'compare';

  function generate(e) {
    e.preventDefault();
    run(clean(username), year);
  }

  async function run(user, y) {
    if (!user) return;
    const vs = comparing ? clean(friend) : '';
    if (comparing && !vs) {
      setState({ status: 'error', message: "Type your friend's GitHub username too." });
      return;
    }
    setState({ status: 'loading', msg: LOADING[Math.floor(Math.random() * LOADING.length)] });
    try {
      const [mine] = await Promise.all([loadStats(user, y), vs ? loadStats(vs, y) : null]);
      setState({ status: 'ready', user: mine.login, friend: vs || null, total: mine.total });
    } catch (err) {
      const msg = err.message.endsWith('GitHub user not found')
        ? "GitHub says that user doesn't exist. Did you commit in a parallel universe?"
        : err.message;
      setState({ status: 'error', message: msg });
    }
  }

  const { user } = state;
  const showCard = state.status === 'ready' && (!comparing || state.friend);
  const vsParam = comparing && state.friend ? `&vs=${state.friend}` : '';
  const q = `theme=${theme}&year=${year}&type=${cardType}${vsParam}`;
  const cardUrl = user ? `/card/${user}.png?${q}` : '';
  const shareUrl = user ? `${window.location.origin}/u/${user}?${q}` : '';

  const shareText = encodeURIComponent(
    comparing ? `Me vs @${state.friend} on DevWrapped. Settle it.`
      : cardType === 'roast' ? 'DevWrapped roasted my commit messages. I have no defense.'
      : year === 'all' ? 'My all-time GitHub stats, per DevWrapped. Brace yourselves.'
      : `My ${year} in code, per DevWrapped. Brace yourselves.`
  );

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link:', shareUrl);
    }
  }

  return (
    <main className="wrap">
      <header>
        <h1>Dev<span>Wrapped</span></h1>
        <p>Your GitHub year, as a card you can brag (or cry) about.</p>
      </header>

      <form onSubmit={generate}>
        <div className="form">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your GitHub username, e.g. octocat"
            autoFocus
            spellCheck="false"
          />
          <button disabled={state.status === 'loading' || !username.trim()}>
            {state.status === 'loading' ? 'Working…' : comparing ? 'Compare' : 'Wrap it'}
          </button>
        </div>
        {comparing && (
          <div className="form" style={{ marginTop: 10 }}>
            <input
              value={friend}
              onChange={(e) => setFriend(e.target.value)}
              placeholder="Your friend's GitHub username"
              spellCheck="false"
            />
          </div>
        )}
      </form>

      <div className="themes" role="group" aria-label="Year">
        {YEARS.map((y) => (
          <button key={y} type="button" className={y === year ? 'chip on' : 'chip'}
            onClick={() => { setYear(y); if (state.user) run(state.user, y); }}>
            {y === 'all' ? 'All time' : y}
          </button>
        ))}
      </div>

      <div className="themes" role="group" aria-label="Card type">
        {TYPES.map(([k, label]) => (
          <button key={k} type="button" className={k === cardType ? 'chip on' : 'chip'}
            onClick={() => setCardType(k)}>{label}</button>
        ))}
      </div>

      <div className="themes" role="group" aria-label="Theme">
        {THEMES.map((t) => (
          <button key={t} type="button" className={t === theme ? 'chip on' : 'chip'} onClick={() => setTheme(t)}>
            {t}
          </button>
        ))}
      </div>

      {state.status === 'loading' && <p className="note">{state.msg}</p>}
      {state.status === 'error' && <p className="note error">{state.message}</p>}
      {state.status === 'ready' && comparing && !state.friend && (
        <p className="note">Type your friend's username above and click Compare.</p>
      )}

      {showCard && (
        <section className="result">
          <img key={cardUrl} src={cardUrl}
            alt={comparing ? `${user} versus ${state.friend}` : `${user}'s ${year === 'all' ? 'all-time' : year} card`} />
          <p className="caption">
            {comparing ? 'Send this to your friend and demand a rematch.' : caption(state.total, year === 'all')}
          </p>
          <div className="actions">
            <a className="btn" href={cardUrl} download={`devwrapped-${user}.png`}>Download PNG</a>
            <button className="btn" onClick={copyLink}>{copied ? 'Copied!' : 'Copy link'}</button>
            <a className="btn" target="_blank" rel="noreferrer"
               href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}>
              Share on LinkedIn
            </a>
            <a className="btn" target="_blank" rel="noreferrer"
               href={`https://twitter.com/intent/tweet?text=${shareText}&url=${encodeURIComponent(shareUrl)}`}>
              Share on X
            </a>
          </div>
        </section>
      )}

      <footer>No login needed. Public GitHub data only. Built with the PERN stack.</footer>
    </main>
  );
}
