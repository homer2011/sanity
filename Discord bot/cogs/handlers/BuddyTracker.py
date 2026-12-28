"""Daily totals of who spends time with whom, in voice and chat.

vctracker, loggedmsgs and msgreplies hold the raw events. This file adds them up into two small tables:
    buddydaily - one row per day per pair of people
    userdaily  - one row per day per person
Commands only read those tables, so a year is as quick as a week.

First time: run !buddysetup once (bot owner only). It can be run again at any time without double counting.
"""
import asyncio
import datetime
import time
import traceback

import discord
from discord.ext import commands, tasks, bridge
from discord.ext.commands import has_any_role, is_owner

from .DatabaseHandler import mycursor, db, testingservers, get_all_ranks, get_adminCommands_roles
from .EmbedHandler import descriptionOnlyEmbed
from ..util.BuddyCalc import rollup, CHAT_GAP

AFK_CHANNEL = 608741991794081802
MAX_DAYS = 3650

# Buddy score. 1 point = 1 minute of voice with only the two of you.
CHAT_TURN_POINTS = 2  # one of you posted right after the other
REPLY_POINTS = 4  # used Discord's reply on the other
MENTION_POINTS = 4  # @mentioned the other

# A stay counts from its join, so look this far back for joins that happened before the first day
LOOKBACK = datetime.timedelta(days=3)

lastRefresh = 0


# ---------------------------------------------------------------- tables

def ensureBuddyTables():
    mycursor.execute(
        "CREATE TABLE IF NOT EXISTS sanity2.buddydaily ("
        " `day` DATE NOT NULL,"
        " userA BIGINT NOT NULL,"
        " userB BIGINT NOT NULL,"
        " vcSeconds INT NOT NULL DEFAULT 0,"
        " vcWeighted INT NOT NULL DEFAULT 0,"
        " chatTurns INT NOT NULL DEFAULT 0,"
        " replies INT NOT NULL DEFAULT 0,"
        " mentions INT NOT NULL DEFAULT 0,"
        " PRIMARY KEY (`day`, userA, userB),"
        " KEY buddydaily_a (userA, `day`),"
        " KEY buddydaily_b (userB, `day`))"
    )
    mycursor.execute(
        "CREATE TABLE IF NOT EXISTS sanity2.userdaily ("
        " `day` DATE NOT NULL,"
        " userId BIGINT NOT NULL,"
        " vcSeconds INT NOT NULL DEFAULT 0,"
        " socialSeconds INT NOT NULL DEFAULT 0,"
        " mutedSeconds INT NOT NULL DEFAULT 0,"
        " streamSeconds INT NOT NULL DEFAULT 0,"
        " videoSeconds INT NOT NULL DEFAULT 0,"
        " messages INT NOT NULL DEFAULT 0,"
        " PRIMARY KEY (`day`, userId),"
        " KEY userdaily_user (userId, `day`))"
    )
    mycursor.execute(
        "CREATE TABLE IF NOT EXISTS sanity2.msgreplies ("
        " messageID BIGINT NOT NULL PRIMARY KEY,"
        " authorID BIGINT NOT NULL,"
        " repliedToID BIGINT NOT NULL,"
        " datetimeMSG DATETIME NOT NULL,"
        " KEY msgreplies_date (datetimeMSG))"
    )
    db.commit()


def hasDateIndex(table: str, column: str):
    mycursor.execute(
        "select count(*) from information_schema.statistics "
        "where table_schema = 'sanity2' and table_name = %s and column_name = %s and seq_in_index = 1",
        (table, column)
    )
    return mycursor.fetchall()[0][0] > 0


def ensureDateIndexes():
    """Without these, every lookup by date reads the whole table"""
    for table, column in (("vctracker", "datetime"), ("loggedmsgs", "datetimeMSG")):
        if not hasDateIndex(table, column):
            mycursor.execute(f"create index {table}_date on sanity2.{table} (`{column}`)")
    db.commit()


def isSetUp():
    """True once !buddysetup has filled the tables"""
    mycursor.execute("select 1 from sanity2.userdaily limit 1")
    return len(mycursor.fetchall()) > 0


