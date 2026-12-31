# Sanity

Code of the Sanity OSRS clan: the Discord bot, the website and API, the bingo site and the RuneLite plugin.

| Folder | What it is |
|---|---|
| `Discord bot` | The Discord bot (Python) |
| `flaskappfolder` | The API (`flaskApp.py`), the admin page and the old main website (`index.html`) |
| `bingo-rebuild/source` | Source of the bingo site (React, Vite) |
| `bingo-rebuild/dist` | Built bingo site, ready to upload |
| `website-new` | The main website (HTML, CSS, JavaScript). Its folders `archive` (finished events) and `wrapped-pics` (photos for Wrapped) are not in this repository |
| `cloudflare` | The Worker that shows the PB pictures from Cloudflare R2, and the SQL that changed the old links |
| `docs` | How the [database](docs/DATABASE.md) is put together |
| `sanity-submissions` | RuneLite plugin, linked from [its own repository](https://github.com/homer2011/sanity-submissions) |

**Want to help?** Start with [CONTRIBUTING.md](CONTRIBUTING.md).

To get the plugin as well, clone with `git clone --recurse-submodules`.

## Requirements

The live server is old: an older Ubuntu with Python 3.8 and MySQL 5.7. It gets one big upgrade later. Until then, code that goes live has to work there, whatever you have on your own computer.

| Part | Needs | Packages |
|---|---|---|
| API | Python 3.8 (no `match`, no `X \| None`, no `list[int]`) | `flaskappfolder/requirements.txt` |
| Discord bot | Python 3.8, and pandas below 3 | `Discord bot/requirements.txt` |
| Database | MySQL 5.7 (no `WITH`, no window functions). [docs/schema.sql](docs/schema.sql) makes empty tables | [docs/DATABASE.md](docs/DATABASE.md) |
| Main website | A browser. No build step | None |
| Bingo site | Node.js 18 or newer. Only to build it, not on the server | `npm install` |
| Plugin | Java 11 | Comes with `gradlew` |

The website and the bingo site can be worked on without a database: they read the public API of sanityosrs.com.

## Settings that are not in this repository

Keys and passwords are read from two files that must never be committed. Next to each is an example without values: `botsetup.env.example` and `flask.env.example`.

`Discord bot/botsetup.env`: `TEST_MODE` and `TEST_SERVER_ID` (only for a test bot), `live_disc_api`, `test_disc_api`, `db_password`, `mysql_user`, `mysql_pw`, `db_connection_ip`, `r2_endpoint`, `r2_key_id`, `r2_secret_key` (Cloudflare R2, pictures of personal bests), `WOM_API_KEY` (WiseOldMan, optional), `imgur_client_id` (optional)

`flaskappfolder/flask.env`: `flaskuser`, `flaskpassword`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `COUNCIL_ROLE_IDS`, `SECRET_KEY`, `WOM_API_KEY` (optional), `RUNEPROFILE_API_KEY` (optional), `WOM_GROUP_CODE` (only to make the WiseOldMan competition of a bingo in the Builder)

`sheetupdater.py` also needs the Google service account key file next to it.
