"""Turns posts from the Sanity Submissions RuneLite plugin into normal submissions.

The plugin posts through a Discord webhook: a readable line, a screenshot and sanity-submission.json.
Only the JSON is trusted for data, and only after the checks below. Anyone with the webhook link could
post one, so the person it names still has to press "Looks good", exactly as after /submit and
/pbsubmission. From that button on, the existing code in dropSubmit.py and pbSubmit.py takes over.

Everything that comes in is kept as it was sent in sanity2.pluginlog, also what was refused.
"""
import datetime
import difflib
import json
import re
from io import BytesIO

import discord
import mysql.connector
from discord.ext import commands

from . import dropSubmit, pbSubmit
from ..handlers.DatabaseHandler import db, get_bingo_drop_names, get_bosses, insert_drop_into_submissions, insert_Personal_Best, mycursor, \
    testingservers
from ..handlers.EmbedHandler import PLUGIN_LABEL, embedVariable, greenDropsEmbed

DATA_FILE = "sanity-submission.json"
FORMAT_VERSION = 1
MAX_DATA_BYTES = 20000
TIME_FORMAT = re.compile(r"^\d{2,3}:[0-5]\d\.\d{2}$")

# The webhook can be in any channel or server the bot can read. The submissions always go here, in the Sanity server.
DROPS_CHANNEL = 573678563874570265
PBS_CHANNEL = 743611491638313081

# Teammates who both run the plugin report the same drop. Their clocks can differ a little.
SAME_DROP_SECONDS = 5 * 60
REMEMBER_SECONDS = 24 * 60 * 60

# How the plugin noticed players who were not ticked, as staff read it. In raids only the raid itself counts.
SEEN = {"raid": "Also in the raid", "fight": "Also fighting", "nearby": "Clanmates close by"}
MAX_NAMES = 8

STATUS_DECLINED = 3
STATUS_DELETED = 5


class Rejected(Exception):
    """The submission can't be used. The text is shown to the user."""


def ensureLogTable():
    mycursor.execute(
        "CREATE TABLE IF NOT EXISTS sanity2.pluginlog ("
        " id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,"
        " receivedAt DATETIME NOT NULL,"
        " result VARCHAR(10) NOT NULL,"  # posted, rejected or error
        " reason VARCHAR(500) NULL,"
        " type VARCHAR(10) NULL,"  # drop or pb
        " submissionId INT NULL,"  # the number in submissions or personalbests
        " userId BIGINT NULL,"
        " messageId BIGINT NOT NULL,"  # the plugin's post, which stays in Discord unless the result is posted
        " data TEXT NULL,"
        " KEY pluginlog_date (receivedAt),"
        " KEY pluginlog_submission (type, submissionId)"
        ") DEFAULT CHARSET=utf8mb4"
    )
    db.commit()


def logPost(message, raw, result, reason=None, submissionType=None, submissionId=None, userId=None):
    """Keeps the data exactly as the plugin sent it. False if that failed, which never stops a submission."""
    try:
        mycursor.execute(
            "insert into sanity2.pluginlog (receivedAt, result, reason, type, submissionId, userId, messageId, data) "
            "values (%s, %s, %s, %s, %s, %s, %s, %s)",
            (datetime.datetime.now(), result, reason and reason[:500], submissionType, submissionId, userId, message.id,
             None if raw is None else raw.decode("utf-8", "replace"))
        )
        db.commit()
        return True
    except Exception as error:
        print(f"could not log plugin post {message.id}: {error}")
        return False


def rsnKey(rsn):
    """OSRS treats spaces, underscores and dashes in names as the same character."""
    return " ".join(re.sub(r"[_\-\u00a0]", " ", str(rsn or "")).lower().split())


def getMembersByRsn():
    """{rsn: (userId, displayName)} for the main and alts of every active member"""
    mycursor.execute("select userId, displayName, mainRSN, altRSN, alt2RSN from sanity2.users where isActive = 1")
    members = {}
    for userId, displayName, mainRsn, altRsn, alt2Rsn in mycursor.fetchall():
        for rsn in (alt2Rsn, altRsn, mainRsn):
            if rsnKey(rsn):
                members[rsnKey(rsn)] = (userId, displayName)
    return members