def getFirstDay():
    first = []
    for table, column in (("vctracker", "datetime"), ("loggedmsgs", "datetimeMSG")):
        mycursor.execute(f"select min(`{column}`) from sanity2.{table}")
        first.append(mycursor.fetchall()[0][0])
    first = [f.date() for f in first if f]
    return min(first) if first else None


# ---------------------------------------------------------------- raw events -> daily totals

def toUtc(when):
    """vctracker is in server time, but Discord's message times are UTC"""
    return when.astimezone(datetime.timezone.utc).replace(tzinfo=None)


def toServerTime(when):
    return when.replace(tzinfo=datetime.timezone.utc).astimezone().replace(tzinfo=None)


def getEventOrder():
    """Events in the same second have to stay in the order they were logged"""
    mycursor.execute(
        "select column_name from information_schema.columns "
        "where table_schema = 'sanity2' and table_name = 'vctracker' and extra like '%auto_increment%'"
    )
    data = mycursor.fetchall()
    if data:
        return f"`datetime`, `{data[0][0]}`"
    return "`datetime`, field(status, 9, 3, 5, 7, 11, 1, 2, 4, 6, 10)"


def updateBuddyDays(first_day, last_day, live: dict):
    """Recalculates the daily totals for these days and replaces what was there"""
    now = datetime.datetime.now()
    start = datetime.datetime.combine(first_day, datetime.time())
    end = datetime.datetime.combine(last_day, datetime.time()) + datetime.timedelta(days=1)

    # leaves can come after the last day too
    mycursor.execute(
        "select `datetime`, userId, channelId, status from sanity2.vctracker "
        f"where `datetime` >= %s and `datetime` < %s order by {getEventOrder()}",
        (start - LOOKBACK, end + LOOKBACK)
    )
    events = mycursor.fetchall()

    mycursor.execute(
        "select datetimeMSG, authorID, messageChan, if(messageContent like '%<@%', messageContent, '') "
        "from sanity2.loggedmsgs where datetimeMSG >= %s and datetimeMSG < %s order by datetimeMSG, messageID",
        (toUtc(start - datetime.timedelta(seconds=CHAT_GAP)), toUtc(end))
    )
    messages = [(toServerTime(m[0]), m[1], m[2], m[3]) for m in mycursor.fetchall()]

    mycursor.execute(
        "select datetimeMSG, authorID, repliedToID from sanity2.msgreplies "
        "where datetimeMSG >= %s and datetimeMSG < %s",
        (toUtc(start), toUtc(end))
    )
    replies = [(toServerTime(r[0]), r[1], r[2]) for r in mycursor.fetchall()]

    pairs, users = rollup(events, messages, replies, first_day, last_day, now, live, {AFK_CHANNEL})

    # replace the days in one go, so running this twice never counts anything double
    try:
        for table in ("buddydaily", "userdaily"):
            mycursor.execute(f"delete from sanity2.{table} where `day` >= %s and `day` <= %s", (first_day, last_day))
        insertRows("buddydaily (`day`, userA, userB, vcSeconds, vcWeighted, chatTurns, replies, mentions)", pairs)
        insertRows("userdaily (`day`, userId, vcSeconds, socialSeconds, mutedSeconds, streamSeconds, videoSeconds, messages)", users)
        db.commit()
    except Exception:
        db.rollback()
        raise


def insertRows(target: str, totals: dict):
    rows = [key + tuple(int(round(v)) for v in values) for key, values in totals.items() if any(values)]
    if not rows:
        return
    marks = ",".join(["%s"] * len(rows[0]))
    for i in range(0, len(rows), 1000):
        mycursor.executemany(f"insert into sanity2.{target} values ({marks})", rows[i:i + 1000])


def getLiveVoice(bot):
    """{userId: channelId} for everyone in voice right now"""
    live = {}
    for guild in bot.guilds:
        for channel in list(guild.voice_channels) + list(guild.stage_channels):
            for userId in channel.voice_states:
                live[userId] = channel.id
    return live


