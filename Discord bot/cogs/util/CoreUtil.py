import asyncio
import functools
import hashlib
import hmac
import time
import traceback
from urllib.parse import quote
import aiohttp
import discord
from discord.ext import commands
import datetime
import requests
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

# Cloudflare R2, where the pictures of personal bests are stored
R2 = {name: (os.getenv(name) or "").strip() for name in ("r2_endpoint", "r2_key_id", "r2_secret_key")}
R2_BUCKET = "sanityimages"
PICTURE_URL = "https://sanity-images.sanityosrs.workers.dev/"  # shows the pictures, see cloudflare/pb-images-worker.js
R2_MISSING = [name for name, value in R2.items() if not value]

if R2_MISSING:
    if not TEST_MODE:
        raise RuntimeError(f"Missing in botsetup.env: {', '.join(R2_MISSING)}")
    print("TEST MODE: no R2 keys, pictures are not saved.")  # they keep their Discord address


def r2_upload(data, filename):
    """Puts a file in the R2 bucket. It signs the request itself (AWS Signature Version 4),
    so the server needs no extra package for it."""
    host = R2["r2_endpoint"].split("//")[-1].split("/")[0]
    path = f"/{R2_BUCKET}/{quote(filename, safe='')}"
    stamp = datetime.datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    scope = [stamp[:8], "auto", "s3", "aws4_request"]
    body_hash = hashlib.sha256(data).hexdigest()
    signed = "host;x-amz-content-sha256;x-amz-date"
    request = "\n".join(["PUT", path, "", f"host:{host}", f"x-amz-content-sha256:{body_hash}", f"x-amz-date:{stamp}", "",
                         signed, body_hash])
    to_sign = "\n".join(["AWS4-HMAC-SHA256", stamp, "/".join(scope), hashlib.sha256(request.encode()).hexdigest()])
    key = ("AWS4" + R2["r2_secret_key"]).encode()
    for part in scope:
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, to_sign.encode(), hashlib.sha256).hexdigest()

    answer = requests.put(f"https://{host}{path}", data=data, timeout=30, headers={
        "Content-Type": "image/png",
        "x-amz-content-sha256": body_hash,
        "x-amz-date": stamp,
        "Authorization": f"AWS4-HMAC-SHA256 Credential={R2['r2_key_id']}/{'/'.join(scope)}, SignedHeaders={signed}, Signature={signature}",
    })
    answer.raise_for_status()


def save_picture(url, filename):
    """Copies a picture from Discord to R2 and returns its new address. It tries 3 times.
    When that fails the picture keeps its Discord address, so the submission still goes through."""
    for attempt in range(1, 4):
        try:
            picture = requests.get(url, timeout=30)
            picture.raise_for_status()
            if not picture.content:
                raise ValueError("Discord sent an empty picture")
            r2_upload(picture.content, filename)
            return PICTURE_URL + filename
        except (requests.RequestException, ValueError) as error:
            print(f"ERROR: picture {filename} is not saved (try {attempt} of 3): {error}")
            if attempt < 3:
                time.sleep(2)
    return url


async def uploadfile(url, filename):
    if R2_MISSING:
        return url
    # In a thread, so the bot keeps answering while the picture is copied
    return await asyncio.get_running_loop().run_in_executor(None, save_picture, url, filename)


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


