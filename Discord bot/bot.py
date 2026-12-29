import os
import discord
from discord.ext import commands
from cogs.handlers.DatabaseHandler import bot_prefix, token
from discord.ext import bridge
from cogs.commands.dropSubmit import submissionAcceptor, submissionButtons
from cogs.commands.pbSubmit import pbsubmissionAcceptor
from cogs.commands.admin import trialFeedbackButton
#from cogs.handlers.loops import rankChangerView

intents = discord.Intents.all()
bot = bridge.Bot(command_prefix=f'{bot_prefix}', intents=intents)


#bot.load_extension("cogs.handlers.DatabaseHandler")

for path, subdirs, files in os.walk("./cogs"):  # load the cog files, on Linux and Windows
    for name in files:
        if name.endswith(".py"):
            extension = f"cogs.{os.path.basename(path)}.{name[:-3]}"
            if extension != "cogs.handlers.DatabaseHandler":
                bot.load_extension(extension)

print("LOADED COGS")


@bot.event
async def on_ready():
    print(f"{bot.user} is online!")
    bot.add_view(trialFeedbackButton())
    bot.add_view(submissionAcceptor())
    bot.add_view(pbsubmissionAcceptor())
    #bot.add_view(submissionButtons())
    #bot.add_view(rankChangerView())

bot.run(token)


