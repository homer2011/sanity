# Helping with Sanity

Everybody in the clan is welcome to help. You don't need access to the server or to the real database for any of this.

**This repository is public.** Never commit passwords, tokens, `.env` files, member data or screenshots with private messages. Did it happen anyway? Say so at once: the key has to be replaced, because deleting the commit is not enough.

## Where to start

| Part | How hard to set up | What you need |
|---|---|---|
| Main website, `website-new` | Nothing to set up | A browser |
| Bingo site, `bingo-rebuild/old idk` | Easy | Node.js 18 or newer |
| API, `flaskappfolder` | Medium | Python 3.8 and MySQL |
| Discord bot, `Discord bot` | Hard | The same, your own Discord test server and a Backblaze account |
| RuneLite plugin | See [its own repository](https://github.com/homer2011/sanity-submissions) | Java 11 |

What the live server runs is in the [README](README.md#requirements). Code that goes live has to work there.

## Main website

Open `website-new/index.html` in a browser. It shows the live data and can't change anything.
The browser looks for `archive/event-5.js` and `event-6.js`, which are not in the repository. That is fine: the pages work without, only slower.

## Bingo site

```sh
cd "bingo-rebuild/old idk"
npm install
npm run dev
```

Open the address it shows. It reads the live data too. The Builder needs a login, so it doesn't open there.

## Database and API

1. Install MySQL and load the empty tables and the made-up data, from the main folder:

   ```sh
   mysql -u root -p < docs/schema.sql
   mysql -u root -p < docs/testdata.sql
   ```

   In PowerShell `<` doesn't work. Use `cmd /c "mysql -u root -p < docs\schema.sql"`.
2. Copy `flaskappfolder/flask.env.example` to `flaskappfolder/flask.env` and fill in `flaskuser`, `flaskpassword` and `SECRET_KEY`. The rest can stay empty.
3. Start the API:

   ```sh
   cd flaskappfolder
   python -m pip install -r requirements.txt
   python -m flask --app flaskApp run --port 5000
   ```

4. Check it: http://localhost:5000/api/users shows members called Test Anna, Test Bob and so on.

To let the sites use your own API, change these on your computer and **don't commit it**:

- Main website: `LIVE` at the top of `website-new/data.js` to `http://localhost:5000`. Use a private window, because the browser keeps the live data for a while.
- Bingo site: both `target` lines in `vite.config.js` to `http://localhost:5000`.

Some parts of the main website, such as recent activity, come straight from WiseOldMan and keep showing the real clan.

The login, the Builder and the admin page need your own Discord application and test server, see `flask.env.example`.
How the tables fit together is in [docs/DATABASE.md](docs/DATABASE.md).

## Discord bot

The bot starts as the live bot at the moment. For your own test bot:

1. Copy `Discord bot/botsetup.env.example` to `Discord bot/botsetup.env`. Fill in `test_disc_api`, `db_password` and the two Backblaze keys: the bot doesn't start without them.
2. In `cogs/handlers/DatabaseHandler.py`, change `STARTup(1)` to `STARTup(2)` and put the ID of your own server in the second `testingservers`. **Don't commit this.** It then uses `test_disc_api` and the database user `root`.

Many channel and role IDs are written in the code, so a part of the commands only works in the clan's own server. Say in your pull request what you could not test.

## Sending in a change

1. For something big, ask first in Discord or open an issue. That saves you work that can't be used.
2. Make a fork, and a branch for one change.
3. Try it yourself. Say in the pull request what you changed, why, and how you tested it. Add a picture when it changes how something looks.
4. The owner of the repository, [homer2011](https://github.com/homer2011), looks at it, merges it and puts it live. Merging does not put anything live by itself.

## Rules for the code

- Python code has to run on Python 3.8, and SQL on MySQL 5.7.
- Give values to SQL as parameters (`cursor.execute(sql, (value,))`), never inside the text. The bot has old code that does it differently: don't copy it.
- New columns go last in a table. When a table changes, also change `docs/schema.sql`, `docs/DATABASE.md` and, when it helps, `docs/testdata.sql`.
- Private, so never on a page or in the API: the text of messages, who talks with whom, birthdays and signup answers. Totals per member, such as the number of messages or hours, are fine.
- WiseOldMan and RuneProfile have to work without a key, and they limit requests. Keep answers for a while instead of asking again.
