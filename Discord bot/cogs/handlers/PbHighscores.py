import discord
from discord.ext import commands, tasks
from bot import bot
from datetime import datetime, time, timedelta, timezone
import traceback
from ..commands.admin import boss_searcher
from ..handlers.DatabaseHandler import get_channel, turnListOfIds_into_names, mycursor, db, get_role, testingservers
from ..handlers.EmbedHandler import descriptionOnlyEmbed
from ..util.CoreUtil import get_scale_text, get_scale_text_reverse, keep_running

def getDiaryTimes():
    mycursor.execute(
        "select diarytimes.diaryId, diarytimes.bossId, diarytimes.scale, bosses.name, bosses.imageUrl from sanity2.diarytimes"
        " inner join sanity2.bosses on diarytimes.bossId = bosses.Id "
        " where diarytimes.timeEasy != 0"
    )

    data = mycursor.fetchall()

    return data

def getBossInfo(bossId : int):
    mycursor.execute(
                f"select imageUrl,name from sanity2.bosses where id = {bossId}"
    )

    return mycursor.fetchall()[0]

def getHiscorePbsIgnoreUrl(bossId : int, scale : int):
    mycursor.execute(
        f"select personalbests.time, personalbests.imageUrl, personalbests.members, bosses.imageUrl, personalbests.submittedDate, bosses.name "
        f"from sanity2.personalbests"
        f" inner join sanity2.bosses on personalbests.bossId = bosses.id"
        f" where personalbests.status = 2 and personalbests.bossId = {bossId} and personalbests.scale = {scale} and "
        f" length(personalbests.members) > 6 and members not like '%697357223290077263%' "
        f" order by cast(substring_index(personalbests.time, ':',1) as UNSIGNED) asc, substring_index(personalbests.time, ':',-1) asc"
    )

    data = mycursor.fetchall()

    return data

MEDALS = {1: "🥇", 2: "🥈", 3: "🥉"}


def build_pb_entries(pbdata, max_place: int = 3):
    """
    Turns raw pbdata rows into a ranked list of entries using DENSE ranking
    (1,1,2 / 1,2,2 style) instead of always taking exactly N rows.

    - Duplicate submissions from the same team (same memberids) are skipped,
      same as before.
    - Rank only increases when the time actually changes between two
      (de-duplicated) entries.
    - All entries whose rank is <= max_place are included, even if that means
      more than max_place entries get returned because of a tie on the last
      place shown (e.g. a 2-way tie for 3rd -> 4 entries returned).
    """
    entries = []
    seen_teams = []
    prev_time = None
    rank = 0

    for row in pbdata:
        time_val, proof_url, members_str, boss_img, submitted_date, boss_name, submissionId = row

        membernames, memberids = turnListOfIds_into_names(str(members_str).split(","))

        if memberids in seen_teams:
            continue
        seen_teams.append(memberids)

        if time_val != prev_time:
            rank += 1
            prev_time = time_val

        if rank > max_place:
            break

        entries.append({
            "rank": rank,
            "time": time_val,
            "membernames": membernames,
            "memberids": memberids,
            "proof": proof_url,
            "timestamp": submitted_date,
            "submissionId": submissionId,
        })

    return entries


def format_pb_entries(entries):
    pb_msg = ""
    for e in entries:
        placemsg = MEDALS.get(e["rank"], f"{e['rank']}.")
        pb_msg += f"{placemsg} `{e['time']}` - `{e['membernames']}` - <t:{round(e['timestamp'].timestamp())}:R> - [Proof]({e['proof']}) \n"
    return pb_msg


def getHiscorePbs(bossId : int, scale : int):
    mycursor.execute(
        f"select personalbests.time, personalbests.imageUrl, personalbests.members, bosses.imageUrl, personalbests.submittedDate, bosses.name, personalbests.submissionId "
        f"from sanity2.personalbests"
        f" inner join sanity2.bosses on personalbests.bossId = bosses.id"
        f" where personalbests.status = 2 and personalbests.bossId = {bossId} and personalbests.scale = {scale} and "
        f" length(personalbests.members) > 6  and members not like '%697357223290077263%' " #and length(bosses.imageUrl) > 4 (checks if boss has image from bosses table)
        f" order by cast(substring_index(personalbests.time, ':',1) as UNSIGNED) asc, substring_index(personalbests.time, ':',-1) asc"
    )

    data = mycursor.fetchall()

    return data

