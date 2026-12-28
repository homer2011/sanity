"""Discord Elo from 2027 on. One season per calendar year.

Every night each active member's Elo moves a little towards the level that matches what they did that day.
On 1 January the final standings are saved in a new column (discordElo2026, discordElo2027, ...) and everyone
goes back to ELO_START.

Activity comes from sanity2.userdaily, which BuddyTracker fills.
"""
import asyncio
import datetime
import math
import traceback
from datetime import time

from discord.ext import commands, tasks
from discord.ext.commands import is_owner

from .BuddyTracker import getLiveVoice, isSetUp, updateBuddyDays
from .DatabaseHandler import mycursor, db

ELO_START = 1200
ELO_LOWEST = 800  # where someone who does nothing ends up
ELO_HIGHEST = 3000  # where someone who does MAX_HOURS every day ends up
MAX_HOURS = 8  # more than this in one day doesn't count
MESSAGES_PER_HOUR = 30  # this many messages count like an hour in vc
SPEED = 0.03  # how far Elo moves each night: 3% of the way

FIRST_SEASON = 2026  # the first season that gets saved automatically
NEW_RULES_START = datetime.date(2027, 1, 1)


# ---------------------------------------------------------------- formula

def calcNewElo(elo: int, socialSeconds: int, messages: int):
    """socialSeconds: time in vc with at least one other person who isn't deafened"""
    hours = min(MAX_HOURS, socialSeconds / 3600 + messages / MESSAGES_PER_HOUR)
    level = ELO_LOWEST + (ELO_HIGHEST - ELO_LOWEST) * math.sqrt(hours / MAX_HOURS)
    return round(elo + SPEED * (level - elo))


# ---------------------------------------------------------------- seasons

def getEloSeasons():
    """Years that have a discordElo20XX column, newest first"""
    mycursor.execute(
        "select column_name from information_schema.columns "
        "where table_schema = 'sanity2' and table_name = 'discordelo' and column_name like 'discordElo20__'"
    )
    return sorted((int(row[0][-4:]) for row in mycursor.fetchall()), reverse=True)


def isSeasonClosed(year: int):
    """True once the final standings of that year are saved"""
    if year not in getEloSeasons():
        return False
    mycursor.execute(f"select count(discordElo{year}) from sanity2.discordelo")
    return mycursor.fetchall()[0][0] > 0


def closeSeason(year: int):
    if year not in getEloSeasons():
        mycursor.execute(f"alter table sanity2.discordelo add column discordElo{year} int null")
    # one statement, so it's never half done. MySQL works left to right: save first, then reset
    mycursor.execute(
        f"update sanity2.discordelo set discordElo{year} = discordElo, discordElo = {ELO_START}, discordEloChange = 0"
    )
    db.commit()
    print(f"Discord elo: saved the {year} season and reset everyone to {ELO_START}")


def closeSeasonsBefore(year: int):
    closed = False
    for season in range(FIRST_SEASON, year):
        if not isSeasonClosed(season):
            closeSeason(season)
            closed = True
    return closed


# ---------------------------------------------------------------- nightly update

def ensureEloTable():
    """Remembers which days are done, so a restart never skips a day or counts one twice"""
    mycursor.execute("CREATE TABLE IF NOT EXISTS sanity2.discordelodays (`day` DATE NOT NULL PRIMARY KEY)")
    db.commit()


def addMissingEloUsers():
    mycursor.execute(
        f"insert into sanity2.discordelo (userId, discordElo) select userId, {ELO_START} from sanity2.users "
        "where isActive = 1 and userId not in (select userId from sanity2.discordelo)"
    )
    db.commit()


def getNextEloDay():
    """The oldest finished day that isn't in the Elo yet, or None"""
    mycursor.execute("select max(`day`) from sanity2.discordelodays")
    last = mycursor.fetchall()[0][0]
    day = NEW_RULES_START
    if last:
        day = max(day, last + datetime.timedelta(days=1))
    while isSeasonClosed(day.year):  # a saved season is final, its days never count towards the next one
        day = datetime.date(day.year + 1, 1, 1)
    return day if day < datetime.date.today() else None


