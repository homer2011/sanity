import asyncio
import functools
import traceback
import aiohttp
import discord
from discord.ext import commands
import datetime
import requests
import b2sdk.v2 as b2
from io import BytesIO
import os
from dotenv import load_dotenv
import pathlib

# Discord tasks try again by themselves after these (connection problems)
RETRY_ERRORS = (OSError, discord.GatewayNotFound, discord.ConnectionClosed, aiohttp.ClientError, asyncio.TimeoutError)

def keep_running(task):
    """Put this under @tasks.loop: an error is printed and the task runs again next time.
    Without it, one error stops the task until the bot is restarted."""
    @functools.wraps(task)
    async def wrapper(*args, **kwargs):
        try:
            return await task(*args, **kwargs)
        except RETRY_ERRORS:
            raise
        except Exception:
            print(f"ERROR in task {task.__name__}, it will run again next time:")
            traceback.print_exc()
    return wrapper

# Load environment variables from .env file
current_dir = pathlib.Path(__file__).parent
dotenv_path = current_dir / '..' / '..' / 'botsetup.env' # This assumes 'botsetup.env' is directly in 'your_project/'
# Resolve to an absolute path for robustness
dotenv_path = dotenv_path.resolve()

if dotenv_path.exists():
    load_dotenv(dotenv_path)
    print(f"Loaded .env from: {dotenv_path}")
else:
    print(f"Warning: {dotenv_path} not found.")

# TEST_MODE=1 in botsetup.env starts your own test bot. Without that line it is the live bot.
TEST_MODE = (os.getenv("TEST_MODE") or "").strip().lower() in ("1", "true", "yes", "on")

# Access your API keys
backblaze_key_id = os.getenv("backblaze_key_id")
backblaze_key = os.getenv("backblaze_key")


##backblaze connection
if TEST_MODE and not (backblaze_key_id and backblaze_key):
    bucket = None  # a test bot works without: pictures keep their Discord address
    print("TEST MODE: no Backblaze keys, pictures are not saved.")
else:
    info = b2.InMemoryAccountInfo()
    b2_api = b2.B2Api(info)
    application_key_id = backblaze_key_id
    application_key = backblaze_key
    b2_api.authorize_account("production", application_key_id, application_key)
    bucket = b2_api.get_bucket_by_id("22de363e576fe41884a10114")

async def uploadfile(url, filename):
    if bucket is None:
        return url
    icon = requests.get(url)
    bytes = BytesIO(icon.content)
    readable = bytes.read()
    uploaded_file = bucket.upload_bytes(data_bytes=readable, file_name=filename)
    #print(uploaded_file)
    #print("UploadedFile - test")
    friendly_urL = f"https://f005.backblazeb2.com/file/sanityimages/{filename}"
    return friendly_urL


def utc_time():
    now = datetime.datetime.utcnow()
    formatted = now.strftime("%H:%M %d-%b")


    return f"UTC: {formatted}"


def format_thousands(number):
    number = f"{number:,}"

    return number

def get_scale_text_reverse(scale : str):
    if scale == "Solo":
        return 1
    elif scale == "Duo":
        return 2
    elif scale == "Trio":
        return 3
    else:
        return int(scale.replace("-man",""))

def get_scale_text(scale:int):
    if scale == 1:
        return "Solo"
    elif scale == 2:
        return "Duo"
    elif scale == 3:
        return "Trio"
    else:
        return f"{scale}-man"

def get_diary_difficulty(difficulty : int):
    if difficulty == 1:
        return "Easy"
    elif difficulty == 2:
        return "Medium"
    elif difficulty == 3:
        return "Hard"
    elif difficulty == 4:
        return "Elite"
    elif difficulty == 5:
        return "Master"
    else:
        return "Unknown"


class CoreUtil(commands.Cog):
    def __init__(self, bot):
        self.client = bot


def setup(bot):
    bot.add_cog(CoreUtil(bot))


