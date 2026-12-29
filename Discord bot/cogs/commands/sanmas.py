import datetime
from datetime import time

import discord
from discord.ext import commands, tasks, pages
from discord.ext.commands import has_any_role

from bot import bot
from ..handlers.DatabaseHandler import mycursor, db, get_adminCommands_roles, SANITY_GUILD_ID
from ..util.CoreUtil import keep_running

print("Bot loading sanmas cog")

# --- Sanmas 2026 configuration -------------------------------------------------
SANMAS_GUILD_ID = SANITY_GUILD_ID
SANMAS_CHANNEL_ID = 1581007375610023967
SANMAS_ROLE_ID = 1581009194339803156

# Central European Time (winter -> UTC+1, no DST during Dec 12-23)
CET = datetime.timezone(datetime.timedelta(hours=1))
EVENT_START = datetime.datetime(2026, 12, 12, 0, 0, tzinfo=CET)   # first challenge drops
EVENT_END = datetime.datetime(2026, 12, 23, 23, 59, 59, tzinfo=CET)  # last challenge day

# How many challenges to post each day (default 1). The last day posts 2.
CHALLENGES_PER_DAY = {12: 2}

# Initial challenge pool (seeded once into the DB, then managed via slash commands)
SANMAS_SEED = [
    ("Corrupted Gauntlet Completion", "Slowest Time"),
    ("15 Deep Delves", "Deepest Delve"),
    ("Bloodied Blows Contract Completion", "Fastest Time"),
    ("Awakened Vardorvis Completion", "Fastest Time"),
    ("PK Kill (5m Gear Setup Max)", "Highest GP Kill"),
    ("Any Zulrah Unique", "First to Submit"),
    ("500 Invocation TOA Completion", "Lowest Value Chest Loot"),
    ("Solo CM Completion", "Highest Value Chest Loot"),
    ("2020 Setup Trio TOB Completion", "Fastest Time"),
    ("416 Trio TOB Completion", "Fastest Time"),
    ("Hallowed Sepulchre Levels 1-5 Run", "Fastest Time"),
    ("6 Jad Challenge Completion", "Fastest Time"),
    ("Vorkath Fremmenik Way Kill", "Fastest Time"),
    ("WDR Duo TFA Completion", "Fastest Time"),
    ("Any 2 GWD Uniques", "First to Submit"),
    ("All Praise Zebak Completion", "Fastest Time"),
    ("Colosseum Completion (Inventory Given)", "Fastest Time"),
    ("Fight Caves Completion (Inventory Given)", "Fastest Time"),
]


def cet_now():
    return datetime.datetime.now(datetime.timezone.utc).astimezone(CET)


def sanmas_day_number(when):
    """Return the 1-12 Sanmas day for a CET-aware datetime, or None if outside the event."""
    start = EVENT_START.date()
    if when.date() < start:
        return None
    day = (when.date() - start).days + 1
    if day < 1 or day > 12:
        return None
    return day


def next_sanmas_run():
    """Next loop fire time as a UTC-aware datetime (23:00 UTC == 00:00 CET)."""
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    candidate = now_utc.replace(hour=23, minute=0, second=0, microsecond=0)
    if candidate <= now_utc:
        candidate += datetime.timedelta(days=1)
    return candidate