def matchTeam(names, members):
    """Splits names into matched members, each once even if their alt was there too, and unknown names"""
    matched = {}
    unknown = []
    for name in names:
        member = members.get(rsnKey(name))
        if member:
            matched[member[0]] = member[1]
        else:
            unknown.append(name)
    return matched, unknown


def readText(data, field, maxLength):
    value = data.get(field)
    if not isinstance(value, str):
        raise Rejected("The plugin sent something I can't read. Is it up to date?")
    # backticks and @ would let the text format itself or ping people, and backslashes break the edit form's sql
    return value.replace("`", "'").replace("@", "").replace("\\", "").strip()[:maxLength]


def readNumber(data, field, lowest, highest):
    value = data.get(field)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise Rejected("The plugin sent something I can't read. Is it up to date?")
    return int(max(lowest, min(highest, value)))


def readSeen(data):
    """({how: [names]}, how many more there were). Only extra information, so a mistake in it never stops a drop."""
    seen = data.get("seen")
    if not isinstance(seen, dict):  # versions before 1.20 don't send it
        return {}, 0
    names = {how: [readText({"n": n}, "n", 12) for n in seen[how] if isinstance(n, str)][:100]
             for how in SEEN if isinstance(seen.get(how), list)}
    more = seen.get("more")
    return names, more if type(more) is int and 0 < more < 2000 else 0


def readKillCount(data):
    """(boss, count) or None"""
    kills = data.get("killCount")
    if not isinstance(kills, dict) or not isinstance(kills.get("name"), str) \
            or type(kills.get("count")) is not int or not 0 < kills["count"] < 10 ** 7:
        return None
    return readText(kills, "name", 60), kills["count"]


def readData(raw):
    try:
        data = json.loads(raw.decode("utf-8"))
    except ValueError:
        raise Rejected("The plugin sent something I can't read. Is it up to date?")
    if not isinstance(data, dict) or data.get("version") != FORMAT_VERSION:
        raise Rejected("This was sent by a different plugin version than I know. Update the plugin.")

    names = data.get("members")
    if not isinstance(names, list) or not 0 < len(names) <= 100 or not all(isinstance(n, str) for n in names):
        raise Rejected("The plugin sent no team.")

    clean = {
        "type": data.get("type"),
        "submitter": readText(data, "submitter", 12),
        "source": readText(data, "source", 60),
        "note": readText(data, "note", 300),
        "members": [readText({"n": n}, "n", 12) for n in names],
    }
    if clean["type"] == "drop":
        clean["item"] = readText(data, "item", 50)
        clean["recipient"] = readText(data, "recipient", 12)
        clean["value"] = readNumber(data, "value", 0, 9999)
        clean["bingo"] = data.get("bingo") is True  # versions before 1.5 don't send it
        clean["happenedAt"] = readNumber(data, "happenedAt", 0, 10 ** 14) / 1000
        clean["killCount"] = readKillCount(data)
        clean["seen"], clean["seenMore"] = readSeen(data)
        if not clean["item"]:
            raise Rejected("The item name is missing.")
    elif clean["type"] == "pb":
        clean["time"] = readText(data, "time", 10)
        clean["scale"] = readNumber(data, "scale", 1, 100)
        if not TIME_FORMAT.match(clean["time"]):
            raise Rejected("The time is not in a format I know.")
    else:
        raise Rejected("The plugin sent something I can't read. Is it up to date?")
    return clean


def listNames(names):
    more = len(names) - MAX_NAMES
    return ", ".join(names[:MAX_NAMES]) + (f" and {more} more" if more > 0 else "")


