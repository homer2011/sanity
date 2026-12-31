# Sanity Bingo — Frontend Reconstruction Blueprint

> **Old:** this describes the first rebuild. Newer parts, such as the draft, the rules and the code words of a Levels board, are not in it. For those, look in `src` and in [docs/DATABASE.md](../../docs/DATABASE.md).

Reconstruction of the lost React frontend for the **Sanity Bingo** OSRS clan bingo tracker.
Source of truth: the intact Flask backend (`flaskappfolder/flaskApp.py`) + the deployed build at `sanityosrs.com/bingo` + the leftover minified bundle in `../bingo/assets/index-DAU5Ejjs.js`.

---

## 1. Architecture

```
React SPA (Vite + React + Tailwind + react-router)
        │  fetch() to /api (same origin)
        ▼
Flask backend (sanityosrs.com)
   ├─ MySQL `sanitybingo` DB   (bingo events/boards/teams/tiles/items/boss images/EHB/mapping)
   ├─ MySQL `sanity2` DB       (users, submissions/drops, bingodrops, bingobosskc)
   ├─ Discord OAuth            (council gating)
   └─ WiseOldMan API           (boss KC / EHB sync, https://api.wiseoldman.net/v2)
```

- The SPA is served at `/bingo/` (index.html uses absolute paths `/bingo/assets/...`).
- All API calls are relative to `/api/...` on the same origin, via a small `fetch` wrapper that throws on non-2xx.
- The frontend holds a **selected event id** in React context + `localStorage` key `bingo_selected_event`.

---

## 2. Global State

`EventContext` provides:
- `events` — array of events
- `selectedEventId` — number | null
- `setSelectedEventId`
- `selectedEvent` — derived event object
- `loading` — bool
- `refreshEvents` — async

On mount: loads events, picks the most recent by `start_date` as default selection, and persists/restores the selection via `localStorage.setItem("bingo_selected_event", ...)`.

---

## 3. API Reference

Base URL: `/api` (same origin). All `fetch` calls send `credentials` default; helper `ze(path, opts)` does `fetch('/api'+path, opts)` and throws on error.

### 3.1 Auth
| Method | Path | Notes |
|---|---|---|
| GET | `/auth/login` | Redirects to Discord OAuth |
| GET | `/auth/callback` | OAuth callback; council → `/admin.html`, else `/?error=not_council` |
| GET | `/auth/logout` | Clears session |
| GET | `/auth/status` | `{ authenticated, user, is_council }` |

### 3.2 Events
| Method | Path | Body / Params | Returns |
|---|---|---|---|
| GET | `/bingo/events` | `?active_only=1` optional | `[{ id, name, start_date, end_date, is_active, wom_id }]` |
| POST | `/bingo/create_event` | `{ name, start_date, end_date }` | `{ message, id }` |
| POST | `/bingo/update_event` | `{ event_id, name?, start_date?, end_date?, is_active?, wom_id? }` | `{ message }` |
| POST | `/bingo/fetch_kc` | `{ event_id }` | WOM sync result |

### 3.3 Board
| Method | Path | Returns |
|---|---|---|
| GET | `/bingo/board?event_id=` | Tiles: `[{ tile_id, text, sub_text, points, tileType, dropOrPointReq, image_url, completed }]` |
| GET | `/bingo/board_details/<event_id>` | Tiles incl. `items[]` array per tile |
| GET | `/bingo/board_settings/<event_id>` | `{ board_id, bonus_points }` |
| POST | `/bingo/update_board` | Body `{ eventId, tiles[], bonusPoints? }`. Each tile: `{ taskName, bossName, customBossName?, description, tileType, requirement, points, items? }` |
| POST | `/bingo/copy_board` | `{ source_event_id, target_event_id }` |

**Tile object (board)**: `{ tile_id, text, sub_text, points, tileType, dropOrPointReq, image_url, completed }`
- `tileType` ∈ `"Unique"` | `"KC"` | `"Points"`
- `dropOrPointReq` = number required (drops for Unique, kills for KC, points for Points tiles)