def get_all_nonquit_users():
    mycursor.execute(
        "select userId, displayName, mainRSN, altRSN, rankId, points, isActive, joinDate, leaveDate, referredBy, birthday "
        "from sanity2.users where rankId != -1"
    )

    sql_users_list = mycursor.fetchall()

    return sql_users_list

@tasks.loop(time=[time(hour=i*6, minute=44) for i in range(4)])  # check if people quit -> set status = 6. Counts for diary, but not leaderboard
@keep_running
async def checkUserPbs():
    print("STARTING PB CHECK=")
    mycursor.execute(
        "select * from sanity2.personalbests where status = 2"
    )

    data = mycursor.fetchall()

    all_users = get_all_nonquit_users()
    all_users_ids = [member[0] for member in all_users]

    for pbSubmission in data:
        members = pbSubmission[2].split(",")
        scale = pbSubmission[5]
        for member in members:
            try:
                member = int(member)
            except:
                member = 421124532
            if member not in all_users_ids or scale != len(members):
                mycursor.execute(
                    f"update sanity2.personalbests set status = 6 where submissionId = {pbSubmission[0]}"
                )

                db.commit()

        #print(members)

    print("===FINISHED PB CHECK=")


@checkUserPbs.before_loop  # REMOVES
async def before():
    await bot.wait_until_ready()

FULL_CHECK = timedelta(hours=1)  # also without PB changes, for changed display names
NEW_PB_SHOWN = timedelta(hours=24)  # how long a new top 3 PB stays at the bottom of the channel
NEW_PB_WINDOW = timedelta(hours=23)  # shorter than the above, so a post is never made again after it was deleted
NEW_PB_FOOTER = "New top 3 PB - "
PB_SUBMISSIONS_CHANNEL = 743611491638313081  # where people react to the submissions
PLACE_TEXT = {1: "1st", 2: "2nd", 3: "3rd"}

lastPbState = None
lastFullCheck = None
nextNewPbDelete = None
postedNewPbs = set()  # submissionIds, so a post somebody deletes by hand stays deleted
writtenBoards = {}  # message id -> text, so an embed is only edited when its text changes


def getPbState():
    """Changes whenever an accepted PB is added, removed or edited."""
    mycursor.execute(
        "select count(*), sum(crc32(concat_ws('|', submissionId, members, bossId, scale, time, imageUrl))) "
        "from sanity2.personalbests where status = 2"
    )
    return mycursor.fetchall()[0]


def getRecentPbs(since):
    mycursor.execute(
        "select submissionId, bossId, scale from sanity2.personalbests "
        "where status = 2 and reviewedDate >= %s order by reviewedDate asc",
        (since,)
    )
    return mycursor.fetchall()


def getAcceptedPbIds(submissionIds):
    if not submissionIds:
        return set()
    mycursor.execute(
        f"select submissionId from sanity2.personalbests where status = 2 and submissionId in ({','.join(str(int(i)) for i in submissionIds)})"
    )
    return {row[0] for row in mycursor.fetchall()}


def newPbId(message):
    """The submissionId if the message is a new top 3 PB post, otherwise None."""
    if message.embeds and message.embeds[0].footer:
        text = str(message.embeds[0].footer.text or "")
        if text.startswith(NEW_PB_FOOTER):
            return int(text[len(NEW_PB_FOOTER):])
    return None


async def getSubmissionLink(entry):
    """Link to the submission in #pb-submissions, or None if it was submitted somewhere else or deleted."""
    submitted = datetime.fromtimestamp(entry["timestamp"].timestamp(), timezone.utc)
    title_end = f"pb submission - {entry['submissionId']}"
    try:
        channel = bot.get_channel(PB_SUBMISSIONS_CHANNEL) or await bot.fetch_channel(PB_SUBMISSIONS_CHANNEL)
        async for message in channel.history(limit=None, after=submitted - timedelta(minutes=5), before=submitted + timedelta(minutes=15)):
            if (message.author.id == bot.user.id and message.embeds
                    and str(message.embeds[0].title or "").endswith(title_end)):
                return message.jump_url
    except discord.HTTPException as error:  # the new PB is still posted, just without the link
        print(f"HISCORE: could not search #pb-submissions: {error}")
    return None


