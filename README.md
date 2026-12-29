# Sanity

Code of the Sanity OSRS clan: the Discord bot, the website and API, the bingo site and the RuneLite plugin.

| Folder | What it is |
|---|---|
| `Discord bot` | The Discord bot (Python) |
| `flaskappfolder` | The API (`flaskApp.py`), the admin page and the old main website (`index.html`) |
| `bingo-rebuild/old idk` | Source of the bingo site (React, Vite) |
| `bingo-rebuild/dist` | Built bingo site, ready to upload |
| `website-new` | The main website (HTML, CSS, JavaScript). Its `archive` folder with finished events is not in this repository |
| `sanity-submissions` | RuneLite plugin, linked from [its own repository](https://github.com/homer2011/sanity-submissions) |

To get the plugin as well, clone with `git clone --recurse-submodules`.

## Settings that are not in this repository

Keys and passwords are read from two files that must never be committed.

`Discord bot/botsetup.env`: `live_disc_api`, `test_disc_api`, `db_password`, `mysql_user`, `mysql_pw`, `db_connection_ip`, `backblaze_key_id`, `backblaze_key`, `WOM_API_KEY` (WiseOldMan, optional), `imgur_client_id` (optional)

`flaskappfolder/flask.env`: `flaskuser`, `flaskpassword`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `COUNCIL_ROLE_IDS`, `SECRET_KEY`, `WOM_API_KEY` (optional)

`sheetupdater.py` also needs the Google service account key file next to it.