def seenNotes(data, matched, members):
    """What staff should know about the team that was ticked, compared with who the game saw"""
    if not data["seen"]:
        return []
    ticked = {rsnKey(name) for name in data["members"]}
    notes = []
    for how, label in SEEN.items():
        clannies = []
        others = []
        for name in data["seen"].get(how, []):
            member = members.get(rsnKey(name))
            if rsnKey(name) in ticked or member and member[0] in matched:
                continue
            if member or how == "nearby":  # the plugin only lists clanmates there
                clannies.append(member[1] if member else name)
            else:
                others.append(name)
        if clannies:
            notes.append(f"{label}, not ticked: {listNames(clannies)}")
        if others:
            notes.append(f"{label}, not ticked and not in the clan: {listNames(others)}")
    if data["seenMore"]:
        notes.append(f"{data['seenMore']} more players were not ticked")

    seen = {rsnKey(name) for names in data["seen"].values() for name in names}
    notSeen = [name for name in data["members"] if rsnKey(name) not in seen]
    if notSeen:
        notes.append(f"Ticked, but the plugin did not see them there: {listNames(notSeen)}")
    return notes


def getListedDrop(itemName):
    """(name, pinned value or None) from the drop list. Items that aren't on it keep their own name."""
    mycursor.execute("select name, value from sanity2.drops where name = %s", (itemName,))
    row = mycursor.fetchone()
    return row if row else (itemName, None)


def itemKey(name):
    """"Scythe of vitur (uncharged)" in the game is "Scythe of Vitur" on the bingo list"""
    name = str(name).lower().replace("(uncharged)", "")
    return " ".join(re.sub("['\u2018\u2019]", "", name).split())


def findBingoDrop(itemName, bingoNames):
    """(name on the bingo list, []) or (None, names that look like it)"""
    byKey = {itemKey(name): name for name in bingoNames}
    key = itemKey(itemName)
    if key in byKey:
        return byKey[key], []
    # "Avernic defender hilt" is listed as "Avernic Defender", and "Virtus mask" once per boss
    similar = [k for k in byKey if k and (key.startswith(k) or k.startswith(key))]
    similar += [k for k in difflib.get_close_matches(key, byKey, n=3, cutoff=0.75) if k not in similar]
    return None, [byKey[k] for k in similar[:5]]


def findSamePb(bossId, scale, time, members):
    """Id of a pending or accepted pb with the same team and time, also if it came from /pbsubmission"""
    mycursor.execute(
        "select submissionId from sanity2.personalbests where bossId = %s and scale = %s and time = %s "
        "and members = %s and status not in (%s, %s)",
        (bossId, scale, time, members, STATUS_DECLINED, STATUS_DELETED)
    )
    row = mycursor.fetchone()
    return row[0] if row else None


def titleName(displayName):
    # The buttons read the id after the first "- " in the title, so a name must not contain one
    return displayName.replace("- ", "-")