def ensure_sanmas_table():
    mycursor.execute(
        """
        CREATE TABLE IF NOT EXISTS sanity2.sanmaschallenges (
            id INT AUTO_INCREMENT PRIMARY KEY,
            challenge_name VARCHAR(255) NOT NULL,
            bonus_points VARCHAR(255) NOT NULL,
            used TINYINT NOT NULL DEFAULT 0,
            priority INT NOT NULL DEFAULT 0,
            day_number INT DEFAULT NULL,
            thread_id BIGINT DEFAULT NULL,
            posted_date DATETIME DEFAULT NULL,
            UNIQUE KEY uk_sanmas_name (challenge_name)
        )
        """
    )
    db.commit()

    # migration: add the priority column if the table was created before it existed
    mycursor.execute("SHOW COLUMNS FROM sanity2.sanmaschallenges LIKE 'priority'")
    if not mycursor.fetchone():
        mycursor.execute("ALTER TABLE sanity2.sanmaschallenges ADD COLUMN priority INT NOT NULL DEFAULT 0")
        db.commit()
        print("Sanmas: added priority column")

    mycursor.execute("SELECT COUNT(*) FROM sanity2.sanmaschallenges")
    if mycursor.fetchone()[0] == 0:
        mycursor.executemany(
            "INSERT IGNORE INTO sanity2.sanmaschallenges (challenge_name, bonus_points) VALUES (%s, %s)",
            SANMAS_SEED,
        )
        db.commit()
        print(f"Sanmas: seeded {len(SANMAS_SEED)} challenges")


def message_has_image(message):
    for att in message.attachments:
        if att.content_type and att.content_type.startswith("image/"):
            return True
    for embed in message.embeds:
        if embed.image or embed.thumbnail:
            return True
    return False


async def post_sanmas_challenge(day_number: int = None):
    """
    Post a day's challenge(s) + bonus, create thread(s), and mark used.
    Returns (status, challenge_names). status is one of:
    posted / already-posted / outside-event-window / no-challenges
    """
    when = cet_now()
    if day_number is None:
        day_number = sanmas_day_number(when)
        if day_number is None:
            return "outside-event-window", None

    # idempotency: never double-post a day (survives restarts / manual triggers)
    mycursor.execute(
        "SELECT challenge_name FROM sanity2.sanmaschallenges WHERE day_number = %s",
        (day_number,),
    )
    existing = mycursor.fetchall()
    if existing:
        return "already-posted", ", ".join(row[0] for row in existing)

    num_challenges = CHALLENGES_PER_DAY.get(day_number, 1)

    # pick the next challenge(s): higher priority first, then random among unused
    mycursor.execute(
        "SELECT id, challenge_name, bonus_points FROM sanity2.sanmaschallenges "
        f"WHERE used = 0 ORDER BY priority DESC, RAND() LIMIT {num_challenges}"
    )
    rows = mycursor.fetchall()
    if not rows:
        return "no-challenges", None

    guild = bot.get_guild(SANMAS_GUILD_ID)
    channel = guild.get_channel(SANMAS_CHANNEL_ID) if guild else None
    if channel is None:
        channel = await bot.fetch_channel(SANMAS_CHANNEL_ID)

    posted_names = []
    now = datetime.datetime.now()
    for i, (challenge_id, name, bonus) in enumerate(rows):
        if i == 0:
            # only the first challenge of the day tags the role (avoid double pings)
            content = (
                f"<@&{SANMAS_ROLE_ID}>\n"
                f"🎄 **Sanmas Day {day_number}** 🎄\n\n"
                f"**Challenge:** {name}\n"
                f"**Bonus:** {bonus}\n\n"
                f"Post your submission in this thread! 📸"
            )
        else:
            content = (
                f"🎄 **Sanmas Day {day_number}** 🎄\n\n"
                f"**Bonus challenge:** {name}\n"
                f"**Bonus:** {bonus}\n\n"
                f"Post your submission in this thread! 📸"
            )

        message = await channel.send(content)

        # Discord caps thread names at 100 characters, so shorten the name if needed
        # (the full challenge name still shows in the announcement message above).
        thread_name = (f"Sanmas day {day_number} - {name}")[:100]
        thread = await message.create_thread(
            name=thread_name,
            auto_archive_duration=4320,  # 3 days
        )

        # ping the role again inside every thread
        await thread.send(f"<@&{SANMAS_ROLE_ID}> Post your submission in this thread! 📸")

        mycursor.execute(
            "UPDATE sanity2.sanmaschallenges "
            "SET used = 1, priority = 0, day_number = %s, thread_id = %s, posted_date = %s WHERE id = %s",
            (day_number, thread.id, now, challenge_id),
        )
        posted_names.append(name)

    db.commit()

    return "posted", ", ".join(posted_names)