def newPbEmbed(entry, boss_name, scale, submission_link):
    # No title: a title would make it look like one of the leaderboards
    embed = descriptionOnlyEmbed(
        f"### {MEDALS[entry['rank']]} New {PLACE_TEXT[entry['rank']]} place: {boss_name} - {get_scale_text(scale)}\n"
        f"`{entry['time']}` - `{entry['membernames']}` - [Proof]({entry['proof']})"
    )
    if submission_link:
        embed.description += f"\n💬 [React to it in #pb-submissions]({submission_link})"
    embed.colour = discord.Colour.gold()
    embed.set_footer(text=f"{NEW_PB_FOOTER}{entry['submissionId']}")
    return embed


@tasks.loop(minutes=1)  # only touches Discord when a PB changed, a new PB post is a day old, or once an hour
async def updateHiScores():
    global lastPbState, lastFullCheck
    # An error that gets out of here would stop the updates until the bot is restarted
    try:
        now = discord.utils.utcnow()
        state = getPbState()
        if (state == lastPbState and lastFullCheck and now - lastFullCheck < FULL_CHECK
                and not (nextNewPbDelete and now >= nextNewPbDelete)):
            return
        await refreshHiscoreChannel()
        lastPbState = state
        lastFullCheck = now
    except Exception:
        print("HISCORE UPDATE FAILED, trying again in a minute")
        traceback.print_exc()


async def refreshHiscoreChannel():
    sanity = bot.get_guild(301755382160818177)
    pb_channel = await sanity.fetch_channel(get_channel("hiscore"))
    top3_role = sanity.get_role(get_role('top3'))

    boards = {}  # (bossId, scale) -> (boss name, entries)
    new_pb_posts = {}  # submissionId -> message
    edited = 0
    failed = 0

    async for message in pb_channel.history(limit=None):
        if message.author.id != bot.user.id or not message.embeds:
            continue
        submissionId = newPbId(message)
        if submissionId is not None:
            new_pb_posts[submissionId] = message
            continue
        embed = message.embeds[0]
        if not embed.title:
            continue

        try:
            boss_name, scale_text = embed.title.replace("**", "").rsplit(" - ", 1)
            boss_scale = get_scale_text_reverse(scale_text)
            mycursor.execute("select id, name from sanity2.bosses where name = %s", (boss_name,))
            bossId, boss_name = mycursor.fetchall()[0]
            entries = build_pb_entries(getHiscorePbs(bossId, boss_scale), max_place=3)
            boards[(bossId, boss_scale)] = (boss_name, entries)

            pb_msg = format_pb_entries(entries).strip()
            if pb_msg not in ((embed.description or "").strip(), writtenBoards.get(message.id)):
                await message.edit(embed=descriptionOnlyEmbed(title=f"**{boss_name}** - {get_scale_text(boss_scale)}", desc=pb_msg))
                edited += 1
            writtenBoards[message.id] = pb_msg
        except Exception:
            failed += 1
            print(f"HISCORE: could not update {embed.title}")
            traceback.print_exc()

    await updateNewPbPosts(pb_channel, boards, new_pb_posts)
    # With a leaderboard missing it's not known who is in the top 3, so nobody loses the role then
    await updateTop3Role(sanity, top3_role, boards, remove=failed == 0)

    print(f"HISCORES CHECKED: {len(boards)} leaderboards, {edited} edited, {failed} failed")


