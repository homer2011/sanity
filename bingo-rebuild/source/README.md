# Sanity Bingo — Frontend (rebuilt)

Rebuilt React frontend for the Sanity Bingo OSRS clan bingo tracker.

The original source was lost; this project was reconstructed from:
- the intact Flask backend (`../flaskappfolder/flaskApp.py`) — the API contract
- the deployed build at `sanityosrs.com/bingo` — the UI/behavior reference

See `BLUEPRINT.md` for the full reconstruction spec (API reference, data models, page map).

## Requirements

- Node.js 18+

## Setup

```sh
npm install
```

## Run locally

```sh
npm run dev
```

Then open the address it shows, normally **http://localhost:5173/**.

The dev server sends `/api` and `/auth` to the live site, so you need no backend. To use your own, change both targets in `vite.config.js` to `http://localhost:5000`.

## Build for production

```sh
npm run build
```

Output goes to `dist/` with `base: /bingo/`, matching `sanityosrs.com/bingo/`.
Then copy it to `bingo-rebuild/dist`: that folder is in git, and it is the one that gets uploaded.