class PluginSubmit(commands.Cog):
    def __init__(self, bot):
        self.client = bot
        self.recentDrops = []  # (item, team, happenedAt, submission id, link to the bot's message, bingo)

    @commands.Cog.listener()
    async def on_message(self, message: discord.Message):
        if not message.webhook_id or not message.guild or message.guild.id not in testingservers:
            return
        dataFile = next((a for a in message.attachments if a.filename == DATA_FILE), None)
        if dataFile is None:
            return
        screenshot = next((a for a in message.attachments if str(a.content_type).startswith("image")), None)
        raw = None
        data = {}
        channel = None
        submitter = None

        try:
            if dataFile.size > MAX_DATA_BYTES:
                raise Rejected(f"The plugin sent too much data ({dataFile.size} bytes).")
            raw = await dataFile.read()
            if screenshot is None:
                raise Rejected("The screenshot is missing.")
            data = readData(raw)
            channel = await self.getTargetChannel(data["type"])
            members = getMembersByRsn()
            submitter = members.get(rsnKey(data["submitter"]))
            if not submitter:
                raise Rejected(f"I don't know the RSN `{data['submitter']}`. Set it with `/changersn` and submit again.")
            author = await self.getAuthor(channel.guild, submitter[0])

            if data["type"] == "drop":
                submissionId = await self.postDrop(channel, data, members, author, screenshot)
            else:
                submissionId = await self.postPb(channel, data, members, author, screenshot)
        except Exception as problem:
            rejected = isinstance(problem, Rejected)
            logPost(message, raw, "rejected" if rejected else "error", str(problem) if rejected else repr(problem),
                    data.get("type"), userId=submitter and submitter[0])
            if not rejected:
                raise
            await message.reply(f"❌ {problem}")
            # The player may not be able to see the webhook's channel
            if channel and channel.id != message.channel.id:
                who = f"<@{submitter[0]}> " if submitter else ""
                await channel.send(f"❌ {who}Your RuneLite submission was not posted. {problem}")
            return

        # The bot's own message and the log have everything, so the plugin's post only clutters the channel
        if not logPost(message, raw, "posted", None, data["type"], submissionId, submitter[0]):
            return
        try:
            await message.delete()
        except discord.HTTPException as error:
            print(f"could not delete plugin post {message.id}: {error}")

    async def getTargetChannel(self, submissionType):
        channelId = DROPS_CHANNEL if submissionType == "drop" else PBS_CHANNEL
        channel = self.client.get_channel(channelId)
        if channel is None:
            try:
                channel = await self.client.fetch_channel(channelId)
            except discord.HTTPException:
                raise Rejected(f"I can't open the submission channel <#{channelId}>. Check my permissions there.")
        allowed = channel.permissions_for(channel.guild.me)
        if not (allowed.view_channel and allowed.send_messages and allowed.embed_links and allowed.attach_files):
            raise Rejected(f"I'm not allowed to post embeds and images in <#{channelId}>. Check my permissions there.")
        return channel

    async def getAuthor(self, guild, userId):
        author = guild.get_member(userId)
        if author is None:
            try:
                author = await guild.fetch_member(userId)
            except discord.HTTPException:
                raise Rejected("The submitter is not in the Sanity Discord server.")
        return author

    async def postDrop(self, channel, data, members, author, screenshot):
        matched, unknown = matchTeam(data["members"], members)
        recipient = members.get(rsnKey(data["recipient"]))
        if not recipient or recipient[0] not in matched:
            raise Rejected(f"`{data['recipient']}` got the drop, but that RSN isn't linked to a clan member. "
                           "If it's an alt, set it with `/changersn` or use `/submit`.")

        itemName, pinnedValue = getListedDrop(data["item"])
        value = max(data["value"], pinnedValue or 0)

        gameName = itemName  # a teammate may send the same drop without the bingo tick
        self.rejectSameDrop(gameName, matched, data["happenedAt"], data["bingo"])

        bingoProblem = ""
        if data["bingo"]:
            bingoName, similar = findBingoDrop(itemName, [str(name) for name in get_bingo_drop_names()])
            if bingoName:
                itemName = bingoName
            else:
                bingoProblem = f"{itemName} is not on the bingo list"

        place = data["source"]
        if data["killCount"]:
            boss, count = data["killCount"]
            # "Theatre of Blood (Hard Mode)" says more than "Theatre of Blood", and "Sol Heredit" is in the "Fortis Colosseum"
            place = f"{boss}, kill count {count}" if boss.startswith(place) else f"{place}, {boss} kill count {count}"
        notes = [f"{recipient[1]} got it at {place}"]
        if unknown:
            notes.append(f"Counted as nonclannies: {', '.join(unknown)}")
        if bingoProblem:
            notes.append(bingoProblem)
        if data["note"]:
            notes.append(data["note"])
        notes += seenNotes(data, matched, members)

        dbId = insert_drop_into_submissions(userId=author.id, typeId=1, status=1,
                                            participants=",".join(str(userId) for userId in matched),
                                            value=value, imageUrl=screenshot.url,
                                            submittedDate=datetime.datetime.now(), notes=itemName)
        embed = greenDropsEmbed(title=f"**{titleName(author.display_name)}** drop submission - {dbId}",
                                drop_name=itemName, drop_value=value, clannies=", ".join(matched.values())[:1024],
                                nonClannies=len(unknown), extra_note=". ".join(notes)[:1024])
        embed.color = discord.Color.blue()
        if data["bingo"]:
            # Same as /bingo_submit. The buttons look for this field.
            embed.color = discord.Color.nitro_pink()
            embed.add_field(name="Bingo", value="yup")
        for userId in matched:
            dropSubmit.insertIntoDropParticipants(dbId, userId)

        text = f"{author.mention} check this and press the green button."
        if unknown:
            text += (" Is one of the nonclannies in the clan? Press Edit, add their Discord name "
                     "and lower the nonclannies.")
        if bingoProblem:
            text += f"\n⚠️ {bingoProblem}. Press Edit and change the drop name to the one on the list"
            text += f", maybe {' or '.join(f'`{name}`' for name in similar)}." if similar else "."
            text += " Not a bingo drop? Press Delete and use `/submit`."
        sent = await self.post(channel, text, embed, screenshot, dropSubmit.submissionButtons(author))

        # The plugin's post gets deleted, so point to the copy in the bot's message
        if sent.embeds and sent.embeds[0].image:
            mycursor.execute("update sanity2.submissions set imageUrl = %s where Id = %s",
                             (sent.embeds[0].image.url, dbId))
            db.commit()
        self.recentDrops.append((gameName.lower(), frozenset(matched), data["happenedAt"], dbId, sent.jump_url,
                                 data["bingo"]))
        return dbId

    def rejectSameDrop(self, itemName, matched, happenedAt, bingo):
        now = datetime.datetime.now().timestamp()
        self.recentDrops = [drop for drop in self.recentDrops if now - drop[2] < REMEMBER_SECONDS]
        for item, team, earlier, dbId, link, wasBingo in self.recentDrops:
            if item == itemName.lower() and team == frozenset(matched) and abs(earlier - happenedAt) < SAME_DROP_SECONDS \
                    and dropSubmit.getDropStatus(dbId) not in (STATUS_DECLINED, STATUS_DELETED):
                if bingo and not wasBingo:
                    raise Rejected(f"This drop was already submitted, but not for bingo: {link} "
                                   "If it counts for bingo, have that one deleted and use `/bingo_submit`.")
                raise Rejected(f"A teammate already submitted this drop: {link}")

    async def postPb(self, channel, data, members, author, screenshot):
        matched, unknown = matchTeam(data["members"], members)
        if unknown:
            raise Rejected(f"Not linked to a clan member: `{', '.join(unknown)}`. If it's an alt, set it with "
                           "`/changersn` or use `/pbsubmission`.")
        scale = data["scale"]
        if len(matched) != scale:
            raise Rejected(f"It was a {scale}-man, but I count {len(matched)} members: `{', '.join(matched.values())}`.")

        bossNames, bossIds = get_bosses()
        if data["source"] not in bossNames:
            raise Rejected(f"`{data['source']}` is not on the boss list.")
        bossId = bossIds[bossNames.index(data["source"])]

        memberIds = ",".join(str(userId) for userId in sorted(matched))
        samePb = findSamePb(bossId, scale, data["time"], memberIds)
        if samePb:
            raise Rejected(f"This time was already submitted, as number {samePb}.")

        submissionId = insert_Personal_Best(author.id, memberIds, bossId, 4, scale, data["time"],
                                            datetime.datetime.now(), screenshot.url)
        embed = embedVariable(f"{titleName(author.display_name)} pb submission - {submissionId}",
                              discord.Colour.yellow(), ("Boss", data["source"]), ("Scale", scale),
                              ("Time", data["time"]), ("Clannies", ", ".join(matched.values())[:1024]),
                              ("Extra note", data["note"]))
        await self.post(channel, f"{author.mention} check this and press the green button.", embed, screenshot,
                        pbSubmit.submissionButtons(author))
        return submissionId

    async def post(self, channel, text, embed, screenshot, view):
        embed.set_author(name=PLUGIN_LABEL)  # tells the reviewers where it came from
        image = discord.File(BytesIO(await screenshot.read()), filename="image.png")
        return await channel.send(content=text, embed=embed, file=image, view=view)


def setup(bot):
    try:
        ensureLogTable()
    except mysql.connector.Error as error:  # submissions work without the log too
        print(f"could not make sanity2.pluginlog: {error}")
    bot.add_cog(PluginSubmit(bot))