async def updateNewPbPosts(pb_channel, boards, new_pb_posts):
    """Posts PBs that just made a top 3 and deletes the posts after a day, or earlier if the PB is no longer accepted."""
    global nextNewPbDelete
    now = discord.utils.utcnow()
    accepted = getAcceptedPbIds(list(new_pb_posts))
    delete_times = []
    for submissionId, message in new_pb_posts.items():
        postedNewPbs.add(submissionId)
        delete_at = message.created_at + NEW_PB_SHOWN
        if now >= delete_at or submissionId not in accepted:
            try:
                await message.delete()
            except discord.NotFound:
                pass
        else:
            delete_times.append(delete_at)

    # reviewedDate is saved in the server's own time, so compare it with that
    for submissionId, bossId, scale in getRecentPbs(datetime.now() - NEW_PB_WINDOW):
        if submissionId in postedNewPbs:
            continue
        boss_name, entries = boards.get((bossId, scale), (None, []))
        for entry in entries:
            if entry["submissionId"] == submissionId:
                link = await getSubmissionLink(entry)
                message = await pb_channel.send(embed=newPbEmbed(entry, boss_name, scale, link))
                postedNewPbs.add(submissionId)
                delete_times.append(message.created_at + NEW_PB_SHOWN)

    nextNewPbDelete = min(delete_times, default=None)


async def updateTop3Role(sanity, top3_role, boards, remove):
    # everyone shown, including tied 3rd+ places
    top_3_ids = {id for boss_name, entries in boards.values() for entry in entries for id in entry["memberids"]}
    current_top_3 = {member.id for member in top3_role.members}

    ### ADD role IF not in
    for id in top_3_ids - current_top_3:
        member = sanity.get_member(id)
        if member:
            await member.add_roles(top3_role)

    ### REMOVE role IF not in
    if remove:
        for id in current_top_3 - top_3_ids:
            member = sanity.get_member(id)
            if member:
                await member.remove_roles(top3_role)


@updateHiScores.before_loop  # REMOVES
async def before():
    await bot.wait_until_ready()


def pbEmbedMsg(bossId, scale):
    pbdata = getHiscorePbs(bossId, scale)
    # print(F"DATA \n {pbdata}")

    entries = build_pb_entries(pbdata, max_place=3)
    pb_msg = format_pb_entries(entries)

    embed = descriptionOnlyEmbed(title=f"**{getBossInfo(bossId)[1]}** - {get_scale_text(scale)}", desc=f"{pb_msg}")
    return embed

class PbHiscore(commands.Cog):
    def __init__(self, bot):
        self.client = bot

    @discord.slash_command(guild_ids=testingservers, name="hiscoreembeds",
                           description="Admin - Makes the individual blocks for hiscore channel")
    async def hiscoreembeds(self, ctx: discord.ApplicationContext,
                            boss: discord.Option(str, "Which boss (use /add_boss if not in list)",
                                                 autocomplete=boss_searcher),
                            scale: discord.Option(int, "Scale of boss", min_value=1, max_value=100)):
        """Makes the individual blocks for hiscore channel"""

        mycursor.execute(
            f"select * from sanity2.bosses where name = '{boss}'"
        )
        bossId = mycursor.fetchall()[0][0]
        # print(F"BOSSID {bossId}")

        # check if bossId and scale in diaryTimes -> else insert

        mycursor.execute(
            f"select count(*) from sanity2.personalbests p where bossId = {bossId} and `scale` = {scale}"
        )
        table = mycursor.fetchall()
        # print(table)

        if table[0][0]:  # if boss in table for scale
            embed = pbEmbedMsg(bossId, scale)
            await ctx.send(embed=embed)
        else:
            await ctx.respond(f"No data for {boss} in scale {scale}", delete_after=15)

    @commands.command()
    async def dohiscorething(self, ctx: discord.ApplicationContext):
        pb_channel_id = get_channel("hiscore")
        data = getDiaryTimes()
        #await ctx.message.delete()

        uniqueBossIds = list(set([boss[1] for boss in data]))
        #print(uniqueBossIds)

        pb_channel = await ctx.guild.fetch_channel(pb_channel_id)

        if ctx.channel.id == pb_channel_id:
            await ctx.channel.purge(limit=None)
            #print(pb_channel)

            for bossId in uniqueBossIds:
                if getBossInfo(bossId)[0]:
                    await pb_channel.send(f"{getBossInfo(bossId)[0]}")

                    diariesScale = [boss[2] for boss in data if boss[1] == bossId]
                    for scale in diariesScale:
                        embed = pbEmbedMsg(bossId,scale)


                        await pb_channel.send(embed=embed)

            #print(diariesScale)


def setup(bot):
    bot.add_cog(PbHiscore(bot))
    # Started here and not above, because user.py imports this file too and would start them a second time
    checkUserPbs.start()
    updateHiScores.start()
