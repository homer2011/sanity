from discord.ext import commands, tasks
import discord
from datetime import date, datetime, time
from bot import bot
from .DatabaseHandler import mycursor
from ..util.CoreUtil import keep_running

def getBirthdays(day_of_year):
    mycursor.execute(
        f"SELECT userId,displayName,birthday from sanity2.users where dayofyear(birthday) >= {day_of_year} and isActive = 1 order by month(birthday) asc, day(birthday) ASC")
    table = mycursor.fetchall()

    return table

def daysUntilNextBirthday(today):
    """Days until the next birthday, also when it is next year. None if nobody has added one."""
    days = []
    for row in getBirthdays(1):
        for year in (today.year, today.year + 1):
            try:
                next_birthday = date(year, row[2].month, row[2].day)
            except ValueError:  # 29 February in a normal year
                next_birthday = date(year, 3, 1)
            if next_birthday > today:
                days.append((next_birthday - today).days)
                break
    return min(days, default=None)

@tasks.loop(time=[time(hour=17)]) #BIRTHDAY STARTER
@keep_running
async def birthday_starter():
    print("PRINTED BIRTHDAYS")
    day_of_year = datetime.now().timetuple().tm_yday

    if (datetime.now().year % 4) == 0 and day_of_year > 58:
        day_of_year = day_of_year - 1

    table = getBirthdays(day_of_year)

    string_embed = ""
    birthday_count = 0
    first_user = None
    for x in range(min(10, len(table))):
        birthdayDate = table[x][2]
        birthdayyear = birthdayDate.year
        current_year = datetime.now().year

        now = datetime.today()

        birthdayDateString = f"{birthdayDate.month}-{birthdayDate.day}"
        todayString = f"{now.month}-{now.day}"
        #print(F"{birthdayDateString} AND {todayString}")

        if birthdayDateString == todayString:
            age = (int(current_year) - int(birthdayyear))

            birthday_date = "🥳**Happy birthday!**🥳"
            birthday_count += 1
            if age < 100:
                birthday_date = f"🥳Happy birthday!🥳 - Turning `{age}` \n"

            guild = bot.get_guild(301755382160818177)  # 305380209366925312 # 580855880426324106
            user = guild.get_member(int(table[x][0])) #gets displayname of member
            if first_user is None:
                first_user = user
            name = user.display_name if user else table[x][1]  # user is None if they left the server
            string_embed = string_embed + f"**{name}** - {birthday_date} \n"

    #print(string_embed)

    # Must not crash here: an error stops this daily task until the bot is restarted
    if birthday_count == 0:
        print("NO BIRTHDAYS")
        return

    embed = discord.Embed(
        title=f"<a:Baldy:792592504989417472> 🥳**Sanity birthdays!**🥳 <a:Baldy:792592504989417472>\n",
        description=f"🎉Birthday boys n girls in Sanity today:🎉 Wish them a happy birthday❤️\n\n"
                    f"{string_embed}",
        color=discord.Color.purple()
    )
    if first_user is not None:
        embed.set_thumbnail(url=first_user.display_avatar.url)

    channel = bot.get_channel(316209688180162560) #872830642646302812 #580855881302802466 # bot-stuff #872830642646302812 #921677002057064469 #public 580855881302802466
    #print(birthday_count)
    await channel.send("<@&986487111358218310>",embed=embed)

@birthday_starter.before_loop #REMOVES
async def before():
    await bot.wait_until_ready()

class birthdaystuff(commands.Cog):
    def __init__(self, bot):
        self.client = bot




def setup(bot):
    bot.add_cog(birthdaystuff(bot))
    # Started here and not above, because user.py imports this file too and would start it a second time
    birthday_starter.start()
