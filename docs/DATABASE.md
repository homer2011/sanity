# Database

One MySQL server with a few databases. The bot and the API read and write the same tables.

| Database | What is in it | Used by |
|---|---|---|
| `sanity2` | Members, drops, personal bests, points, ranks, Discord activity | Bot and API |
| `sanitybingo` | Bingo events, boards, teams, item points, draft | API and bingo site |
| `sanitymoneygrab` | Money grab events. Made in 2026, no page uses it | API |
| `dicerollbingo` | An old dice roll bingo | Bot (`dicerollbino.py`) |

The exact structure, with every table, column and index, is in [schema.sql](schema.sql). This page explains what the tables are for, and shows the columns that matter most.
Load it on your own computer to get empty tables: [Your own copy](#your-own-copy).

## Rules

- **New columns always go last.** The bot often reads rows by position (`select *`, then `row[3]`), so a column in the middle breaks it. That is why `users.alt2RSN` and `roles.bingoAdmin` are last.
- **A member is a Discord ID** (`users.userId`, BIGINT). Names change, so never use them as a key. In JavaScript these IDs are too big for a number: keep them as text.
- **Lists of members are text**: `submissions.participants` and `personalbests.members` hold user IDs with commas between them. Look in them with `FIND_IN_SET(u.userId, p.members)`.
- **A trial has a `*` behind the ID** in `submissions.participants` and `auditlogs.affectedUsers`, so take that out first: `FIND_IN_SET(u.userId, REPLACE(s.participants, '*', ''))`. `submission_participants` has no `*`, but it misses members who were added to a drop with the Edit button in Discord.
- **Writing to a new table in `sanity2` needs a `GRANT`** for the database user of the API. It can read every table, but in `sanity2` it can only write to tables that were granted one by one. In `sanitybingo` it can write and make tables.
- Never put real rows in this repository: IDs, birthdays, messages and signup answers are private.

## Members, drops and personal bests (`sanity2`)

```mermaid
erDiagram
    ranks ||--o{ users : "rankId"
    users ||--o{ submissions : "userId"
    users ||--o{ personalbests : "submitterUserId"
    users ||--o{ pointtracker : "userId"
    users ||--o{ auditlogs : "userId"
    submissiontype ||--o{ submissions : "typeId"
    submissionstatus ||--o{ submissions : "status"
    submissions ||--o{ submission_participants : "dropId"
    submissions |o--o{ pointtracker : "dropId"
    bosses ||--o{ personalbests : "bossId"
    bosses ||--o{ diarytimes : "bossId"
    auditactiontype ||--o{ auditlogs : "actionType"

    users {
        bigint userId PK "Discord ID"
        varchar displayName
        varchar mainRSN
        varchar altRSN
        varchar alt2RSN "last column"
        int rankId FK
        int points
        int diaryPoints
        int masterDiaryPoints
        int diaryTierClaimed
        bit isActive
        date joinDate
        date leaveDate
        varchar referredBy "user IDs"
        varchar nationality "AQ means never set"
        date birthday "private"
    }
    ranks {
        int id PK
        varchar name
        int pointRequirement
        int diaryPointRequirement
        int masterDiaryRequirement
        int maintenancePoints
        bigint discordRoleId
    }
    submissions {
        int Id PK "the drop number"
        bigint userId FK
        int typeId FK
        int status FK
        varchar participants "user IDs with commas, a * behind a trial"
        int value
        varchar imageUrl
        varchar notes "item name"
        int bingo "0 none, 1 bingo, 2 leagues"
        datetime submittedDate
        bigint reviewedBy
        datetime reviewedDate
    }
    submission_participants {
        int dropId FK
        bigint userId FK
    }
    personalbests {
        int submissionId PK
        bigint submitterUserId FK
        varchar members "user IDs with commas"
        int bossId FK
        int scale "team size"
        varchar time
        int status
        varchar imageUrl
        datetime submittedDate
        bigint reviewedBy
    }
    pointtracker {
        int Id PK
        bigint userId FK
        int points
        varchar notes
        int dropId FK
        datetime date
    }
    bosses {
        int id PK
        varchar name
        varchar imageUrl
    }
    diarytimes {
        int diaryId "the admin page picks the number"
        int bossId FK
        int scale
        int maxDifficulty "1 easy to 5 master"
        varchar timeEasy
        varchar timeMedium
        varchar timeHard
        varchar timeElite
        varchar timeMaster
    }
    auditlogs {
        int id PK
        bigint userId FK
        varchar affectedUsers
        int actionType FK
        varchar actionNote
        datetime actionDate
    }
```

`status` numbers:

| Number | `submissions` | `personalbests` |
|---|---|---|
| 1 | Waiting for the player to confirm | Waiting for review |
| 2 | Approved | Approved |
| 3 | Denied | Denied |
| 4 | Waiting for review | Waiting for the player to confirm |
| 5 | | Removed by the player |
| 6 | | Approved, but a member left: counts for the diary, not for the hiscores |

Other tables in `sanity2`:

| Table | What it is | Columns the code uses |
|---|---|---|
| `roles` | Discord roles and what they may do | `name`, `discordRoleId`, `acceptDrops`, `adminCommands`, `hasRoleIcon`, `bingoAdmin` |
| `miscRoles` | Single roles, such as member of the month | `roleName`, `userId` |
| `drops`, `pets` | Standard value of items | `id`, `name`, `value` |
| `bingodrops` | Items that count in the running bingo, for the bot | `id`, `name`, `value` |
| `bingobosskc` | Kill counts per account, one column per boss | `RSN`, and a column per WiseOldMan boss |
| `bingoWinners` | Hall of fame | `bingoId`, `bingoName`, `teamName`, `participants` |
| `diaryrewards` | Points per diary tier | `diaryTier`, `diaryPointsReq`, `points` |
| `diarytypes` | Name of each diary tier, for the member list | `difficulty` |
| `discordProfileImageUrl` | Picture of each member | see `/api/discordProfileUrl` in `flaskApp.py` |
| `setupValues` | Settings of the admin page | `Id`, `Name`, `Value` |
| `miscmodes` | Switches, such as bingo on or off | `modeName`, `modeStatus` |
| `channels` | Discord channels the bot posts in | `id`, `name` |
| `referrals` | Who brought whom | `userId`, `referralIds` |
| `rankupdelay`, `ranksgraceperiod` | Pauses in rank changes | `memberId`, `dateDelayedFrom` / `gracePeriod` |
| `eventWinnerMultiplier` | Extra points for event winners | `winnerUserId`, `mutliplier` (spelled like that), `numberOfDays`, `date`, `isActive` |
| `pointtrackerOverTimeEvents` | Labels for the points graph | `date` |
| `osrsRankMapping` | Clan rank in the game per Discord rank | `discordRankId`, `osrsName` |
| `wiseoldmannamechanges` | The last name change that was handled | `latestnamechangeid` |
| `userStats` | Weekly EHB, one column per boss. The bot looks up which columns exist | `displayName`, and `<boss>WeeklyEHB` |
| `discordelo`, `discordelotiers`, `discordelodays` | Discord Elo, its tiers and the days that are done | `userId`, `discordElo`, `discordEloChange`, `discordElo20XX` / `tier`, `tierName`, `tierEmoji`, `tierPointReq` / `day` |
| `loggedmsgs` | **Private.** Discord messages. Only show counts, never the text | `messageID`, `authorID`, `messageChan`, `guildID`, `messageContent`, `datetimeMSG` (UTC) |
| `msgreplies` | **Private.** Who replied to whom | `messageID`, `authorID`, `repliedToID`, `datetimeMSG` |
| `vctracker` | **Private.** Joining, leaving and muting in voice channels | `userId`, `channelId`, `status`, `datetime` |
| `buddydaily`, `userdaily`, `vcmonthstats` | Daily and monthly totals made from the three above. The API reads `userdaily` for the player of the month and Wrapped (hours in voice, muted and streamed). `buddydaily` is **private**: never show who was in voice with whom | see `BuddyTracker.py` |
| `deathTable` | Deaths in the game | `msgID`, `time`, `rsn` |
| `sanmaschallenges` | December challenges | see `Discord bot/sanmas_setup.sql` |
| `pluginlog` | **Private.** Everything the RuneLite plugin sent, exactly as it came in, also what the bot refused. For drops that includes who else was there and the kill count. The bot makes this table itself | `result` (posted, rejected or error), `reason`, `type` (drop or pb), `submissionId` (the drop or PB number), `userId` (who sent it), `messageId`, `data` (JSON) |
| `runeprofile_copies` | Copies of RuneProfile. Can always be emptied | see `flaskappfolder/runeprofile_schema.sql` |
| `vcTypes` | Name of each `vctracker.status` number, see below | `id`, `action` |
| `bingoboard`, `personalbests_users`, `new_table` | Leftovers, not used by the code | |

`auditlogs` keeps the rank numbers of that day, and the ranks got other numbers in April 2026 (3 was Advanced, now it is Member). `rankLog()` in `website-new/calc.js` knows which number was which rank.

`vctracker.status`: 1 joins, 9 leaves, 2 and 3 mute on and off, 4 and 5 stream on and off, 6 and 7 video on and off, 8 another channel, 10 and 11 deafened on and off.

`runeprofile_copies` also has the characters of the parade on the front page. `flaskApp.py` renews the copy of every member's account at least once a day, one every 4 minutes.

In the code but not in the live database: `dairies` (the diary list addresses in `flaskApp.py`) and `sanitybirthdays`. What uses them gives an error.

## Bingo (`sanitybingo`)

```mermaid
erDiagram
    bingo_events ||--|| bingo_boards : "event_id"
    bingo_events ||--o{ bingo_teams : "event_id"
    bingo_events ||--o{ bingo_event_items : "event_id"
    bingo_events ||--o{ bingo_boss_ehb : "event_id"
    bingo_events ||--o{ bingo_signups : "event_id"
    bingo_events ||--o{ bingo_kc_snapshots : "event_id"
    bingo_events ||--o| bingo_drafts : "event_id"
    bingo_events ||--o{ bingo_rules : "event_id"
    bingo_boards ||--o{ bingo_tiles : "board_id"
    bingo_tiles ||--o{ bingo_tile_items : "tileId"
    bingo_tiles ||--o{ bingo_drop_assignments : "tile_id"
    bingo_teams ||--o{ bingo_team_members : "team_id"
    bingo_teams ||--o| bingo_team_icons : "team_id"

    bingo_events {
        int id PK
        varchar name
        datetime start_date
        datetime end_date
        tinyint is_active
        int wom_id "WiseOldMan competition"
    }
    bingo_boards {
        int id PK
        int event_id FK
        varchar board_type "normal or levels"
        int grid_rows
        int grid_cols
    }
    bingo_tiles {
        int id PK
        int board_id FK
        int position
        varchar task_name "also finds the picture"
        text description
        varchar tileType
        int dropOrPointReq
        int points
    }
    bingo_tile_items {
        int id PK
        int eventId FK
        int tileId FK
        varchar dropName
    }
    bingo_teams {
        int id PK
        int event_id FK
        varchar name
        bigint captain_userid "sanity2.users"
        bigint cocaptain_userid "sanity2.users"
        varchar image_url
    }
    bingo_team_icons {
        int team_id PK
        text icon "PNG of at most 19 by 13 pixels, as base64"
    }
    bingo_team_members {
        int team_id FK
        bigint user_id "sanity2.users"
        int bingo_id "event"
        varchar rsn "account played on"
    }
    bingo_event_items {
        int id PK
        int event_id FK
        varchar bossName
        varchar item
        int itemPoints
        int droprate
        float hoursToGetDrop
    }
    bingo_boss_ehb {
        int id PK
        int event_id FK
        varchar boss
        decimal ehb
    }
    bingo_drop_assignments {
        int id PK
        int submission_id "sanity2.submissions"
        int tile_id FK
    }
    bingo_signups {
        int id PK
        int event_id FK
        bigint user_id "sanity2.users"
        varchar rsn
        text details "private answers"
        int pick_no
    }
    bingo_drafts {
        int event_id PK
        tinyint is_public
    }
    bingo_rules {
        int id PK
        int event_id FK
        mediumtext rules "every save is a new row, the newest counts"
        datetime saved_at "UTC"
    }
    bingo_kc_snapshots {
        int id PK
        int event_id FK
        datetime snapshot_time
        longtext data
    }
```

- Drops are not in this database. A bingo drop is a row in `sanity2.submissions` with `bingo = 1`, reviewed between a week before the start and a week after the end of the event.
- `bingo_boss_items` is the standard list of items and points. Every bingo gets its own copy in `bingo_event_items`, so old results do not change when the standard list does.
- Tables without a link to an event: `bingo_bossImages` (picture per tile name), `bingo_boss_mapping` (WiseOldMan name to our boss name), `bingo_boss_names` (other names of a boss, or with `is_group` = 1 the bosses in a group such as Dagannoth Kings; the API makes and fills it the first time), `clog_item_aliases`, `clog_seeded_items` and `clog_rsn_kc` (collection log), `checklists`, `bingo_wom_sync_log`, `wrapped_copies` (the numbers of Wrapped per `year`: one row per account with its hours and kills from WiseOldMan, `@clan` for the lists of the group, `@chat` for how often members wrote about a subject (only counts, only from channels where 60 or more members wrote; the words are in `CHAT_WORDS` in `flaskApp.py`) and `@answer` for what the website gets. The API makes and fills it itself, and it can always be emptied).
- A team name (`bingo_teams.name`) can be used only once, also between events.
- `bingo_team_icons`: the tiny picture the RuneLite plugin shows next to a player's rank, chosen in the Builder. Teams without a row get a flag. The API makes this table itself. `bingo_teams.image_url` is the big logo on the website.
- `bingo_item_values` and `bingo_tile_completion` are only used by older API addresses.
- `bingo_level_overrides`: drops an admin lets count on a Levels board although the level was still locked.
- `bingo_level_codewords`: the code word of every level. The API only gives a team the one of the level it is on, and leaves out the tiles of levels that nobody has reached.
- `bingo_tiles.tileType`: `Unique` counts drops, `Set` counts different items, `Points` adds up item points, `KC` is only shown.

## Other databases

- `sanitymoneygrab`: `moneygrab_events`, with teams and members (`moneygrab_teams`, `moneygrab_team_members`), bosses and their items (`moneygrab_event_bosses`, `moneygrab_event_drops`, `moneygrab_boss_ehb`, `moneygrab_boss_images`) and the drops that count (`moneygrab_submission_links`).
- `dicerollbingo`: the board (`tiles`, with a copy in `tilesBackup`), the teams and where they stand (`teamTable`, `teamColor`) and every roll (`rolls`).

## Your own copy

```sh
mysql -u root -p < docs/schema.sql
```

This makes the four databases with empty tables. Use it on a server without databases of the same name.
[testdata.sql](testdata.sql) fills them with made-up members, drops and a running bingo: load it the same way, right after.
The live server runs MySQL 5.7, so queries can't use `WITH` or window functions such as `ROW_NUMBER()`, even if they work on your computer.

## Update schema.sql

After a change to a table, whoever has access to the server exports the structure again. **`--no-data` keeps members and messages out: never leave it away.** Never put the server address, the user or the password in this repository.

```sh
mysqldump --host=SERVER --user=USER --password --no-data --no-tablespaces --skip-comments --skip-add-drop-table --skip-lock-tables --result-file=docs/schema.sql --databases sanity2 sanitybingo sanitymoneygrab dicerollbingo
```

Before the commit, check that `INSERT INTO` is not in the file, and take out the `AUTO_INCREMENT=` numbers.
`Discord bot/sqldb create statements.sql` is an old version of a few tables. Use `schema.sql`.
