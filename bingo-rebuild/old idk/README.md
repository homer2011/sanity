# Sanity Bingo — Frontend (rebuilt)

Rebuilt React frontend for the Sanity Bingo OSRS clan bingo tracker.

The original source was lost; this project was reconstructed from:
- the intact Flask backend (`../flaskappfolder/flaskApp.py`) — the API contract
- the deployed build at `sanityosrs.com/bingo` — the UI/behavior reference

See `BLUEPRINT.md` for the full reconstruction spec (API reference, data models, page map).

## Requirements

- Node.js 18+ (not currently installed on this machine — install it first)

## Setup

```sh
npm install
```

## Run locally

```sh
npm run dev
```

Then open **http://localhost:5173/bingo/** (the app uses a `/bingo` basename to match production).

The dev server proxies `/api` and `/auth` to `http://localhost:5000`, so run the Flask backend locally on port 5000 (or edit `vite.config.js`).

## Build for production

```sh
npm run build
```

Output goes to `dist/` with `base: /bingo/`, matching `sanityosrs.com/bingo/`.