def refreshBuddies(bot, days: int = 2):
    """Brings the totals up to date before showing them. At most once a minute."""
    global lastRefresh
    if time.time() - lastRefresh < 60:
        return
    today = datetime.date.today()
    updateBuddyDays(today - datetime.timedelta(days=days - 1), today, getLiveVoice(bot))
    lastRefresh = time.time()


def logReply(message: discord.Message):
    """Remembers who a message replied to. loggedmsgs has no column for it."""
    repliedTo = getattr(message.reference, "resolved", None)
    author = getattr(repliedTo, "author", None)  # missing if the original message was deleted
    if author is None or author.bot or author.id == message.author.id:
        return
    mycursor.execute(
        "insert ignore into sanity2.msgreplies (messageID, authorID, repliedToID, datetimeMSG) values (%s, %s, %s, %s)",
        (message.id, message.author.id, author.id, message.created_at)
    )
    db.commit()


# ---------------------------------------------------------------- reading the totals

def getBuddies(userId: int, days: int):
    """[(userId, name, vcSeconds, vcWeighted, chatTurns, replies, mentions)] for everyone this person was with"""
    since = datetime.date.today() - datetime.timedelta(days=days)
    columns = "vcSeconds, vcWeighted, chatTurns, replies, mentions"
    mycursor.execute(
        "select b.buddy, u.displayName, sum(b.vcSeconds), sum(b.vcWeighted), sum(b.chatTurns), sum(b.replies), sum(b.mentions) from ("
        f" select userB as buddy, {columns} from sanity2.buddydaily where userA = %s and `day` >= %s"
        " union all"
        f" select userA as buddy, {columns} from sanity2.buddydaily where userB = %s and `day` >= %s"
        ") b join sanity2.users u on u.userId = b.buddy group by b.buddy, u.displayName",
        (userId, since, userId, since)
    )
    return [(row[0], row[1]) + tuple(int(v) for v in row[2:]) for row in mycursor.fetchall()]


def getUserTotals(userId: int, days: int):
    """vcSeconds, socialSeconds, mutedSeconds, streamSeconds, videoSeconds, messages"""
    since = datetime.date.today() - datetime.timedelta(days=days)
    mycursor.execute(
        "select sum(vcSeconds), sum(socialSeconds), sum(mutedSeconds), sum(streamSeconds), sum(videoSeconds), sum(messages) "
        "from sanity2.userdaily where userId = %s and `day` >= %s",
        (userId, since)
    )
    return [int(v or 0) for v in mycursor.fetchall()[0]]


def buddyScore(buddy):
    _, _, _, vcWeighted, chatTurns, replies, mentions = buddy
    return vcWeighted / 60 + chatTurns * CHAT_TURN_POINTS + replies * REPLY_POINTS + mentions * MENTION_POINTS


def toHours(seconds: int):
    return round(seconds / 3600, 2)


NOT_SET_UP = "The buddy totals haven't been set up yet - the bot owner has to run `!buddysetup` once"


def vcStatsEmbed(bot, member: discord.Member, days: int):
    if not isSetUp():
        return descriptionOnlyEmbed(NOT_SET_UP)
    days = max(1, min(days, MAX_DAYS))
    refreshBuddies(bot)

    vcSeconds, _, muted, stream, video, _ = getUserTotals(member.id, days)
    if not vcSeconds:
        return descriptionOnlyEmbed(f"{member.display_name} has not been in vcs the past {days} days <:sadpeepochub:832152660353744927>")

    text = f"**Total time in VC**: `{toHours(vcSeconds)}` hours"
    for label, seconds in (("Muted or deafened", muted), ("Streamed", stream), ("Cammed", video)):
        if toHours(seconds) > 1:
            text += f"\n {label} hours: `{toHours(seconds)}`"

    friendos = sorted((b for b in getBuddies(member.id, days) if b[2] > 0), key=lambda b: b[2], reverse=True)[:5]
    if friendos:
        text += f"\n\n**Top {len(friendos)} vc friendos**\n"
        text += "\n".join(f"{i}. {b[1]} - `{toHours(b[2])}` hours" for i, b in enumerate(friendos, 1))
    return descriptionOnlyEmbed(title=f"{member.display_name} VC stats past {days} days", desc=text)