### 3.4 Teams
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/bingo/teams?event_id=` | — | `[{ id, name, captain_userid, captain_name, cocaptain_userid, cocaptain_name, event_id, image_url }]` |
| GET | `/bingo/teammembers?event_id=` | — | `[{ team_id, displayName, mainRSN, altRSN, rsn }]` |
| POST | `/bingo/add_team` | `{ event_id, name, captain_userid, cocaptain_userid? }` | `{ message, id }` |
| POST | `/bingo/delete_team` | `{ team_id }` | |
| POST | `/bingo/update_team` | `{ team_id, captain_userid?, cocaptain_userid?, image_url?, name? }` | |
| POST | `/bingo/import_teams` | `{ event_id, lines }` (CSV: `TeamName, DisplayName, RSN, ...`) | `{ message, failed? }` |
| POST | `/bingo/add_team_member` | `{ team_id, user_id, rsn? }` | |
| POST | `/bingo/remove_team_member` | `{ team_id, user_id }` | |
| POST | `/bingo/update_member_rsn` | `{ team_id, user_id, rsn }` | |

### 3.5 Drops
| Method | Path | Returns |
|---|---|---|
| GET | `/bingo/drops?event_id=` | `[{ Id, submitter, member_names, notes, value, status_name, imageUrl, reviewedDate, reviewer }]` (status_name ∈ APPROVED/PENDING/REJECTED etc.) |
| GET | `/bingo/drop_names` | `[{ id, name, value }]` (from `sanity2.bingodrops`) |
| POST | `/bingo/mass_update_drop_names` | Body: `[{ name, value }]` |
| POST | `/bingo/sync_drop_names` | `{ event_id }` — rebuilds bingodrops from tile items |
| POST | `/bingo/remove_bingo_flag` | `{ submission_id }` — sets `bingo=0` on a submission |
| GET | `/bingo/drop_assignments?event_id=` | `[{ id, submission_id, tile_id, position, task_name, tileType }]` |
| POST | `/bingo/assign_drop_to_tile` | `{ submission_id, tile_id }` |
| POST | `/bingo/unassign_drop` | `{ submission_id }` |

### 3.6 Stats / KC
| Method | Path | Returns |
|---|---|---|
| GET | `/getRSNkc` | All rows from `sanity2.bingobosskc` (dynamic boss columns + `RSN`) |
| GET | `/bingo/bossehb?event_id=` | `[{ id, boss, ehb, event_id }]` |
| POST | `/bingo/update_boss_ehb` | `{ boss, ehb, isUpdate? }` |
| POST | `/bingo/delete_boss_ehb` | `{ boss }` |
| POST | `/bingo/mass_update_ehb?event_id=` | Body: `[{ boss, ehb }]` |
| GET | `/bingo/raiditemvalues?event_id=` | `[{ boss, item, points }]` |
| GET | `/bingo/kc_snapshots?event_id=` | `[{ time, kc: { rsn: { boss: kc, ... } } }]` — KC snapshots over time (for the "Team EHB v Points" chart) |

### 3.7 Builder / Config
| Method | Path | Returns / Body |
|---|---|---|
| GET | `/bingo/bossitems` | `[{ id, bossName, item, itemPoints, droprate, hoursToGetDrop }]` |
| POST | `/bingo/update_boss_item` | `{ id?, bossName, item, itemPoints, droprate, hoursToGetDrop }` |
| POST | `/bingo/delete_boss_item` | `{ id }` |
| POST | `/bingo/mass_update_items` | Body: array of boss items |
| GET | `/bingo/tileitems?event_id=` | `[{ id, eventId, dropName, tileId }]` |
| GET | `/bingo/boss_images` | `[{ id, bossName, bossImageUrl }]` |
| POST | `/bingo/update_boss_image` | `{ id?, bossName, bossImageUrl? }` |
| POST | `/bingo/delete_boss_image` | `{ id }` |
| GET | `/bingo/boss_mapping` | `[{ wom_metric, boss_name }]` |
| POST | `/bingo/save_boss_mapping` | Body: `[{ wom_metric, boss_name }]` |
| GET | `/bingo/wom_troubleshoot?event_id=` | WOM sync diagnostics |
| GET | `/users/list` | `[{ userId (string), displayName }]` |

### 3.8 Overview
| Method | Path | Returns |
|---|---|---|
| GET | `/bingo/overview?event_id=` | `{ event_id, board_id, total_tiles, team_leaderboard: [{ team_id, team_name, captain, co_captain, team_points, tiles_done, completion_percentage }] }` |

---

## 4. Data Models (MySQL)

### `sanitybingo` schema
- `bingo_events` — `id, name, start_date, end_date, is_active, wom_id`
- `bingo_boards` — `id, event_id, bonus_points`
- `bingo_tiles` — `id, board_id, position, task_name, description, tileType, dropOrPointReq, points`
- `bingo_tile_items` — `id, eventId, tileId, dropName`
- `bingo_teams` — `id, event_id, name, captain_userid, cocaptain_userid, image_url`
- `bingo_team_members` — `team_id, user_id, bingo_id, rsn`
- `bingo_tile_completion` — `team_id, tile_id` (per-team completion state)
- `bingo_boss_items` — `id, bossName, item, itemPoints, droprate, hoursToGetDrop`
- `bingo_boss_ehb` — `id, event_id, boss, ehb`
- `bingo_bossImages` — `id, bossName, bossImageUrl`
- `bingo_boss_mapping` — `wom_metric, boss_name`
- `bingo_item_values` — `event_id, boss, item, points`
- `bingo_drop_assignments` — `id, submission_id, tile_id`
- `bingo_kc_snapshots` — `id, event_id, snapshot_time, data` (JSON of `{ rsn: { boss: kc } }`, written after each WOM KC sync)

### `sanity2` schema (shared clan DB)
- `users` — `userId, displayName, mainRSN, altRSN`
- `submissions` — `Id, userId, participants, notes, value, status, imageUrl, reviewedDate, reviewedBy, bingo`
- `submissionstatus` — `id, name` (APPROVED/PENDING/REJECTED…)
- `bingodrops` — `id, name, value`
- `bingobosskc` — `RSN` + dynamic boss KC columns

---

## 5. Pages / Routes

`react-router` with a shared `Layout` (header nav + event selector dropdown). Routes:

| Path | Label | Purpose |
|---|---|---|
| `/` | Overview | Leaderboard / completion |
| `/drops` | Drop Log | List of submitted drops |
| `/board` | Board | The bingo board grid (tiles) |
| `/stats` | Stats | KC / EHB stats |
| `/teams` | Teams | Team list & management |
| `/teams/:teamId` | Teams (detail) | Single team view (same component as Teams) |
| `/player/:playerName` | Player | Per-player stats (no header nav link) |
| `/info` | Info | Item point values + boss EHB rates |
| `/builder` | Builder | Board/teams/items/drops/WOM management (Discord login via `/auth/login?next=builder`; council or a role with `bingoAdmin = 1`, checked by the server on every change) |

Router: `<BrowserRouter basename="/bingo">` with `<Routes>` (confirmed from bundle). Only the 7 main pages appear in the header nav; `/teams/:teamId` and `/player/:playerName` are reached via in-page links.

*(Detailed per-page component structure is filled in from the minified-bundle extraction — see §7.)*

---

## 6. Theme

Dark theme (Tailwind arbitrary values, no config needed — inline arbitrary colors):
- Background: `#122a3d`
- Header/nav: `#1a364d`
- Borders: `#224b6d`
- Text: `#e2e8f0` / `text-white`
- Accent: `#00a3d1`
- Hover: `#224b6d`