@tasks.loop(time=[time(hour=23, minute=0)])  # 23:00 UTC == 00:00 CET
@keep_running
async def sanmasDailyChallenge():
    status, name = await post_sanmas_challenge()
    if status == "posted":
        print(f"Sanmas: posted day challenge - {name}")
    elif status == "no-challenges":
        print("Sanmas: no unused challenges left")


@sanmasDailyChallenge.before_loop
@keep_running
async def sanmas_before():
    await bot.wait_until_ready()
    ensure_sanmas_table()
    # catch-up: if the bot starts mid-event and today's challenge is still missing, post it now
    status, name = await post_sanmas_challenge()
    if status == "posted":
        print(f"Sanmas: startup catch-up posted - {name}")


try:
    ensure_sanmas_table()
except Exception as e:
    print(f"Sanmas: failed to init table: {e}")

sanmasDailyChallenge.start()


async def sanmas_challenge_searcher(ctx: discord.AutocompleteContext):
    mycursor.execute("SELECT challenge_name FROM sanity2.sanmaschallenges ORDER BY id")
    names = [row[0] for row in mycursor.fetchall()]
    return [n for n in names if ctx.value.lower() in n.lower()]


class Sanmas(commands.Cog):
    def __init__(self, bot):
        self.client = bot

    admin_roles = get_adminCommands_roles()
    admin_roles_ids = [role[1] for role in admin_roles]

    # --- everyone ---------------------------------------------------------------
    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas",
                           description="See today's Sanmas challenge and when the next one drops")
    async def sanmas(self, ctx: discord.ApplicationContext):
        when = cet_now()
        day_number = sanmas_day_number(when)
        next_ts = int(next_sanmas_run().timestamp())

        if day_number is None:
            if when < EVENT_START:
                desc = (
                    f"Sanmas hasn't started yet!\n"
                    f"The first challenge drops <t:{int(EVENT_START.timestamp())}:R> "
                    f"(<t:{int(EVENT_START.timestamp())}:f>)."
                )
            else:
                desc = "Sanmas has ended. 🎅 Thanks for playing!"
            embed = discord.Embed(title="🎄 Sanmas 2026", description=desc, color=discord.Colour.green())
        else:
            mycursor.execute(
                "SELECT challenge_name, bonus_points, thread_id FROM sanity2.sanmaschallenges "
                "WHERE day_number = %s ORDER BY id",
                (day_number,),
            )
            rows = mycursor.fetchall()
            if rows:
                lines = [f"**Day {day_number} of 12**"]
                for name, bonus, thread_id in rows:
                    thread_link = f"<#{thread_id}>" if thread_id else "No thread yet"
                    lines.append(f"• **{name}** — Bonus: **{bonus}** — {thread_link}")
                lines.append(f"\nNext challenge: <t:{next_ts}:R>")
                desc = "\n".join(lines)
            else:
                desc = f"Day {day_number} hasn't been posted yet. Next challenge drops <t:{next_ts}:R>."
            embed = discord.Embed(title=f"🎄 Sanmas Day {day_number}", description=desc,
                                  color=discord.Colour.green())

        await ctx.respond(embed=embed)

    # --- council / admin --------------------------------------------------------
    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_who_posted",
                           description="Council - see who posted (and who posted images) in each Sanmas thread")
    @has_any_role(*admin_roles_ids)
    async def sanmas_who_posted(self, ctx: discord.ApplicationContext,
                                day: discord.Option(int, "Day number (1-12). Leave blank for all days",
                                                   required=False, min_value=1, max_value=12)):
        await ctx.defer()

        if day is not None:
            mycursor.execute(
                "SELECT day_number, challenge_name, thread_id FROM sanity2.sanmaschallenges "
                "WHERE thread_id IS NOT NULL AND day_number = %s",
                (day,),
            )
        else:
            mycursor.execute(
                "SELECT day_number, challenge_name, thread_id FROM sanity2.sanmaschallenges "
                "WHERE thread_id IS NOT NULL ORDER BY day_number"
            )
        rows = mycursor.fetchall()

        if not rows:
            await ctx.respond("No Sanmas threads found yet.", ephemeral=True)
            return

        embeds = []
        for day_number, name, thread_id in rows:
            try:
                thread = await bot.fetch_channel(thread_id)
            except Exception:
                continue

            posters = {}
            async for message in thread.history(limit=None):
                if message.author.bot:
                    continue
                has_img = message_has_image(message)
                if message.author.id not in posters:
                    posters[message.author.id] = [message.author.display_name, has_img]
                elif has_img:
                    posters[message.author.id][1] = True

            desc_parts = [f"Thread: <#{thread_id}>"]
            if posters:
                for uid, (dname, img) in sorted(posters.items(), key=lambda x: x[1][0].lower()):
                    desc_parts.append(f"{'🖼️ ' if img else ''}{dname}")
            else:
                desc_parts.append("_No submissions yet_")

            embeds.append(discord.Embed(
                title=f"Day {day_number} — {name}",
                description="\n".join(desc_parts),
                color=discord.Colour.blue(),
            ))

        if len(embeds) == 1:
            await ctx.respond(embed=embeds[0])
        else:
            paginator = pages.Paginator(pages=embeds, show_menu=False)
            await paginator.respond(ctx, ephemeral=False)

    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_testperms",
                           description="Council - test the bot's permissions in the Sanmas channel")
    @has_any_role(*admin_roles_ids)
    async def sanmas_testperms(self, ctx: discord.ApplicationContext,
                               live_test: discord.Option(bool, "Actually create+delete a test thread",
                                                         required=False)):
        await ctx.defer()

        guild = ctx.guild
        channel = guild.get_channel(SANMAS_CHANNEL_ID)
        if channel is None:
            channel = await bot.fetch_channel(SANMAS_CHANNEL_ID)
        me = guild.me

        checks = [
            ("View channel", "view_channel"),
            ("Send messages", "send_messages"),
            ("Embed links", "embed_links"),
            ("Read message history", "read_message_history"),
            ("Create public threads", "create_public_threads"),
        ]

        perms = channel.permissions_for(me)
        lines = []
        all_ok = True
        for label, attr in checks:
            ok = getattr(perms, attr)
            if not ok:
                all_ok = False
            lines.append(f"{'✅' if ok else '❌'} {label}")

        # mention_everyone only matters if the challenge role is not mentionable,
        # so report it as info rather than failing the overall check.
        lines.append(f"{'✅' if perms.mention_everyone else 'ℹ️'} Mention @everyone/@here/All Roles")

        role = guild.get_role(SANMAS_ROLE_ID)
        if role is None:
            lines.append("❌ Challenge role not found (check SANMAS_ROLE_ID)")
        elif role.mentionable:
            lines.append("✅ Challenge role is mentionable — ping will notify")
        elif perms.mention_everyone:
            lines.append("✅ Role is not mentionable, but the bot can mention all roles — ping will notify")
        else:
            lines.append("⚠️ Role is NOT mentionable and the bot lacks 'Mention @everyone/@here/All Roles' — the ping WON'T notify")
            lines.append("   Fix: enable 'Allow anyone to @mention this role' on the role, OR give the bot 'Mention @everyone, @here, and All Roles'")

        live_msg = ""
        if live_test:
            try:
                test_msg = await channel.send("🔧 Sanmas permission test (will be deleted)")
                test_thread = await test_msg.create_thread(name="sanmas-perm-test")
                live_msg = "\n✅ Live test: created a test thread successfully."
                await test_thread.delete()
                await test_msg.delete()
            except discord.Forbidden as e:
                live_msg = f"\n❌ Live test failed (Forbidden): {e}"
            except Exception as e:
                live_msg = f"\n❌ Live test error: {e}"

        status = "✅ All permissions OK" if all_ok else "❌ Missing permissions (see below)"
        embed = discord.Embed(
            title="Sanmas permission check",
            description=f"**{status}**\n\n" + "\n".join(lines) + live_msg,
            color=discord.Colour.green() if all_ok else discord.Colour.red(),
        )
        await ctx.respond(embed=embed)

    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_post_now",
                           description="Council - manually post a Sanmas challenge now (test / recover a missed day)")
    @has_any_role(*admin_roles_ids)
    async def sanmas_post_now(self, ctx: discord.ApplicationContext,
                              day: discord.Option(int, "Day number to post (1-12). Blank = today",
                                                 required=False, min_value=1, max_value=12)):
        await ctx.defer()
        status, name = await post_sanmas_challenge(day_number=day)
        if status == "posted":
            await ctx.respond(f"✅ Posted **{name}** and created its thread.")
        elif status == "already-posted":
            await ctx.respond(f"⚠️ That day is already posted (challenge: **{name}**).", ephemeral=True)
        elif status == "outside-event-window":
            await ctx.respond("⚠️ Outside the event window (Dec 12–23).", ephemeral=True)
        else:
            await ctx.respond("❌ No unused challenges left in the database.", ephemeral=True)

    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_addchallenge",
                           description="Council - add a Sanmas challenge")
    @has_any_role(*admin_roles_ids)
    async def sanmas_addchallenge(self, ctx: discord.ApplicationContext,
                                  name: discord.Option(str, "Challenge name", max_length=255),
                                  bonus: discord.Option(str, "Bonus category", max_length=255)):
        mycursor.execute("SELECT id FROM sanity2.sanmaschallenges WHERE challenge_name = %s", (name,))
        if mycursor.fetchone():
            await ctx.respond(f"⚠️ Challenge **{name}** already exists.", ephemeral=True)
            return
        mycursor.execute(
            "INSERT INTO sanity2.sanmaschallenges (challenge_name, bonus_points) VALUES (%s, %s)",
            (name, bonus),
        )
        db.commit()
        msg = f"✅ Added challenge: **{name}** (Bonus: {bonus})"
        if len(f"Sanmas day 12 - {name}") > 100:
            msg += "\n⚠️ Long name — the thread name will be shortened to fit Discord's 100-char limit."
        await ctx.respond(msg)

    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_removechallenge",
                           description="Council - remove a Sanmas challenge")
    @has_any_role(*admin_roles_ids)
    async def sanmas_removechallenge(self, ctx: discord.ApplicationContext,
                                     challenge: discord.Option(str, "Challenge to remove",
                                                              autocomplete=sanmas_challenge_searcher)):
        mycursor.execute("DELETE FROM sanity2.sanmaschallenges WHERE challenge_name = %s", (challenge,))
        db.commit()
        await ctx.respond(f"✅ Removed challenge: **{challenge}**")

    @discord.slash_command(guild_ids=[SANMAS_GUILD_ID], name="sanmas_listchallenges",
                           description="Council - list all Sanmas challenges")
    @has_any_role(*admin_roles_ids)
    async def sanmas_listchallenges(self, ctx: discord.ApplicationContext):
        mycursor.execute(
            "SELECT id, challenge_name, bonus_points, used, day_number "
            "FROM sanity2.sanmaschallenges ORDER BY id"
        )
        rows = mycursor.fetchall()
        if not rows:
            body = "No challenges in the database."
        else:
            lines = []
            for cid, name, bonus, used, day in rows:
                status = f"used (day {day})" if used else "unused"
                lines.append(f"`{cid}`. {name} — *{bonus}* — {status}")
            body = "\n".join(lines)
        await ctx.respond(embed=discord.Embed(title="🎄 Sanmas challenges", description=body[:4000],
                                              color=discord.Colour.blue()))


def setup(bot):
    bot.add_cog(Sanmas(bot))
