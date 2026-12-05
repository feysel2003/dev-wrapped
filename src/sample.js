// Renders a card from fake data, no database or GitHub token needed
import { writeFileSync } from 'node:fs';
import { renderCard } from './card.js';

const sample = {
  login: 'octocat', name: 'Mona Octocat', year: 2026,
  avatarUrl: null, // sandbox has no internet; real data includes the avatar URL
  total: 2847, commits: 2103, pullRequests: 214, issues: 61, reviews: 469, stars: 1280, followers: 342,
  longestStreak: 47, busiestDay: { date: '2026-03-14', count: 38 },
  topLanguages: [
    { name: 'TypeScript', color: '#3178c6' },
    { name: 'JavaScript', color: '#f1e05a' },
    { name: 'Python', color: '#3572A5' }
  ]
};
for (const theme of ['dark', 'neon']) {
  writeFileSync(`sample-${theme}.png`, await renderCard(sample, theme));
}
console.log('Wrote sample-dark.png and sample-neon.png');