def scoreEloDay(day: datetime.date):
    mycursor.execute(
        "select e.userId, e.discordElo, ifnull(d.socialSeconds, 0), ifnull(d.messages, 0) "
        "from sanity2.discordelo e "
        "join sanity2.users u on u.userId = e.userId and u.isActive = 1 and (u.joinDate is null or u.joinDate <= %s) "
        "left join sanity2.userdaily d on d.userId = e.userId and d.`day` = %s",
        (day, day)
    )
    members = mycursor.fetchall()

    changes = []
    if any(m[2] or m[3] for m in members):  # nobody did anything at all = the bot was offline, so don't punish anyone
        for userId, elo, socialSeconds, messages in members:
            newElo = calcNewElo(elo, socialSeconds, messages)
            changes.append((newElo, newElo - elo, userId))

    try:
        if changes:
            mycursor.executemany(
                "update sanity2.discordelo set discordElo = %s, discordEloChange = %s where userId = %s", changes
            )
        mycursor.execute("insert into sanity2.discordelodays (`day`) values (%s)", (day,))
        db.commit()
    except Exception:
        db.rollback()
        raise


def updateEloTiers():
    """5 Master: top 10, 4 Elite: top 30, 3 Hard: top 90, 2 Medium: top 150, 1 Easy: everyone else"""
    mycursor.execute(
        "select e.discordElo from sanity2.discordelo e join sanity2.users u on u.userId = e.userId "
        "where u.isActive = 1 order by e.discordElo desc"
    )
    elos = [row[0] for row in mycursor.fetchall()]
    if not elos:
        return
    needed = 0
    tiers = [(needed, 1)]
    for tier, place in ((2, 150), (3, 90), (4, 30), (5, 10)):
        # always higher than the tier below, or everyone would be Master when all are on 1200
        needed = max(elos[min(place, len(elos)) - 1], needed + 1)
        tiers.append((needed, tier))
    mycursor.executemany("update sanity2.discordelotiers set tierPointReq = %s where tier = %s", tiers)
    db.commit()


async def updateDiscordElo(bot):
    """Saves finished seasons and adds every finished day that's missing, oldest first"""
    changed = False
    while True:
        day = getNextEloDay() if isSetUp() else None
        # the last day of a year is added before that season is closed
        changed = closeSeasonsBefore(day.year if day else datetime.date.today().year) or changed
        if not day:
            break
        addMissingEloUsers()
        updateBuddyDays(day, day, getLiveVoice(bot))
        scoreEloDay(day)
        changed = True
        await asyncio.sleep(0.01)
    if changed:
        updateEloTiers()


class DiscordElo(commands.Cog):
    def __init__(self, bot):
        self.client = bot
        ensureEloTable()
        self.eloUpdater.start()

    def cog_unload(self):
        self.eloUpdater.cancel()

    # Every hour, but there's only something to do in the first one after midnight (server time)
    @tasks.loop(time=[time(hour=i, minute=2) for i in range(24)])
    async def eloUpdater(self):
        try:
            await updateDiscordElo(self.client)
        except Exception:  # an error would stop the loop for good
            traceback.print_exc()

    @eloUpdater.before_loop
    async def before(self):
        await self.client.wait_until_ready()

    @commands.command(hidden=True)
    @is_owner()
    async def calcdiscordelo(self, ctx):
        """Recalculates this season from 1 January, for when you change the numbers at the top of DiscordElo.py"""
        today = datetime.date.today()
        start = max(NEW_RULES_START, datetime.date(today.year, 1, 1))
        if today <= start or not isSetUp():
            return await ctx.send("Nothing to recalculate yet")
        msg = await ctx.send("Recalculating this season's elo...")
        closeSeasonsBefore(today.year)  # never reset a season that isn't saved
        mycursor.execute(f"update sanity2.discordelo set discordElo = {ELO_START}, discordEloChange = 0")
        mycursor.execute("delete from sanity2.discordelodays where `day` >= %s", (start,))
        db.commit()
        await updateDiscordElo(self.client)
        await msg.edit(content=f"Discord elo recalculated from {start}")


def setup(bot):
    bot.add_cog(DiscordElo(bot))
