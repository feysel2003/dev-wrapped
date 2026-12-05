# DevWrapped

Turn a GitHub username into a shareable "year in code" card.
Stack: PostgreSQL, Express, React (Vite), Node. Cards are rendered with Satori.

## Setup
1. `npm install` (root) and `npm install --prefix client`
2. Copy `.env.example` to `.env` and fill in `GITHUB_TOKEN` and `DATABASE_URL`
3. `npm run db:init`
4. Terminal 1: `npm run dev`      (API on :3000)
5. Terminal 2: `npm run client`   (React on :5173)

## Production
`npm run build && npm start`: Express serves the React app and the API on one port.