def buddiesEmbed(bot, member: discord.Member, days: int):
    if not isSetUp():
        return descriptionOnlyEmbed(NOT_SET_UP)
    days = max(1, min(days, MAX_DAYS))
    refreshBuddies(bot)

    buddies = [(buddyScore(b), b) for b in getBuddies(member.id, days)]
    buddies = sorted((b for b in buddies if b[0] >= 1), key=lambda b: b[0], reverse=True)
    if not buddies:
        return descriptionOnlyEmbed(f"No buddies found for {member.display_name} the past {days} days - join a vc or say hi in chat")

    total = sum(score for score, _ in buddies)
    lines = []
    for i, (score, b) in enumerate(buddies[:10], 1):
        details = []
        if b[2] >= 60:
            details.append(f"{toHours(b[2])}h in vc")
        if b[4]:
            details.append(f"{b[4]} chats")
        if b[5] + b[6]:
            details.append(f"{b[5] + b[6]} replies/pings")
        lines.append(f"{i}. **{b[1]}** - `{score / total:.1%}` - {', '.join(details) or 'a quick hello'}")
    embed = descriptionOnlyEmbed(title=f"{member.display_name} best buddies past {days} days", desc="\n".join(lines))
    embed.set_footer(text="% of all your time with others. Voice in small groups counts more than in full channels.")
    return embed


class BuddyTracker(commands.Cog):
    def __init__(self, bot):
        self.client = bot
        ensureBuddyTables()
        self.buddyUpdater.start()

    all_ranks = get_all_ranks()
    rank_ids = [rank[2] for rank in all_ranks]

    admin_roles = get_adminCommands_roles()
    admin_roles_ids = [role[1] for role in admin_roles]

    def cog_unload(self):
        self.buddyUpdater.cancel()

    @tasks.loop(hours=1)
    async def buddyUpdater(self):
        try:
            if isSetUp():
                refreshBuddies(self.client, days=3)
        except Exception:  # an error would stop the loop for good
            traceback.print_exc()

    @buddyUpdater.before_loop
    async def before(self):
        await self.client.wait_until_ready()

    @bridge.bridge_command(guild_ids=testingservers, name="buddies", description="See who your best discord buddies are")
    @has_any_role(*rank_ids)
    async def buddies(self, ctx, days: int = 30):
        """Your best buddies in vc and chat. Add a number for more days: !buddies 90"""
        await ctx.defer()
        await ctx.respond(embed=buddiesEmbed(self.client, ctx.author, days))

    @bridge.bridge_command(guild_ids=testingservers, name="adminbuddies", description="Admin - See someone's best discord buddies")
    @has_any_role(*admin_roles_ids)
    async def adminbuddies(self, ctx, member: discord.Member, days: int = 30):
        """Someone else's best buddies"""
        await ctx.defer()
        await ctx.respond(embed=buddiesEmbed(self.client, member, days))

    @commands.command(hidden=True)
    @is_owner()
    async def buddysetup(self, ctx):
        """Fills the buddy totals from everything logged so far"""
        first, today = getFirstDay(), datetime.date.today()
        if not first:
            return await ctx.send("Nothing logged yet")
        msg = await ctx.send("Setting up the buddy totals...")
        ensureDateIndexes()

        # newest first and a week at a time, so the bot can do other things in between
        last, done, total = today, 0, (today - first).days + 1
        while last >= first:
            start = max(first, last - datetime.timedelta(days=6))
            updateBuddyDays(start, last, getLiveVoice(self.client))
            done += (last - start).days + 1
            last = start - datetime.timedelta(days=1)
            if done % 140 < 7:
                await msg.edit(content=f"Setting up the buddy totals... {done}/{total} days")
            await asyncio.sleep(0.05)
        await msg.edit(content=f"Buddy totals are ready: {total} days, since {first}")


def setup(bot):
    bot.add_cog(BuddyTracker(bot))