Font/layout: container `mx-auto`, `px-4`, `py-4`.

---

## 6b. Drop→tile scoring (reproduced from the bundle)

- `normDrop(x)` — lowercase, strip `'’‘´`, collapse spaces (matches drop/item names).
- `normName(x)` — lowercase, `_`→space, collapse spaces (matches RSN/boss names).
- `splitList(x)` — split comma-separated into a unique trimmed array (for `member_names`).
- `computeDropTiles(notes, tileItems, board, itemPointsMap)` → `{ tileIds, tileNames, tilePoints }`:
  - **Unique / KC** tile: each matching drop contributes `(1 / requirement) * points`.
  - **Points** tile: each matching drop contributes `(itemPoints / requirement) * points`.
- `computeDropAllocation(...)` → `{ members, tilePoints, perMember }` (tile points split evenly across credited members).

These are implemented in `src/lib/bingo.js`.

---

## 7. Rebuild Plan

1. ✅ Enumerate backend API (done).
2. ✅ Extract per-page UI structure from minified bundle (done — see §4/§5 in the extraction report).
3. ✅ Scaffold Vite + React + Tailwind + react-router project.
4. ✅ Implement `api.js` (all endpoint wrappers), `EventContext`, `Layout`.
5. ✅ Implement each page: Overview, Drop Log, Board, Stats, Teams (+detail), Player, Info, Builder (Discord login, 5 tabs).
6. ✅ `vite.config.js` with `base: '/bingo/'` and an `/api` dev proxy.
7. ⏳ Verify with `npm run build` (requires Node.js to be installed on this machine).

---

## 8. Prerequisites / Notes

- **Node.js is not currently installed** on this machine. To run `npm install` / `npm run dev` / `npm run build`, install Node.js first.
- The build output must be served under `/bingo/` (Vite `base`), matching `sanityosrs.com/bingo/`.
- The backend is unchanged and already deployed — no backend work is required to rebuild the frontend.
