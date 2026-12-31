import base64
import gzip
import hashlib
import os
import re
import struct
import time
import threading
import datetime
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request, session, redirect, url_for, send_from_directory
import requests
from functools import wraps
from datetime import timedelta
import mysql.connector
from flask_cors import CORS  # To allow cross-origin requests from your HTML file
import pathlib
import json

# Load environment variables from .env file
# Load environment variables from .env file
current_dir = pathlib.Path(__file__).parent
dotenv_path = current_dir / 'flask.env'
dotenv_path = dotenv_path.resolve()

if dotenv_path.exists():
    load_dotenv(dotenv_path)
    print(f"OK Loaded environment variables from: {dotenv_path}")
else:
    print(f"FAIL Warning: flask.env not found at {dotenv_path}")

flaskuser = os.getenv("flaskuser")
flaskpassword = os.getenv("flaskpassword")

# Discord OAuth Config
DISCORD_CLIENT_ID = os.getenv("DISCORD_CLIENT_ID")
DISCORD_CLIENT_SECRET = os.getenv("DISCORD_CLIENT_SECRET")
DISCORD_REDIRECT_URI = os.getenv("DISCORD_REDIRECT_URI")
DISCORD_BOT_TOKEN = os.getenv("DISCORD_BOT_TOKEN")
DISCORD_GUILD_ID = os.getenv("DISCORD_GUILD_ID")
COUNCIL_ROLE_IDS = os.getenv("COUNCIL_ROLE_IDS", "").split(",")

print(f"DISCORD_CLIENT_ID loaded: {DISCORD_CLIENT_ID is not None}")


# Flask app with custom template folder
parent_dir = current_dir.parent  # www/
template_folder = parent_dir / 'html'
app = Flask(__name__, template_folder=str(template_folder))

app.secret_key = os.getenv("SECRET_KEY", "change-this-secret-key")
app.config['SESSION_COOKIE_SECURE'] = False  # Set to True in production with HTTPS
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=7)

CORS(app, supports_credentials=True)

# Discord API endpoint
DISCORD_API_ENDPOINT = "https://discord.com/api/v10"

# MySQL Database Configuration for sanity2
DB_CONFIG = {
    'host': 'localhost',
    'user': f'{flaskuser}',
    'password': f'{flaskpassword}',
    'database': 'sanity2'
}

# MySQL Database Configuration for the new bingo schema
BINGO_DB_CONFIG = {
    'host': 'localhost',
    'user': f'{flaskuser}',
    'password': f'{flaskpassword}',
    'database': 'sanitybingo'
}


# --- TEAM LOGO UPLOADS ---
TEAM_IMAGE_DIR = os.path.join(current_dir, 'uploads', 'team_images')
ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
MAX_UPLOAD_SIZE = 5 * 1024 * 1024  # 5 MB

# --- TEAM ICONS ---
# The tiny picture next to a player's rank in the game's chat. The Builder makes it, the RuneLite plugin shows it.
# The same sizes are in teamIcons.js of the bingo site and in ClanWebsite.java of the plugin.
TEAM_ICON_WIDTH = 19
TEAM_ICON_HEIGHT = 13
TEAM_ICON_MAX_BYTES = 4096


# --- WISEOLDMAN KC SYNC ---

WOM_API_BASE = "https://api.wiseoldman.net/v2"
WOM_SYNC_LOCK_NAME = "sanity_bingo_wom_sync"
WOM_SYNC_INTERVAL_SECONDS = 60 * 60

# WiseOldMan boss metrics. New bosses don't have to be added here: _get_boss_list
# also reads WiseOldMan's own list once a day. This one is the backup, and holds
# the bosses without EHB (Tempoross, Wintertodt, Zalcano), which theirs leaves out.
WOM_BOSS_METRICS = [
    'abyssal_sire', 'alchemical_hydra', 'amoxliatl', 'araxxor', 'artio', 'barrows_chests',
    'brutus', 'bryophyta', 'callisto', 'calvarion', 'cerberus', 'chambers_of_xeric',
    'chambers_of_xeric_challenge_mode', 'chaos_elemental', 'chaos_fanatic', 'commander_zilyana',
    'corporeal_beast', 'crazy_archaeologist', 'dagannoth_prime', 'dagannoth_rex',
    'dagannoth_supreme', 'deranged_archaeologist', 'doom_of_mokhaiotl', 'duke_sucellus',
    'general_graardor', 'giant_mole', 'grotesque_guardians', 'hespori', 'kalphite_queen',
    'king_black_dragon', 'kraken', 'kreearra', 'kril_tsutsaroth', 'lunar_chests', 'mad_angel',
    'maggot_king', 'mimic', 'nex', 'nightmare', 'phosanis_nightmare', 'obor', 'phantom_muspah',
    'sarachnis', 'scorpia', 'scurrius', 'shellbane_gryphon', 'skotizo', 'sol_heredit', 'spindel',
    'tempoross', 'the_gauntlet', 'the_corrupted_gauntlet', 'the_fractured_archive',
    'the_hueycoatl', 'the_leviathan',
    'the_royal_titans', 'the_whisperer', 'theatre_of_blood', 'theatre_of_blood_hard_mode',
    'thermonuclear_smoke_devil', 'tombs_of_amascut', 'tombs_of_amascut_expert', 'tzkal_zuk',
    'tztok_jad', 'vardorvis', 'venenatis', 'vetion', 'vorkath', 'wintertodt', 'yama', 'zalcano',
    'zulrah',
]


def _title_case(metric):
    return metric.replace('_', ' ').title()


def _norm_name(s):
    """Lowercase and treat space/underscore interchangeably for name matching."""
    return ' '.join((s or '').lower().replace('_', ' ').split())


# Names the table starts with. After that the bingo admins change them in the Builder
# (Items & EHB). The bingo site has the same list in lib/bossNames.js, for when the API
# can't be reached.
BOSS_NAME_LINKS = [
    # (our name, other name for the same boss)
    ('General Graardor', 'Bandos'),
    ('Barrows', 'Barrows Chests'),
    ('Chambers of Xeric CM', 'Chambers of Xeric Challenge Mode'),
    ('The Corrupted Gauntlet', 'Corrupted gaunlet'),
    ('Dagannoth Kings', 'Dagganoth Kings'),
    ('Delve', 'Doom of Mokhaiotl'),
    ('Duke Sucellus', 'Duke'),
    ('The Leviathan', 'Levi'),
    ('Moons of Peril', 'Lunar Chests'),
    ('Moons of Peril', 'Perilous Moons'),
    ('Moons of Peril', 'Perlous Moons'),
    ('Theatre of Blood HM', 'Theatre of Blood Hard Mode'),
    ('Vardorvis', 'Vard'),
    ('The Whisperer', 'Whisp'),
]
BOSS_NAME_GROUPS = [
    # (group, boss in the group). The group counts the kills of all its bosses.
    ('Dagannoth Kings', 'Dagannoth Prime'),
    ('Dagannoth Kings', 'Dagannoth Rex'),
    ('Dagannoth Kings', 'Dagannoth Supreme'),
]


def _boss_letters(name):
    """The same for "Kree arra", "Kree'arra" and "kreearra"."""
    words = re.sub(r'[^a-z0-9]+', ' ', (name or '').lower()).split()
    if len(words) > 1 and words[0] == 'the':
        words = words[1:]
    return ''.join(words)


def _get_boss_names(cursor):
    """All linked boss names. Makes and fills the table the first time. Needs a dictionary cursor."""
    cursor.execute("SHOW TABLES LIKE 'bingo_boss_names'")
    if not cursor.fetchall():
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_boss_names (
                boss_name VARCHAR(100) NOT NULL,
                other_name VARCHAR(100) NOT NULL,
                is_group TINYINT NOT NULL DEFAULT 0,
                PRIMARY KEY (boss_name, other_name)
            )
        """)
        cursor.executemany(
            "INSERT IGNORE INTO bingo_boss_names (boss_name, other_name, is_group) VALUES (%s, %s, %s)",
            [(boss, other, 0) for boss, other in BOSS_NAME_LINKS]
            + [(group, boss, 1) for group, boss in BOSS_NAME_GROUPS])
        cursor.execute("COMMIT")
    cursor.execute("SELECT boss_name, other_name, is_group FROM bingo_boss_names "
                   "ORDER BY is_group, boss_name, other_name")
    return cursor.fetchall()


def _add_boss_pictures(cursor, tiles):
    """Sets image_url of every tile, also when the picture is saved under another name of the boss."""
    try:
        links = _get_boss_names(cursor)
    except mysql.connector.Error as err:
        print(f"Could not read the boss names: {err}")
        links = []
    ours = {_boss_letters(r['other_name']): _boss_letters(r['boss_name']) for r in links if not r['is_group']}

    def key(name):
        letters = _boss_letters(name)
        return ours.get(letters, letters)

    cursor.execute("SELECT bossName, bossImageUrl FROM bingo_bossImages ORDER BY id DESC")
    pictures = {key(r['bossName']): r['bossImageUrl'] for r in cursor.fetchall() if r['bossImageUrl']}
    for tile in tiles:
        tile['image_url'] = pictures.get(key(tile.get('task_name') or tile.get('text')))
    return tiles


# The WiseOldMan API key is optional: set WOM_API_KEY in flask.env. Without a key,
# or if it is refused, everything still works, only slower. WiseOldMan allows 20
# requests a minute without a key and 100 with one. Background jobs stay below
# that, so the website and the bot can still ask something too.
_wom_key = {"key": (os.getenv('WOM_API_KEY') or '').strip()}
WOM_PACE_SECONDS = 4
WOM_PACE_SECONDS_WITH_KEY = 0.8
_wom_pace_lock = threading.Lock()
_wom_pace = {"next": 0}


def _wom_get(url, timeout=30):
    headers = {'Content-Type': 'application/json', 'User-Agent': 'SanityBingo/1.0'}
    key = _wom_key["key"]
    if not key:
        return requests.get(url, headers=headers, timeout=timeout)

    resp = requests.get(url, headers={**headers, 'x-api-key': key}, timeout=timeout)
    if resp.status_code == 403:
        resp = requests.get(url, headers=headers, timeout=timeout)
        if resp.status_code != 403:  # so it was the key: don't use it again until the next restart
            print("WiseOldMan refused WOM_API_KEY from flask.env, going on without a key")
            _wom_key["key"] = ''
    return resp


def _wom_pace_seconds():
    return WOM_PACE_SECONDS_WITH_KEY if _wom_key["key"] else WOM_PACE_SECONDS


def _wom_get_paced(url, timeout=20):
    """_wom_get for background jobs with many requests: takes turns, and waits if WiseOldMan says it's too much."""
    for attempt in range(3):
        with _wom_pace_lock:
            time.sleep(max(0, _wom_pace["next"] - time.time()))
            _wom_pace["next"] = time.time() + _wom_pace_seconds()
        resp = _wom_get(url, timeout=timeout)
        if resp.status_code != 429 or attempt == 2:
            return resp
        reset = resp.headers.get('ratelimit-reset', '')
        time.sleep(min(int(reset), 60) + 1 if reset.isdigit() else 60)


def _fetch_competition(wom_id):
    """Resolve a competition ID to its full competition payload (incl. groupId)."""
    resp = _wom_get(f"{WOM_API_BASE}/competitions/{wom_id}")
    if resp.status_code != 200:
        return None
    try:
        return resp.json()
    except ValueError:
        return None


_wom_boss_cache = {"next_check": 0, "bosses": []}


def _get_wom_bosses():
    """
    Every boss WiseOldMan has an EHB rate for, so new bosses are found without
    a code change. Asked once a day. If it fails, the last list is kept and it
    is asked again after 10 minutes.
    """
    if time.time() < _wom_boss_cache["next_check"]:
        return _wom_boss_cache["bosses"]

    wait = 10 * 60
    try:
        resp = _wom_get(f"{WOM_API_BASE}/efficiency/rates?metric=ehb&type=main", timeout=8)
        if resp.status_code == 200:
            # These become column names, so only accept plain metric names.
            bosses = [r['boss'] for r in resp.json() if re.fullmatch(r'[a-z0-9_]{1,64}', r['boss'])]
            if bosses:
                _wom_boss_cache["bosses"] = bosses
                wait = 24 * 60 * 60
    except (requests.RequestException, ValueError, KeyError, TypeError) as err:
        print(f"Could not read the boss list from WiseOldMan: {err}")

    _wom_boss_cache["next_check"] = time.time() + wait
    return _wom_boss_cache["bosses"]


def _get_boss_list():
    """Our WOM boss list, WiseOldMan's own list, and any boss already tracked in the DB or mapping."""
    bosses = list(WOM_BOSS_METRICS)
    bosses += [b for b in _get_wom_bosses() if b not in bosses]
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cur = conn.cursor()
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        for row in cur.fetchall():
            if row[0] != 'RSN' and row[0] not in bosses:
                bosses.append(row[0])
        cur.close()
        conn.close()
    except mysql.connector.Error:
        pass
    try:
        conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        cur = conn.cursor()
        cur.execute("SELECT wom_metric FROM bingo_boss_mapping")
        for row in cur.fetchall():
            if row[0] not in bosses:
                bosses.append(row[0])
        cur.close()
        conn.close()
    except mysql.connector.Error:
        pass
    return bosses


def _fetch_competition_csv(wom_id, metric):
    """Fetch the participants CSV for a single boss metric. Returns text or None."""
    url = f"{WOM_API_BASE}/competitions/{wom_id}/csv?table=participants&metric={metric}"
    for attempt in range(2):
        try:
            resp = _wom_get_paced(url)
            if resp.status_code == 200:
                return resp.text
            # 404 means this metric simply has no competition data; don't retry.
            if resp.status_code == 404:
                return None
        except requests.RequestException:
            pass
    return None


def _parse_boss_csv(text):
    """Parse (Rank,Username,Team,Start,End,Gained,Last Updated) -> [(rsn, gained)]."""
    rows = []
    for line in text.split('\n')[1:]:
        line = line.strip()
        if not line:
            continue
        parts = line.split(',')
        if len(parts) < 6:
            continue
        rsn = parts[1].strip()
        try:
            gained = int(float(parts[5].strip()))
        except (ValueError, IndexError):
            continue
        if gained > 0:
            rows.append((rsn, gained))
    return rows


def _ensure_boss_columns(boss_metrics):
    """Add any missing boss columns to sanity2.bingobosskc. Returns count added."""
    conn = mysql.connector.connect(**DB_CONFIG)
    added = 0
    try:
        cur = conn.cursor()
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        existing = {row[0] for row in cur.fetchall()}
        for metric in boss_metrics:
            if metric not in existing:
                cur.execute(f"ALTER TABLE sanity2.bingobosskc ADD COLUMN `{metric}` INT DEFAULT 0")
                added += 1
        conn.commit()
    finally:
        conn.close()
    return added


def _ensure_boss_mapping(boss_metrics):
    """Add missing WiseOldMan -> boss name mapping entries with a title-cased default."""
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS bingo_boss_mapping (
                wom_metric VARCHAR(64) PRIMARY KEY,
                boss_name VARCHAR(100) NOT NULL
            )
        """)
        cur.execute("SELECT wom_metric FROM bingo_boss_mapping")
        existing = {row[0] for row in cur.fetchall()}
        for metric in boss_metrics:
            if metric not in existing:
                cur.execute(
                    "INSERT INTO bingo_boss_mapping (wom_metric, boss_name) VALUES (%s, %s)",
                    (metric, _title_case(metric))
                )
        conn.commit()
    finally:
        conn.close()


def _write_kc(gains_by_rsn, fetched_bosses=None):
    """
    Zero the re-fetched boss columns then write the latest gains into
    sanity2.bingobosskc. Only zero bosses that were actually re-fetched, so a
    partial sync (e.g. a rate-limited CSV request) doesn't wipe untouched bosses.
    Returns (players, cells).
    """
    conn = mysql.connector.connect(**DB_CONFIG)
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        boss_columns = [row['Field'] for row in cur.fetchall() if row['Field'] != 'RSN']

        # Zero only the bosses that were re-fetched (or all if unspecified).
        zero_targets = fetched_bosses if fetched_bosses is not None else boss_columns
        zero_targets = [c for c in zero_targets if c in boss_columns]
        if zero_targets:
            zero_sql = ', '.join(f"`{c}` = 0" for c in zero_targets)
            cur.execute(f"UPDATE sanity2.bingobosskc SET {zero_sql}")

        players = 0
        cells = 0
        for rsn, gains in gains_by_rsn.items():
            cur.execute("SELECT RSN FROM sanity2.bingobosskc WHERE RSN = %s", (rsn,))
            if not cur.fetchone():
                cur.execute("INSERT INTO sanity2.bingobosskc (RSN) VALUES (%s)", (rsn,))

            for boss, g in gains.items():
                if boss in boss_columns:
                    cur.execute(f"UPDATE sanity2.bingobosskc SET `{boss}` = %s WHERE RSN = %s", (g, rsn))
                    cells += 1
            players += 1

        conn.commit()
        return players, cells
    finally:
        conn.close()


def _snapshot_kc(event_id):
    """
    Capture the current sanity2.bingobosskc gains into bingo_kc_snapshots so
    EHB-over-time can be charted later. Skips the insert when the data is
    unchanged since the last snapshot. Returns True when a row was written.
    """
    conn = mysql.connector.connect(**DB_CONFIG)
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        boss_columns = [row['Field'] for row in cur.fetchall() if row['Field'] != 'RSN']
        cur.execute("SELECT * FROM sanity2.bingobosskc")
        data = {}
        for row in cur.fetchall():
            rsn = row.get('RSN')
            if not rsn:
                continue
            gains = {}
            for col in boss_columns:
                val = int(row.get(col) or 0)
                if val > 0:
                    gains[col] = val
            if gains:
                data[rsn] = gains
    finally:
        conn.close()

    serialized = json.dumps(data, sort_keys=True)

    bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = bingo_conn.cursor(dictionary=True)
        cur.execute("""
            CREATE TABLE IF NOT EXISTS bingo_kc_snapshots (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                snapshot_time DATETIME NOT NULL,
                data LONGTEXT NOT NULL,
                INDEX idx_event_time (event_id, snapshot_time)
            )
        """)
        cur.execute(
            "SELECT data FROM bingo_kc_snapshots WHERE event_id = %s ORDER BY id DESC LIMIT 1",
            (event_id,)
        )
        last = cur.fetchone()
        if last and last.get('data') == serialized:
            return False
        cur.execute(
            "INSERT INTO bingo_kc_snapshots (event_id, snapshot_time, data) VALUES (%s, %s, %s)",
            (event_id, datetime.datetime.now(), serialized)
        )
        bingo_conn.commit()
        return True
    finally:
        bingo_conn.close()


def _log_sync(event_id, status, message, players=0, cells=0, added_bosses=0):
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS bingo_wom_sync_log (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT,
                finished_at DATETIME,
                status VARCHAR(20),
                message TEXT,
                players INT DEFAULT 0,
                cells INT DEFAULT 0,
                added_bosses INT DEFAULT 0
            )
        """)
        cur.execute(
            "INSERT INTO bingo_wom_sync_log (event_id, finished_at, status, message, players, cells, added_bosses) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (event_id, datetime.datetime.now(), status, message, players, cells, added_bosses)
        )
        conn.commit()
    finally:
        conn.close()


def _get_last_sync(event_id):
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("""
            CREATE TABLE IF NOT EXISTS bingo_wom_sync_log (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT,
                finished_at DATETIME,
                status VARCHAR(20),
                message TEXT,
                players INT DEFAULT 0,
                cells INT DEFAULT 0,
                added_bosses INT DEFAULT 0
            )
        """)
        cur.execute(
            "SELECT * FROM bingo_wom_sync_log WHERE event_id = %s ORDER BY id DESC LIMIT 1",
            (event_id,)
        )
        return cur.fetchone()
    finally:
        conn.close()


def sync_wom_kc(event_id=None):
    """
    Fetch boss KC gains for an event's WiseOldMan competition and update
    sanity2.bingobosskc. Fetches one boss at a time via the competition CSV
    endpoint, and auto-adds any new boss columns + mapping entries.
    Takes about 5 minutes (1 with an API key), so never call this directly from a web request.

    Returns a dict with keys: ok, message, players, cells, added_bosses.
    """
    result = {"ok": False, "message": "", "players": 0, "cells": 0, "added_bosses": 0}

    # Resolve the event (and its wom_id).
    bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = bingo_conn.cursor(dictionary=True)
        if event_id:
            cur.execute("SELECT id, name, wom_id, start_date, end_date, is_active FROM bingo_events WHERE id = %s", (event_id,))
        else:
            cur.execute("SELECT id, name, wom_id, start_date, end_date, is_active FROM bingo_events WHERE is_active = 1 ORDER BY id DESC LIMIT 1")
        event = cur.fetchone()
        cur.close()
    finally:
        bingo_conn.close()

    if not event or not event.get('wom_id'):
        result["message"] = "No event with a WiseOldMan competition ID found. Set it in Edit Event first."
        return result

    wom_id = event['wom_id']
    boss_list = _get_boss_list()

    gains_by_rsn = {}
    fetched_bosses_list = []
    failed_in_a_row = 0
    for boss in boss_list:
        text = _fetch_competition_csv(wom_id, boss)
        if text is None:
            failed_in_a_row += 1
            if failed_in_a_row == 5:
                break  # wrong competition ID or WiseOldMan is down: keep what we have
            continue
        failed_in_a_row = 0
        fetched_bosses_list.append(boss)
        for rsn, gained in _parse_boss_csv(text):
            gains_by_rsn.setdefault(rsn, {})[boss] = gained

    fetched_bosses = len(fetched_bosses_list)

    if fetched_bosses == 0:
        result["message"] = f"Could not fetch any boss data for competition {wom_id}. Is the ID correct?"
        return result

    added = _ensure_boss_columns(boss_list)
    _ensure_boss_mapping(boss_list)
    result["added_bosses"] = added

    players, cells = _write_kc(gains_by_rsn, fetched_bosses_list)
    _snapshot_kc(event['id'])
    result.update({
        "ok": True,
        "players": players,
        "cells": cells,
        "message": f"Synced {players} players, {cells} boss KC updates from {fetched_bosses} bosses" + (f", added {added} new boss(es)" if added else ""),
    })
    return result


def _get_events_due_for_sync():
    """Return events that should be auto-synced: active flag OR now within window."""
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT id, name, wom_id, start_date, end_date, is_active FROM bingo_events WHERE wom_id IS NOT NULL AND wom_id > 0")
        events = cur.fetchall()
    finally:
        conn.close()

    now = datetime.datetime.now()
    due = []
    for e in events:
        in_window = False
        try:
            if e['start_date'] and e['end_date']:
                in_window = e['start_date'] <= now <= e['end_date']
        except TypeError:
            pass
        if e['is_active'] == 1 or in_window:
            due.append(e)
    return due


def _run_sync_with_lock(event_id):
    """
    Acquire a MySQL advisory lock so only one gunicorn worker syncs at a time.
    Returns the sync result dict.
    """
    lock_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = lock_conn.cursor()
        cur.execute("SELECT GET_LOCK(%s, 1)", (WOM_SYNC_LOCK_NAME,))
        acquired = cur.fetchone()[0]
        cur.close()
        if not acquired:
            return {"ok": False, "skipped": True, "message": "Another worker is syncing right now."}
        try:
            return sync_wom_kc(event_id)
        finally:
            release_cur = lock_conn.cursor()
            release_cur.execute("SELECT RELEASE_LOCK(%s)", (WOM_SYNC_LOCK_NAME,))
            release_cur.fetchone()  # unread, this makes close() fail and the sync is never logged
            release_cur.close()
    finally:
        lock_conn.close()


def _wom_scheduler_loop():
    """Background thread: sync KC hourly for every active event."""
    while True:
        time.sleep(60)
        try:
            for event in _get_events_due_for_sync():
                event_id = event['id']
                last = _get_last_sync(event_id)
                if last and last.get('finished_at'):
                    delta = (datetime.datetime.now() - last['finished_at']).total_seconds()
                    if delta < WOM_SYNC_INTERVAL_SECONDS:
                        continue
                result = _run_sync_with_lock(event_id)
                if result.get('skipped'):
                    continue
                _log_sync(
                    event_id,
                    'ok' if result.get('ok') else 'error',
                    result.get('message', ''),
                    result.get('players', 0),
                    result.get('cells', 0),
                    result.get('added_bosses', 0),
                )
                print(f"[WOM sync] event {event_id}: {result.get('message')}")
        except Exception as err:
            import traceback
            traceback.print_exc()
            print(f"[WOM sync] scheduler error: {err}")


_scheduler_thread = threading.Thread(target=_wom_scheduler_loop, daemon=True)
_scheduler_thread.start()


# --- AUTHENTICATION DECORATORS AND HELPER FUNCTIONS ---

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'discord_user' not in session:
            return jsonify({"error": "Authentication required"}), 401
        return f(*args, **kwargs)

    return decorated_function


def council_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'discord_user' not in session:
            return jsonify({"error": "Authentication required"}), 401
        if not session.get('is_council', False):
            return jsonify({"error": "Council permissions required"}), 403
        return f(*args, **kwargs)

    return decorated_function


# Bingo routes ask Discord for the member's roles again after this many seconds, so
# someone who gets or loses the bingo-admin role doesn't have to log in again.
ROLE_CHECK_SECONDS = 300
_member_roles = {}  # Discord user id -> (time of the check, role ids)


def get_member_roles(user_id):
    cached = _member_roles.get(user_id)
    if cached and time.time() - cached[0] < ROLE_CHECK_SECONDS:
        return cached[1]
    try:
        roles = get_user_guild_member(user_id).get('roles', [])
    except requests.RequestException as err:
        if err.response is not None and err.response.status_code == 404:
            roles = []  # no longer in the Discord server
        elif cached:
            return cached[1]  # Discord can't be reached: keep the last known roles
        else:
            raise
    _member_roles[user_id] = (time.time(), roles)
    return roles


def get_bingo_admin_role_ids():
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("SELECT discordRoleId FROM sanity2.roles WHERE bingoAdmin = 1")
        return {str(row[0]) for row in cursor.fetchall()}
    except mysql.connector.Error as err:
        # Without the bingoAdmin column (roles_setup.sql) only council has access.
        print(f"Error reading the bingo admin roles: {err}")
        return set()
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


def has_bingo_access(user_id):
    """Council, or a role with bingoAdmin = 1 in sanity2.roles."""
    roles = get_member_roles(user_id)
    return check_council_role({'roles': roles}) or bool(get_bingo_admin_role_ids().intersection(roles))


def bingo_admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'discord_user' not in session:
            return jsonify({"error": "You are not logged in anymore. Log in again in another tab, then try once more."}), 401
        try:
            allowed = has_bingo_access(session['discord_user']['id'])
        except requests.RequestException as err:
            print(f"Error checking Discord roles: {err}")
            return jsonify({"error": "Could not check your Discord roles. Try again in a minute."}), 503
        if not allowed:
            return jsonify({"error": "You need the council or bingo-admin role in Discord."}), 403
        return f(*args, **kwargs)

    return decorated_function


def exchange_code(code):
    data = {
        'client_id': DISCORD_CLIENT_ID,
        'client_secret': DISCORD_CLIENT_SECRET,
        'grant_type': 'authorization_code',
        'code': code,
        'redirect_uri': DISCORD_REDIRECT_URI
    }
    headers = {'Content-Type': 'application/x-www-form-urlencoded'}
    response = requests.post(f'{DISCORD_API_ENDPOINT}/oauth2/token', data=data, headers=headers)
    response.raise_for_status()
    return response.json()


def get_user_info(access_token):
    headers = {'Authorization': f'Bearer {access_token}'}
    response = requests.get(f'{DISCORD_API_ENDPOINT}/users/@me', headers=headers)
    response.raise_for_status()
    return response.json()


def get_user_guild_member(user_id):
    headers = {'Authorization': f'Bot {DISCORD_BOT_TOKEN}'}
    response = requests.get(
        f'{DISCORD_API_ENDPOINT}/guilds/{DISCORD_GUILD_ID}/members/{user_id}',
        headers=headers,
        timeout=10
    )
    response.raise_for_status()
    return response.json()


def check_council_role(member_data):
    user_roles = member_data.get('roles', [])
    return any(role_id in COUNCIL_ROLE_IDS for role_id in user_roles)


# --- DISCORD OAUTH ROUTES ---

# Pages that may be opened after the login. Without one of these: the admin page.
LOGIN_RETURN_PAGES = {'builder': '/bingo/builder', 'board': '/bingo/board'}


@app.route('/auth/login')
def discord_login():
    # Discord sends the state back unchanged to /auth/callback
    next_page = request.args.get('next')
    state = f"&state={next_page}" if next_page in LOGIN_RETURN_PAGES else ""
    discord_login_url = (
        f"{DISCORD_API_ENDPOINT}/oauth2/authorize?"
        f"client_id={DISCORD_CLIENT_ID}&"
        f"redirect_uri={DISCORD_REDIRECT_URI}&"
        f"response_type=code&"
        f"scope=identify"
        f"{state}"
    )
    return redirect(discord_login_url)


@app.route('/auth/callback')
def discord_callback():
    code = request.args.get('code')
    if not code:
        return jsonify({"error": "No code provided"}), 400

    try:
        token_data = exchange_code(code)
        access_token = token_data['access_token']
        user_info = get_user_info(access_token)
        user_id = user_info['id']
        member_data = get_user_guild_member(user_id)
        is_council = check_council_role(member_data)
        _member_roles[user_id] = (time.time(), member_data.get('roles', []))

        session.permanent = True
        session['discord_user'] = {
            'id': user_id,
            'username': user_info['username'],
            'discriminator': user_info.get('discriminator', '0'),
            'avatar': user_info.get('avatar'),
            'global_name': user_info.get('global_name')
        }
        session['is_council'] = is_council
        session['access_token'] = access_token

        return_page = LOGIN_RETURN_PAGES.get(request.args.get('state'))
        if return_page:
            return redirect(return_page)
        if is_council:
            return redirect('/admin.html')
        else:
            return redirect('/?error=not_council')

    except Exception as e:
        print(f"OAuth error: {e}")
        return jsonify({"error": "Authentication failed"}), 500


@app.route('/auth/logout')
def logout():
    session.clear()
    return redirect('/')


@app.route('/auth/status')
def auth_status():
    if 'discord_user' not in session:
        return jsonify({"authenticated": False})

    return jsonify({
        "authenticated": True,
        "user": session['discord_user'],
        "is_council": session.get('is_council', False)
    })


@app.route('/api/bingo/access', methods=['GET'])
def get_bingo_access():
    """Tells the bingo builder page if this visitor may use it."""
    if 'discord_user' not in session:
        return jsonify({"authenticated": False, "allowed": False})
    user = session['discord_user']
    try:
        allowed = has_bingo_access(user['id'])
    except requests.RequestException as err:
        print(f"Error checking Discord roles: {err}")
        return jsonify({"error": "Could not check your Discord roles. Try again in a minute."}), 503
    return jsonify({
        "authenticated": True,
        "allowed": allowed,
        "name": user.get('global_name') or user['username']
    })


# --- ROLE ICONS ---

ROLE_ICONS_SECONDS = 600
_role_icons = {'time': 0, 'data': None}
_role_icons_lock = threading.Lock()


def _discord_bot_get(path):
    response = requests.get(
        f'{DISCORD_API_ENDPOINT}{path}',
        headers={'Authorization': f'Bot {DISCORD_BOT_TOKEN}'},
        timeout=10
    )
    response.raise_for_status()
    return response.json()


def _load_role_icons():
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("SELECT discordRoleId FROM sanity2.roles WHERE hasRoleIcon = 1")
        shown_ids = {str(row[0]) for row in cursor.fetchall()}
        cursor.execute("SELECT userId, displayName FROM sanity2.users")
        names = {str(row[0]): row[1] for row in cursor.fetchall()}
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()

    # Lowest role first, the same order as /profile
    roles = [r for r in _discord_bot_get(f'/guilds/{DISCORD_GUILD_ID}/roles') if r['id'] in shown_ids and r.get('icon')]
    roles.sort(key=lambda r: r['position'])

    members = {}
    after = 0
    while True:
        page = _discord_bot_get(f'/guilds/{DISCORD_GUILD_ID}/members?limit=1000&after={after}')
        for member in page:
            name = names.get(member['user']['id'])
            role_ids = [r['id'] for r in roles if r['id'] in member['roles']]
            if name and role_ids:
                members[name] = role_ids
        if len(page) < 1000:
            break
        after = page[-1]['user']['id']

    return {
        "roles": [{
            "id": r['id'],
            "name": r['name'],
            "icon": f"https://cdn.discordapp.com/role-icons/{r['id']}/{r['icon']}.png?size=64"
        } for r in roles],
        "members": members
    }


@app.route('/api/roleicons', methods=['GET'])
def get_role_icons():
    """The role icons that /profile shows (hasRoleIcon = 1 and an icon in Discord), and who has them."""
    with _role_icons_lock:
        if time.time() - _role_icons['time'] >= ROLE_ICONS_SECONDS:
            try:
                _role_icons['data'] = _load_role_icons()
                _role_icons['time'] = time.time()
            except (requests.RequestException, mysql.connector.Error) as err:
                print(f"Error loading the role icons: {err}")
                # Keep the old icons, and wait a minute before trying again
                _role_icons['time'] = time.time() - ROLE_ICONS_SECONDS + 60
        data = _role_icons['data']
    if data is None:
        return jsonify({"error": "Role icons are not available right now"}), 503
    return jsonify(data)


# --- ADMIN PANEL ROUTE ---

@app.route('/api/admin/drops', methods=['GET'])
@council_required
def get_drops():
    """
    Get drops with optional filtering and pagination
    Query params:
    - search: search by name
    - has_value: 'true' to show items with values, 'false' for NULL values
    - page: page number (default 1)
    - per_page: items per page (default 50, max 500)
    - sort: 'name', 'value', 'id' (default 'value')
    - order: 'asc' or 'desc' (default 'asc')
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # Get query parameters
        search = request.args.get('search', '').strip()
        has_value = request.args.get('has_value', '')
        page = max(1, int(request.args.get('page', 1)))
        per_page = min(500, max(10, int(request.args.get('per_page', 50))))
        sort_by = request.args.get('sort', 'value')
        order = request.args.get('order', 'asc')

        # Validate sort column
        valid_sorts = ['name', 'value', 'id']
        if sort_by not in valid_sorts:
            sort_by = 'value'

        # Validate order
        if order not in ['asc', 'desc']:
            order = 'asc'

        # Build WHERE clause
        where_conditions = []
        params = []

        if search:
            where_conditions.append("name LIKE %s")
            params.append(f"%{search}%")

        if has_value == 'true':
            where_conditions.append("value IS NOT NULL AND value > 0")
        elif has_value == 'false':
            where_conditions.append("(value IS NULL OR value = 0)")

        where_clause = " AND ".join(where_conditions) if where_conditions else "1=1"

        # Get total count
        count_query = f"SELECT COUNT(*) as total FROM sanity2.drops WHERE {where_clause}"
        cursor.execute(count_query, params)
        total = cursor.fetchone()['total']

        # Get paginated results
        offset = (page - 1) * per_page

        # Special sorting: NULL values and 0 values should come last when sorting by value DESC
        if sort_by == 'value':
            if order == 'desc':
                sort_clause = "CASE WHEN value IS NULL THEN 1 WHEN value = 0 THEN 1 ELSE 0 END, value DESC"
            else:
                # For ascending, prioritize items with values, then NULL/0 values
                sort_clause = "CASE WHEN value IS NULL OR value = 0 THEN 1 ELSE 0 END, value ASC"
        else:
            sort_clause = f"{sort_by} {order.upper()}"

        query = f"""
            SELECT id, name, value
            FROM sanity2.drops
            WHERE {where_clause}
            ORDER BY {sort_clause}
            LIMIT %s OFFSET %s
        """

        params.extend([per_page, offset])
        cursor.execute(query, params)
        drops = cursor.fetchall()

        return jsonify({
            'data': drops,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': total,
                'total_pages': (total + per_page - 1) // per_page
            }
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/drops/<int:drop_id>', methods=['PUT'])
@council_required
def update_drop(drop_id):
    """Update a drop value"""
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # Debug: Print what we're looking for
        print(f"Looking for drop_id: {drop_id}")

        # Validate value
        value = data.get('value')
        if value is not None:
            try:
                value = int(value)
            except (ValueError, TypeError):
                return jsonify({"error": "Value must be an integer or null"}), 400

        # Get the drop info FIRST - use correct query
        query = "SELECT name, value FROM sanity2.drops WHERE id = %s"
        cursor.execute(query, (drop_id,))
        drop_result = cursor.fetchone()

        # Debug: Check what we got
        print(f"Drop result: {drop_result}")

        if not drop_result:
            return jsonify({"error": "Drop not found"}), 404

        drop_name = drop_result['name']
        old_value = drop_result['value']

        # Update the drop
        update_query = "UPDATE sanity2.drops SET value = %s WHERE id = %s"
        cursor.execute(update_query, (value, drop_id))
        connection.commit()

        print(f"Updated {drop_name} from {old_value} to {value}")

        # Get Discord user ID from session
        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')

        # Try to create audit log (but don't fail if it doesn't work)
        if discord_user_id:
            try:
                # Format: ItemName:oldValue->newValue
                action_note = f"{drop_name}:{old_value if old_value is not None else 'NULL'}->{value if value is not None else 'NULL'}"

                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate) 
                    VALUES (%s, %s, %s, %s, NOW())
                """

                cursor.execute(audit_query, (discord_user_id, drop_name, 10, action_note))
                connection.commit()
                print(f"Audit log created for user {discord_user_id}")
            except mysql.connector.Error as audit_err:
                # Don't fail the update if audit logging fails
                print(f"Warning: Audit log failed: {audit_err}")
                # Still return success since the drop was updated

        return jsonify({"message": "Drop updated successfully", "name": drop_name})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Database error: {err}")
        return jsonify({"error": str(err)}), 500
    except Exception as e:
        if connection:
            connection.rollback()
        print(f"Unexpected error: {e}")
        return jsonify({"error": str(e)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# ============================================
# Updated bulk_update_drops endpoint
# ============================================

@app.route('/api/admin/drops/bulk-update', methods=['POST'])
@council_required
def bulk_update_drops():
    """Bulk update multiple drop values at once"""
    data = request.get_json()
    updates = data.get('updates', [])

    if not updates or not isinstance(updates, list):
        return jsonify({"error": "Invalid updates format"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        updated_count = 0
        updated_items = []

        for update in updates:
            drop_id = update.get('id')
            value = update.get('value')

            if drop_id is None:
                continue

            # Validate value
            if value is not None:
                try:
                    value = int(value)
                except (ValueError, TypeError):
                    continue

            # Get item name before updating
            cursor.execute("SELECT name FROM sanity2.drops WHERE id = %s", (drop_id,))
            result = cursor.fetchone()
            if not result:
                continue

            item_name = result['name']

            # Update the drop
            query = "UPDATE sanity2.drops SET value = %s WHERE id = %s"
            cursor.execute(query, (value, drop_id))

            if cursor.rowcount > 0:
                updated_count += 1
                updated_items.append(f"{item_name}:{value}")

        connection.commit()

        # Create audit log for bulk update
        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')

        if discord_user_id and updated_count > 0:
            # affectedUsers = comma-separated list of first few items
            affected_text = ', '.join([item.split(':')[0] for item in updated_items[:5]])
            if len(updated_items) > 5:
                affected_text += f' +{len(updated_items) - 5} more'

            # Truncate if needed (affectedUsers is varchar(1000))
            if len(affected_text) > 950:
                affected_text = affected_text[:950] + '...'

            # actionNote = summary of changes
            action_note = f"Bulk update: {updated_count} items"

            audit_query = """
                INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate) 
                VALUES (%s, %s, %s, %s, NOW())
            """

            try:
                cursor.execute(audit_query, (discord_user_id, affected_text, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Audit log error: {audit_err}")

        return jsonify({
            "message": f"Successfully updated {updated_count} drops",
            "updated_count": updated_count
        })

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/drops/stats', methods=['GET'])
@council_required
def get_drops_stats():
    """Get statistics about drops"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT 
                COUNT(*) as total_drops,
                COUNT(CASE WHEN value IS NOT NULL AND value > 0 THEN 1 END) as drops_with_value,
                COUNT(CASE WHEN value IS NULL OR value = 0 THEN 1 END) as drops_without_value,
                AVG(CASE WHEN value > 0 THEN value END) as avg_value,
                MAX(value) as max_value,
                MIN(CASE WHEN value > 0 THEN value END) as min_value
            FROM sanity2.drops
        """

        cursor.execute(query)
        stats = cursor.fetchone()

        return jsonify(stats)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()

@app.route('/admin')
def admin_panel():
    if 'discord_user' not in session:
        return redirect('/auth/login')
    if not session.get('is_council', False):
        return "Access Denied: Council permissions required", 403
    return render_template('admin.html')


# --- ADMIN API ENDPOINTS ---

@app.route('/api/admin/dairies', methods=['GET'])
@council_required
def get_admin_dairies():
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        query = "SELECT * FROM sanity2.dairies ORDER BY id"
        cursor.execute(query)
        dairies = cursor.fetchall()
        return jsonify(dairies)
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/dairies', methods=['POST'])
@council_required
def create_admin_dairy():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        query = "INSERT INTO sanity2.dairies (name, value, description) VALUES (%s, %s, %s)"
        cursor.execute(query, (data['name'], data['value'], data.get('description', '')))
        connection.commit()
        return jsonify({"message": "Dairy created", "id": cursor.lastrowid}), 201
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/dairies/<int:dairy_id>', methods=['PUT'])
@council_required
def update_admin_dairy(dairy_id):
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        query = "UPDATE sanity2.dairies SET name = %s, value = %s, description = %s WHERE id = %s"
        cursor.execute(query, (data['name'], data['value'], data.get('description', ''), dairy_id))
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"message": "Updated successfully"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/dairies/<int:dairy_id>', methods=['DELETE'])
@council_required
def delete_admin_dairy(dairy_id):
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        query = "DELETE FROM sanity2.dairies WHERE id = %s"
        cursor.execute(query, (dairy_id,))
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"message": "Deleted successfully"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/drop-values', methods=['GET'])
@council_required
def get_admin_drop_values():
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        query = "SELECT id, bossName, item, itemPoints, droprate, hoursToGetDrop FROM bingo_boss_items ORDER BY bossName, item"
        cursor.execute(query)
        items = cursor.fetchall()
        return jsonify(items)
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/drop-values/<int:item_id>', methods=['PUT'])
@council_required
def update_admin_drop_value(item_id):
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_event_items(connection)
        _keep_event_items(cursor)
        query = "UPDATE bingo_boss_items SET bossName=%s, item=%s, itemPoints=%s, droprate=%s, hoursToGetDrop=%s WHERE id=%s"
        cursor.execute(query, (
        data['bossName'], data['item'], data['itemPoints'], data['droprate'], data.get('hoursToGetDrop'), item_id))
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"message": "Updated successfully"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/bingowinners', methods=['GET'])
@council_required
def get_bingo_winners():
    """
    Get bingo winners with optional filtering and pagination
    Query params:
    - search: search by bingoName, teamName, or participants
    - page: page number (default 1)
    - per_page: items per page (default 50, max 500)
    - sort: 'bingoId', 'bingoName', 'teamName' (default 'bingoId')
    - order: 'asc' or 'desc' (default 'desc')
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        search = request.args.get('search', '').strip()
        page = max(1, int(request.args.get('page', 1)))
        per_page = min(500, max(10, int(request.args.get('per_page', 50))))
        sort_by = request.args.get('sort', 'bingoId')
        order = request.args.get('order', 'desc')

        valid_sorts = ['bingoId', 'bingoName', 'teamName']
        if sort_by not in valid_sorts:
            sort_by = 'bingoId'

        if order not in ['asc', 'desc']:
            order = 'desc'

        where_conditions = []
        params = []

        if search:
            where_conditions.append("(bingoName LIKE %s OR teamName LIKE %s OR participants LIKE %s)")
            like_term = f"%{search}%"
            params.extend([like_term, like_term, like_term])

        where_clause = " AND ".join(where_conditions) if where_conditions else "1=1"

        count_query = f"SELECT COUNT(*) as total FROM sanity2.bingoWinners WHERE {where_clause}"
        cursor.execute(count_query, params)
        total = cursor.fetchone()['total']

        offset = (page - 1) * per_page

        query = f"""
            SELECT bingoId, bingoName, teamName, participants
            FROM sanity2.bingoWinners
            WHERE {where_clause}
            ORDER BY {sort_by} {order.upper()}
            LIMIT %s OFFSET %s
        """

        params.extend([per_page, offset])
        cursor.execute(query, params)
        winners = cursor.fetchall()

        return jsonify({
            'data': winners,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': total,
                'total_pages': (total + per_page - 1) // per_page
            }
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/bingowinners', methods=['POST'])
@council_required
def create_bingo_winner():
    """Create a new bingo winner entry"""
    data = request.get_json()

    bingo_name = (data.get('bingoName') or '').strip()
    team_name = (data.get('teamName') or '').strip()
    participants = (data.get('participants') or '').strip()

    if not bingo_name or not team_name:
        return jsonify({"error": "bingoName and teamName are required"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """INSERT INTO sanity2.bingoWinners (bingoName, teamName, participants)
                   VALUES (%s, %s, %s)"""
        cursor.execute(query, (bingo_name, team_name, participants))
        connection.commit()
        new_id = cursor.lastrowid

        # Audit log (best-effort, doesn't fail the request)
        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Added bingo winner: {bingo_name} - {team_name}"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, team_name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Bingo winner created", "bingoId": new_id}), 201

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating bingo winner: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/bingowinners/<int:bingo_id>', methods=['PUT'])
@council_required
def update_bingo_winner(bingo_id):
    """Update an existing bingo winner entry"""
    data = request.get_json()

    bingo_name = (data.get('bingoName') or '').strip()
    team_name = (data.get('teamName') or '').strip()
    participants = (data.get('participants') or '').strip()

    if not bingo_name or not team_name:
        return jsonify({"error": "bingoName and teamName are required"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """UPDATE sanity2.bingoWinners
                   SET bingoName=%s, teamName=%s, participants=%s
                   WHERE bingoId=%s"""
        cursor.execute(query, (bingo_name, team_name, participants, bingo_id))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Bingo winner not found"}), 404

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Updated bingo winner #{bingo_id}: {bingo_name} - {team_name}"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, team_name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Bingo winner updated successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating bingo winner: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/bingowinners/<int:bingo_id>', methods=['DELETE'])
@council_required
def delete_bingo_winner(bingo_id):
    """Delete a bingo winner entry"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.bingoWinners WHERE bingoId = %s", (bingo_id,))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Bingo winner not found"}), 404

        return jsonify({"message": "Bingo winner deleted successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error deleting bingo winner: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/ranks', methods=['GET'])
@council_required
def get_ranks():
    """
    Get all ranks, ordered by pointRequirement (mirrors clan rank progression)
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT id, name, pointRequirement, diaryPointRequirement,
                   masterDiaryRequirement, maintenancePoints, discordRoleId
            FROM sanity2.ranks
            ORDER BY id ASC
        """
        cursor.execute(query)
        ranks = cursor.fetchall()

        # discordRoleId is a bigint (Discord snowflake) that can exceed JavaScript's
        # safe integer range, so send it as a string to avoid precision loss when
        # the browser parses the JSON.
        for rank in ranks:
            if rank.get('discordRoleId') is not None:
                rank['discordRoleId'] = str(rank['discordRoleId'])

        return jsonify({'data': ranks})

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/ranks', methods=['GET'])
def get_public_ranks():
    """
    Public endpoint: returns rank names, point requirements, diary/master diary
    requirements and maintenance points for the ranks page.
    Ordered by id DESC so the highest rank is listed first.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT id, name, pointRequirement, diaryPointRequirement,
                   masterDiaryRequirement, maintenancePoints
            FROM sanity2.ranks
            ORDER BY id DESC
        """
        cursor.execute(query)
        ranks = cursor.fetchall()

        return jsonify({'data': ranks})

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/ranks', methods=['POST'])
@council_required
def create_rank():
    """Create a new rank"""
    data = request.get_json()

    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({"error": "name is required"}), 400

    def to_int_or_none(value, default=None):
        if value is None or value == '':
            return default
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    rank_id = data.get('id')
    point_requirement = to_int_or_none(data.get('pointRequirement'))
    diary_point_requirement = to_int_or_none(data.get('diaryPointRequirement'), 0)
    master_diary_requirement = to_int_or_none(data.get('masterDiaryRequirement'), 0)
    maintenance_points = to_int_or_none(data.get('maintenancePoints'), 0)
    discord_role_id = to_int_or_none(data.get('discordRoleId'))

    if rank_id is None or rank_id == '':
        return jsonify({"error": "id is required"}), 400
    try:
        rank_id = int(rank_id)
    except (ValueError, TypeError):
        return jsonify({"error": "id must be an integer"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """INSERT INTO sanity2.ranks
                   (id, name, pointRequirement, diaryPointRequirement, masterDiaryRequirement, maintenancePoints, discordRoleId)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)"""
        cursor.execute(query, (rank_id, name, point_requirement, diary_point_requirement,
                                master_diary_requirement, maintenance_points, discord_role_id))
        connection.commit()

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Added rank: {name} (id {rank_id})"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Rank created", "id": rank_id}), 201

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating rank: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/ranks/<rank_id>', methods=['PUT'])
@council_required
def update_rank(rank_id):
    """Update an existing rank"""
    try:
        rank_id = int(rank_id)
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid rank id"}), 400

    data = request.get_json()

    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({"error": "name is required"}), 400

    def to_int_or_none(value, default=None):
        if value is None or value == '':
            return default
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    point_requirement = to_int_or_none(data.get('pointRequirement'))
    diary_point_requirement = to_int_or_none(data.get('diaryPointRequirement'), 0)
    master_diary_requirement = to_int_or_none(data.get('masterDiaryRequirement'), 0)
    maintenance_points = to_int_or_none(data.get('maintenancePoints'), 0)
    discord_role_id = to_int_or_none(data.get('discordRoleId'))

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """UPDATE sanity2.ranks
                   SET name=%s, pointRequirement=%s, diaryPointRequirement=%s,
                       masterDiaryRequirement=%s, maintenancePoints=%s, discordRoleId=%s
                   WHERE id=%s"""
        cursor.execute(query, (name, point_requirement, diary_point_requirement,
                                master_diary_requirement, maintenance_points, discord_role_id, rank_id))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Rank not found"}), 404

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Updated rank #{rank_id}: {name}"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Rank updated successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating rank: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/ranks/<rank_id>', methods=['DELETE'])
@council_required
def delete_rank(rank_id):
    """Delete a rank"""
    try:
        rank_id = int(rank_id)
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid rank id"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.ranks WHERE id = %s", (rank_id,))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Rank not found"}), 404

        return jsonify({"message": "Rank deleted successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error deleting rank: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/bosses', methods=['GET'])
@council_required
def get_admin_bosses():
    """Get all bosses (id, name) for use in dropdowns/lookups in the admin panel"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name FROM sanity2.bosses ORDER BY name")
        bosses = cursor.fetchall()
        return jsonify({'data': bosses})
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/diarytimes', methods=['GET'])
@council_required
def get_admin_diary_times():
    """
    Get all diary times, ordered by diaryId
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT dt.diaryId, dt.bossId, b.name AS bossName, dt.scale, dt.maxDifficulty,
                   dt.timeEasy, dt.timeMedium, dt.timeHard, dt.timeElite, dt.timeMaster
            FROM sanity2.diarytimes dt
            LEFT JOIN sanity2.bosses b ON b.id = dt.bossId
            ORDER BY dt.diaryId ASC
        """
        cursor.execute(query)
        diary_times = cursor.fetchall()

        return jsonify({'data': diary_times})

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/diarytimes', methods=['POST'])
@council_required
def create_diary_time():
    """Create a new diary time entry"""
    data = request.get_json()

    def to_int_or_none(value, default=None):
        if value is None or value == '':
            return default
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    diary_id = data.get('diaryId')
    boss_id = data.get('bossId')

    if diary_id is None or diary_id == '':
        return jsonify({"error": "diaryId is required"}), 400
    if boss_id is None or boss_id == '':
        return jsonify({"error": "bossId is required"}), 400

    try:
        diary_id = int(diary_id)
        boss_id = int(boss_id)
    except (ValueError, TypeError):
        return jsonify({"error": "diaryId and bossId must be integers"}), 400

    scale = to_int_or_none(data.get('scale'))
    max_difficulty = to_int_or_none(data.get('maxDifficulty'))
    time_easy = (data.get('timeEasy') or '0').strip()
    time_medium = (data.get('timeMedium') or '0').strip()
    time_hard = (data.get('timeHard') or '0').strip()
    time_elite = (data.get('timeElite') or '0').strip()
    time_master = (data.get('timeMaster') or '0').strip()

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """INSERT INTO sanity2.diarytimes
                   (diaryId, bossId, scale, maxDifficulty, timeEasy, timeMedium, timeHard, timeElite, timeMaster)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)"""
        cursor.execute(query, (diary_id, boss_id, scale, max_difficulty,
                                time_easy, time_medium, time_hard, time_elite, time_master))
        connection.commit()

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Added diary time entry: diaryId {diary_id} (boss {boss_id})"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, str(diary_id), 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Diary time created", "diaryId": diary_id}), 201

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating diary time: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/diarytimes/<int:diary_id>', methods=['PUT'])
@council_required
def update_diary_time(diary_id):
    """Update an existing diary time entry"""
    data = request.get_json()

    def to_int_or_none(value, default=None):
        if value is None or value == '':
            return default
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    boss_id = data.get('bossId')
    if boss_id is None or boss_id == '':
        return jsonify({"error": "bossId is required"}), 400
    try:
        boss_id = int(boss_id)
    except (ValueError, TypeError):
        return jsonify({"error": "bossId must be an integer"}), 400

    scale = to_int_or_none(data.get('scale'))
    max_difficulty = to_int_or_none(data.get('maxDifficulty'))
    time_easy = (data.get('timeEasy') or '0').strip()
    time_medium = (data.get('timeMedium') or '0').strip()
    time_hard = (data.get('timeHard') or '0').strip()
    time_elite = (data.get('timeElite') or '0').strip()
    time_master = (data.get('timeMaster') or '0').strip()

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """UPDATE sanity2.diarytimes
                   SET bossId=%s, scale=%s, maxDifficulty=%s, timeEasy=%s,
                       timeMedium=%s, timeHard=%s, timeElite=%s, timeMaster=%s
                   WHERE diaryId=%s"""
        cursor.execute(query, (boss_id, scale, max_difficulty, time_easy,
                                time_medium, time_hard, time_elite, time_master, diary_id))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Diary time entry not found"}), 404

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Updated diary time entry: diaryId {diary_id} (boss {boss_id})"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, str(diary_id), 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Diary time updated successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating diary time: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/diarytimes/<int:diary_id>', methods=['DELETE'])
@council_required
def delete_diary_time(diary_id):
    """Delete a diary time entry"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.diarytimes WHERE diaryId = %s", (diary_id,))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Diary time entry not found"}), 404

        return jsonify({"message": "Diary time entry deleted successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error deleting diary time: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/setupvalues', methods=['GET'])
@council_required
def get_setup_values():
    """Get all setup values, ordered by Id"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT Id, Name, Value
            FROM sanity2.setupValues
            ORDER BY Id ASC
        """
        cursor.execute(query)
        setup_values = cursor.fetchall()

        return jsonify({'data': setup_values})

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/setupvalues', methods=['POST'])
@council_required
def create_setup_value():
    """Create a new setup value"""
    data = request.get_json()

    name = (data.get('Name') or '').strip()
    if not name:
        return jsonify({"error": "Name is required"}), 400

    value = data.get('Value')
    if value is None or value == '':
        value = None
    else:
        try:
            value = int(value)
        except (ValueError, TypeError):
            return jsonify({"error": "Value must be an integer"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = "INSERT INTO sanity2.setupValues (Name, Value) VALUES (%s, %s)"
        cursor.execute(query, (name, value))
        connection.commit()
        new_id = cursor.lastrowid

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Added setup value: {name} = {value}"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Setup value created", "Id": new_id}), 201

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating setup value: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/setupvalues/<int:setup_id>', methods=['PUT'])
@council_required
def update_setup_value(setup_id):
    """Update an existing setup value"""
    data = request.get_json()

    name = (data.get('Name') or '').strip()
    if not name:
        return jsonify({"error": "Name is required"}), 400

    value = data.get('Value')
    if value is None or value == '':
        value = None
    else:
        try:
            value = int(value)
        except (ValueError, TypeError):
            return jsonify({"error": "Value must be an integer"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = "UPDATE sanity2.setupValues SET Name=%s, Value=%s WHERE Id=%s"
        cursor.execute(query, (name, value, setup_id))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Setup value not found"}), 404

        discord_user = session.get('discord_user', {})
        discord_user_id = discord_user.get('id')
        if discord_user_id:
            try:
                action_note = f"Updated setup value #{setup_id}: {name} = {value}"
                audit_query = """
                    INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                    VALUES (%s, %s, %s, %s, NOW())
                """
                cursor.execute(audit_query, (discord_user_id, name, 10, action_note))
                connection.commit()
            except mysql.connector.Error as audit_err:
                print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Setup value updated successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating setup value: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/setupvalues/<int:setup_id>', methods=['DELETE'])
@council_required
def delete_setup_value(setup_id):
    """Delete a setup value"""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.setupValues WHERE Id = %s", (setup_id,))
        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Setup value not found"}), 404

        return jsonify({"message": "Setup value deleted successfully"})

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error deleting setup value: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- DISCORD CHECKLIST GENERATOR ---

def _ensure_checklists_table():
    """Create the checklists table (in the sanitybingo schema) if it does not exist yet."""
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS checklists (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                data LONGTEXT NOT NULL
            )
        """)
        conn.commit()
    finally:
        conn.close()


def _normalize_checklist_data(data):
    """
    Validate and normalize a checklist structure into a canonical dict:
        {"bosses": [{"name": str, "sections": [str]}]}
    Returns None when the input is not a valid checklist structure.
    """
    if not isinstance(data, dict):
        return None
    bosses = data.get('bosses')
    if not isinstance(bosses, list):
        return None

    normalized_bosses = []
    for boss in bosses:
        if not isinstance(boss, dict):
            continue
        boss_name = (boss.get('name') or '').strip()
        if not boss_name:
            continue
        sections = boss.get('sections')
        if not isinstance(sections, list):
            sections = []

        normalized_sections = []
        for section in sections:
            if isinstance(section, str):
                section = section.strip()
                if section:
                    normalized_sections.append(section)

        normalized_bosses.append({
            'name': boss_name,
            'sections': normalized_sections,
        })

    return {'bosses': normalized_bosses}


@app.route('/api/checklists', methods=['GET'])
def get_checklists():
    """Public: list all checklist sets (id + name) for the dropdown."""
    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name FROM checklists ORDER BY id ASC")
        rows = cursor.fetchall()
        return jsonify({'data': rows})
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/checklists/<int:checklist_id>', methods=['GET'])
def get_checklist(checklist_id):
    """Public: get a single checklist including its parsed structure."""
    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name, data FROM checklists WHERE id = %s", (checklist_id,))
        row = cursor.fetchone()
        if not row:
            return jsonify({"error": "Checklist not found"}), 404

        try:
            row['data'] = json.loads(row['data'])
        except (ValueError, TypeError):
            row['data'] = {'bosses': []}
        return jsonify(row)
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/checklists', methods=['GET'])
@council_required
def get_admin_checklists():
    """Admin: list all checklists with their parsed structure."""
    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name, data FROM checklists ORDER BY id ASC")
        rows = cursor.fetchall()
        for row in rows:
            try:
                row['data'] = json.loads(row['data'])
            except (ValueError, TypeError):
                row['data'] = {'bosses': []}
        return jsonify({'data': rows})
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/checklists', methods=['POST'])
@council_required
def create_checklist():
    """Create a new checklist set."""
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({"error": "Name is required"}), 400

    checklist_data = _normalize_checklist_data(data.get('data'))
    if checklist_data is None:
        return jsonify({"error": "Invalid checklist data"}), 400

    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "INSERT INTO checklists (name, data) VALUES (%s, %s)",
            (name, json.dumps(checklist_data))
        )
        connection.commit()
        new_id = cursor.lastrowid
        return jsonify({"message": "Checklist created", "id": new_id}), 201
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating checklist: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/checklists/<int:checklist_id>', methods=['PUT'])
@council_required
def update_checklist(checklist_id):
    """Update an existing checklist set."""
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({"error": "Name is required"}), 400

    checklist_data = _normalize_checklist_data(data.get('data'))
    if checklist_data is None:
        return jsonify({"error": "Invalid checklist data"}), 400

    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "UPDATE checklists SET name = %s, data = %s WHERE id = %s",
            (name, json.dumps(checklist_data), checklist_id)
        )
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Checklist not found"}), 404
        return jsonify({"message": "Checklist updated successfully"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating checklist: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/checklists/<int:checklist_id>', methods=['DELETE'])
@council_required
def delete_checklist(checklist_id):
    """Delete a checklist set."""
    connection = None
    try:
        _ensure_checklists_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM checklists WHERE id = %s", (checklist_id,))
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Checklist not found"}), 404
        return jsonify({"message": "Checklist deleted successfully"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error deleting checklist: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/audit-log', methods=['POST'])
@council_required
def create_admin_audit_log():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        user_info = session.get('discord_user', {})
        admin_username = user_info.get('username', 'Unknown')
        query = "INSERT INTO sanity2.auditlogs (actionNote, actionDate) VALUES (%s, NOW())"
        action_note = f"ADMIN ACTION by {admin_username}: {data['action']}"
        cursor.execute(query, (action_note,))
        connection.commit()
        return jsonify({"message": "Logged"}), 201
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- COLLECTION LOG ---
# Raid uniques shown on the collection log page. Item names follow the OSRS wiki
# spelling (also used to build the icon URL). Add a new raid by adding a block here.
CLOG_RAIDS = [
    {
        "key": "cox",
        "name": "Chambers of Xeric",
        "items": [
            "Olmlet", "Twisted bow", "Elder maul", "Kodai insignia", "Dragon claws",
            "Ancestral hat", "Ancestral robe top", "Ancestral robe bottom", "Dinh's bulwark",
            "Dragon hunter crossbow", "Twisted buckler", "Dexterous prayer scroll",
            "Arcane prayer scroll", "Metamorphic dust", "Twisted ancestral colour kit",
        ],
    },
    {
        "key": "tob",
        "name": "Theatre of Blood",
        "items": [
            "Lil' Zik", "Scythe of Vitur", "Ghrazi rapier", "Sanguinesti staff",
            "Justiciar faceguard", "Justiciar chestguard", "Justiciar legguards",
            "Avernic defender hilt", "Sanguine dust", "Holy ornament kit", "Sanguine ornament kit",
        ],
    },
    {
        "key": "toa",
        "name": "Tombs of Amascut",
        "items": [
            "Tumeken's guardian", "Tumeken's shadow", "Osmumten's fang", "Lightbearer",
            "Elidinis' ward", "Masori mask", "Masori body", "Masori chaps",
        ],
    },
    {
        "key": "tfa",
        "name": "The Fractured Archive",
        "items": [
            "Orion", "Zorya's tome", "Ascension crossbows", "Obligator", "Rondache", "Horn of Bran",
        ],
    },
]

# Aliases stored with this item name are "ignore phrases": they are matched like any other
# nickname (longest match wins) but never counted, e.g. "avernic treads" must not count
# as an Avernic defender hilt via the "avernic" nickname.
CLOG_IGNORE = "__ignore__"

# Seeded into clog_item_aliases the first time the table is created.
CLOG_DEFAULT_ALIASES = {
    CLOG_IGNORE: ["avernic treads", "avernic tread", "avernic threads", "claws of callisto",
                  "crush claws", "granite maul", "arcane sigil", "arcane spirit shield"],
    "Olmlet": ["olm pet", "cox pet"],
    "Twisted bow": ["tbow", "t bow"],
    "Elder maul": ["maul"],
    "Kodai insignia": ["kodai"],
    "Dragon claws": ["claws", "d claws", "dclaws"],
    "Ancestral hat": ["anc hat", "ances hat", "ancetty hat", "ancestral helm"],
    "Ancestral robe top": ["anc top", "ances top", "ancetty top", "ancestral top"],
    "Ancestral robe bottom": ["anc bottom", "anc bottoms", "anc legs", "ancestral bottom", "ancestral bottoms", "ancestral legs", "ancestral robe bottoms"],
    "Dinh's bulwark": ["dinhs", "dinh", "dhin", "dhins", "bulwark"],
    "Dragon hunter crossbow": ["dhcb", "dragon hunter cb"],
    "Twisted buckler": ["buckler"],
    "Dexterous prayer scroll": ["dex", "dex scroll", "dexterous"],
    "Arcane prayer scroll": ["arcane", "arcane scroll", "arcanes"],
    "Metamorphic dust": ["meta dust", "metamorphic", "methamorfic dust"],
    "Twisted ancestral colour kit": ["twisted kit", "ancestral kit"],
    "Lil' Zik": ["zik", "lilzik", "tob pet"],
    "Scythe of Vitur": ["scythe", "scyth", "scy"],
    "Ghrazi rapier": ["rapier"],
    "Sanguinesti staff": ["sang", "sang staff", "sanguinesti"],
    "Justiciar faceguard": ["faceguard", "just helm", "justi helm", "justiciar helm"],
    "Justiciar chestguard": ["chestguard", "just body", "justi body", "justi chest", "justiciar chest"],
    "Justiciar legguards": ["legguards", "just legs", "justi legs", "justiciar legs"],
    "Avernic defender hilt": ["avernic", "avern", "avernic hilt", "avernic defender"],
    "Sanguine dust": ["sang dust"],
    "Holy ornament kit": ["holy kit"],
    "Sanguine ornament kit": ["sang kit", "sanguine kit"],
    "Tumeken's guardian": ["toa pet"],
    "Tumeken's shadow": ["shadow", "tumekens shadow", "tumeken shadow"],
    "Osmumten's fang": ["osmumtens fang", "osmumten fang"],
    "Lightbearer": ["light bearer"],
    "Elidinis' ward": ["ward", "elidinis ward", "elid ward"],
    "Masori mask": ["masori helm"],
    "Masori body": ["masori top", "masori chest"],
    "Masori chaps": ["masori legs", "mas chaps"],
    "Orion": ["tfa pet", "archive pet"],
    "Zorya's tome": ["zorya", "zoryas tom", "zorya tome"],
    "Ascension crossbows": ["ascension crossbow", "ascension xbow", "ascension xbows", "asc xbow", "asc xbows"],
    "Obligator": ["oblig"],
    "Horn of Bran": ["bran", "bran horn"],
}


def _clog_item_names():
    return {item for raid in CLOG_RAIDS for item in raid["items"]}


def _ensure_clog_aliases_table():
    """Create clog_item_aliases (in the sanitybingo schema, like checklists) if missing and
    seed default nicknames for items that have never been seeded. clog_seeded_items remembers
    which items got their defaults, so items added later (a new raid) are seeded once, and
    nicknames an admin deleted are not added back."""
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS clog_item_aliases (
                id INT AUTO_INCREMENT PRIMARY KEY,
                item_name VARCHAR(120) NOT NULL,
                alias VARCHAR(120) NOT NULL,
                UNIQUE KEY uq_alias (alias)
            )
        """)
        cur.execute("""
            CREATE TABLE IF NOT EXISTS clog_seeded_items (
                item_name VARCHAR(120) NOT NULL PRIMARY KEY
            )
        """)
        cur.execute("SELECT item_name FROM clog_seeded_items")
        seeded = {row[0] for row in cur.fetchall()}
        if not seeded:
            # Tables created before seeding was tracked: treat items that already have
            # nicknames as seeded.
            cur.execute("SELECT DISTINCT item_name FROM clog_item_aliases")
            seeded = {row[0] for row in cur.fetchall()}
            cur.executemany("INSERT IGNORE INTO clog_seeded_items (item_name) VALUES (%s)",
                            [(item,) for item in seeded])

        to_seed = [item for item in CLOG_DEFAULT_ALIASES if item not in seeded]
        if to_seed:
            rows = [(item, alias) for item in to_seed for alias in CLOG_DEFAULT_ALIASES[item]]
            cur.executemany("INSERT IGNORE INTO clog_item_aliases (item_name, alias) VALUES (%s, %s)", rows)
            cur.executemany("INSERT IGNORE INTO clog_seeded_items (item_name) VALUES (%s)",
                            [(item,) for item in to_seed])
        conn.commit()
    finally:
        conn.close()


@app.route('/api/clog/config', methods=['GET'])
def get_clog_config():
    """Raid item list plus all item nicknames, used to build the collection log."""
    connection = None
    try:
        _ensure_clog_aliases_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, item_name, alias FROM clog_item_aliases ORDER BY item_name, alias")
        aliases = cursor.fetchall()
        return jsonify({"raids": CLOG_RAIDS, "aliases": aliases})
    except mysql.connector.Error as err:
        # Keep the public page working with the built-in nicknames if the table is unavailable.
        print(f"Error fetching clog config, using default nicknames: {err}")
        aliases = [{"id": None, "item_name": item, "alias": alias}
                   for item, item_aliases in CLOG_DEFAULT_ALIASES.items() for alias in item_aliases]
        return jsonify({"raids": CLOG_RAIDS, "aliases": aliases, "warning": str(err)})
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/clog/aliases', methods=['POST'])
@council_required
def create_clog_alias():
    data = request.get_json() or {}
    item_name = (data.get('item_name') or '').strip()
    alias = ' '.join((data.get('alias') or '').strip().lower().split())
    if item_name != CLOG_IGNORE and item_name not in _clog_item_names():
        return jsonify({"error": "Unknown item"}), 400
    if not alias:
        return jsonify({"error": "Nickname is required"}), 400

    connection = None
    try:
        _ensure_clog_aliases_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("SELECT item_name FROM clog_item_aliases WHERE alias = %s", (alias,))
        existing = cursor.fetchone()
        if existing:
            return jsonify({"error": f"'{alias}' is already a nickname for {existing[0]}"}), 409
        cursor.execute("INSERT INTO clog_item_aliases (item_name, alias) VALUES (%s, %s)", (item_name, alias))
        connection.commit()
        return jsonify({"message": "Nickname added", "id": cursor.lastrowid}), 201
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating clog alias: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/admin/clog/aliases/<int:alias_id>', methods=['DELETE'])
@council_required
def delete_clog_alias(alias_id):
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM clog_item_aliases WHERE id = %s", (alias_id,))
        connection.commit()
        if cursor.rowcount == 0:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"message": "Nickname deleted"})
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- COLLECTION LOG: RAID KILL COUNTS (WiseOldMan) ---
# KC per raid comes from the Sanity WiseOldMan group's hiscores (one request per metric),
# plus a per-player lookup for main/alt RSNs that are not in the group. Results are stored
# in clog_rsn_kc and refreshed in a background thread, so page loads never wait on WOM.
WOM_GROUP_ID = int(os.getenv('WOM_GROUP_ID', '230'))  # "Sanity" on wiseoldman.net
CLOG_RAID_METRICS = {
    "cox": [{"metric": "chambers_of_xeric", "label": "Chambers of Xeric completions"},
            {"metric": "chambers_of_xeric_challenge_mode", "label": "Chambers of Xeric (CM) completions"}],
    "tob": [{"metric": "theatre_of_blood", "label": "Theatre of Blood completions"},
            {"metric": "theatre_of_blood_hard_mode", "label": "Theatre of Blood (Hard) completions"}],
    "toa": [{"metric": "tombs_of_amascut", "label": "Tombs of Amascut completions"},
            {"metric": "tombs_of_amascut_expert", "label": "Tombs of Amascut (Expert) completions"}],
    "tfa": [{"metric": "the_fractured_archive", "label": "The Fractured Archive completions"}],
}
CLOG_KC_REFRESH_SECONDS = 12 * 60 * 60
CLOG_KC_RETRY_SECONDS = 15 * 60          # wait this long after a failed/partial refresh
CLOG_KC_LOCK_NAME = "sanity_clog_kc_refresh"
CLOG_KC_META_ROW = "__last_refresh__"    # row in clog_rsn_kc holding the last refresh time
_clog_kc_state = {"thread": None, "last_attempt": 0.0}


def _clog_kc_metric_names():
    return [m["metric"] for metrics in CLOG_RAID_METRICS.values() for m in metrics]


def _ensure_clog_kc_table():
    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS clog_rsn_kc (
                rsn VARCHAR(64) NOT NULL PRIMARY KEY,
                kc_json TEXT NOT NULL,
                fetched_at DATETIME NOT NULL
            )
        """)
        conn.commit()
    finally:
        conn.close()


def _clog_member_rsns():
    """[(displayName, [normalized main/alt RSNs])] for every clan member."""
    conn = mysql.connector.connect(**DB_CONFIG)
    try:
        cur = conn.cursor()
        cur.execute("SELECT displayName, mainRSN, altRSN, alt2RSN FROM sanity2.users")
        members = []
        for display_name, main_rsn, alt_rsn, alt2_rsn in cur.fetchall():
            rsns = list(dict.fromkeys(_norm_name(r) for r in (main_rsn, alt_rsn, alt2_rsn) if r and r.strip()))
            if display_name and rsns:
                members.append((display_name, rsns))
        return members
    finally:
        conn.close()


def _refresh_clog_kc():
    """Fetch raid KC for every member RSN from WiseOldMan and store it in clog_rsn_kc."""
    metrics = _clog_kc_metric_names()
    wanted = {rsn for _, rsns in _clog_member_rsns() for rsn in rsns}
    kc = {}
    complete = True

    # 1) Group hiscores: one request per metric covers everyone in the WOM group.
    #    Every group member is listed; kills is -1 when below the hiscore threshold.
    for metric in metrics:
        resp = _wom_get_paced(f"{WOM_API_BASE}/groups/{WOM_GROUP_ID}/hiscores?metric={metric}&limit=1000")
        if resp.status_code != 200:
            print(f"Clog KC: group hiscores for {metric} failed ({resp.status_code})")
            complete = False
            continue
        for row in resp.json():
            rsn = _norm_name(row.get("player", {}).get("username"))
            if rsn in wanted:
                kc.setdefault(rsn, {})[metric] = max(0, (row.get("data") or {}).get("kills") or 0)

    # 2) Per-player lookup for RSNs that are not in the group (mostly alts).
    for rsn in sorted(wanted - set(kc)):
        resp = _wom_get_paced(f"{WOM_API_BASE}/players/{requests.utils.quote(rsn)}")
        if resp.status_code == 200:
            bosses = (((resp.json() or {}).get("latestSnapshot") or {}).get("data") or {}).get("bosses") or {}
            kc[rsn] = {m: max(0, (bosses.get(m) or {}).get("kills") or 0) for m in metrics}
        elif resp.status_code != 404:  # 404 = not tracked on WOM, nothing to store
            print(f"Clog KC: player lookup for {rsn} failed ({resp.status_code})")
            complete = False

    conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = conn.cursor()
        now = datetime.datetime.utcnow()
        rows = [(rsn, json.dumps(values), now) for rsn, values in kc.items()]
        if complete:
            rows.append((CLOG_KC_META_ROW, "{}", now))
        cur.executemany("REPLACE INTO clog_rsn_kc (rsn, kc_json, fetched_at) VALUES (%s, %s, %s)", rows)
        conn.commit()
    finally:
        conn.close()
    print(f"Clog KC: stored {len(kc)} RSNs (complete={complete})")


def _run_clog_kc_refresh():
    """Thread target: refresh under a MySQL advisory lock so only one gunicorn worker runs it."""
    try:
        lock_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        try:
            cur = lock_conn.cursor()
            cur.execute("SELECT GET_LOCK(%s, 0)", (CLOG_KC_LOCK_NAME,))
            acquired = cur.fetchone()[0]
            cur.close()
            if not acquired:
                return
            try:
                _refresh_clog_kc()
            finally:
                release_cur = lock_conn.cursor()
                release_cur.execute("SELECT RELEASE_LOCK(%s)", (CLOG_KC_LOCK_NAME,))
                release_cur.fetchone()  # unread, this makes close() fail and the sync is never logged
                release_cur.close()
        finally:
            lock_conn.close()
    except Exception as err:
        print(f"Clog KC refresh failed: {err}")


def _start_clog_kc_refresh():
    thread = _clog_kc_state["thread"]
    if thread and thread.is_alive():
        return
    if time.time() - _clog_kc_state["last_attempt"] < CLOG_KC_RETRY_SECONDS:
        return
    _clog_kc_state["last_attempt"] = time.time()
    thread = threading.Thread(target=_run_clog_kc_refresh, daemon=True)
    _clog_kc_state["thread"] = thread
    thread.start()


@app.route('/api/clog/kc', methods=['GET'])
def get_clog_kc():
    """Raid KC per clan member (main + alt RSNs summed), from the stored WiseOldMan data."""
    connection = None
    try:
        _ensure_clog_kc_table()
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT rsn, kc_json, fetched_at FROM clog_rsn_kc")
        rows = cursor.fetchall()
    except mysql.connector.Error as err:
        print(f"Error fetching clog KC: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()

    by_rsn = {}
    last_refresh = None
    for row in rows:
        if row["rsn"] == CLOG_KC_META_ROW:
            last_refresh = row["fetched_at"]
        else:
            by_rsn[row["rsn"]] = json.loads(row["kc_json"])

    if last_refresh is None or (datetime.datetime.utcnow() - last_refresh).total_seconds() > CLOG_KC_REFRESH_SECONDS:
        _start_clog_kc_refresh()

    members = {}
    try:
        for display_name, rsns in _clog_member_rsns():
            found = [by_rsn[r] for r in rsns if r in by_rsn]
            if found:
                members[display_name] = {m: sum(kc.get(m, 0) for kc in found) for m in _clog_kc_metric_names()}
    except mysql.connector.Error as err:
        print(f"Error reading member RSNs for clog KC: {err}")
        return jsonify({"error": str(err)}), 500

    thread = _clog_kc_state["thread"]
    return jsonify({
        "metrics": CLOG_RAID_METRICS,
        "members": members,
        "updatedAt": last_refresh.isoformat() + "Z" if last_refresh else None,
        "refreshing": bool(thread and thread.is_alive()),
    })


# --- EXISTING API ENDPOINTS (No changes here) ---

@app.route('/api/rankChanges', methods=['GET'])
def get_rank_changes():
    """
    OPTIMIZED with pagination support
    By default, returns first 100 rank changes (for home page widget)
    Can be paginated for full rank changes page if needed
    """
    connection = None
    try:
        # Get pagination parameters
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 100, type=int)  # Default 100 for home page

        # Limit per_page
        per_page = min(per_page, 500)
        per_page = max(per_page, 10)

        # Calculate offset
        offset = (page - 1) * per_page

        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT
                a.actionDate,
                u.userid,
                u.displayName,
                r_before.name AS rank_before,
                r_after.name AS rank_after,
                r_before.id as rankId_before,
                r_after.id as rankId_after
            FROM
                sanity2.auditlogs a
            JOIN
                sanity2.users u ON u.userid = SUBSTRING_INDEX(SUBSTRING_INDEX(a.actionNote, ' ', 2), ' ', -1)
            JOIN
                sanity2.ranks r_before ON r_before.id = SUBSTRING_INDEX(SUBSTRING_INDEX(a.actionNote, ' from ', -1), ' to ', 1)
            JOIN
                sanity2.ranks r_after ON r_after.id = SUBSTRING_INDEX(a.actionNote, ' to ', -1)
            WHERE
                a.actionNote LIKE 'UPDATED % RANK from % to %' and 
                r_before.name != 'quit' and 
                r_before.name != 'retired' and 
                r_after.name  != 'quit' and 
                r_after.name  != 'retired'
            ORDER BY 
                a.actionDate DESC
            LIMIT %s OFFSET %s
        """

        cursor.execute(query, (per_page, offset))
        rank_changes = cursor.fetchall()

        # Get total count (cache this for better performance)
        count_query = """
            SELECT COUNT(*) as total
            FROM sanity2.auditlogs a
            WHERE a.actionNote LIKE 'UPDATED % RANK from % to %'
        """
        cursor.execute(count_query)
        count_result = cursor.fetchone()
        total = count_result['total'] if count_result else 0

        # Return with pagination metadata
        return jsonify({
            'data': rank_changes,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': total,
                'total_pages': (total + per_page - 1) // per_page
            }
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


# ============================================================================
# ALTERNATIVE: Simple version for backward compatibility
# ============================================================================
# If you want to keep the old endpoint that returns ALL rank changes,
# create a separate endpoint:

@app.route('/api/rankChanges/all', methods=['GET'])
def get_rank_changes_all():
    """
    Legacy endpoint - returns all rank changes (for backward compatibility)
    Use /api/rankChanges with pagination instead
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT
                a.actionDate,
                u.userid,
                u.displayName,
                r_before.name AS rank_before,
                r_after.name AS rank_after,
                r_before.id as rankId_before,
                r_after.id as rankId_after
            FROM
                sanity2.auditlogs a
            JOIN
                sanity2.users u ON u.userid = SUBSTRING_INDEX(SUBSTRING_INDEX(a.actionNote, ' ', 2), ' ', -1)
            JOIN
                sanity2.ranks r_before ON r_before.id = SUBSTRING_INDEX(SUBSTRING_INDEX(a.actionNote, ' from ', -1), ' to ', 1)
            JOIN
                sanity2.ranks r_after ON r_after.id = SUBSTRING_INDEX(a.actionNote, ' to ', -1)
            WHERE
                a.actionNote LIKE 'UPDATED % RANK from % to %' and 
                r_before.name != 'quit' and 
                r_before.name != 'retired' and 
                r_after.name  != 'quit' and 
                r_after.name  != 'retired'
            ORDER BY 
                a.actionDate DESC
            LIMIT 1000  -- At least add a limit for safety
        """

        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/getUserEhb', methods=['GET'])
def get_user_ehb():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            SELECT
                u.displayName,
                GROUP_CONCAT(DISTINCT s.displayName SEPARATOR ', ') AS associated_rsns,
                SUM(s.ehbWeeklyEhb) AS total_weekly_ehb,
                SUM(s.chambers_of_xericWeeklyEHB) as 'chambers_of_xericWeeklyEHB', 
                SUM(s.chambers_of_xeric_challenge_modeWeeklyEHB) as 'chambers_of_xeric_challenge_modeWeeklyEHB',
                sum(s.the_corrupted_gauntletWeeklyEHB) as 'the_corrupted_gauntletWeeklyEHB',
                sum(s.sol_hereditWeeklyEHB) as 'sol_hereditWeeklyEHB',
                sum(s.theatre_of_bloodWeeklyEHB) as 'theatre_of_bloodWeeklyEHB',
                sum(s.theatre_of_blood_hard_modeWeeklyEHB) as 'theatre_of_blood_hard_modeWeeklyEHB',
                sum(s.tzkal_zukWeeklyEHB) as 'tzkal_zukWeeklyEHB',
                sum(s.tztok_jadWeeklyEHB) as 'tztok_jadWeeklyEHB',
                sum(s.doom_of_mokhaiotlWeeklyEHB) as 'doom_of_mokhaiotlWeeklyEHB'
            FROM
                sanity2.users u
            JOIN
                sanity2.userStats s ON s.displayName = u.mainrsn OR s.displayName = u.altrsn OR s.displayName = u.alt2rsn
            GROUP BY
                u.userId
            order by sum(s.ehbWeeklyEhb) desc 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/womehb', methods=['GET'])
def get_wom_ehb():
    """
    Proxy WiseOldMan player EHB for a given RSN so the profile page can show
    total EHB / rank without CORS issues.
    """
    rsn = (request.args.get('rsn') or '').strip()
    if not rsn:
        return jsonify({"error": "rsn is required"}), 400

    try:
        resp = _wom_get(f"{WOM_API_BASE}/players/{requests.utils.quote(rsn)}", timeout=15)
    except requests.RequestException:
        return jsonify({"error": "WiseOldMan request failed"}), 502

    if resp.status_code != 200:
        return jsonify({"error": "Player not found on WiseOldMan"}), 404

    try:
        data = resp.json()
    except ValueError:
        return jsonify({"error": "Invalid WiseOldMan response"}), 502

    return jsonify({
        "username": data.get("username"),
        "ehb": data.get("ehb"),
        "ehbRank": data.get("ehbRank"),
        "lastImportedAt": data.get("lastImportedAt"),
    })


@app.route('/api/miscroles', methods=['GET'])
def get_miscroles():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            select mr.roleName,u.displayName from sanity2.miscRoles mr 
            left join sanity2.users u on u.userId = mr.userId 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/bingo/drops', methods=['GET'])
def get_bingo_drops():
    """
    Returns bingo drops. Use ?event_id= to filter by event date range.
    """
    try:
        return jsonify(_fetch_bingo_drops(request.args.get('event_id', default=None, type=int)))
    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500


def _fetch_bingo_drops(event_id):
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        params = []
        event_filter = ""
        if event_id:
            bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
            bingo_cursor = bingo_conn.cursor(dictionary=True)
            bingo_cursor.execute(
                "SELECT start_date, end_date FROM bingo_events WHERE id = %s", (event_id,)
            )
            event = bingo_cursor.fetchone()
            bingo_cursor.close()
            bingo_conn.close()
            if event:
                event_filter = " AND s.reviewedDate >= DATE_SUB(%s, INTERVAL 7 DAY) AND s.reviewedDate <= DATE_ADD(%s, INTERVAL 7 DAY)"
                params = [event['start_date'], event['end_date']]

        query = f"""
            SELECT
                s.Id,
                submitter_u.displayName AS submitter,
                GROUP_CONCAT(participant_u.displayName ORDER BY FIND_IN_SET(participant_u.userId, REPLACE(s.participants, '*', '')) SEPARATOR ', ') AS member_names,
                s.notes,
                s.value,
                s2.name AS status_name,
                s.imageUrl,
                s.messageUrl,
                s.reviewedDate,
                reviewer_u.displayName AS reviewer
            FROM
                sanity2.submissions s
            LEFT JOIN
                sanity2.users submitter_u ON s.userId = submitter_u.userId
            LEFT JOIN
                sanity2.users participant_u ON FIND_IN_SET(participant_u.userId, REPLACE(s.participants, '*', '')) > 0
            LEFT JOIN
                sanity2.users reviewer_u ON s.reviewedBy = reviewer_u.userId
            LEFT JOIN
                sanity2.submissionstatus s2 ON s.status = s2.id
            WHERE s.status IN (2,3,1,4) AND s.bingo = 1{event_filter}
            GROUP BY
                s.Id,
                submitter_u.displayName,
                s.notes,
                s.value,
                s.imageUrl,
                s.messageUrl,
                s.reviewedDate,
                s2.name
            ORDER BY
                Id DESC
            LIMIT 1000
        """
        cursor.execute(query, params)
        return cursor.fetchall()
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/plugin/drops', methods=['GET'])
def get_plugin_drops():
    """Drops with a pinned value, read by the Sanity Submissions RuneLite plugin."""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT name, value FROM sanity2.drops WHERE value > 0 ORDER BY name")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        print(f"Error fetching plugin drops: {err}")
        return jsonify({"error": "Could not load the drop list"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- Someone's own submissions for the RuneLite plugin ---
# The bot (dropSubmit.py and pbSubmit.py) gives 1 and 4 the opposite meaning for drops and pbs.
# 'confirm' still needs the "Looks good" button in Discord. 5 is deleted, and is left out.
# 6 is an accepted pb of which someone left the clan.
PLUGIN_DROP_STATUS = {1: 'confirm', 2: 'approved', 3: 'denied', 4: 'review'}
PLUGIN_PB_STATUS = {1: 'review', 2: 'approved', 3: 'denied', 4: 'confirm', 6: 'approved'}
PLUGIN_SUBMISSION_LIMIT = 20


def _rsn_key(rsn):
    """rsnKey in the bot's pluginSubmit.py"""
    return ' '.join(re.sub('[_\\-\u00a0]', ' ', rsn or '').lower().split())


@app.route('/api/plugin/submissions', methods=['GET'])
def get_plugin_submissions():
    """The last drops and pbs that ?rsn= submitted, newest first, read by the Sanity Submissions RuneLite plugin.
    It doesn't matter if they came from the plugin or from a Discord command. Empty for an unknown rsn."""
    rsn = _rsn_key(request.args.get('rsn'))
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT userId, mainRSN, altRSN, alt2RSN FROM sanity2.users WHERE isActive = 1")
        user_id = next((u['userId'] for u in cursor.fetchall()
                        if rsn and rsn in (_rsn_key(u['mainRSN']), _rsn_key(u['altRSN']), _rsn_key(u['alt2RSN']))), None)
        if user_id is None:
            return jsonify([])

        cursor.execute("""
            SELECT s.Id AS id, s.notes AS name, s.value, s.status, s.submittedDate, r.displayName AS reviewer
            FROM sanity2.submissions s LEFT JOIN sanity2.users r ON r.userId = s.reviewedBy
            WHERE s.userId = %s AND s.status IN (1, 2, 3, 4)
            ORDER BY s.Id DESC LIMIT %s""", (user_id, PLUGIN_SUBMISSION_LIMIT))
        found = [dict(row, type='drop', status=PLUGIN_DROP_STATUS[row['status']]) for row in cursor.fetchall()]
        cursor.execute("""
            SELECT p.submissionId AS id, b.name, p.scale, p.time, p.status, p.submittedDate, r.displayName AS reviewer
            FROM sanity2.personalbests p
            LEFT JOIN sanity2.bosses b ON b.id = p.bossId
            LEFT JOIN sanity2.users r ON r.userId = p.reviewedBy
            WHERE p.submitterUserId = %s AND p.status IN (1, 2, 3, 4, 6)
            ORDER BY p.submissionId DESC LIMIT %s""", (user_id, PLUGIN_SUBMISSION_LIMIT))
        found += [dict(row, type='pb', status=PLUGIN_PB_STATUS[row['status']]) for row in cursor.fetchall()]

        found.sort(key=lambda row: row['submittedDate'], reverse=True)
        for row in found:
            submitted = row.pop('submittedDate')
            row['date'] = f'{submitted.day} {submitted:%b %Y}'
        return jsonify(found[:PLUGIN_SUBMISSION_LIMIT])
    except mysql.connector.Error as err:
        print(f"Error fetching plugin submissions: {err}")
        return jsonify({"error": "Could not load the submissions"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- Bingo board for the RuneLite plugin ---
# Same scoring as the bingo site (bingo-rebuild src/lib/bingo.js and levels.js).
# Change the rules in both places, or the plugin and the site will disagree.
PLUGIN_BINGO_CACHE_SECONDS = 30
_plugin_bingo_cache = {}


def _bingo_name(value):
    """normName in bingo.js"""
    return ' '.join((value or '').lower().replace('_', ' ').replace('*', '').split())


def _bingo_item(value):
    """normDrop in bingo.js"""
    return ' '.join(re.sub("['\u2019\u2018\u00b4]", '', (value or '').lower()).split())


def _bingo_proof(drop):
    """The Discord message with the screenshot, or else the image. Images on Discord itself stop working after a while."""
    image = drop.get('imageUrl') or ''
    return drop.get('messageUrl') or (image if 'discord' not in image else None) or None


def _pick_bingo(events, event_id, now):
    """The asked bingo. Otherwise the running one, the last one that started, or the first to come."""
    if event_id:
        return next((e for e in events if e['id'] == event_id), None)
    dated = sorted((e for e in events if e['start_date'] and e['end_date']), key=lambda e: e['start_date'])
    started = [e for e in dated if e['start_date'] <= now]
    running = [e for e in started if now < e['end_date']]
    return (running or started or dated[:1] or [None])[-1]


def _score_bingo(board, tiles, tile_items, item_points, teams, members, drops, overrides):
    """The board with every team's progress. Levels that nobody has reached are left out."""
    levels = board['board_type'] == 'levels'
    cols = board['grid_cols']
    # A Normal board is scored as one single level
    level_count = board['grid_rows'] if levels else 1

    shown_tiles = {}
    by_level = [[] for _ in range(level_count)]
    for index, tile in enumerate(tiles):
        slot = tile['position'] - 1 if levels and (tile['position'] or 0) >= 1 else index
        level = slot // cols if levels else 0
        if level < level_count:
            shown_tiles[tile['id']] = {
                'id': tile['id'], 'slot': slot, 'level': level, 'name': tile['task_name'] or '',
                'description': tile['description'] or '', 'type': tile['tileType'] or '',
                'needed': float(tile['dropOrPointReq'] or 0) or 1.0, 'points': float(tile['points'] or 0),
                'image': tile['image_url'], 'items': [],
            }
            by_level[level].append(tile['id'])

    # Item to the tiles it counts for, and its name on that tile
    tiles_by_item = {}
    for row in tile_items:
        tile = shown_tiles.get(row['tileId'])
        on_tiles = tiles_by_item.setdefault(_bingo_item(row['dropName']), {})
        if tile and tile['id'] not in on_tiles:
            on_tiles[tile['id']] = row['dropName']
            tile['items'].append({'name': row['dropName'], 'points': item_points.get(_bingo_item(row['dropName']), 0)
                                  if tile['type'] == 'Points' else 0})

    team_of = {}
    for member in members:
        for field in ('displayName', 'rsn', 'mainRSN', 'altRSN', 'alt2RSN'):
            if member[field]:
                team_of[_bingo_name(member[field])] = member['team_id']

    result = []
    for team in teams:
        own = sorted((d for d in drops if team_of.get(_bingo_name(d['submitter'])) == team['id']),
                     key=lambda d: (d['reviewedDate'] or datetime.datetime.max, d['Id']))
        progress = {tile_id: {'value': 0, 'drops': []} for tile_id in shown_tiles}
        waiting = []  # approved exceptions, counted once the team unlocks their level
        completed = 0

        def count(drop, tile_ids):
            for tile_id in tile_ids:
                kind = shown_tiles[tile_id]['type']
                gain = (1 if kind in ('Unique', 'Set')
                        else item_points.get(_bingo_item(drop['notes']), 0) if kind == 'Points' else 0)
                progress[tile_id]['value'] += gain
                progress[tile_id]['drops'].append({'item': tiles_by_item[_bingo_item(drop['notes'])][tile_id],
                                                   'players': drop['member_names'] or drop['submitter'],
                                                   'id': drop['Id'], 'proof': _bingo_proof(drop)})

        def done(tile_id):
            return progress[tile_id]['value'] >= shown_tiles[tile_id]['needed']

        def choose(drop, tile_ids):
            """The tiles that get the drop. The same boss can be on several levels: then it is for the tile that
            still needs it, or else for the newest one. A Set tile takes every item once."""
            item = _bingo_item(drop['notes'])
            tile_ids = [i for i in tile_ids if shown_tiles[i]['type'] != 'Set'
                        or all(_bingo_item(d['item']) != item for d in progress[i]['drops'])]
            if not levels:
                return tile_ids
            newest = max([shown_tiles[i]['level'] for i in tile_ids], default=0)
            return ([i for i in tile_ids if not done(i)]
                    or [i for i in tile_ids if shown_tiles[i]['level'] == newest])

        for drop in [None] + own:
            if drop:
                matched = tiles_by_item.get(_bingo_item(drop['notes']), {})
                count(drop, choose(drop, [i for i in matched if shown_tiles[i]['level'] <= completed]))
                locked = [i for i in matched if shown_tiles[i]['level'] > completed]
                if locked and drop['Id'] in overrides:
                    waiting.append((drop, locked))
            while completed < level_count and all(done(i) for i in by_level[completed]):
                completed += 1
                for waited, ids in waiting:
                    count(waited, choose(waited, [i for i in ids if shown_tiles[i]['level'] == completed]))

        finished = [i for i in progress if done(i)]
        points = sum(shown_tiles[i]['points'] for i in finished)
        if not levels:
            slots = {shown_tiles[i]['slot'] for i in finished}
            lines = [[r * 5 + c for c in range(5)] for r in range(5)] + [[r * 5 + c for r in range(5)] for c in range(5)]
            points += board['bonus_points'] * sum(slots.issuperset(line) for line in lines)
        result.append({
            'id': team['id'], 'name': team['name'], 'points': points, 'tilesDone': len(finished),
            'levelsDone': completed if levels else 0,
            'names': [n for n, team_id in team_of.items() if team_id == team['id']],
            'progress': {str(i): p for i, p in progress.items() if p['drops']},
        })

    for team in result:
        team['place'] = 1 + sum((t['tilesDone'], t['points']) > (team['tilesDone'], team['points']) for t in result)
    result.sort(key=lambda t: t['place'])

    revealed = min(level_count, 1 + max([t['levelsDone'] for t in result] or [0]))
    return {
        'levels': levels, 'rows': board['grid_rows'], 'cols': cols,
        'revealed': revealed if levels else board['grid_rows'],
        'maxPoints': sum(t['points'] for t in shown_tiles.values()), 'tileCount': len(shown_tiles),
        'tiles': [t for t in shown_tiles.values() if t['level'] < revealed],
        'teams': result,
    }


def _load_plugin_bingo(event_id):
    connection = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cursor = connection.cursor(dictionary=True)

        def rows(query, *params):
            cursor.execute(query, params)
            return cursor.fetchall()

        events = rows("SELECT id, name, start_date, end_date FROM bingo_events ORDER BY start_date DESC")
        event = _pick_bingo(events, event_id, datetime.datetime.utcnow())
        if not event:
            return None
        event_id = event['id']
        saved = (rows("SELECT * FROM bingo_boards WHERE event_id = %s", event_id) or [{}])[0]
        board_type, grid_rows, grid_cols = _normalize_board_layout(
            saved.get('board_type'), saved.get('grid_rows'), saved.get('grid_cols'))
        board = {'board_type': board_type, 'grid_rows': grid_rows, 'grid_cols': grid_cols,
                 'bonus_points': int(saved.get('bonus_points') or 0)}

        overrides = set()
        if board_type == 'levels':
            _ensure_level_overrides_table(cursor)
            overrides = {r['submission_id'] for r in rows(
                "SELECT submission_id FROM bingo_level_overrides WHERE event_id = %s", event_id)}

        scored = _score_bingo(
            board,
            _add_boss_pictures(cursor, rows(
                """SELECT t.id, t.position, t.task_name, t.description, t.tileType, t.dropOrPointReq, t.points
                   FROM bingo_tiles t WHERE t.board_id = %s ORDER BY t.position""", saved.get('id'))),
            rows("SELECT tileId, dropName FROM bingo_tile_items WHERE eventId = %s", event_id),
            {_bingo_item(r['item']): float(r['itemPoints'] or 0)
             for r in _get_event_items(connection, event_id) if r['item']},
            rows("SELECT id, name FROM bingo_teams WHERE event_id = %s", event_id),
            rows("""SELECT m.team_id, u.displayName, u.mainRSN, u.altRSN, u.alt2RSN, m.rsn
                    FROM bingo_team_members m
                    JOIN sanity2.users u ON m.user_id = u.userId
                    JOIN bingo_teams t ON m.team_id = t.id
                    WHERE t.event_id = %s""", event_id),
            _fetch_bingo_drops(event_id),
            overrides)
        if scored['levels'] and event['start_date'] and event['start_date'] > datetime.datetime.utcnow():
            scored['revealed'], scored['tiles'] = 0, []  # Level 1 is a surprise until the start
        scored['icons'] = _get_team_icons(cursor, event_id)
        scored['event'] = event
        scored['events'] = [{'id': e['id'], 'name': e['name']} for e in events]
        return scored
    finally:
        connection.close()


def _cached_bingo(event_id):
    """What _load_plugin_bingo gives, at most 30 seconds old."""
    loaded, board = _plugin_bingo_cache.get(event_id, (0, None))
    if time.time() - loaded >= PLUGIN_BINGO_CACHE_SECONDS:
        board = _load_plugin_bingo(event_id)
        if board is not None:
            _plugin_bingo_cache[event_id] = (time.time(), board)
    return board


def _answer_plugin_bingo(answer):
    """Answers with what `answer` makes of the board that ?event_id= asks for."""
    try:
        board = _cached_bingo(request.args.get('event_id', type=int))
    except mysql.connector.Error as err:
        print(f"Error fetching plugin bingo: {err}")
        return jsonify({"error": "Could not load the bingo"}), 500
    if board is None:
        return jsonify({"error": "No bingo found"}), 404
    return jsonify(answer(board))


# --- LEVELS: secret levels ---
# Levels that no team has reached yet are not sent to visitors at all, because everybody
# can read what a page downloads. Bingo admins get everything, the Builder needs it.
def _shown_tiles(cursor, event_id):
    """The ids of the tiles this visitor may see, or None for all of them."""
    cursor.execute("SELECT * FROM bingo_boards WHERE event_id = %s", (event_id,))
    if not any(board.get('board_type') == 'levels' for board in cursor.fetchall()) or _is_bingo_admin():
        return None
    board = _cached_bingo(event_id)
    return {tile['id'] for tile in board['tiles']} if board else set()


_SECRET_TILE = {'text': '', 'sub_text': '', 'task_name': '', 'description': '', 'image_url': None,
                'tileType': 'Unique', 'dropOrPointReq': 1, 'items': []}


def _without_secrets(tiles, id_key, shown):
    """Secret tiles keep their place and points, and get hidden = True."""
    return [tile if shown is None or tile[id_key] in shown
            else dict({key: _SECRET_TILE.get(key, value) for key, value in tile.items()}, hidden=True)
            for tile in tiles]


@app.route('/api/plugin/bingo', methods=['GET'])
def get_plugin_bingo():
    """The board and every team's progress, read by the Sanity Submissions RuneLite plugin.
    Use ?event_id= for a specific bingo, defaults to the one that is running or was last."""
    return _answer_plugin_bingo(lambda board: {key: part for key, part in board.items() if key != 'icons'})


@app.route('/api/plugin/bingo/teams', methods=['GET'])
def get_plugin_bingo_teams():
    """Only the teams, their icons, their players and their finished tiles. The plugin asks for this every minute during
    a bingo, and the whole board is too big for that. Same ?event_id= as above."""
    return _answer_plugin_bingo(_plugin_bingo_teams)


def _plugin_bingo_teams(board):
    def is_done(tile, team):
        return team['progress'].get(str(tile['id']), {'value': 0})['value'] >= tile['needed']

    return {
        'id': board['event']['id'], 'tileCount': board['tileCount'],
        # The plugin gives every team a colour by this order, so not by who is ahead
        'teams': [{
            'id': team['id'], 'name': team['name'], 'icon': board['icons'].get(team['id']), 'names': team['names'],
            'levelsDone': team['levelsDone'],
            'done': [{'id': t['id'], 'name': t['name']} for t in board['tiles'] if is_done(t, team)],
        } for team in sorted(board['teams'], key=lambda team: team['id'])],
    }


@app.route('/api/discordProfileUrl', methods=['GET'])
def get_discord_profile_url():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            SELECT
                u.displayName , discordProfileImageUrl 
            FROM 
                sanity2.discordProfileImageUrl dpiu 
            left join sanity2.users u on u.userId = dpiu.userId 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


def _get_event_kc(event_id):
    """The last KC snapshot of a bingo, in the same shape as the bingobosskc table."""
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT data FROM bingo_kc_snapshots WHERE event_id = %s ORDER BY id DESC LIMIT 1", (event_id,))
        row = cursor.fetchone()
        gains_by_rsn = json.loads(row['data']) if row else {}
        # Every row gets every boss, because the bingo site reads the boss names from the first row
        bosses = sorted({boss for gains in gains_by_rsn.values() for boss in gains})
        return jsonify([
            dict({boss: gains.get(boss, 0) for boss in bosses}, RSN=rsn) for rsn, gains in gains_by_rsn.items()
        ])
    except mysql.connector.Error as err:
        if err.errno == 1146:  # no such table: nothing was ever synced
            return jsonify([])
        print(f"Error fetching event kc: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


@app.route('/api/getRSNkc', methods=['GET'])
def get_rsn_kc():
    """
    KC gains per player. Use ?event_id= for the KC of that bingo.
    Without it: the bingobosskc table, which only holds the bingo that synced last.
    """
    event_id = request.args.get('event_id', type=int)
    if event_id:
        return _get_event_kc(event_id)
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        # Build column list dynamically so newly added bosses appear automatically
        cursor.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        columns = [row['Field'] for row in cursor.fetchall()]
        col_list = ', '.join(f'`{c}`' for c in columns)

        query = f"SELECT {col_list} FROM sanity2.bingobosskc;"
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


def _user_ids(text):
    """The user ids in a text like '123,456*'. The bot puts a * behind the id of a trial."""
    return [part for part in (text or '').replace('*', '').replace(' ', '').split(',') if part.isdigit()]


def _add_members(cursor, drops):
    """Puts all members in member_names of drops, newest first. Somebody who was added to a drop with the Edit
    button in Discord is only in submissions.participants, not in submission_participants."""
    if not drops:
        return
    cursor.execute("SELECT userId, displayName FROM sanity2.users")
    names = {str(user['userId']): user['displayName'] for user in cursor.fetchall()}
    cursor.execute("SELECT Id, participants FROM sanity2.submissions WHERE Id BETWEEN %s AND %s",
                   (drops[-1]['Id'], drops[0]['Id']))
    participants = {row['Id']: row['participants'] for row in cursor.fetchall()}
    for drop in drops:
        members = drop['member_names'].split(', ') if drop.get('member_names') else []
        members += [names[user_id] for user_id in _user_ids(participants.get(drop['Id'])) if user_id in names]
        drop['member_names'] = ', '.join(dict.fromkeys(members)) or None


@app.route('/api/auditlog', methods=['GET'])
def get_auditlog():
    """
    Paginated auditlog endpoint - fetches only what's needed
    Much faster than loading 23,000 rows!
    """
    connection = None
    try:
        # Get pagination parameters from query string
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 200, type=int)

        # Limit per_page to prevent abuse
        per_page = min(per_page, 50000)
        per_page = max(per_page, 10)

        # Calculate offset
        offset = (page - 1) * per_page

        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # Main query with pagination
        query = """
             SELECT
                  a.id,
                  u.displayName,
                  CASE
                    WHEN a.affectedUsers IS NULL THEN NULL
                    WHEN a.affectedUsers NOT LIKE '%,%' THEN (
                      SELECT
                        displayName
                      FROM
                        sanity2.users
                      WHERE
                        userId = a.affectedUsers
                    )
                    ELSE (
                      SELECT
                        GROUP_CONCAT(displayName)
                      FROM
                        sanity2.users
                      WHERE
                        FIND_IN_SET(userId, REPLACE(a.affectedUsers, '*', '')) > 0
                    )
                  END AS affectedUserNames,
                  a2.name,
                  a.actionNote,
                  a.actionDate
                FROM
                  sanity2.auditlogs a
                  LEFT JOIN sanity2.users u ON u.userId = a.userId
                  LEFT JOIN sanity2.auditactiontype a2 ON a2.id = a.actionType
                ORDER BY
                  a.actionDate DESC
                LIMIT %s OFFSET %s;
        """

        cursor.execute(query, (per_page, offset))
        audit_logs = cursor.fetchall()

        # Get total count for pagination (cache this for better performance)
        count_query = "SELECT COUNT(*) as total FROM sanity2.auditlogs"
        cursor.execute(count_query)
        count_result = cursor.fetchone()
        total = count_result['total'] if count_result else 0

        # Calculate total pages
        total_pages = (total + per_page - 1) // per_page

        return jsonify({
            'data': audit_logs,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': total,
                'total_pages': total_pages
            }
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# ============================================================================
# ALTERNATIVE: More optimized version with batch user lookup
# ============================================================================

@app.route('/api/auditlog/optimized', methods=['GET'])
def get_auditlog_optimized():
    """
    Even faster version - resolves affected users in batch
    Use this if the above is still slow
    """
    connection = None
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 200, type=int)
        per_page = min(per_page, 500)
        offset = (page - 1) * per_page

        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # Get audit logs without the slow subqueries
        query = """
            SELECT
                a.id,
                u.displayName,
                a.affectedUsers,
                a2.name,
                a.actionNote,
                a.actionDate
            FROM
                sanity2.auditlogs a
                LEFT JOIN sanity2.users u ON u.userId = a.userId
                LEFT JOIN sanity2.auditactiontype a2 ON a2.id = a.actionType
            ORDER BY
                a.actionDate DESC
            LIMIT %s OFFSET %s
        """

        cursor.execute(query, (per_page, offset))
        audit_logs = cursor.fetchall()

        # Batch lookup for affected users
        affected_user_ids = {uid for log in audit_logs for uid in _user_ids(log['affectedUsers'])}

        # Get all affected users in one query
        user_map = {}
        if affected_user_ids:
            placeholders = ','.join(['%s'] * len(affected_user_ids))
            user_query = f"SELECT userId, displayName FROM sanity2.users WHERE userId IN ({placeholders})"
            cursor.execute(user_query, tuple(affected_user_ids))
            users = cursor.fetchall()
            user_map = {str(u['userId']): u['displayName'] for u in users}

        # Resolve affected user names. The website also saves other things in this column, like the number of
        # a diary time or the name of a rank. Those are no members (a Discord id has 17 digits or more)
        for log in audit_logs:
            user_names = [user_map.get(uid, f'Unknown ({uid})') for uid in _user_ids(log.pop('affectedUsers'))
                          if uid in user_map or len(uid) >= 17]
            log['affectedUserNames'] = ', '.join(user_names) or None

        # Get total count
        cursor.execute("SELECT COUNT(*) as total FROM sanity2.auditlogs")
        total = cursor.fetchone()['total']

        return jsonify({
            'data': audit_logs,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': total,
                'total_pages': (total + per_page - 1) // per_page
            }
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# Counting the messages of a long time takes a moment, so an answer is kept for five minutes
_message_counts = {}
_first_message = {"day": None, "at": 0}


def _parse_day(value):
    """A date from an address like ?from=2026-12-01, or None when it is not one."""
    try:
        return datetime.datetime.strptime(value or '', '%Y-%m-%d').date()
    except ValueError:
        return None


@app.route('/api/discordmsgs', methods=['GET'])
def get_discord_msgs_between():
    """Messages per member from ?from= up to and including ?to= (YYYY-MM-DD). Without
    to it is one day. "first" is the day of the oldest saved message."""
    first_day = _parse_day(request.args.get('from'))
    last_day = _parse_day(request.args.get('to')) if request.args.get('to') else first_day
    if not first_day or not last_day or first_day > last_day or last_day.year > 9000:
        return jsonify({"error": "Use from and to as YYYY-MM-DD, with from first"}), 400

    known = _message_counts.get((first_day, last_day))
    if known and time.time() - known[0] < 300:
        return jsonify(known[1])
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("""
            SELECT COUNT(*) AS messageCount, u.displayName
            FROM sanity2.loggedmsgs l
            JOIN sanity2.users u ON u.userId = l.authorID
            WHERE l.datetimeMSG >= %s AND l.datetimeMSG < %s
            GROUP BY u.displayName
            ORDER BY messageCount DESC, u.displayName
        """, (first_day, last_day + timedelta(days=1)))
        members = cursor.fetchall()
        if time.time() - _first_message["at"] > 86400:
            cursor.execute("SELECT DATE_FORMAT(MIN(datetimeMSG), '%Y-%m-%d') AS day FROM sanity2.loggedmsgs")
            _first_message.update(day=cursor.fetchall()[0]['day'], at=time.time())
        answer = {"from": first_day.isoformat(), "to": last_day.isoformat(), "first": _first_message["day"],
                  "members": members}
        if len(_message_counts) > 200:
            _message_counts.clear()
        _message_counts[(first_day, last_day)] = (time.time(), answer)
        return jsonify(answer)
    except mysql.connector.Error as err:
        print(f"Error counting messages: {err}")
        return jsonify({"error": "The messages can not be counted"}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


# --- PLAYER OF THE MONTH ---
# What everybody did in a month. The website adds the EHB from WiseOldMan and works out the
# score (playerOfMonth in website-new/calc.js). Only numbers: never who was in voice with whom.
CLAN_DROP_WEIGHT = 4  # a drop with another clan member counts this many times a solo drop
OUTSIDER_NAME = 'NonClannie'  # stands for people outside the clan in the drop log
_month_activity = {}


def _drop_size(value):
    """Points for the value of a drop, in millions. Steps, so one lucky drop doesn't decide the month."""
    value = value or 0
    return 4 if value >= 500 else 3 if value >= 100 else 2 if value >= 25 else 1


def _month_drops(rows):
    """{name: {clanDrops, soloDrops, dropPoints}} from (dropId, value, name) rows, one per person on a drop.
    Diary carries and events are in the drop log too, and count as drops."""
    teams, values = {}, {}
    for drop_id, value, name in rows:
        if name != OUTSIDER_NAME:
            teams.setdefault(drop_id, set()).add(name)
            values[drop_id] = value
    totals = {}
    for drop_id, team in teams.items():
        together = len(team) > 1
        for name in team:
            row = totals.setdefault(name, {'clanDrops': 0, 'soloDrops': 0, 'dropPoints': 0})
            row['clanDrops' if together else 'soloDrops'] += 1
            row['dropPoints'] += _drop_size(values[drop_id]) * (CLAN_DROP_WEIGHT if together else 1)
    return totals


@app.route('/api/monthactivity', methods=['GET'])
def get_month_activity():
    """?month=YYYY-MM. Messages, hours in voice with others and approved drops per active member.
    "voice" is false when there are no voice totals for that month."""
    first_day = _parse_day((request.args.get('month') or '') + '-01')
    if not first_day or not 2000 < first_day.year < 9000:
        return jsonify({"error": "Use month as YYYY-MM"}), 400
    next_month = (first_day + timedelta(days=32)).replace(day=1)

    known = _month_activity.get(first_day)
    if known and time.time() - known[0] < 600:
        return jsonify(known[1])
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("SELECT userId, displayName FROM sanity2.users WHERE isActive = 1 AND displayName <> %s",
                       (OUTSIDER_NAME,))
        names = dict(cursor.fetchall())
        cursor.execute("""
            SELECT authorID, COUNT(*) FROM sanity2.loggedmsgs
            WHERE datetimeMSG >= %s AND datetimeMSG < %s GROUP BY authorID
        """, (first_day, next_month))
        messages = {names[user_id]: count for user_id, count in cursor.fetchall() if user_id in names}
        cursor.execute("""
            SELECT s.Id, s.value, u.displayName
            FROM sanity2.submissions s
            JOIN sanity2.submissionstatus st ON st.id = s.status
            JOIN sanity2.users u ON FIND_IN_SET(u.userId, REPLACE(s.participants, '*', ''))
            WHERE st.name = 'Approved' AND s.submittedDate >= %s AND s.submittedDate < %s
        """, (first_day, next_month))
        drops = _month_drops(cursor.fetchall())
        voice = {}
        try:
            cursor.execute("""
                SELECT userId, SUM(socialSeconds) FROM sanity2.userdaily
                WHERE day >= %s AND day < %s GROUP BY userId
            """, (first_day, next_month))
            voice = {names[user_id]: round(float(seconds or 0) / 3600, 1)
                     for user_id, seconds in cursor.fetchall() if user_id in names}
        except mysql.connector.Error as err:  # the table is missing, or this user may not read it
            print(f"No voice totals: {err}")
        answer = {'month': first_day.strftime('%Y-%m'), 'voice': any(voice.values()), 'members': [
            dict({'clanDrops': 0, 'soloDrops': 0, 'dropPoints': 0}, **drops.get(name, {}),
                 displayName=name, messages=messages.get(name, 0), voiceHours=voice.get(name, 0))
            for name in sorted(names.values()) if name in messages or name in drops or voice.get(name)
        ]}
        if len(_month_activity) > 50:
            _month_activity.clear()
        _month_activity[first_day] = (time.time(), answer)
        return jsonify(answer)
    except mysql.connector.Error as err:
        print(f"Error fetching the month: {err}")
        return jsonify({"error": "The month can not be loaded"}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


@app.route('/api/discordmsgssentyearly', methods=['GET'])
def get_yearly_discord_msgs():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            select count(l.authorID) as 'messageCount',u.displayName from sanity2.loggedmsgs l 
            inner join sanity2.users u on u.userId = l.authorID 
            where l.datetimeMSG >= DATE_SUB(CURDATE(), INTERVAL 1 year) 
            group by 2
            order by count(l.authorID) desc 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/discordmsgssentmonthly', methods=['GET'])
def get_monthly_discord_msgs():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            select count(l.authorID) as 'messageCount',u.displayName from sanity2.loggedmsgs l 
            inner join sanity2.users u on u.userId = l.authorID 
            where l.datetimeMSG >= DATE_SUB(CURDATE(), INTERVAL 1 month) 
            group by 2
            order by count(l.authorID) desc 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/discordmsgssent', methods=['GET'])
def get_weekly_discord_msgs():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
            select count(l.authorID) as 'messageCount',u.displayName from sanity2.loggedmsgs l 
            inner join sanity2.users u on u.userId = l.authorID 
            where l.datetimeMSG >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) 
            group by 2
            order by count(l.authorID) desc 
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/users', methods=['GET'])
def get_users_data():
    """
    Connects to the MySQL database, executes the user query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)  # dictionary=True makes rows accessible by column name

        query = """
      SELECT
            u.displayName,
            u.points,
            u.rankId,
            r.name AS rank_name,
            u.mainRSN,
            u.altRSN,
            u.alt2RSN,
            u.joinDate,
            u.diaryPoints,
            u.masterDiaryPoints,
            d.flavourText,
            u.diaryTierClaimed,
            u.nationality,
            COALESCE(pt_sum.points_past_3_months, 0) AS points_past_3_months,
            COALESCE(pt_sum.points_current_month_to_today, 0) AS points_current_month_to_today,
            COALESCE(pt_sum.points_last_month, 0) AS points_last_month,
            COALESCE(pt_sum.points_two_months_ago, 0) AS points_two_months_ago
        FROM
            sanity2.users u
        LEFT JOIN
            sanity2.ranks r ON r.id = u.rankId
        LEFT JOIN
            sanity2.diarytypes d ON d.difficulty = u.diaryTierClaimed
        LEFT JOIN (
            SELECT
                pt.userId,
                SUM(pt.points) AS points_past_3_months,
                SUM(CASE WHEN pt.date >= DATE_FORMAT(CURDATE(), '%Y-%m-01') THEN pt.points ELSE 0 END) AS points_current_month_to_today,
                SUM(CASE WHEN pt.date BETWEEN DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-01') AND LAST_DAY(CURDATE() - INTERVAL 1 MONTH) THEN pt.points ELSE 0 END) AS points_last_month,
                SUM(CASE WHEN pt.date BETWEEN DATE_FORMAT(CURDATE() - INTERVAL 2 MONTH, '%Y-%m-01') AND LAST_DAY(CURDATE() - INTERVAL 2 MONTH) THEN pt.points ELSE 0 END) AS points_two_months_ago
            FROM
                sanity2.pointtracker pt
            WHERE
                -- Pre-filter the pointtracker table for efficiency
                pt.date >= DATE_FORMAT(CURDATE() - INTERVAL 2 MONTH, '%Y-%m-01')
            GROUP BY
                pt.userId
        ) AS pt_sum ON u.userId = pt_sum.userId
        WHERE
            u.isActive = 1
        ORDER BY
            u.rankId DESC,
            u.points DESC;
        """
        cursor.execute(query)
        users_data = cursor.fetchall()
        return jsonify(users_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/diarytimes', methods=['GET'])
def get_diary_times():
    """
    Connects to the MySQL database, executes the points query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
                select b.name,d.`scale`,d.maxDifficulty,d.timeEasy,d.timeMedium,d.timeHard,d.timeElite,d.timeMaster from sanity2.diarytimes d 
                left join sanity2.bosses b on b.id = d.bossId 
                where timeEasy != 0
                order by name asc
                """
        cursor.execute(query)
        points_data = cursor.fetchall()
        return jsonify(points_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/approveddrops', methods=['GET'])
def get_approved_drops():
    """
    Connects to the MySQL database, executes the points query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
                    select count(*),u.displayName ,s2.name from sanity2.submissions s
                    inner join sanity2.submissionstatus s2 on s2.id = s.status 
                    inner join sanity2.users u on u.userId = s.reviewedBy 
                    where s.reviewedDate >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
                    group by 2,3
                    order by COUNT(*) DESC	
                """
        cursor.execute(query)
        points_data = cursor.fetchall()
        return jsonify(points_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/bingowinners', methods=['GET'])
def get_bingowinners():
    """
    Connects to the MySQL database, executes the points query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
                    select bingoId,bingoName,teamName,participants from sanity2.bingoWinners bw 
                    order by bingoId DESC 
                """
        cursor.execute(query)
        points_data = cursor.fetchall()
        return jsonify(points_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/approvedpbs', methods=['GET'])
def get_approved_pbs():
    """
    Connects to the MySQL database, executes the points query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
                    select count(*),u.displayName ,s2.name from sanity2.personalbests s
                    inner join sanity2.submissionstatus s2 on s2.id = s.status 
                    inner join sanity2.users u on u.userId = s.reviewedBy 
                    where s.reviewedDate >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)  and s.status != 6 
                    group by 2,3
                    order by COUNT(*) DESC	
                """
        cursor.execute(query)
        points_data = cursor.fetchall()
        return jsonify(points_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/pointslimited', methods=['GET'])
def get_points_data_limited():
    """
    Connects to the MySQL database, executes the points query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
                    SELECT p.Id, u.displayName, p.points, p.notes, s.messageUrl, p.`date` 
                    FROM sanity2.pointtracker p 
                    INNER JOIN sanity2.users u ON u.userId = p.userId 
                    LEFT JOIN sanity2.submissions s ON s.Id = p.dropId 
                    ORDER BY p.Id DESC
                    limit 1000
                """
        cursor.execute(query)
        points_data = cursor.fetchall()
        return jsonify(points_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/points', methods=['GET'])
def get_points_data():
    # 1. Get pagination parameters
    page = request.args.get('page', default=1, type=int)
    per_page = request.args.get('per_page', default=100000, type=int)

    page = max(1, page)
    offset = (page - 1) * per_page

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # 2. Main Query with LIMIT and OFFSET
        # Note: Added p.userId and p.dropId just in case you need them later
        query = """
            SELECT p.Id, u.displayName, p.points, p.notes, s.messageUrl, p.`date` 
            FROM sanity2.pointtracker p 
            INNER JOIN sanity2.users u ON u.userId = p.userId 
            LEFT JOIN sanity2.submissions s ON s.Id = p.dropId 
            ORDER BY p.Id DESC
            LIMIT %s OFFSET %s
        """

        cursor.execute(query, (per_page, offset))
        points_data = cursor.fetchall()

        # 3. Get total count for the frontend
        cursor.execute("SELECT COUNT(*) as total FROM sanity2.pointtracker")
        total_count = cursor.fetchone()['total']

        return jsonify({
            "metadata": {
                "total_points_records": total_count,
                "page": page,
                "per_page": per_page,
                "total_pages": (total_count + per_page - 1) // per_page
            },
            "data": points_data
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/bossImages', methods=['GET'])
def get_boss_images():
    """
    Connects to the MySQL database, executes the drops query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            select name,imageUrl from sanity2.bosses b 
        """
        cursor.execute(query)
        drops_data = cursor.fetchall()
        return jsonify(drops_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/dropslimited', methods=['GET'])
def get_drops_limited_data():
    """
    Connects to the MySQL database, executes the drops query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT
                s.Id,
                submitter_u.displayName AS submitter,
                s.notes,
                s.value,
                s2.name AS status_name,
                s.imageUrl,
                s.reviewedDate,
                reviewer_u.displayName AS reviewer
            FROM
                sanity2.submissions s
            LEFT JOIN
                sanity2.users submitter_u ON s.userId = submitter_u.userId
            LEFT JOIN
            	sanity2.users reviewer_u ON s.reviewedBy  = reviewer_u.userId
            LEFT JOIN
            	sanity2.submissionstatus s2 ON s.status = s2.id
            WHERE s.status IN (2,3,1,4)
            ORDER BY
            	s.Id DESC
            limit 1000
        """
        cursor.execute(query)
        drops_data = cursor.fetchall()
        _add_members(cursor, drops_data)
        return jsonify(drops_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


@app.route('/api/drops', methods=['GET'])
def get_drops_data():
    # 1. Get pagination parameters
    page = request.args.get('page', default=1, type=int)
    per_page = request.args.get('per_page', default=100000, type=int)

    page = max(1, page)
    offset = (page - 1) * per_page

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # 2. Main Query with LIMIT and OFFSET
        query = """
                    SELECT
                        s.Id,
                        submitter_u.displayName AS submitter,
                        GROUP_CONCAT(participant_u.displayName ORDER BY sp.id SEPARATOR ', ') AS member_names,
                        s.notes,
                        s.value,
                        s2.name AS status_name,
                        s.imageUrl,
                        s.reviewedDate,
                        s.submittedDate,
                        reviewer_u.displayName AS reviewer,
                        s.bingo
                    FROM
                        sanity2.submissions s
                    LEFT JOIN
                        sanity2.submission_participants sp ON s.Id = sp.dropId
                    LEFT JOIN
                        sanity2.users participant_u ON sp.userId = participant_u.userId
                    LEFT JOIN
                        sanity2.users submitter_u ON REPLACE(s.userId, '*', '') = submitter_u.userId
                    LEFT JOIN
                        sanity2.users reviewer_u ON REPLACE(s.reviewedBy, '*', '') = reviewer_u.userId
                    LEFT JOIN
                        sanity2.submissionstatus s2 ON s.status = s2.id
                    WHERE s.status IN (2,3,1,4)
                    GROUP BY
                        s.Id,
                        submitter_u.displayName,
                        s.notes,
                        s.value,
                        s2.name,
                        s.imageUrl,
                        s.reviewedDate,
                        s.submittedDate,
                        reviewer_u.displayName,
                        s.bingo
                    ORDER BY
                        s.Id DESC
                    LIMIT %s OFFSET %s;
                """

        cursor.execute(query, (per_page, offset))
        drops_data = cursor.fetchall()
        _add_members(cursor, drops_data)

        # 3. Get total count for pagination metadata
        count_query = "SELECT COUNT(*) as total FROM sanity2.submissions WHERE status IN (2,3,1,4)"
        cursor.execute(count_query)
        total_count = cursor.fetchone()['total']

        return jsonify({
            "metadata": {
                "total_drops": total_count,
                "page": page,
                "per_page": per_page,
                "total_pages": (total_count + per_page - 1) // per_page
            },
            "data": drops_data
        })

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/personalbestslimited', methods=['GET'])
def get_personal_bests_data_limited():
    """
    Connects to the MySQL database, executes the personal bests query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        # Updated query for personalbests
        query = """
            SELECT
                p.submissionId,
                GROUP_CONCAT(u.displayName ORDER BY FIND_IN_SET(u.userId, p.members) SEPARATOR ', ') AS member_names,
                b.name AS boss_name,
                p.scale,
                p.time,
                p.imageUrl,
                p.submittedDate
            FROM
                sanity2.personalbests p
            JOIN
                sanity2.users u ON FIND_IN_SET(u.userId, p.members) > 0 
            JOIN
                sanity2.bosses b ON b.id = p.bossId 
            where p.status = 2
            GROUP BY
                p.submissionId, p.submitterUserId, p.members, p.status,
                p.bossId, p.scale, p.time, p.imageUrl, p.submittedDate
            ORDER BY
                submissionId DESC
            limit 1000
        """
        cursor.execute(query)
        personal_bests_data = cursor.fetchall()
        return jsonify(personal_bests_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


PERSONAL_BESTS_QUERY = """
    SELECT
        p.submissionId,
        GROUP_CONCAT(u.displayName ORDER BY FIND_IN_SET(u.userId, p.members) SEPARATOR ', ') AS member_names,
        b.name AS boss_name,
        p.scale,
        p.time,
        p.imageUrl,
        p.submittedDate,
        p.status
    FROM
        sanity2.personalbests p
    JOIN
        sanity2.users u ON FIND_IN_SET(u.userId, p.members) > 0
    JOIN
        sanity2.bosses b ON b.id = p.bossId 
    where (p.status = 2 or p.status = 6) and p.bossId not in (38,39,42)
    GROUP BY
        p.submissionId, p.submitterUserId, p.members, p.status,
        p.bossId, p.scale, p.time, p.imageUrl, p.submittedDate
    ORDER BY
        submissionId DESC
"""


@app.route('/api/personalbests', methods=['GET'])
def get_personal_bests_data():
    """
    Connects to the MySQL database, executes the personal bests query,
    and returns the data as JSON.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        cursor.execute(PERSONAL_BESTS_QUERY)
        personal_bests_data = cursor.fetchall()
        return jsonify(personal_bests_data)

    except mysql.connector.Error as err:
        print(f"Error: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()
            print("MySQL connection closed")


# --- NEW BINGO API ENDPOINTS ---


@app.route('/api/bingo/teammembers', methods=['GET'])
def get_bingo_teammembers():
    """
    Returns team member roster. Use ?event_id= to filter by event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        if event_id:
            query = """
                SELECT btm.team_id, u.displayName, u.mainRSN, u.altRSN, u.alt2RSN, btm.rsn
                FROM bingo_team_members btm
                JOIN sanity2.users u ON btm.user_id = u.userId
                JOIN bingo_teams t ON btm.team_id = t.id
                WHERE t.event_id = %s
            """
            cursor.execute(query, (event_id,))
        else:
            query = """
                SELECT btm.team_id, u.displayName, u.mainRSN, u.altRSN, u.alt2RSN, btm.rsn
                FROM bingo_team_members btm
                JOIN sanity2.users u ON btm.user_id = u.userId
            """
            cursor.execute(query)
        board_data = cursor.fetchall()
        return jsonify(board_data)

    except mysql.connector.Error as err:
        print(f"Error fetching team members: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/board', methods=['GET'])
def get_bingo_board():
    """
    Fetches all tiles for a bingo board.
    Use ?event_id= to load a specific event, defaults to the active event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        if event_id:
            cursor.execute("SELECT id, event_id FROM bingo_boards WHERE event_id = %s", (event_id,))
        else:
            cursor.execute("""
                SELECT b.id, b.event_id FROM bingo_boards b
                JOIN bingo_events e ON b.event_id = e.id
                WHERE e.is_active = 1 LIMIT 1
            """)
        board_result = cursor.fetchone()
        if not board_result:
            return jsonify([])

        board_id = board_result['id']
        # position = grid slot (1-based). Levels boards need it to know which
        # level (row) each tile is on.
        tile_query = """
            SELECT
                t.id as tile_id,
                t.position,
                t.task_name as text,
                t.description as sub_text,
                t.points,
                t.tileType,
                t.dropOrPointReq,
                0 as completed
            FROM bingo_tiles t
            WHERE t.board_id = %s
            ORDER BY t.position;
        """
        cursor.execute(tile_query, (board_id,))
        tiles = _add_boss_pictures(cursor, cursor.fetchall())
        return jsonify(_without_secrets(tiles, 'tile_id', _shown_tiles(cursor, board_result['event_id'])))

    except mysql.connector.Error as err:
        print(f"Error fetching bingo board: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/raiditemvalues', methods=['GET'])
def get_raid_item_values():
    """
    Fetches raid item point values. Use ?event_id= to filter, defaults to active event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        if event_id:
            query = "SELECT boss, item, points FROM bingo_item_values WHERE event_id = %s;"
            cursor.execute(query, (event_id,))
        else:
            query = "SELECT boss, item, points FROM bingo_item_values WHERE event_id = (SELECT id FROM bingo_events WHERE is_active = 1);"
            cursor.execute(query)
        data = cursor.fetchall()
        return jsonify(data)
    except mysql.connector.Error as err:
        print(f"Error fetching raid item values: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/bossehb', methods=['GET'])
def get_boss_ehb_values():
    """
    Fetches boss EHB values. Use ?event_id= to filter.
    """
    event_id = request.args.get('event_id', type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        if event_id:
            cursor.execute("SELECT id, boss, ehb, event_id FROM bingo_boss_ehb WHERE event_id = %s ORDER BY boss;", (event_id,))
        else:
            cursor.execute("SELECT id, boss, ehb, event_id FROM bingo_boss_ehb ORDER BY boss;")
        data = cursor.fetchall()
        return jsonify(data)
    except mysql.connector.Error as err:
        print(f"Error fetching boss ehb values: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/tileitems', methods=['GET'])
def get_bingo_tileitems():
    """
    Returns tile-to-item mappings. Use ?event_id= to filter by event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        if event_id:
            query = "SELECT id, eventId, dropName, tileId FROM bingo_tile_items WHERE eventId = %s;"
            cursor.execute(query, (event_id,))
        else:
            query = "SELECT id, eventId, dropName, tileId FROM bingo_tile_items;"
            cursor.execute(query)
        data = cursor.fetchall()
        shown = {event: _shown_tiles(cursor, event) for event in {row['eventId'] for row in data}}
        return jsonify([row for row in data
                        if shown[row['eventId']] is None or row['tileId'] in shown[row['eventId']]])
    except mysql.connector.Error as err:
        print(f"Error fetching tile items: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/teams', methods=['GET'])
def get_bingo_teams():
    """
    Returns bingo teams. Use ?event_id= to filter by event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        # Ensure image_url column exists (ignore if no ALTER permission)
        try:
            cursor.execute("""
                SELECT COUNT(*) as cnt FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = 'sanitybingo' AND TABLE_NAME = 'bingo_teams' AND COLUMN_NAME = 'image_url'
            """)
            if cursor.fetchone()['cnt'] == 0:
                cursor.execute("ALTER TABLE bingo_teams ADD COLUMN image_url VARCHAR(500) DEFAULT NULL")
        except:
            pass

        if event_id:
            query = """SELECT
                        bt.id, bt.name, bt.captain_userid, u_cap.displayName AS captain_name,
                        bt.cocaptain_userid, u_cocap.displayName AS cocaptain_name,
                        bt.event_id, bt.image_url
                    FROM sanitybingo.bingo_teams bt
                    LEFT JOIN sanity2.users u_cap ON u_cap.userId = bt.captain_userid
                    LEFT JOIN sanity2.users u_cocap ON u_cocap.userId = bt.cocaptain_userid
                    WHERE bt.event_id = %s;"""
            cursor.execute(query, (event_id,))
        else:
            query = """SELECT
                        bt.id, bt.name, bt.captain_userid, u_cap.displayName AS captain_name,
                        bt.cocaptain_userid, u_cocap.displayName AS cocaptain_name,
                        bt.event_id, bt.image_url
                    FROM sanitybingo.bingo_teams bt
                    LEFT JOIN sanity2.users u_cap ON u_cap.userId = bt.captain_userid
                    LEFT JOIN sanity2.users u_cocap ON u_cocap.userId = bt.cocaptain_userid;"""
            cursor.execute(query)
        data = cursor.fetchall()
        return jsonify(data)
    except mysql.connector.Error as err:
        print(f"Error fetching teams: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/overview', methods=['GET'])
def get_bingo_overview():
    """
    Aggregated bingo overview data.
    Use ?event_id= to load a specific event, defaults to the active event.
    """
    event_id = request.args.get('event_id', default=None, type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        if event_id:
            cursor.execute("""
                SELECT e.id as event_id, b.id as board_id
                FROM bingo_events e
                JOIN bingo_boards b ON e.id = b.event_id
                WHERE e.id = %s LIMIT 1
            """, (event_id,))
        else:
            cursor.execute("""
                SELECT e.id as event_id, b.id as board_id
                FROM bingo_events e
                JOIN bingo_boards b ON e.id = b.event_id
                WHERE e.is_active = 1 LIMIT 1
            """)
        event_info = cursor.fetchone()
        if not event_info:
            return jsonify({"error": "No bingo event found"}), 404
        active_event_id = event_info['event_id']
        active_board_id = event_info['board_id']

        # Total tiles on this board
        cursor.execute("SELECT COUNT(*) as total FROM bingo_tiles WHERE board_id = %s", (active_board_id,))
        total_tiles_result = cursor.fetchone()
        total_tiles = total_tiles_result['total'] if total_tiles_result else 25

        # Team leaderboard with per-team completion
        leaderboard_query = """
            SELECT
                t.id as team_id,
                t.name as team_name,
                capt.displayName as captain,
                cocapt.displayName as co_captain,
                COALESCE(SUM(ti.points), 0) as team_points,
                COUNT(DISTINCT c.tile_id) as tiles_done,
                ROUND((COUNT(DISTINCT c.tile_id) / %s) * 100, 1) as completion_percentage
            FROM bingo_teams t
            LEFT JOIN bingo_tile_completion c ON t.id = c.team_id
            LEFT JOIN bingo_tiles ti ON c.tile_id = ti.id
            LEFT JOIN sanity2.users capt ON t.captain_userid = capt.userId
            LEFT JOIN sanity2.users cocapt ON t.cocaptain_userid = cocapt.userId
            WHERE t.event_id = %s
            GROUP BY t.id, t.name, capt.displayName, cocapt.displayName
            ORDER BY team_points DESC;
        """
        cursor.execute(leaderboard_query, (total_tiles, active_event_id))
        team_leaderboard = cursor.fetchall()

        for team in team_leaderboard:
            team['completion_percentage'] = float(team['completion_percentage'])

        overview_data = {
            "event_id": active_event_id,
            "board_id": active_board_id,
            "total_tiles": total_tiles,
            "team_leaderboard": team_leaderboard
        }

        return jsonify(overview_data)

    except mysql.connector.Error as err:
        print(f"Error fetching bingo overview: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- RUNEPROFILE ---
# Copies of what RuneProfile knows about the members' accounts: the whole profile with
# the collection log, their drops and their character. The website asks here instead of
# asking RuneProfile, so many visitors cost no more than one. A copy is renewed when
# somebody looks at the account and it is older than RUNEPROFILE_KEEP. An account that
# is not on RuneProfile is remembered for the same time, so new users show up soon.
# Accounts nobody looks at are renewed once a day by _runeprofile_loop.
# RUNEPROFILE_API_KEY in flask.env is optional: 30 requests a minute without, 120 with.
RUNEPROFILE_API = "https://api.runeprofile.com/v1"
RUNEPROFILE_DROPS = "valuable_drop,new_item_obtained,pet_obtained"
RUNEPROFILE_KEEP = 10 * 60
RUNEPROFILE_CLAIM = 30  # seconds one worker has to renew a copy before another may try
RUNEPROFILE_RETRY = 60  # wait after RuneProfile gave no answer
RUNEPROFILE_MODEL_KEEP = 60 * 60  # players upload their character with a button of its own
RUNEPROFILE_MAX_DROPS = 500
RUNEPROFILE_DAY = 24 * 60 * 60  # copies nobody looks at are renewed once a day, for the parade
RUNEPROFILE_EVERY = 4 * 60  # one account at a time, so 360 a day
RUNEPROFILE_NO_NAME = re.compile(r'^(add alt.*|none|n/a|remove|no ironmen)$')  # filled in instead of an account
RUNEPROFILE_PETS = '@pets'  # stored between the accounts; no account can have this name
_runeprofile = {"key": (os.getenv('RUNEPROFILE_API_KEY') or '').strip(), "pause": 0, "table": False,
                "names": {}, "names_at": 0}


class RuneProfileDown(Exception):
    pass


def _runeprofile_get(path):
    """The answer of RuneProfile, or None when it does not know the account."""
    if time.time() < _runeprofile["pause"]:
        raise RuneProfileDown("waiting for the request limit")
    headers = {'User-Agent': 'SanityBingo/1.0'}
    key = _runeprofile["key"]
    try:
        resp = requests.get(RUNEPROFILE_API + path, timeout=8, headers={**headers, 'X-API-Key': key} if key else headers)
        if key and resp.status_code in (401, 403):
            resp = requests.get(RUNEPROFILE_API + path, timeout=8, headers=headers)
            if resp.status_code not in (401, 403):  # so it was the key: don't use it again until the next restart
                print("RuneProfile refused RUNEPROFILE_API_KEY from flask.env, going on without a key")
                _runeprofile["key"] = ''
    except requests.RequestException as err:
        raise RuneProfileDown(type(err).__name__)
    if resp.status_code == 404:
        return None
    if resp.status_code == 429:
        wait = resp.headers.get('Retry-After', '')
        _runeprofile["pause"] = time.time() + (min(int(wait), 300) if wait.isdigit() else 60)
    if resp.status_code != 200:
        raise RuneProfileDown(f"status {resp.status_code}")
    return resp


def _runeprofile_json(path):
    resp = _runeprofile_get(path)
    if resp is None:
        return None
    try:
        return resp.json()
    except ValueError:
        raise RuneProfileDown("no JSON")


def _runeprofile_connect():
    connection = mysql.connector.connect(**DB_CONFIG)
    connection.autocommit = True
    if not _runeprofile["table"]:
        cursor = connection.cursor()
        cursor.execute("SHOW TABLES LIKE 'runeprofile_copies'")
        if not cursor.fetchall():
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS runeprofile_copies (
                    rsn VARCHAR(50) NOT NULL PRIMARY KEY,
                    found TINYINT NULL,
                    next_check BIGINT NOT NULL DEFAULT 0,
                    profile MEDIUMBLOB NULL,
                    synced_at VARCHAR(40) NULL,
                    model MEDIUMBLOB NULL,
                    model_for VARCHAR(40) NULL,
                    model_at BIGINT NOT NULL DEFAULT 0
                ) DEFAULT CHARSET=utf8mb4
            """)
        cursor.close()
        _runeprofile["table"] = True
    return connection


def _runeprofile_account(cursor, rsn):
    """The account as it is written in the member list, or None. Only members' accounts are
    copied, so nobody can fill the database with others."""
    name = _norm_name(rsn)
    if name not in _runeprofile["names"] and time.time() - _runeprofile["names_at"] > 10:
        cursor.execute("SELECT mainRSN, altRSN, alt2RSN FROM users")
        names = {}
        for row in cursor.fetchall():
            for value in row.values():
                if value and value.strip():
                    names[_norm_name(value)] = value.strip()
        _runeprofile["names"], _runeprofile["names_at"] = names, time.time()
    return _runeprofile["names"].get(name)


def _runeprofile_pack(data):
    return gzip.compress(json.dumps(data, separators=(',', ':')).encode('utf-8'), 6)


def _runeprofile_unpack(blob):
    return json.loads(gzip.decompress(bytes(blob)).decode('utf-8')) if blob else {}


def _runeprofile_renew(cursor, key, account, old):
    """Gets a new copy and saves it."""
    now = int(time.time())
    if key == RUNEPROFILE_PETS:
        feed = _runeprofile_json("/clans/Sanity/activities?limit=50&activityTypes=pet_obtained")
        cursor.execute("UPDATE runeprofile_copies SET found = 1, profile = %s, next_check = %s WHERE rsn = %s",
                       (_runeprofile_pack({"activities": (feed or {}).get('activities') or []}), now + RUNEPROFILE_KEEP, key))
        return
    path = "/accounts/" + requests.utils.quote(account, safe='')
    full = _runeprofile_json(path + "/full")
    if full is None:
        # Never there, renamed, or deleted by the player: then the copy goes too
        cursor.execute("""UPDATE runeprofile_copies SET found = 0, profile = NULL, synced_at = NULL, model = NULL,
                          model_for = NULL, model_at = 0, next_check = %s WHERE rsn = %s""", (now + RUNEPROFILE_KEEP, key))
        return

    # RuneProfile gives the newest 50 drops. Older ones stay in the copy. Players can remove
    # drops, so for the time the answer covers only the answer counts.
    drops = _runeprofile_unpack(old['profile']).get('activities') or []
    try:
        feed = _runeprofile_json(f"{path}/activities?limit=50&activityTypes={RUNEPROFILE_DROPS}") or {}
        new = feed.get('activities') or []
        first = min((d.get('createdAt') or '' for d in new), default='') if feed.get('hasMore') else ''
        drops = (new + [d for d in drops if (d.get('createdAt') or '') < first])[:RUNEPROFILE_MAX_DROPS]
    except RuneProfileDown as err:
        print(f"RuneProfile gave no drops for {account}: {err}")
    # The character is the biggest part, so it is not asked every time
    synced = str(full.get('updatedAt') or '')[:40]
    model, model_for, model_at = old['model'], old['model_for'], old['model_at']
    if model_for != synced or now - model_at > RUNEPROFILE_MODEL_KEEP:
        try:
            answer = _runeprofile_get(path + "/model")
            model = gzip.compress(answer.content, 6) if answer is not None else None
            model_for, model_at = synced, now
        except RuneProfileDown as err:
            print(f"RuneProfile gave no character for {account}: {err}")
    # All at once, so nobody waiting for the first copy gets half of it
    cursor.execute("""UPDATE runeprofile_copies SET found = 1, profile = %s, synced_at = %s, model = %s, model_for = %s,
                      model_at = %s, next_check = %s WHERE rsn = %s""",
                   (_runeprofile_pack({"full": full, "activities": drops, "copiedAt": now}), synced, model, model_for,
                    model_at, now + RUNEPROFILE_KEEP, key))


def _runeprofile_copy(cursor, key, account=None):
    """The stored row, renewed first when it is too old. Only one visitor at a time renews;
    the others get the old copy, or wait a moment when there is none yet."""
    for attempt in range(20):
        cursor.execute("SELECT * FROM runeprofile_copies WHERE rsn = %s", (key,))
        rows = cursor.fetchall()
        if not rows:
            cursor.execute("INSERT IGNORE INTO runeprofile_copies (rsn) VALUES (%s)", (key,))
            continue
        row = rows[0]
        now = int(time.time())
        if row['next_check'] <= now:
            cursor.execute("UPDATE runeprofile_copies SET next_check = %s WHERE rsn = %s AND next_check = %s",
                           (now + RUNEPROFILE_CLAIM, key, row['next_check']))
            if cursor.rowcount:
                try:
                    _runeprofile_renew(cursor, key, account, row)
                except RuneProfileDown as err:
                    print(f"RuneProfile gave no answer for {account or key}: {err}")
                    cursor.execute("UPDATE runeprofile_copies SET next_check = %s WHERE rsn = %s",
                                   (int(time.time()) + RUNEPROFILE_RETRY, key))
                cursor.execute("SELECT * FROM runeprofile_copies WHERE rsn = %s", (key,))
                row = cursor.fetchall()[0]
                return row if row['found'] is not None else None
        if row['found'] is not None:
            return row
        if row['next_check'] > now + RUNEPROFILE_CLAIM:
            return None  # it failed a moment ago
        time.sleep(0.4)
    return None


def _runeprofile_send(blob, mimetype):
    """The copies are stored compressed, and every browser can take them like that."""
    blob = bytes(blob)
    zipped = 'gzip' in request.headers.get('Accept-Encoding', '')
    resp = app.response_class(blob if zipped else gzip.decompress(blob), mimetype=mimetype)
    if zipped:
        resp.headers['Content-Encoding'] = 'gzip'
    resp.headers['Vary'] = 'Accept-Encoding'
    resp.headers['Cache-Control'] = 'public, max-age=60'
    return resp


def _runeprofile_answer(key, part='profile', rsn=None):
    connection = None
    try:
        connection = _runeprofile_connect()
        cursor = connection.cursor(dictionary=True)
        account = None
        if rsn is not None:
            account = _runeprofile_account(cursor, rsn)
            if not account:
                return jsonify({"error": "Not an account of a member"}), 404
        row = _runeprofile_copy(cursor, key, account)
        if row is None:
            return jsonify({"error": "RuneProfile gives no answer right now"}), 503
        if part == 'model':
            return _runeprofile_send(row['model'], 'application/octet-stream') if row['model'] else ('', 204)
        if not row['found']:
            return jsonify({"full": None, "activities": []})
        return _runeprofile_send(row['profile'], 'application/json')
    except mysql.connector.Error as err:
        print(f"Error reading the RuneProfile copies: {err}")
        return jsonify({"error": "The copies can not be read"}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


@app.route('/api/runeprofile/account/<rsn>', methods=['GET'])
def get_runeprofile_account(rsn):
    """{full, activities, copiedAt} of a member's account. full is null when it is not on RuneProfile."""
    return _runeprofile_answer(_norm_name(rsn)[:50], rsn=rsn)


@app.route('/api/runeprofile/account/<rsn>/model', methods=['GET'])
def get_runeprofile_model(rsn):
    """The 3D file of the character, or an empty answer (204) when there is none."""
    return _runeprofile_answer(_norm_name(rsn)[:50], part='model', rsn=rsn)


@app.route('/api/runeprofile/pets', methods=['GET'])
def get_runeprofile_pets():
    """The newest pets in the clan, for the front page."""
    return _runeprofile_answer(RUNEPROFILE_PETS)


# The parade on the front page: every member with a saved character, in one answer. This only
# reads the copies. Asking RuneProfile for the whole clan at once would go over its limit.
_characters = {"mark": None, "zipped": b''}


def _runeprofile_characters(cursor):
    """(mark, zipped answer). The answer is the length of the JSON part (4 bytes, little endian),
    the JSON [{name, rsn, size}], and then the 3D files one after the other. One character per
    member: the main when it has one, otherwise an alt. The mark changes when anything does."""
    cursor.execute("SELECT rsn, MD5(model) AS mark FROM runeprofile_copies WHERE model IS NOT NULL")
    marks = {row['rsn']: row['mark'] for row in cursor.fetchall()}
    cursor.execute("""SELECT displayName, mainRSN, altRSN, alt2RSN FROM users WHERE isActive = 1
                      ORDER BY rankId DESC, points DESC, userId""")
    walkers, taken = [], set()
    for row in cursor.fetchall():
        for rsn in (row['mainRSN'], row['altRSN'], row['alt2RSN']):
            key = _norm_name(rsn)
            if key in marks and key not in taken:
                taken.add(key)
                walkers.append((row['displayName'], rsn.strip(), key))
                break
    mark = hashlib.md5(json.dumps([w + (marks[w[2]],) for w in walkers]).encode('utf-8')).hexdigest()
    if _characters["mark"] == mark:
        return mark, _characters["zipped"]

    cursor.execute("SELECT rsn, model FROM runeprofile_copies WHERE model IS NOT NULL")
    models = {row['rsn']: bytes(row['model']) for row in cursor.fetchall() if row['rsn'] in taken}
    head, files = [], []
    for name, rsn, key in walkers:
        try:
            model = gzip.decompress(models[key])
        except (KeyError, OSError, EOFError):
            continue  # gone since the first question, or a broken copy
        if model:
            head.append({"name": name, "rsn": rsn, "size": len(model)})
            files.append(model)
    head = json.dumps(head, separators=(',', ':')).encode('utf-8')
    zipped = gzip.compress(len(head).to_bytes(4, 'little') + head + b''.join(files), 6)
    _characters.update(mark=mark, zipped=zipped)
    return mark, zipped


@app.route('/api/runeprofile/characters', methods=['GET'])
def get_runeprofile_characters():
    """The saved characters of all members, see _runeprofile_characters."""
    connection = None
    try:
        connection = _runeprofile_connect()
        mark, zipped = _runeprofile_characters(connection.cursor(dictionary=True))
        resp = _runeprofile_send(zipped, 'application/octet-stream')
        resp.headers['Cache-Control'] = 'public, max-age=600'
        resp.set_etag(mark, weak=True)
        return resp.make_conditional(request)
    except mysql.connector.Error as err:
        print(f"Error reading the RuneProfile characters: {err}")
        return jsonify({"error": "The copies can not be read"}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


def _runeprofile_oldest(cursor):
    """(key, account) of the member's account whose copy waits the longest, or None when every
    copy is less than a day old. Accounts without a copy go first."""
    cursor.execute("SELECT mainRSN, altRSN, alt2RSN FROM users WHERE isActive = 1")
    accounts = {_norm_name(v): v.strip() for row in cursor.fetchall() for v in row.values() if v and v.strip()}
    cursor.execute("SELECT rsn, next_check FROM runeprofile_copies")
    checked = {row['rsn']: row['next_check'] for row in cursor.fetchall()}
    due = [(checked.get(key[:50], 0), key[:50], account) for key, account in accounts.items()
           if key and not RUNEPROFILE_NO_NAME.match(key)]
    first = min(due, default=None)
    return first[1:] if first and first[0] < time.time() - RUNEPROFILE_DAY else None


def _runeprofile_loop():
    """Background thread. When there are more workers they can't do the same account twice:
    _runeprofile_copy lets only one of them renew it."""
    while True:
        time.sleep(RUNEPROFILE_EVERY)
        connection = None
        try:
            connection = _runeprofile_connect()
            cursor = connection.cursor(dictionary=True)
            oldest = _runeprofile_oldest(cursor)
            if oldest:
                _runeprofile_copy(cursor, *oldest)
        except Exception as err:
            print(f"Could not renew a RuneProfile copy: {err}")
        finally:
            if connection and connection.is_connected():
                connection.close()


threading.Thread(target=_runeprofile_loop, daemon=True).start()


# --- WRAPPED: THE YEAR OF EVERY MEMBER ---
# Everything the website needs for Wrapped, in one answer. The numbers of WiseOldMan are collected here one
# account at a time and kept in sanitybingo.wrapped_copies. So visitors never wait for WiseOldMan, and don't use
# up the 20 requests a minute they have there. The table can always be emptied, then it is filled again.
WRAPPED_FIRST = 2026
WRAPPED_KEEP = 30 * 60  # the answer, and the lists of the whole clan
WRAPPED_ACCOUNT_KEEP = 12 * 60 * 60
WRAPPED_FINAL = 24 * 60 * 60  # what was asked this long after a month or year stays as it is
WRAPPED_ACCOUNTS = 20  # accounts per turn
WRAPPED_CLAN, WRAPPED_ANSWER = '@clan', '@answer'  # stored between the accounts; no account can have these names
_wrapped = {"table": False, "wait": {}, "renewing": threading.Lock()}


def _wrapped_connect():
    connection = mysql.connector.connect(**BINGO_DB_CONFIG)
    connection.autocommit = True
    if not _wrapped["table"]:
        cursor = connection.cursor()
        cursor.execute("SHOW TABLES LIKE 'wrapped_copies'")
        if not cursor.fetchall():
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS wrapped_copies (
                    year SMALLINT NOT NULL,
                    name VARCHAR(50) NOT NULL,
                    saved_at BIGINT NOT NULL,
                    data MEDIUMBLOB NOT NULL,
                    PRIMARY KEY (year, name)
                ) DEFAULT CHARSET=utf8mb4
            """)
        cursor.close()
        _wrapped["table"] = True
    return connection


def _wrapped_lock(cursor, name, wait=0):
    """Only one worker at a time. The lock is gone when the connection closes."""
    cursor.execute("SELECT GET_LOCK(%s, %s) AS free", ("sanity_wrapped_" + name, wait))
    return cursor.fetchall()[0]['free'] == 1


def _wrapped_save(cursor, year, name, data):
    cursor.execute("REPLACE INTO wrapped_copies (year, name, saved_at, data) VALUES (%s, %s, %s, %s)",
                   (year, name, int(time.time()), _runeprofile_pack(data)))


def _wrapped_month(year, i):
    """The first moment of month i (0 is January, 12 is January of the next year)."""
    return datetime.datetime(year + i // 12, i % 12 + 1, 1)


def _wrapped_epoch(moment):
    return int((moment - datetime.datetime(1970, 1, 1)).total_seconds())


def _wrapped_wom(path, year, first=0, end=12):
    """What WiseOldMan has from the start of month first to the start of month end. None for an unknown account."""
    dates = "&".join(f"{key}={_wrapped_month(year, i):%Y-%m-%d}T00:00:00.000Z"
                     for key, i in (("startDate", first), ("endDate", end)))
    resp = _wom_get_paced(f"{WOM_API_BASE}{path}{'&' if '?' in path else '?'}{dates}")
    if resp.status_code in (400, 404):
        return None
    resp.raise_for_status()
    return resp.json()


def _wrapped_months(year):
    """How many months of the year have started."""
    now = datetime.datetime.utcnow()
    return 12 if now.year > year else now.month


def _wrapped_clan(year, old, old_at):
    """{ehb, log, months}: what every account in the WiseOldMan group gained, in the year and per month."""
    def gained(metric, first=0, end=12):
        rows = _wrapped_wom(f"/groups/{WOM_GROUP_ID}/gained?metric={metric}&limit=50", year, first, end)
        if rows is None:
            raise RuntimeError("WiseOldMan does not know the group")
        return {_wom_same(row['player']['username']): row['data'] for row in rows}

    def hours(rows):
        return {name: round(data['gained'], 2) for name, data in rows.items() if data['gained'] > 0}

    kept = (old or {}).get('months') or []
    months = [kept[i] if i < len(kept) and old_at > _wrapped_epoch(_wrapped_month(year, i + 1)) + WRAPPED_FINAL
              else hours(gained('ehb', i, i + 1)) for i in range(_wrapped_months(year))]
    # Without a number at the start of the year, everything in the log would count as new
    log = {name: data['gained'] for name, data in gained('collections_logged').items()
           if data['gained'] > 0 and data['start'] >= 0}
    ehb = gained('ehb')
    return {"ehb": hours(ehb), "log": log, "months": months, "accounts": sorted(ehb)}


def _wrapped_spread(year, months, missing, line):
    """WiseOldMan counts a month from the first to the last update in it. What was gained between two updates in
    different months is missing then, and is spread here over the days between those updates."""
    points = sorted((datetime.datetime.strptime(p['date'][:19], '%Y-%m-%dT%H:%M:%S'), p['value'])
                    for p in line or [] if p['value'] >= 0)
    steps = [(a, b, max(0, after - before)) for (a, before), (b, after) in zip(points, points[1:]) if a.month != b.month]
    if not any(gain for _, _, gain in steps):
        steps = [(a, b, (b - a).total_seconds()) for a, b, _ in steps]
    total = sum(gain for _, _, gain in steps)
    months = list(months)
    for a, b, gain in steps:
        for i in range(a.month - 1, b.month):
            days = min(b, _wrapped_month(year, i + 1)) - max(a, _wrapped_month(year, i))
            months[i] += missing * gain / total * (days / (b - a))
    return months


def _wrapped_account(year, name, clan, old, old_at):
    """{h, b, m, raw}: hours bossed (EHB), {boss: [kills, hours]} and the hours per month of one account.
    raw is what WiseOldMan has per month, without the hours between two months. Always with the EHB rates of
    today, because the history (snapshots) of WiseOldMan has the rates of back then."""
    path = "/players/" + requests.utils.quote(name)
    year_data = _wrapped_wom(path + "/gained", year)
    if year_data is None:
        return {"h": 0, "b": {}, "m": [], "raw": []}
    hours = max(0, ((year_data['data'].get('computed') or {}).get('ehb') or {}).get('value', {}).get('gained') or 0)
    bosses = {metric: [boss['kills']['gained'], round(max(0, boss['ehb']['gained']), 2)]
              for metric, boss in year_data['data']['bosses'].items() if boss['kills']['gained'] > 0}

    raw, kept = [], (old or {}).get('raw') or []
    for i in range(_wrapped_months(year)):
        if name in clan['accounts']:
            raw.append(clan['months'][i].get(name, 0))
        elif i < len(kept) and old_at > _wrapped_epoch(_wrapped_month(year, i + 1)) + WRAPPED_FINAL:
            raw.append(kept[i])
        elif hours < 1:
            raw.append(0)
        else:
            month = _wrapped_wom(path + "/gained", year, i, i + 1) or {"data": {}}
            value = ((month['data'].get('computed') or {}).get('ehb') or {}).get('value', {}).get('gained') or 0
            raw.append(round(max(0, value), 2))
    months, missing = raw, hours - sum(raw)
    if missing >= 1:
        months = _wrapped_spread(year, raw, missing, _wrapped_wom(path + "/snapshots/timeline?metric=ehb", year))
    return {"h": round(hours, 2), "b": bosses, "m": [round(v, 2) for v in months], "raw": raw}


def _wrapped_round(year):
    """One turn of the background thread: the lists of the clan, and the accounts that wait the longest.
    True when more accounts are waiting."""
    connection = _wrapped_connect()
    try:
        cursor = connection.cursor(dictionary=True)
        if not _wrapped_lock(cursor, "accounts"):
            return False
        now, final = time.time(), _wrapped_epoch(_wrapped_month(year, 12)) + WRAPPED_FINAL
        cursor.execute("SELECT name, saved_at FROM wrapped_copies WHERE year = %s", (year,))
        saved = {row['name']: row['saved_at'] for row in cursor.fetchall()}

        def due(name, keep):
            return saved.get(name, 0) < min(final, now - keep) and _wrapped["wait"].get(name, 0) < now

        def load(name):
            cursor.execute("SELECT data FROM wrapped_copies WHERE year = %s AND name = %s", (year, name))
            row = cursor.fetchall()
            return _runeprofile_unpack(row[0]['data']) if row else None

        clan = load(WRAPPED_CLAN)
        if due(WRAPPED_CLAN, WRAPPED_KEEP):
            clan = _wrapped_clan(year, clan, saved.get(WRAPPED_CLAN, 0))
            _wrapped_save(cursor, year, WRAPPED_CLAN, clan)

        cursor.execute("SELECT mainRSN, altRSN, alt2RSN FROM sanity2.users WHERE isActive = 1")
        accounts = {_wom_same(value) for row in cursor.fetchall() for value in row.values() if _wom_rsn(value)}
        waiting = sorted((saved.get(name, 0), name) for name in accounts if due(name, WRAPPED_ACCOUNT_KEEP))
        failed = 0
        for old_at, name in waiting[:WRAPPED_ACCOUNTS]:
            try:
                _wrapped_save(cursor, year, name, _wrapped_account(year, name, clan, load(name), old_at))
                failed = 0
            except (requests.RequestException, KeyError, TypeError, ValueError) as err:
                print(f"No Wrapped numbers for {name}: {type(err).__name__}")
                _wrapped["wait"][name] = time.time() + WRAPPED_KEEP
                failed += 1
                if failed == 3:  # then it is WiseOldMan, not the account
                    return False
        return len(waiting) > WRAPPED_ACCOUNTS
    finally:
        connection.close()


# What the clan talks about. Only numbers are kept and sent, never a message. The messages are read once, some
# thousands per turn, and after that only the new ones. Another list of words starts the count again.
WRAPPED_CHAT = '@chat'
CHAT_BATCH, CHAT_TURN = 5000, 20  # messages per query, queries per turn
CHAT_OPEN = 60  # members who wrote in a channel in the last year. With fewer it can be a ticket or a private channel
CHAT_SILENCE = 60 * 60
# One word, or more with a _ between them
CHAT_WORDS = {key: words.split() for key, words in {
    "cats": "cat cats kitten kittens kitty",
    "dogs": "dog dogs doggo puppy puppies",
    "food": "food pizza burger burgers kebab dinner lunch breakfast hungry pasta cook cooking steak bbq sushi",
    "drinks": "beer beers pint pints drunk hungover hangover vodka wine whiskey pub",
    "coffee": "coffee espresso redbull red_bull energy_drink energy_drinks caffeine",
    "football": "football world_cup westham west_ham arsenal liverpool chelsea england argentina messi ronaldo "
                "premier_league penalty offside",
    "gym": "gym bench protein leg_day deadlift deadlifts creatine",
    "sleep": "sleep sleeping bed nap tired asleep",
    "work": "work meeting meetings office boss_man",
    "movies": "movie movies film films netflix series episode episodes harry_potter",
    "music": "song songs music spotify album concert playlist",
    "weather": "weather rain raining snow snowing sunny heatwave",
    "cars": "car cars driving bmw audi garage",
    "holiday": "holiday holidays vacation flight airport beach",
    "money": "rent mortgage stock stocks crypto bitcoin salary",
    "games": "minecraft valorant fortnite steam ps5 xbox poe elden_ring",
    "christmas": "christmas xmas santa",
    "deadman": "dmm deadman breach",
    "leagues": "leagues relic relics pact pacts",
    "hunt": "the_hunt",
    "tob": "tob verzik xarpus sotetseg maiden nylo nylos nylocas",
    "cox": "cox olm chambers",
    "toa": "toa warden wardens akkha zebak kephri",
    "nex": "nex",
    "doom": "doom",
    "yama": "yama",
    "colosseum": "colosseum colo sol inferno zuk",
    "diary": "diary diaries",
    "bingo": "bingo",
    "purples": "purp purps purple purples",
    "luck": "rng spoon spooned spoons dry",
    "ironman": "iron irons ironman ironmen gim hcim",
    "puzzles": "maptap rngdle krillion wordle",
    # Not a subject, but a habit
    "gz": "gz gzz gzzz grats gratz congrats congratz",
    "ffs": "ffs",
    "swear": "fuck fucks fucked fucking fuckin fucker motherfucker shit shits shitty bullshit bitch bitches ass "
             "arse asshole arsehole cunt cunts dick dicks dickhead bollocks wanker damn piss pissed crap twat prick",
}.items()}
CHAT_HABITS = ("gz", "ffs", "swear")
_chat_key = {word.replace("_", " "): key for key, words in CHAT_WORDS.items() for word in words}
# The daily puzzles that members post: what tells two results apart, and the score
CHAT_PUZZLES = {
    "maptap": re.compile(r"maptap\.gg\s+(\w+ \d+)[\s\S]*?final score:?\s*\**(\d{1,4})\b", re.I),
    "krillion": re.compile(r"krillion #(\d+)\s+(\d{1,6})\b", re.I),
    "rngdle": re.compile(r"rngdle\s+(\d+)\b[\s\S]*?([\d,]+) EP\b", re.I),
}
CHAT_VERSION = hashlib.md5(json.dumps([CHAT_WORDS, CHAT_OPEN, CHAT_SILENCE, [p.pattern for p in CHAT_PUZZLES.values()]],
                                      sort_keys=True).encode()).hexdigest()
_chat_noise = re.compile(r"<[^>]*>|https?://\S+")
_chat_word = re.compile(r"[a-z0-9]+")
_chat_mention = re.compile(r"<@!?(\d+)>")


def _chat_words(text):
    """The keys of CHAT_WORDS that are in a message, each once."""
    words = _chat_word.findall(_chat_noise.sub(" ", text).lower())
    found = {_chat_key[word] for word in words if word in _chat_key}
    found.update(_chat_key[pair] for pair in map(" ".join, zip(words, words[1:])) if pair in _chat_key)
    return found


def _chat_first_id(moment):
    """The lowest id a message of this moment can have. Discord puts the time in the id."""
    return (_wrapped_epoch(moment) * 1000 - 1420070400000) << 22


def _chat_add(state, author, channel, text, moment, members):
    """Counts one message."""
    now, day = _wrapped_epoch(moment), moment.toordinal()
    if channel == state["channels"][0]:  # the busiest one. Who wrote last before it was silent?
        if state["last"] and now - state["last"][1] > CHAT_SILENCE and state["last"][0] in state["people"]:
            state["people"][state["last"][0]]["k"] += 1
        state["last"] = [str(author), now]
    if author not in members:
        return
    person = state["people"].setdefault(str(author), {"n": 0, "w": {}, "p": {}, "d": [0, 0, 0, 0], "k": 0, "g": 0})
    person["n"] += 1
    last, streak, longest, days = person["d"]
    if day != last:
        streak = streak + 1 if day == last + 1 else 1
        person["d"] = [day, streak, max(longest, streak), days + 1]
    state["total"][moment.month - 1] += 1
    if not text:
        return
    for key in _chat_words(text):
        person["w"][key] = person["w"].get(key, 0) + 1
        state["months"].setdefault(key, [0] * 12)[moment.month - 1] += 1
    for name in {int(value) for value in _chat_mention.findall(text)}:
        if name != author and name in members:
            state["people"].setdefault(str(name), {"n": 0, "w": {}, "p": {}, "d": [0, 0, 0, 0], "k": 0, "g": 0})["g"] += 1
    for game, pattern in CHAT_PUZZLES.items():
        found = pattern.search(text)
        if found:
            count, best, total, before = person["p"].get(game, [0, 0, 0, ""])
            if found.group(1).lower() != before:  # not the same result again
                score = int(found.group(2).replace(",", ""))
                person["p"][game] = [count + 1, max(best, score), total + score, found.group(1).lower()]


def _wrapped_chat(year):
    """One turn of the background thread: counts the messages that are new. True when there are more."""
    connection = _wrapped_connect()
    try:
        cursor = connection.cursor(dictionary=True)
        if not _wrapped_lock(cursor, "chat"):
            return False
        cursor.execute("SELECT saved_at, data FROM wrapped_copies WHERE year = %s AND name = %s", (year, WRAPPED_CHAT))
        row = cursor.fetchall()
        state = _runeprofile_unpack(row[0]['data']) if row else {}
        if state.get("version") != CHAT_VERSION:
            cursor.execute("""
                SELECT l.messageChan, COUNT(*) AS total FROM sanity2.loggedmsgs l
                JOIN sanity2.users u ON u.userId = l.authorID AND u.isActive = 1
                WHERE l.datetimeMSG >= %s GROUP BY l.messageChan HAVING COUNT(DISTINCT l.authorID) >= %s ORDER BY total DESC
            """, (datetime.datetime.utcnow() - timedelta(days=365), CHAT_OPEN))
            state = {"version": CHAT_VERSION, "id": _chat_first_id(_wrapped_month(year, 0)) - 1, "done": False,
                     "channels": [r['messageChan'] for r in cursor.fetchall()], "people": {}, "months": {},
                     "total": [0] * 12, "last": None}
            if not state["channels"]:
                return False
        elif state["done"] and row[0]['saved_at'] > time.time() - WRAPPED_KEEP:
            return False

        cursor.execute("SELECT userId FROM sanity2.users WHERE isActive = 1 AND displayName <> %s", (OUTSIDER_NAME,))
        members, channels = {r['userId'] for r in cursor.fetchall()}, set(state["channels"])
        # The bot can be a bit late with the newest ones
        end = _chat_first_id(min(_wrapped_month(year, 12), datetime.datetime.utcnow() - timedelta(minutes=10)))
        more = True
        for turn in range(CHAT_TURN):
            cursor.execute("""
                SELECT messageID, authorID, messageChan, messageContent, datetimeMSG FROM sanity2.loggedmsgs
                WHERE messageID > %s AND messageID < %s ORDER BY messageID LIMIT %s
            """, (state["id"], end, CHAT_BATCH))
            rows = cursor.fetchall()
            for r in rows:
                if r['messageChan'] in channels and r['datetimeMSG'] and r['datetimeMSG'].year == year:
                    _chat_add(state, r['authorID'], r['messageChan'], r['messageContent'], r['datetimeMSG'], members)
            if rows:
                state["id"] = rows[-1]['messageID']
            if len(rows) < CHAT_BATCH:
                more = False
                break
            time.sleep(.2)  # visitors go first
        state["done"] = state["done"] or not more
        _wrapped_save(cursor, year, WRAPPED_CHAT, state)
        return more
    finally:
        connection.close()


def _chat_answer(state, names):
    """The counts of the members for the website, or None when not everything is counted yet."""
    if not state or not state.get("done"):
        return None
    people = {}
    for user, person in state["people"].items():
        if int(user) in names and person["n"]:
            words = person["w"]
            people[names[int(user)]] = {
                "n": person["n"], "w": {key: words[key] for key in words if key not in CHAT_HABITS},
                "p": {game: [count, best, round(total / count, 1)] for game, (count, best, total, _) in person["p"].items()},
                "h": {"streak": person["d"][2], "days": person["d"][3], "silence": person["k"], "pinged": person["g"],
                      **{key: words[key] for key in CHAT_HABITS if key in words}},
            }
    return {"people": people, "total": state["total"],
            "months": {key: value for key, value in state["months"].items() if key not in CHAT_HABITS}}


def _wrapped_numbers(cursor, year):
    """The answer for the website, from the copies and the clan's own tables."""
    cursor.execute("SELECT name, data FROM wrapped_copies WHERE year = %s AND name <> %s", (year, WRAPPED_ANSWER))
    accounts = {row['name']: _runeprofile_unpack(row['data']) for row in cursor.fetchall()}
    clan, chat = accounts.pop(WRAPPED_CLAN, {}), accounts.pop(WRAPPED_CHAT, None)
    for account in accounts.values():
        account.pop('raw', None)
    dates = (_wrapped_month(year, 0), _wrapped_month(year, 12))

    cursor.execute("SELECT userId, displayName FROM sanity2.users WHERE isActive = 1 AND displayName <> %s",
                   (OUTSIDER_NAME,))
    names = {row['userId']: row['displayName'] for row in cursor.fetchall()}

    def per_month(query, number):
        months = {}
        cursor.execute(query, dates)
        for row in cursor.fetchall():
            if row['userId'] in names:
                months.setdefault(names[row['userId']], [0] * 12)[row['month'] - 1] = number(row['total'] or 0)
        return months

    messages = per_month("""
        SELECT authorID AS userId, MONTH(datetimeMSG) AS month, COUNT(*) AS total FROM sanity2.loggedmsgs
        WHERE datetimeMSG >= %s AND datetimeMSG < %s GROUP BY authorID, MONTH(datetimeMSG)
    """, int)
    try:
        voice = per_month("""
            SELECT userId, MONTH(day) AS month, SUM(socialSeconds) AS total FROM sanity2.userdaily
            WHERE day >= %s AND day < %s GROUP BY userId, MONTH(day)
        """, lambda seconds: round(float(seconds) / 3600, 1))
    except mysql.connector.Error as err:  # the table is missing, or this user may not read it
        print(f"No voice totals: {err}")
        voice = {}
    try:  # hours muted, streamed and in voice at all
        cursor.execute("""
            SELECT userId, SUM(mutedSeconds) AS muted, SUM(streamSeconds) AS streamed, SUM(vcSeconds) AS total
            FROM sanity2.userdaily WHERE day >= %s AND day < %s GROUP BY userId
        """, dates)
        mic = {names[row['userId']]: [round(float(row[key] or 0) / 3600, 1) for key in ('muted', 'streamed', 'total')]
               for row in cursor.fetchall() if row['userId'] in names}
    except mysql.connector.Error as err:
        print(f"No muted hours: {err}")
        mic = {}

    cursor.execute("""
        SELECT u.displayName, SUM(p.points) AS total FROM sanity2.pointtracker p
        JOIN sanity2.users u ON u.userId = p.userId
        WHERE p.points > 0 AND p.date >= %s AND p.date < %s GROUP BY u.displayName
    """, dates)
    points = {row['displayName']: int(row['total']) for row in cursor.fetchall()}

    # For the diary carries and tiers. The website knows from the note which is which (pointKind)
    cursor.execute("""
        SELECT u.displayName, p.points, p.notes, p.date FROM sanity2.pointtracker p
        JOIN sanity2.users u ON u.userId = p.userId
        WHERE p.points > 0 AND p.date >= %s AND p.date < %s AND p.notes LIKE %s ORDER BY p.Id
    """, dates + ('%diary%',))
    diary = [[row['displayName'], row['points'], row['notes'], _wrapped_epoch(row['date'])] for row in cursor.fetchall()]

    # The same rows as /api/drops and /api/personalbests, without the pictures and everything else a slide has no use for
    cursor.execute("""
        SELECT s.Id, submitter_u.displayName AS submitter, s.notes, s.value, st.name AS status, s.submittedDate,
               GROUP_CONCAT(u.displayName ORDER BY sp.id SEPARATOR ', ') AS member_names
        FROM sanity2.submissions s
        JOIN sanity2.submissionstatus st ON st.id = s.status
        LEFT JOIN sanity2.submission_participants sp ON sp.dropId = s.Id
        LEFT JOIN sanity2.users u ON u.userId = sp.userId
        LEFT JOIN sanity2.users submitter_u ON submitter_u.userId = s.userId
        WHERE st.name IN ('Approved', 'Submitted') AND s.submittedDate >= %s AND s.submittedDate < %s
        GROUP BY s.Id, submitter_u.displayName, s.notes, s.value, st.name, s.submittedDate
        ORDER BY s.Id DESC
    """, dates)
    rows = cursor.fetchall()
    _add_members(cursor, rows)
    drops = [[row['Id'], row['submitter'], row['member_names'], row['notes'], int(row['value'] or 0), row['status'],
              _wrapped_epoch(row['submittedDate'])] for row in rows]
    cursor.execute(PERSONAL_BESTS_QUERY)
    pbs = [[row['submissionId'], row['boss_name'], row['scale'], row['time'], row['member_names'],
            _wrapped_epoch(row['submittedDate']) if row['submittedDate'] else None, row['status']]
           for row in cursor.fetchall() if row['time']]
    return {"year": year, "savedAt": int(time.time()), "accounts": accounts, "ehb": clan.get('ehb') or {},
            "log": clan.get('log') or {}, "messages": messages, "voice": voice, "mic": mic,
            "points": points, "diary": diary, "drops": drops, "pbs": pbs, "chat": _chat_answer(chat, names)}


def _wrapped_renew(year, wait=0, now=False):
    """Saves a new answer when the old one is too old, or always with now=True. When another worker is busy with
    it: waits that many seconds for it."""
    connection = _wrapped_connect()
    try:
        cursor = connection.cursor(dictionary=True)
        if not _wrapped_lock(cursor, "answer", wait):
            return
        cursor.execute("SELECT saved_at FROM wrapped_copies WHERE year = %s AND name = %s", (year, WRAPPED_ANSWER))
        saved = cursor.fetchall()
        if now or not saved or saved[0]['saved_at'] < time.time() - WRAPPED_KEEP:
            _wrapped_save(cursor, year, WRAPPED_ANSWER, _wrapped_numbers(cursor, year))
    finally:
        connection.close()


def _wrapped_renew_later(year):
    try:
        _wrapped_renew(year)
    except Exception as err:
        print(f"Could not renew Wrapped {year}: {err}")
    finally:
        _wrapped["renewing"].release()


def _wrapped_loop():
    """Background thread. Collects in December and January, when Wrapped is on the front page."""
    busy = False
    while True:
        more = False
        try:
            today = datetime.datetime.utcnow()
            if today.month in (12, 1):
                year = today.year - (today.month == 1)
                _wrapped_renew(year)
                try:
                    more = _wrapped_chat(year)
                except Exception as err:  # the rest goes on without it
                    print(f"Could not count the messages for Wrapped: {err}")
                more = _wrapped_round(year) or more
                if busy and not more:
                    _wrapped_renew(year, now=True)
        except Exception as err:
            print(f"Could not collect the numbers for Wrapped: {err}")
        busy = more
        time.sleep(5 if more else 5 * 60)


threading.Thread(target=_wrapped_loop, daemon=True).start()


@app.route('/api/wrapped/<int:year>', methods=['GET'])
def get_wrapped(year):
    """{accounts: {account: {h, b, m}}, ehb, log, messages, voice, mic, points, diary, drops, pbs, chat} of a year.
    An answer that is too old is still sent, and renewed after that, so nobody has to wait."""
    if not WRAPPED_FIRST <= year <= datetime.datetime.utcnow().year:
        return jsonify({"error": "There is no Wrapped for this year"}), 404
    connection = None
    try:
        connection = _wrapped_connect()
        cursor = connection.cursor(dictionary=True)
        rows = []
        for attempt in range(2):
            cursor.execute("SELECT saved_at, data FROM wrapped_copies WHERE year = %s AND name = %s", (year, WRAPPED_ANSWER))
            rows = cursor.fetchall()
            if rows or attempt:
                break
            _wrapped_renew(year, wait=20)
        if not rows:
            return jsonify({"error": "The numbers are not ready yet"}), 503
        if rows[0]['saved_at'] < time.time() - WRAPPED_KEEP and _wrapped["renewing"].acquire(blocking=False):
            threading.Thread(target=_wrapped_renew_later, args=(year,), daemon=True).start()
        return _runeprofile_send(rows[0]['data'], 'application/json')
    except mysql.connector.Error as err:
        print(f"Error reading Wrapped: {err}")
        return jsonify({"error": "The numbers can not be read"}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


# --- NEW BINGO BUILDER & MANAGEMENT API ENDPOINTS ---

@app.route('/api/bingo/events', methods=['GET'])
def get_all_events():
    """ Fetches bingo events. Use ?active_only=1 to filter to active events only. """
    active_only = request.args.get('active_only', default=None)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG, autocommit=True)
        cursor = connection.cursor(dictionary=True)
        # Ensure wom_id column exists
        try:
            cursor.execute("""
                SELECT COUNT(*) as cnt FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = 'sanitybingo' AND TABLE_NAME = 'bingo_events' AND COLUMN_NAME = 'wom_id'
            """)
            if cursor.fetchone()['cnt'] == 0:
                cursor.execute("ALTER TABLE bingo_events ADD COLUMN wom_id INT DEFAULT NULL")
        except:
            pass
        if active_only == '1':
            cursor.execute("SELECT id, name, start_date, end_date, is_active, wom_id FROM bingo_events WHERE is_active = 1 ORDER BY start_date DESC;")
        else:
            cursor.execute("SELECT id, name, start_date, end_date, is_active, wom_id FROM bingo_events ORDER BY start_date DESC;")
        events = cursor.fetchall()
        return jsonify(events)
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/board_details/<int:event_id>', methods=['GET'])
def get_board_details(event_id):
    """ Fetches all tiles and their associated items for a specific event's board. """
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        cursor.execute("SELECT id FROM bingo_boards WHERE event_id = %s", (event_id,))
        board_result = cursor.fetchone()
        if not board_result:
            return jsonify([])

        board_id = board_result['id']

        # Fetch tiles with boss images
        tile_query = """
            SELECT 
                bt.id, 
                bt.position, 
                bt.task_name, 
                bt.description, 
                bt.tileType, 
                bt.dropOrPointReq, 
                bt.points
            FROM bingo_tiles bt 
            WHERE bt.board_id = %s
            ORDER BY bt.position
        """
        cursor.execute(tile_query, (board_id,))
        tiles = _add_boss_pictures(cursor, cursor.fetchall())

        if not tiles:
            return jsonify([])

        tile_ids = [tile['id'] for tile in tiles]
        placeholders = ','.join(['%s'] * len(tile_ids))

        # Fetch associated items
        item_query = f"SELECT tileId, dropName FROM bingo_tile_items WHERE tileId IN ({placeholders});"
        cursor.execute(item_query, tuple(tile_ids))
        items = cursor.fetchall()

        items_map = {}
        for item in items:
            tile_id = item['tileId']
            if tile_id not in items_map:
                items_map[tile_id] = []
            items_map[tile_id].append(item['dropName'])

        for tile in tiles:
            tile['items'] = items_map.get(tile['id'], [])

        return jsonify(_without_secrets(tiles, 'id', _shown_tiles(cursor, event_id)))

    except mysql.connector.Error as err:
        print(f"Error in get_board_details: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- Board layout: Normal vs Levels ---
# Normal: 5x5 grid, all tiles visible, optional bonus per completed row/column.
# Levels: grid_rows x grid_cols, each row is a level. Only Level 1 is shown at
# the start; a level is revealed once any team completes the level before it,
# and a team only scores on a level after completing the one before it. The
# frontend works out progress and reveals from the drops; the backend stores
# the layout (and the approved exceptions, see bingo_level_overrides).
BOARD_TYPES = ('normal', 'levels')
MAX_LEVELS = 20
MAX_TILES_PER_LEVEL = 10

_BOARD_SETTING_COLUMNS = {
    'bonus_points': "INT DEFAULT 0",
    'board_type': "VARCHAR(16) NOT NULL DEFAULT 'normal'",
    'grid_rows': "INT NOT NULL DEFAULT 5",
    'grid_cols': "INT NOT NULL DEFAULT 5",
}


def _ensure_board_setting_columns(cursor):
    """Add any missing settings columns to bingo_boards. Returns the set of
    columns that exist afterwards, so callers can tell when one could not be
    added (e.g. the DB user is not allowed to ALTER; see levels_schema.sql)."""
    existing = set()
    try:
        cursor.execute("""
            SELECT COLUMN_NAME FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = 'sanitybingo' AND TABLE_NAME = 'bingo_boards'
        """)
        for row in cursor.fetchall():
            existing.add(row['COLUMN_NAME'] if isinstance(row, dict) else row[0])
        for column, definition in _BOARD_SETTING_COLUMNS.items():
            if column not in existing:
                cursor.execute(f"ALTER TABLE bingo_boards ADD COLUMN {column} {definition}")
                existing.add(column)
    except mysql.connector.Error as err:
        print(f"Warning: could not add bingo_boards settings columns: {err}")
    return existing


def _normalize_board_layout(board_type, grid_rows, grid_cols):
    """Validated (board_type, grid_rows, grid_cols). Normal boards are always 5x5."""
    if board_type not in BOARD_TYPES or board_type == 'normal':
        return 'normal', 5, 5

    def clamp(value, low, high):
        try:
            return max(low, min(high, int(value)))
        except (TypeError, ValueError):
            return 5

    return 'levels', clamp(grid_rows, 1, MAX_LEVELS), clamp(grid_cols, 1, MAX_TILES_PER_LEVEL)


@app.route('/api/bingo/board_settings/<int:event_id>', methods=['GET'])
def get_board_settings(event_id):
    """ Returns board-level settings: the per-line bonus points (Normal boards)
    and the layout (board_type 'normal' or 'levels', grid_rows, grid_cols). """
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)

        _ensure_board_setting_columns(cursor)

        cursor.execute("SELECT * FROM bingo_boards WHERE event_id = %s", (event_id,))
        board = cursor.fetchone()
        if not board:
            return jsonify({"board_id": None, "bonus_points": 0,
                            "board_type": "normal", "grid_rows": 5, "grid_cols": 5})
        board_type, grid_rows, grid_cols = _normalize_board_layout(
            board.get('board_type'), board.get('grid_rows'), board.get('grid_cols'))
        return jsonify({
            "board_id": board['id'],
            "bonus_points": int(board.get('bonus_points') or 0),
            "board_type": board_type,
            "grid_rows": grid_rows,
            "grid_cols": grid_cols,
        })
    except mysql.connector.Error as err:
        print(f"Error fetching board settings: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_board', methods=['POST'])
@bingo_admin_required
def update_bingo_board():
    """
    Updates an existing bingo board. Deletes old tiles and inserts new ones in a transaction.
    """
    data = request.get_json()
    event_id = data.get('eventId')
    tiles_data = data.get('tiles')
    bonus_points = data.get('bonusPoints')
    # Optional layout. Levels boards send every grid slot (empty ones too) so
    # each tile keeps its position = slot, which decides its level (row).
    board_type = data.get('boardType')
    grid_rows = data.get('gridRows')
    grid_cols = data.get('gridCols')
    # Levels boards: a code word per level, the first one for Level 1. Left out = keep the saved ones.
    codewords = data.get('codewords')

    if not event_id:
        return jsonify({"error": "Missing eventId"}), 400

    if codewords is not None and not (isinstance(codewords, list) and len(codewords) <= MAX_LEVELS
                                      and all(isinstance(w, str) and len(w) <= 100 for w in codewords)):
        return jsonify({"error": "A code word can have 100 characters at most"}), 400

    if not tiles_data:
        return jsonify({"error": "Missing tiles data"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        columns = _ensure_board_setting_columns(cursor)
        if codewords is not None:
            _ensure_codewords_table(cursor)  # before the changes: making a table commits them
        layout_columns = {'board_type', 'grid_rows', 'grid_cols'}
        if board_type == 'levels' and not layout_columns <= columns:
            return jsonify({"error": "bingo_boards is missing the Levels columns and the database "
                                     "user could not add them. Run levels_schema.sql, then save again."}), 500

        # Get the board_id for this event
        cursor.execute("SELECT id FROM bingo_boards WHERE event_id = %s", (event_id,))
        board_result = cursor.fetchone()
        if not board_result:
            return jsonify({"error": "No board found for this event"}), 404
        board_id = board_result[0]

        # Delete old tile items first
        cursor.execute("SELECT id FROM bingo_tiles WHERE board_id = %s", (board_id,))
        old_tile_ids_result = cursor.fetchall()
        if old_tile_ids_result:
            old_tile_ids = [item[0] for item in old_tile_ids_result]
            placeholders = ','.join(['%s'] * len(old_tile_ids))
            cursor.execute(f"DELETE FROM bingo_tile_items WHERE tileId IN ({placeholders})", tuple(old_tile_ids))

        # Delete old tiles
        cursor.execute("DELETE FROM bingo_tiles WHERE board_id = %s", (board_id,))

        # Insert new tiles
        tile_query = """
            INSERT INTO bingo_tiles (board_id, position, task_name, description, tileType, dropOrPointReq, points)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """
        item_query = "INSERT INTO bingo_tile_items (eventId, tileId, dropName) VALUES (%s, %s, %s)"

        tiles_inserted = 0
        for i, tile in enumerate(tiles_data):
            # Skip empty tiles
            if not tile.get('taskName') or tile['taskName'].strip() == '':
                continue

            # Determine the boss name to save in task_name
            final_boss_name = tile.get('customBossName', '') if tile.get('bossName') == 'custom' else tile.get(
                'bossName', '')

            # Combine taskName and description with a separator for the description field
            task_name_text = tile.get('taskName', '')
            description_text = tile.get('description', '')
            combined_description = f"{task_name_text} - {description_text}" if description_text else task_name_text

            cursor.execute(tile_query, (
                board_id,
                i + 1,
                final_boss_name,  # Boss name goes in task_name column
                combined_description,  # Combined task and description goes in description column
                tile.get('tileType', 'Unique'),
                tile.get('requirement', 1),
                tile.get('points', 0)
            ))
            tile_id = cursor.lastrowid
            tiles_inserted += 1

            # Insert associated items if any
            if tile.get('items'):
                items = [item.strip().lower() for item in tile['items'].split(',') if item.strip()]
                for item_name in items:
                    cursor.execute(item_query, (event_id, tile_id, item_name))

        # Update board-level bonus points if provided
        if bonus_points is not None and 'bonus_points' in columns:
            cursor.execute(
                "UPDATE bingo_boards SET bonus_points = %s WHERE id = %s",
                (int(bonus_points), board_id)
            )

        # Update the layout (Normal 5x5 / Levels rows x cols) if provided
        if board_type is not None and layout_columns <= columns:
            board_type, grid_rows, grid_cols = _normalize_board_layout(board_type, grid_rows, grid_cols)
            cursor.execute(
                "UPDATE bingo_boards SET board_type = %s, grid_rows = %s, grid_cols = %s WHERE id = %s",
                (board_type, grid_rows, grid_cols, board_id)
            )

        if codewords is not None:
            cursor.execute("DELETE FROM bingo_level_codewords WHERE event_id = %s", (event_id,))
            for level, word in enumerate(codewords, 1):
                if word.strip():
                    cursor.execute("INSERT INTO bingo_level_codewords (event_id, level, codeword) VALUES (%s, %s, %s)",
                                   (event_id, level, word.strip()))

        connection.commit()
        _plugin_bingo_cache.clear()
        return jsonify({
            "message": f"Board updated successfully. {tiles_inserted} tiles saved.",
            "tiles_count": tiles_inserted
        }), 200

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error updating board: {err}")
        return jsonify({"error": f"Database transaction failed: {err}"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/user/rankupnames', methods=['GET'])
def get_users_ranks():
    """
    Fetches all items with their boss and points for the auto-generator.
    This now reflects the user's provided JSON structure.
    """
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        # This query should match the structure of the user-provided JSON
        query = "select u.mainRSN, orm.osrsName from sanity2.users u inner join sanity2.osrsRankMapping orm on orm.discordRankId = u.rankId ;"
        cursor.execute(query)
        items = cursor.fetchall()
        return jsonify(items)
    except mysql.connector.Error as err:
        return jsonify({"error": f"Database query failed: {err}"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- ITEM POINTS PER BINGO ---
# Every bingo has its own item points in bingo_event_items, so new values for the
# next bingo never change the score of an older one. bingo_boss_items is the
# standard list: a new bingo uses it until its own list is saved in the Builder.
def _ensure_event_items(connection):
    """Creates bingo_event_items the first time and gives every bingo a copy of the standard list."""
    cursor = connection.cursor()
    try:
        cursor.execute("SHOW TABLES LIKE 'bingo_event_items'")
        if cursor.fetchall():
            return
        # Only one worker may do this
        cursor.execute("SELECT GET_LOCK('bingo_event_items', 15)")
        cursor.fetchall()
        connection.commit()  # look again with fresh eyes: another worker may just have made it
        try:
            cursor.execute("SHOW TABLES LIKE 'bingo_event_items'")
            if cursor.fetchall():
                return
            # Built under another name, so nobody can read a half-filled list
            cursor.execute("DROP TABLE IF EXISTS bingo_event_items_new")
            cursor.execute("""
                CREATE TABLE bingo_event_items_new (
                    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    event_id INT NOT NULL,
                    INDEX idx_event (event_id)
                )
                SELECT e.id AS event_id, i.bossName, i.item, i.itemPoints, i.droprate, i.hoursToGetDrop
                FROM bingo_events e CROSS JOIN bingo_boss_items i
                ORDER BY e.id, i.id
            """)
            # Summer Bingo 2026 (event 5) was played with 6 points for an Echo Crystal
            cursor.execute("UPDATE bingo_event_items_new SET itemPoints = 6 WHERE event_id = 5 AND item = 'Echo Crystal'")
            connection.commit()
            cursor.execute("RENAME TABLE bingo_event_items_new TO bingo_event_items")
        finally:
            cursor.execute("SELECT RELEASE_LOCK('bingo_event_items')")
            cursor.fetchall()
    finally:
        cursor.close()
        # MySQL refuses to read a table that is newer than the running transaction
        connection.commit()


def _keep_event_items(cursor):
    """Call this before the standard list changes: bingos that still use it get their own copy."""
    cursor.execute("""
        INSERT INTO bingo_event_items (event_id, bossName, item, itemPoints, droprate, hoursToGetDrop)
        SELECT e.id, i.bossName, i.item, i.itemPoints, i.droprate, i.hoursToGetDrop
        FROM bingo_events e CROSS JOIN bingo_boss_items i
        WHERE e.id NOT IN (SELECT event_id FROM (SELECT DISTINCT event_id FROM bingo_event_items) own)
        ORDER BY e.id, i.id
    """)


def _get_event_items(connection, event_id=None):
    """The item list of a bingo, or the standard list when it has none (or without an id)."""
    items = []
    if event_id:
        try:
            _ensure_event_items(connection)
        except mysql.connector.Error as err:
            # Not allowed to make the table: show the standard list instead of nothing
            print(f"bingo_event_items is missing, run items_per_bingo.sql: {err}")
            event_id = None
    cursor = connection.cursor(dictionary=True)
    try:
        columns = "bossName, droprate, hoursToGetDrop, id, item, itemPoints"
        if event_id:
            cursor.execute(f"SELECT {columns} FROM bingo_event_items WHERE event_id = %s ORDER BY bossName, item, id", (event_id,))
            items = cursor.fetchall()
        if not items:
            cursor.execute(f"SELECT {columns} FROM bingo_boss_items ORDER BY bossName, item")
            items = cursor.fetchall()
        return items
    finally:
        cursor.close()


@app.route('/api/bingo/bossitems', methods=['GET'])
def get_boss_items():
    """
    Fetches the boss items with their point values and drop rates.
    Use ?event_id= for the values of that bingo.
    """
    connection = None
    cursor = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        return jsonify(_get_event_items(connection, request.args.get('event_id', type=int)))
    except mysql.connector.Error as err:
        return jsonify({"error": f"Database query failed: {err}"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/create_event', methods=['POST'])
@bingo_admin_required
def create_new_event():
    """
    Creates a new, empty bingo event and an associated empty board.
    """
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        # Insert into bingo_events table
        event_query = "INSERT INTO bingo_events (name, start_date, end_date, is_active) VALUES (%s, %s, %s, 0)"
        cursor.execute(event_query, (data['name'], data['start_date'], data['end_date']))
        event_id = cursor.lastrowid

        # Create associated board with the event_id
        board_query = "INSERT INTO bingo_boards (event_id) VALUES (%s)"
        cursor.execute(board_query, (event_id,))

        connection.commit()
        return jsonify({"message": "Event created successfully", "id": event_id}), 201
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error creating event: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_event', methods=['POST'])
@bingo_admin_required
def update_event():
    """Update an event's name, start_date, end_date, is_active, or wom_id."""
    data = request.get_json()
    event_id = data.get('event_id')
    if not event_id:
        return jsonify({"error": "event_id required"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        # Ensure wom_id column exists
        try:
            cursor.execute("""
                SELECT COUNT(*) as cnt FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = 'sanitybingo' AND TABLE_NAME = 'bingo_events' AND COLUMN_NAME = 'wom_id'
            """)
            if cursor.fetchone()['cnt'] == 0:
                cursor.execute("ALTER TABLE bingo_events ADD COLUMN wom_id INT DEFAULT NULL")
        except:
            pass

        sets = []
        params = []
        if 'name' in data and data['name']:
            sets.append("name = %s")
            params.append(data['name'])
        if 'start_date' in data and data['start_date']:
            sets.append("start_date = %s")
            params.append(data['start_date'])
        if 'end_date' in data and data['end_date']:
            sets.append("end_date = %s")
            params.append(data['end_date'])
        if 'is_active' in data:
            sets.append("is_active = %s")
            params.append(1 if data['is_active'] else 0)
        if 'wom_id' in data:
            sets.append("wom_id = %s")
            params.append(data['wom_id'] or None)

        if not sets:
            return jsonify({"error": "Nothing to update"}), 400

        params.append(event_id)
        cursor.execute(f"UPDATE bingo_events SET {', '.join(sets)} WHERE id = %s", params)
        connection.commit()
        return jsonify({"message": "Event updated"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/fetch_kc', methods=['POST'])
@bingo_admin_required
def fetch_kc():
    """
    Fetches boss KC gains from WiseOldMan for an event's competition and
    updates sanity2.bingobosskc. Expects JSON: {"event_id": int}.
    A full sync takes 1 to 5 minutes, so it runs in the background. Only a
    quick answer (like a missing competition ID) is returned right away.
    """
    data = request.get_json() or {}
    event_id = data.get('event_id')
    answer = {}

    def _sync():
        try:
            result = _run_sync_with_lock(event_id)
            if not result.get('skipped'):
                _log_sync(
                    event_id,
                    'ok' if result.get('ok') else 'error',
                    result.get('message', ''),
                    result.get('players', 0),
                    result.get('cells', 0),
                    result.get('added_bosses', 0),
                )
        except Exception as err:
            import traceback
            traceback.print_exc()
            result = {"ok": False, "message": f"Internal error: {err}"}
        answer.update(result)

    thread = threading.Thread(target=_sync, daemon=True)
    thread.start()
    thread.join(3)

    if thread.is_alive():
        minutes = "a minute or two" if _wom_key["key"] else "about 5 minutes"
        return jsonify({"ok": True, "message": f"Sync started. It takes {minutes}, then reload the page."}), 200
    if not answer.get('ok'):
        return jsonify({"error": answer.get('message')}), 400
    return jsonify(answer), 200


@app.route('/api/bingo/kc_snapshots', methods=['GET'])
def get_kc_snapshots():
    """
    Returns the KC snapshots recorded over time for an event, so the frontend
    can chart team EHB over time. Use ?event_id= to filter (defaults to the
    active event). Each entry is { time, kc: { rsn: { boss: kc, ... } } }.
    """
    event_id = request.args.get('event_id', type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_kc_snapshots (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                snapshot_time DATETIME NOT NULL,
                data LONGTEXT NOT NULL,
                INDEX idx_event_time (event_id, snapshot_time)
            )
        """)
        if event_id:
            cursor.execute(
                "SELECT snapshot_time, data FROM bingo_kc_snapshots WHERE event_id = %s ORDER BY snapshot_time",
                (event_id,)
            )
        else:
            cursor.execute(
                "SELECT snapshot_time, data FROM bingo_kc_snapshots WHERE event_id = "
                "(SELECT id FROM bingo_events WHERE is_active = 1 ORDER BY id DESC LIMIT 1) "
                "ORDER BY snapshot_time"
            )
        rows = cursor.fetchall()
        snapshots = []
        for row in rows:
            try:
                kc = json.loads(row['data'])
            except (TypeError, ValueError):
                kc = {}
            snapshots.append({
                'time': row['snapshot_time'],
                'kc': kc,
            })
        return jsonify(snapshots)
    except mysql.connector.Error as err:
        print(f"Error fetching kc snapshots: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/wom_troubleshoot', methods=['GET'])
@bingo_admin_required
def wom_troubleshoot():
    """
    Troubleshooting view: shows WiseOldMan competition/participants/KCs,
    the boss mapping, team-member RSNs, and what is currently in the DB.
    """
    event_id = request.args.get('event_id', type=int)

    bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cur = bingo_conn.cursor(dictionary=True)
        if event_id:
            cur.execute("SELECT id, name, wom_id, start_date, end_date, is_active FROM bingo_events WHERE id = %s", (event_id,))
        else:
            cur.execute("SELECT id, name, wom_id, start_date, end_date, is_active FROM bingo_events ORDER BY start_date DESC LIMIT 1")
        event = cur.fetchone()
        cur.close()
    finally:
        bingo_conn.close()

    resp = {
        "event": event,
        "competition": None,
        "wom_participants": [],
        "wom_boss_gains": [],
        "db_kc": [],
        "mapping": [],
        "boss_metrics": [],
        "members": [],
        "last_sync": None,
        "error": None,
    }
    if not event:
        resp["error"] = "No event found."
        return jsonify(resp)

    # Boss mapping
    try:
        bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        cur = bingo_conn.cursor(dictionary=True)
        cur.execute("SELECT wom_metric, boss_name FROM bingo_boss_mapping ORDER BY wom_metric")
        resp["mapping"] = cur.fetchall()
        cur.close()
        bingo_conn.close()
    except mysql.connector.Error:
        resp["mapping"] = []

    # Team member roster (RSNs to match)
    try:
        bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        cur = bingo_conn.cursor(dictionary=True)
        cur.execute("""
            SELECT btm.team_id, t.name AS team_name, u.displayName, u.mainRSN, u.altRSN, u.alt2RSN, btm.rsn
            FROM bingo_team_members btm
            JOIN sanity2.users u ON btm.user_id = u.userId
            JOIN bingo_teams t ON btm.team_id = t.id
            WHERE t.event_id = %s
        """, (event['id'],))
        resp["members"] = cur.fetchall()
        cur.close()
        bingo_conn.close()
    except mysql.connector.Error:
        resp["members"] = []

    # Current DB KC rows
    try:
        kc_conn = mysql.connector.connect(**DB_CONFIG)
        cur = kc_conn.cursor(dictionary=True)
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        cols = [row['Field'] for row in cur.fetchall() if row['Field'] != 'RSN']
        cur.execute("SELECT * FROM sanity2.bingobosskc")
        db_kc = []
        for row in cur.fetchall():
            bosses = {}
            for c in cols:
                try:
                    v = int(row[c] or 0)
                except (TypeError, ValueError):
                    v = 0
                if v > 0:
                    bosses[c] = v
            db_kc.append({"RSN": row['RSN'], "totalKc": sum(bosses.values()), "bosses": bosses})
        resp["db_kc"] = db_kc
        cur.close()
        kc_conn.close()
    except mysql.connector.Error:
        resp["db_kc"] = []

    # Per-boss KC totals + mapping + tile assignment
    try:
        kc_conn = mysql.connector.connect(**DB_CONFIG)
        cur = kc_conn.cursor(dictionary=True)
        cur.execute("SHOW COLUMNS FROM sanity2.bingobosskc")
        boss_cols = [row['Field'] for row in cur.fetchall() if row['Field'] != 'RSN']
        sums = {}
        if boss_cols:
            sum_sql = ', '.join(f"SUM(`{c}`) AS `{c}`" for c in boss_cols)
            cur.execute(f"SELECT {sum_sql} FROM sanity2.bingobosskc")
            sums = cur.fetchone() or {}
        cur.close()
        kc_conn.close()
    except mysql.connector.Error:
        boss_cols = []
        sums = {}

    mapping_by_metric = {m['wom_metric']: m['boss_name'] for m in resp["mapping"]}

    tiles = []
    try:
        bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        cur = bingo_conn.cursor(dictionary=True)
        cur.execute("""
            SELECT t.position, t.task_name
            FROM bingo_tiles t
            JOIN bingo_boards b ON t.board_id = b.id
            WHERE b.event_id = %s
            ORDER BY t.position
        """, (event['id'],))
        tiles = cur.fetchall()
        cur.close()
        bingo_conn.close()
    except mysql.connector.Error:
        tiles = []

    tile_by_name = {}
    for t in tiles:
        key = _norm_name(t.get('task_name') or '')
        if key:
            tile_by_name.setdefault(key, []).append(t.get('position'))

    boss_metrics = []
    for metric in boss_cols:
        total_kc = int(sums.get(metric) or 0) if sums else 0
        mapped_name = mapping_by_metric.get(metric)
        norm = _norm_name(metric)
        positions = tile_by_name.get(norm) or []
        if mapped_name and not positions:
            positions = tile_by_name.get(_norm_name(mapped_name)) or []
        boss_metrics.append({
            "metric": metric,
            "boss_name": mapped_name,
            "total_kc": total_kc,
            "tiles": ", ".join(f"#{p}" for p in sorted(positions)) if positions else "",
            "mapped": mapped_name is not None,
            "on_tile": bool(positions),
        })
    resp["boss_metrics"] = boss_metrics

    # Live WiseOldMan data
    if event.get('wom_id'):
        competition = _fetch_competition(event['wom_id'])
        if competition:
            resp["competition"] = {
                "id": competition.get('id'),
                "title": competition.get('title'),
                "metric": competition.get('metric'),
                "groupId": competition.get('groupId'),
                "startsAt": competition.get('startsAt'),
                "endsAt": competition.get('endsAt'),
                "participantCount": competition.get('participantCount'),
            }
            participants = []
            for p in competition.get('participations', []):
                player = p.get('player', {})
                participants.append({
                    "username": player.get('username'),
                    "displayName": player.get('displayName'),
                    "teamName": p.get('teamName'),
                    "ehbGained": (p.get('progress') or {}).get('gained', 0),
                })
            resp["wom_participants"] = participants
        else:
            resp["error"] = f"Could not fetch WiseOldMan competition {event['wom_id']}."

    resp["last_sync"] = _get_last_sync(event['id'])

    # Match each member's RSNs against WOM participants and DB rows
    wom_usernames = {_norm_name(p.get('username', '')) for p in resp["wom_participants"] if p.get('username')}
    db_rsns = {_norm_name(k['RSN']) for k in resp["db_kc"]}
    db_by_rsn = {_norm_name(k['RSN']): k for k in resp["db_kc"]}
    for m in resp["members"]:
        rsns = [r for r in (m.get('rsn'), m.get('mainRSN'), m.get('altRSN'), m.get('alt2RSN')) if r]
        m["rsns"] = rsns
        m["matchedWom"] = any(_norm_name(r) in wom_usernames for r in rsns)
        m["matchedDb"] = any(_norm_name(r) in db_rsns for r in rsns)
        total = 0
        for r in rsns:
            row = db_by_rsn.get(_norm_name(r))
            if row:
                total += row['totalKc']
        m["dbTotalKc"] = total

    return jsonify(resp)


# --- WISEOLDMAN COMPETITION OF A BINGO ---
# Makes the team competition on wiseoldman.net from the teams of a bingo, linked to the
# Sanity group. That needs the verification code of the group: WOM_GROUP_CODE in flask.env.
# The code never goes to the browser or into an error message.
WOM_GROUP_CODE = (os.getenv('WOM_GROUP_CODE') or '').strip()
WOM_ERRORS = {
    'INCORRECT_GROUP_VERIFICATION_CODE': "WiseOldMan does not accept the group code (WOM_GROUP_CODE in flask.env)",
    'INCORRECT_VERIFICATION_CODE': "WiseOldMan does not accept the group code (WOM_GROUP_CODE in flask.env)",
    'COMPETITION_DATES_IN_THE_PAST': "The start and end of the bingo must be in the future",
    'COMPETITION_START_DATE_AFTER_END_DATE': "The bingo ends before it starts",
    'DUPLICATE_USERNAMES_FOUND': "These accounts are in the list twice",
    'INVALID_USERNAMES_FOUND': "These are not valid account names",
    'DUPLICATE_TEAM_NAMES_FOUND': "Two teams have the same name",
    'OPTED_OUT_PARTICIPANTS_FOUND': "These players asked WiseOldMan to leave them out of competitions",
}


class WomCompetitionError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _wom_rsn(value):
    """An account name, or None for an empty place ("Add alt here") or anything else that can't be a name."""
    name = ' '.join(str(value or '').split())
    if not re.fullmatch(r'[A-Za-z0-9 _-]{1,12}', name) or re.match(r'(add alt.*|none|remove)$', name, re.IGNORECASE):
        return None
    return name


def _wom_same(name):
    """WiseOldMan and the game see a space, _ and - as the same."""
    return _norm_name(str(name or '').replace('-', ' '))


def _wom_send(method, path, body):
    """POST or PUT to WiseOldMan. Asked again only when the API key was refused, because then nothing was changed."""
    headers = {'User-Agent': 'SanityBingo/1.0'}
    key = _wom_key["key"]
    for extra in ([{'x-api-key': key}] if key else []) + [{}]:
        try:
            resp = requests.request(method, f"{WOM_API_BASE}{path}", json=body, headers={**headers, **extra}, timeout=45)
        except requests.RequestException as err:
            print(f"WiseOldMan gave no answer to {method} {path}: {type(err).__name__}")
            raise WomCompetitionError("WiseOldMan gave no answer. Look on wiseoldman.net if the competition is there "
                                      "before you try again.", 502)
        try:
            answer = resp.json()
        except ValueError:
            answer = {}
        if resp.status_code in (200, 201):
            return answer
        if resp.status_code != 403 or answer.get('code') in WOM_ERRORS:
            break
    names = answer.get('data')
    message = WOM_ERRORS.get(answer.get('code')) or f"WiseOldMan says: {answer.get('message') or resp.status_code}"
    if isinstance(names, list) and names:
        message += ": " + ", ".join(str(n) for n in names)
    raise WomCompetitionError(message + ".", 429 if resp.status_code == 429 else 400)


def _wom_event(cursor, event_id, lock=False):
    cursor.execute("SELECT id, name, wom_id, start_date, end_date FROM bingo_events WHERE id = %s"
                   + (" FOR UPDATE" if lock else ""), (event_id,))
    found = cursor.fetchall()
    if not found:
        raise WomCompetitionError("This bingo does not exist", 404)
    return found[0]


def _wom_competition_teams(cursor, event_id, competition):
    """
    The teams with their players. `rsn` is the RSN filled in under Teams, or else the main account.
    `alts` are the other accounts of the player, `on` when they are on WiseOldMan already. `unknown`
    are accounts on WiseOldMan that belong to nobody on a team here.
    """
    cursor.execute("SELECT id, name FROM bingo_teams WHERE event_id = %s ORDER BY id", (event_id,))
    teams = [{**t, 'players': [], 'unknown': []} for t in cursor.fetchall()]
    by_id = {t['id']: t for t in teams}
    by_name = {_wom_same(t['name'][:30]): t for t in teams}
    on_wom = {}
    for p in (competition or {}).get('participations') or []:
        player = p.get('player') or {}
        on_wom[_wom_same(player.get('username'))] = (player.get('displayName') or player.get('username'), p.get('teamName'))
    left = dict(on_wom)
    cursor.execute("""
        SELECT m.team_id, m.rsn, u.displayName, u.mainRSN, u.altRSN, u.alt2RSN
        FROM bingo_team_members m
        JOIN bingo_teams t ON t.id = m.team_id
        JOIN sanity2.users u ON u.userId = m.user_id
        WHERE t.event_id = %s ORDER BY m.id
    """, (event_id,))
    for m in cursor.fetchall():
        names = {}
        for name in map(_wom_rsn, (m['rsn'], m['mainRSN'], m['altRSN'], m['alt2RSN'])):
            if name:
                names.setdefault(_wom_same(name), name)
                left.pop(_wom_same(name), None)
        first, *others = list(names.values()) or [None]
        by_id[m['team_id']]['players'].append({
            'name': m['displayName'], 'rsn': first,
            'alts': [{'rsn': n, 'on': _wom_same(n) in on_wom} for n in others],
        })
    for name, team_name in left.values():
        if _wom_same(team_name) in by_name:
            by_name[_wom_same(team_name)]['unknown'].append(name)
    return teams


@app.route('/api/bingo/wom_competition', methods=['GET'])
@bingo_admin_required
def get_wom_competition():
    """What the Builder needs to make or change the WiseOldMan competition of ?event_id=."""
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        event = _wom_event(cursor, request.args.get('event_id', type=int))
        competition = _fetch_competition(event['wom_id']) if event['wom_id'] else None
        name = event['name'] if 'sanity' in event['name'].lower() else f"Sanity {event['name']}"
        return jsonify({
            "ready": bool(WOM_GROUP_CODE),
            "womId": event['wom_id'],
            "found": bool(competition),
            "linked": bool(competition) and competition.get('groupId') == WOM_GROUP_ID,
            "started": event['start_date'] <= datetime.datetime.utcnow(),
            "title": (competition or {}).get('title') or name[:50],
            "teams": _wom_competition_teams(cursor, event['id'], competition),
        })
    except WomCompetitionError as err:
        return jsonify({"error": str(err)}), err.status
    except requests.RequestException:
        return jsonify({"error": "WiseOldMan gave no answer. Try again in a minute."}), 502
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


def _wom_check_teams(cursor, event_id, sent):
    """The teams as WiseOldMan wants them. Team names come from the database, the accounts from the Builder."""
    accounts = {int(t['id']): t.get('accounts') or [] for t in sent}
    cursor.execute("SELECT id, name FROM bingo_teams WHERE event_id = %s ORDER BY id", (event_id,))
    ours = cursor.fetchall()  # all at once: a mistake below must never leave the bingo locked
    teams, seen = [], {}
    for team in ours:
        names = [' '.join(str(n).split()) for n in accounts.get(team['id'], []) if str(n).strip()]
        if not names:
            raise WomCompetitionError(f"{team['name']} has no accounts. Fill them in, or delete the team first.")
        for name in names:
            if not _wom_rsn(name):
                raise WomCompetitionError(f"\"{name}\" ({team['name']}) is not a valid account name.")
            if _wom_same(name) in seen:
                raise WomCompetitionError(f"{name} is in the list twice: {seen[_wom_same(name)]} and {team['name']}.")
            seen[_wom_same(name)] = team['name']
        teams.append({'name': ' '.join(team['name'].split())[:30].strip(), 'participants': names})
    if len(teams) < 2:
        raise WomCompetitionError("Make at least two teams first.")
    return teams


@app.route('/api/bingo/wom_competition', methods=['POST'])
@bingo_admin_required
def save_wom_competition():
    """Makes the competition, or changes the one that is linked already. The bingo stays locked
    meanwhile, so pressing twice can never make two competitions."""
    data = request.get_json(silent=True) or {}
    connection = None
    try:
        if not WOM_GROUP_CODE:
            raise WomCompetitionError("WOM_GROUP_CODE is not in flask.env on the server yet.", 503)
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        event = _wom_event(cursor, int(data.get('event_id') or 0), lock=True)
        if (event['wom_id'] or None) != (data.get('wom_id') or None):
            raise WomCompetitionError("Somebody else just changed the competition of this bingo. Open this tab again.", 409)
        if event['start_date'] <= datetime.datetime.utcnow():
            raise WomCompetitionError("This bingo has already started. Change the competition on wiseoldman.net itself.", 409)
        title = ' '.join(str(data.get('title') or '').split())
        if not 1 <= len(title) <= 50:
            raise WomCompetitionError("The title must have 1 to 50 characters.")
        body = {
            'title': title,
            'metrics': ['ehb'],
            'startsAt': event['start_date'].strftime('%Y-%m-%dT%H:%M:%S.000Z'),
            'endsAt': event['end_date'].strftime('%Y-%m-%dT%H:%M:%S.000Z'),
            'teams': _wom_check_teams(cursor, event['id'], data.get('teams') or []),
        }
        count = sum(len(t['participants']) for t in body['teams'])
        if event['wom_id']:
            competition = _fetch_competition(event['wom_id'])
            if not competition or competition.get('groupId') != WOM_GROUP_ID:
                raise WomCompetitionError("This competition is not linked to the Sanity group, so it can only be changed "
                                          "on wiseoldman.net with its own code.", 409)
            _wom_send('PUT', f"/competitions/{event['wom_id']}", {**body, 'verificationCode': WOM_GROUP_CODE})
            return jsonify({"womId": event['wom_id'], "message": f"WiseOldMan now has {len(body['teams'])} teams with {count} accounts."})

        answer = _wom_send('POST', '/competitions', {**body, 'groupId': WOM_GROUP_ID, 'groupVerificationCode': WOM_GROUP_CODE})
        wom_id = (answer.get('competition') or {}).get('id')
        if not wom_id:
            raise WomCompetitionError("WiseOldMan gave no number. Look on wiseoldman.net if the competition is there "
                                      "before you try again.", 502)
        try:
            cursor.execute("UPDATE bingo_events SET wom_id = %s WHERE id = %s", (wom_id, event['id']))
            connection.commit()
        except mysql.connector.Error as err:
            print(f"Competition {wom_id} is made but not saved: {err}")
            raise WomCompetitionError(f"The competition is made, but its number could not be saved. "
                                      f"Fill in {wom_id} under Board > Edit Event.", 500)
        return jsonify({"womId": wom_id, "message": f"The competition is made: {len(body['teams'])} teams with {count} accounts."}), 201
    except WomCompetitionError as err:
        return jsonify({"error": str(err)}), err.status
    except (TypeError, ValueError, KeyError, AttributeError):
        return jsonify({"error": "The request is not complete"}), 400
    except requests.RequestException:
        return jsonify({"error": "WiseOldMan gave no answer. Try again in a minute."}), 502
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            connection.rollback()
            connection.close()


@app.route('/api/bingo/copy_board', methods=['POST'])
@bingo_admin_required
def copy_bingo_board():
    """
    Copies all tiles from a source event's board to a target event's board.
    Expects JSON: {"source_event_id": int, "target_event_id": int}
    """
    data = request.get_json()
    source_event_id = data.get('source_event_id')
    target_event_id = data.get('target_event_id')

    if not source_event_id or not target_event_id:
        return jsonify({"error": "Missing source_event_id or target_event_id"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        columns = _ensure_board_setting_columns(cursor)

        # Get source board_id
        cursor.execute("SELECT id FROM bingo_boards WHERE event_id = %s", (source_event_id,))
        source_board = cursor.fetchone()
        if not source_board:
            return jsonify({"error": "Source board not found"}), 404

        # Get target board_id
        cursor.execute("SELECT id FROM bingo_boards WHERE event_id = %s", (target_event_id,))
        target_board = cursor.fetchone()
        if not target_board:
            return jsonify({"error": "Target board not found"}), 404

        source_board_id = source_board[0]
        target_board_id = target_board[0]

        # Clear existing tiles on target board
        cursor.execute("SELECT id FROM bingo_tiles WHERE board_id = %s", (target_board_id,))
        old_tile_ids = [row[0] for row in cursor.fetchall()]
        if old_tile_ids:
            placeholders = ','.join(['%s'] * len(old_tile_ids))
            cursor.execute(f"DELETE FROM bingo_tile_items WHERE tileId IN ({placeholders})", tuple(old_tile_ids))
        cursor.execute("DELETE FROM bingo_tiles WHERE board_id = %s", (target_board_id,))

        # Copy tiles from source
        cursor.execute("""
            SELECT position, task_name, description, tileType, dropOrPointReq, points
            FROM bingo_tiles WHERE board_id = %s ORDER BY position
        """, (source_board_id,))
        source_tiles = cursor.fetchall()

        tile_id_map = {}  # old_tile_id -> new_tile_id
        for tile in source_tiles:
            cursor.execute("""
                INSERT INTO bingo_tiles (board_id, position, task_name, description, tileType, dropOrPointReq, points)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
            """, (target_board_id, tile[0], tile[1], tile[2], tile[3], tile[4], tile[5]))
            new_tile_id = cursor.lastrowid

            # Get the old tile's ID for item copy
            cursor.execute("""
                SELECT id FROM bingo_tiles
                WHERE board_id = %s AND position = %s
            """, (source_board_id, tile[0]))
            old_tile = cursor.fetchone()
            if old_tile:
                tile_id_map[old_tile[0]] = new_tile_id

        # Copy tile items
        if tile_id_map:
            old_ids = list(tile_id_map.keys())
            placeholders = ','.join(['%s'] * len(old_ids))
            cursor.execute(f"""
                SELECT tileId, dropName FROM bingo_tile_items WHERE tileId IN ({placeholders})
            """, tuple(old_ids))
            for item in cursor.fetchall():
                new_tile_id = tile_id_map[item[0]]
                cursor.execute(
                    "INSERT INTO bingo_tile_items (eventId, tileId, dropName) VALUES (%s, %s, %s)",
                    (target_event_id, new_tile_id, item[1])
                )

        # Copy board-level settings: bonus points and the layout (Normal/Levels)
        setting_columns = [c for c in ('bonus_points', 'board_type', 'grid_rows', 'grid_cols') if c in columns]
        if setting_columns:
            cursor.execute(f"SELECT {', '.join(setting_columns)} FROM bingo_boards WHERE id = %s",
                           (source_board_id,))
            source_settings = cursor.fetchone()
            if source_settings:
                assignments = ', '.join(f"{c} = %s" for c in setting_columns)
                cursor.execute(f"UPDATE bingo_boards SET {assignments} WHERE id = %s",
                               (*source_settings, target_board_id))

        connection.commit()
        return jsonify({
            "message": f"Copied {len(source_tiles)} tiles from event {source_event_id} to event {target_event_id}",
            "tiles_count": len(source_tiles)
        }), 200

    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error copying board: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# Boss Items Management
@app.route('/api/bingo/update_boss_item', methods=['POST'])
@bingo_admin_required
def update_boss_item():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_event_items(connection)
        _keep_event_items(cursor)

        if data.get('id'):
            # Update existing
            query = """UPDATE bingo_boss_items 
                       SET bossName=%s, item=%s, itemPoints=%s, droprate=%s, hoursToGetDrop=%s 
                       WHERE id=%s"""
            cursor.execute(query, (data['bossName'], data['item'], data['itemPoints'],
                                   data['droprate'], data['hoursToGetDrop'], data['id']))
        else:
            # Insert new
            query = """INSERT INTO bingo_boss_items (bossName, item, itemPoints, droprate, hoursToGetDrop) 
                       VALUES (%s, %s, %s, %s, %s)"""
            cursor.execute(query, (data['bossName'], data['item'], data['itemPoints'],
                                   data['droprate'], data['hoursToGetDrop']))

        connection.commit()
        return jsonify({"message": "Boss item saved successfully"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/delete_boss_item', methods=['POST'])
@bingo_admin_required
def delete_boss_item():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_event_items(connection)
        _keep_event_items(cursor)
        cursor.execute("DELETE FROM bingo_boss_items WHERE id = %s", (data['id'],))
        connection.commit()
        return jsonify({"message": "Boss item deleted successfully"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_boss_ehb', methods=['POST'])
@bingo_admin_required
def update_boss_ehb():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        # Get the active event ID, or use NULL if none exists
        cursor.execute("SELECT id FROM bingo_events WHERE is_active = 1 LIMIT 1")
        event_result = cursor.fetchone()
        event_id = event_result[0] if event_result else None

        if data.get('isUpdate'):
            # Update existing
            query = "UPDATE bingo_boss_ehb SET ehb=%s WHERE boss=%s"
            cursor.execute(query, (data['ehb'], data['boss']))
        else:
            # Insert new
            query = "INSERT INTO bingo_boss_ehb (boss, ehb, event_id) VALUES (%s, %s, %s)"
            cursor.execute(query, (data['boss'], data['ehb'], event_id))

        connection.commit()
        return jsonify({"message": "Boss EHB saved successfully"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        print(f"Error updating boss EHB: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/delete_boss_ehb', methods=['POST'])
@bingo_admin_required
def delete_boss_ehb():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM bingo_boss_ehb WHERE boss = %s", (data['boss'],))
        connection.commit()
        return jsonify({"message": "Boss EHB deleted successfully"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- USER LIST ---
@app.route('/api/users/list', methods=['GET'])
def get_users_list():
    """Returns all users for dropdowns. userId returned as string to avoid JS precision loss."""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT CAST(userId AS CHAR) as userId, displayName FROM sanity2.users ORDER BY displayName;")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/users_rsns', methods=['GET'])
def get_users_rsns():
    """Returns every user's display name and RSNs, for resolving KC RSNs to names."""
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT CAST(userId AS CHAR) AS userId, displayName, mainRSN, altRSN, alt2RSN FROM sanity2.users ORDER BY displayName;")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- BOSS IMAGES CRUD ---
@app.route('/api/bingo/boss_images', methods=['GET'])
def get_bingo_boss_images():
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, bossName, bossImageUrl FROM bingo_bossImages ORDER BY bossName;")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_boss_image', methods=['POST'])
@bingo_admin_required
def update_boss_image():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        if data.get('id'):
            cursor.execute("UPDATE bingo_bossImages SET bossName=%s, bossImageUrl=%s WHERE id=%s",
                           (data['bossName'], data.get('bossImageUrl', ''), data['id']))
        else:
            cursor.execute("INSERT INTO bingo_bossImages (bossName, bossImageUrl) VALUES (%s, %s)",
                           (data['bossName'], data.get('bossImageUrl', '')))
        connection.commit()
        return jsonify({"message": "Boss image saved"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/delete_boss_image', methods=['POST'])
@bingo_admin_required
def delete_boss_image():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM bingo_bossImages WHERE id = %s", (data['id'],))
        connection.commit()
        return jsonify({"message": "Boss image deleted"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- TEAM MANAGEMENT ---
@app.route('/api/bingo/add_team', methods=['POST'])
@bingo_admin_required
def add_team():
    data = request.get_json()
    if not data.get('captain_userid'):
        return jsonify({"error": "captain_userid is required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "INSERT INTO bingo_teams (event_id, name, captain_userid, cocaptain_userid) VALUES (%s, %s, %s, %s)",
            (data['event_id'], data['name'], data['captain_userid'], data.get('cocaptain_userid') or None)
        )
        team_id = cursor.lastrowid

        # Add captain and co-captain as team members
        cursor.execute(
            "INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn) VALUES (%s, %s, %s, %s)",
            (team_id, data['captain_userid'], data['event_id'], data.get('captain_rsn') or None)
        )
        if data.get('cocaptain_userid'):
            cursor.execute(
                "INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn) VALUES (%s, %s, %s, %s)",
                (team_id, data['cocaptain_userid'], data['event_id'], data.get('cocaptain_rsn') or None)
            )

        connection.commit()
        return jsonify({"message": "Team added", "id": team_id}), 201
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/delete_team', methods=['POST'])
@bingo_admin_required
def delete_team():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_team_icons_table(cursor)
        cursor.execute("DELETE FROM bingo_team_icons WHERE team_id = %s", (data['team_id'],))
        cursor.execute("DELETE FROM bingo_team_members WHERE team_id = %s", (data['team_id'],))
        cursor.execute("DELETE FROM bingo_teams WHERE id = %s", (data['team_id'],))
        connection.commit()
        return jsonify({"message": "Team deleted"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_team', methods=['POST'])
@bingo_admin_required
def update_team():
    """Update team captain/co-captain/image/name. Only updates fields that are provided."""
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        sets = []
        params = []
        if 'captain_userid' in data and data['captain_userid'] is not None:
            sets.append("captain_userid = %s")
            params.append(data['captain_userid'])
        if 'cocaptain_userid' in data and data['cocaptain_userid'] is not None:
            sets.append("cocaptain_userid = %s")
            params.append(data['cocaptain_userid'])
        if 'image_url' in data:
            sets.append("image_url = %s")
            params.append(data['image_url'])
        if 'name' in data and data['name']:
            sets.append("name = %s")
            params.append(data['name'])

        if sets:
            params.append(data['team_id'])
            cursor.execute(f"UPDATE bingo_teams SET {', '.join(sets)} WHERE id = %s", params)

        connection.commit()
        return jsonify({"message": "Team updated"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


def _ensure_team_icons_table(cursor):
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS bingo_team_icons (
            team_id INT NOT NULL PRIMARY KEY,
            icon TEXT NOT NULL
        )
    """)


def _get_team_icons(cursor, event_id):
    """{team id: PNG as base64}. Teams without one get a flag from the plugin. Never stops the rest of the bingo."""
    try:
        _ensure_team_icons_table(cursor)
        cursor.execute("""SELECT i.team_id, i.icon FROM bingo_team_icons i
                          JOIN bingo_teams t ON t.id = i.team_id WHERE t.event_id = %s""", (event_id,))
        return {row['team_id']: row['icon'] for row in cursor.fetchall()}
    except mysql.connector.Error as err:
        print(f"Error fetching team icons: {err}")
        return {}


def _is_team_icon(icon):
    """Whether this is a PNG as base64 that fits in the chat"""
    if not isinstance(icon, str) or len(icon) > TEAM_ICON_MAX_BYTES * 4 // 3 + 4:
        return False
    try:
        png = base64.b64decode(icon, validate=True)
    except ValueError:
        return False
    if len(png) < 24 or not png.startswith(b'\x89PNG\r\n\x1a\n') or png[12:16] != b'IHDR':
        return False
    width, height = struct.unpack('>II', png[16:24])
    return 0 < width <= TEAM_ICON_WIDTH and 0 < height <= TEAM_ICON_HEIGHT


@app.route('/api/bingo/team_icons', methods=['GET'])
def get_team_icons():
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "event_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        return jsonify(_get_team_icons(cursor, event_id))
    except mysql.connector.Error as err:
        print(f"Error fetching team icons: {err}")
        return jsonify({"error": "Could not load the team icons"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/save_team_icon', methods=['POST'])
@bingo_admin_required
def save_team_icon():
    """Body: {team_id, icon}. icon is a PNG as base64, or null for the flag."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or type(data.get('team_id')) is not int or 'icon' not in data:
        return jsonify({"error": "team_id and icon required"}), 400
    team_id, icon = data['team_id'], data['icon']
    if icon is not None and not _is_team_icon(icon):
        return jsonify({"error": f"The icon has to be a PNG of at most {TEAM_ICON_WIDTH} by {TEAM_ICON_HEIGHT} pixels."}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        _ensure_team_icons_table(cursor)
        cursor.execute("SELECT id FROM bingo_teams WHERE id = %s", (team_id,))
        if not cursor.fetchone():
            return jsonify({"error": "Team not found"}), 404
        if icon is None:
            cursor.execute("DELETE FROM bingo_team_icons WHERE team_id = %s", (team_id,))
        else:
            cursor.execute("REPLACE INTO bingo_team_icons (team_id, icon) VALUES (%s, %s)", (team_id, icon))
        connection.commit()
        _plugin_bingo_cache.clear()
        return jsonify({"message": "Icon saved"}), 200
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        print(f"Error saving a team icon: {err}")
        return jsonify({"error": "Could not save the icon"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/team_images/<path:filename>')
def serve_team_image(filename):
    """Serve an uploaded team logo from disk."""
    return send_from_directory(TEAM_IMAGE_DIR, filename)


@app.route('/api/bingo/upload_team_image', methods=['POST'])
@bingo_admin_required
def upload_team_image():
    """Upload a team logo image, store it on disk, and save its URL to the team."""
    if request.content_length and request.content_length > MAX_UPLOAD_SIZE:
        return jsonify({"error": "File too large (max 5 MB)"}), 413

    team_id_raw = request.form.get('team_id')
    file = request.files.get('file')
    if not team_id_raw or file is None or file.filename == '':
        return jsonify({"error": "team_id and file are required"}), 400

    try:
        team_id = int(team_id_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "team_id must be an integer"}), 400

    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        return jsonify({"error": "Unsupported file type"}), 400

    os.makedirs(TEAM_IMAGE_DIR, exist_ok=True)
    filename = f"team_{team_id}_{int(time.time())}.{ext}"
    file_path = os.path.join(TEAM_IMAGE_DIR, filename)

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT image_url FROM bingo_teams WHERE id = %s", (team_id,))
        row = cursor.fetchone()
        if not row:
            return jsonify({"error": "Team not found"}), 404
        old_url = row.get('image_url')

        file.save(file_path)

        image_url = f"/api/bingo/team_images/{filename}"
        cursor.execute("UPDATE bingo_teams SET image_url = %s WHERE id = %s", (image_url, team_id))
        connection.commit()

        # Clean up the previous uploaded logo (only files this app manages).
        if old_url and old_url.startswith('/api/bingo/team_images/'):
            old_path = os.path.join(TEAM_IMAGE_DIR, os.path.basename(old_url))
            if os.path.exists(old_path) and old_path != file_path:
                try:
                    os.remove(old_path)
                except OSError:
                    pass

        return jsonify({"message": "Team image uploaded", "image_url": image_url}), 200
    except mysql.connector.Error as err:
        if connection:
            connection.rollback()
        return jsonify({"error": str(err)}), 500
    except OSError as err:
        return jsonify({"error": f"Failed to save file: {err}"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/import_teams', methods=['POST'])
@bingo_admin_required
def import_teams():
    """
    Import teams from comma-separated text.
    Format per line: TeamName, DisplayName, RSN
    First member is captain, second is co-captain.
    """
    data = request.get_json()
    event_id = data.get('event_id')
    lines = data.get('lines', '')
    if not event_id or not lines:
        return jsonify({"error": "event_id and lines required"}), 400

    connection = None
    results = []
    failed = []
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()

        # Ensure rsn column exists
        try:
            cursor.execute("""
                SELECT COUNT(*) as cnt FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = 'sanitybingo' AND TABLE_NAME = 'bingo_team_members' AND COLUMN_NAME = 'rsn'
            """)
            if cursor.fetchone()['cnt'] == 0:
                cursor.execute("ALTER TABLE bingo_team_members ADD COLUMN rsn VARCHAR(35) DEFAULT NULL")
        except:
            pass

        # Get user ID map
        user_conn = mysql.connector.connect(**DB_CONFIG)
        user_cursor = user_conn.cursor(dictionary=True)
        user_cursor.execute("SELECT userId, displayName FROM sanity2.users")
        user_map = {row['displayName'].lower(): row['userId'] for row in user_cursor.fetchall()}
        user_cursor.close()
        user_conn.close()

        for line in lines.strip().split('\n'):
            parts = [p.strip() for p in line.split(',') if p.strip()]
            if len(parts) < 2:
                continue

            team_name = parts[0]
            members_raw = parts[1:]  # [displayName, rsn, displayName, rsn, ...]
            # Group into pairs: (displayName, rsn)
            pairs = []
            for i in range(0, len(members_raw), 2):
                name = members_raw[i]
                rsn = members_raw[i + 1] if i + 1 < len(members_raw) else ''
                pairs.append((name, rsn))

            if not pairs:
                continue

            captain_name = pairs[0][0]
            captain_id = user_map.get(captain_name.lower())
            if not captain_id:
                failed.append(f"{team_name}: captain '{captain_name}' not found")
                continue

            cocaptain_name = pairs[1][0] if len(pairs) > 1 else ''
            cocaptain_id = user_map.get(cocaptain_name.lower()) if cocaptain_name else None

            # Create team
            cursor.execute(
                "INSERT INTO bingo_teams (event_id, name, captain_userid, cocaptain_userid) VALUES (%s, %s, %s, %s)",
                (event_id, team_name, captain_id, cocaptain_id)
            )
            team_id = cursor.lastrowid

            # Add all members
            added = 0
            line_failed = []
            for name, rsn in pairs:
                uid = user_map.get(name.lower())
                if not uid:
                    line_failed.append(name)
                    continue
                cursor.execute(
                    "INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn) VALUES (%s, %s, %s, %s)",
                    (team_id, uid, event_id, rsn or None)
                )
                added += 1

            if line_failed:
                failed.append(f"{team_name}: unknown users: {', '.join(line_failed)}")
            results.append(f"OK {team_name}: {added} members")

        connection.commit()
        resp = {"message": "\n".join(results)}
        if failed:
            resp["failed"] = failed
        return jsonify(resp), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/add_team_member', methods=['POST'])
@bingo_admin_required
def add_team_member():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        # Get bingo_id from team's event
        cursor.execute("SELECT event_id FROM bingo_teams WHERE id = %s", (data['team_id'],))
        team = cursor.fetchone()
        if not team:
            return jsonify({"error": "Team not found"}), 404
        cursor.execute(
            "INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn) VALUES (%s, %s, %s, %s)",
            (data['team_id'], data['user_id'], team[0], data.get('rsn') or None)
        )
        connection.commit()
        return jsonify({"message": "Member added"}), 201
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/remove_team_member', methods=['POST'])
@bingo_admin_required
def remove_team_member():
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "DELETE FROM bingo_team_members WHERE team_id = %s AND user_id = %s",
            (data['team_id'], data['user_id'])
        )
        connection.commit()
        return jsonify({"message": "Member removed"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/update_member_rsn', methods=['POST'])
@bingo_admin_required
def update_member_rsn():
    """Update a team member's RSN."""
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "UPDATE bingo_team_members SET rsn = %s WHERE team_id = %s AND user_id = %s",
            (data.get('rsn') or None, data['team_id'], data['user_id'])
        )
        connection.commit()
        return jsonify({"message": "RSN updated"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- DRAFT ---
# The signups of a bingo (pasted from the signup sheet) and who picked them. There
# is no second list of teams: a pick goes straight into bingo_team_members, so the
# draft and the Builder always show the same teams, also after the draft.
_draft_tables_ready = False
_draft_access = {}


def _ensure_draft_tables(cursor):
    global _draft_tables_ready
    if _draft_tables_ready:
        return
    cursor.execute("SHOW TABLES LIKE 'bingo_drafts'")
    if not cursor.fetchall():
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_signups (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                name VARCHAR(100) NOT NULL,
                user_id BIGINT NULL,
                rsn VARCHAR(50) NULL,
                sheet_rsn VARCHAR(50) NULL,
                hours VARCHAR(50) NULL,
                captain VARCHAR(50) NULL,
                signed_at VARCHAR(50) NULL,
                details TEXT NULL,
                pick_no INT NULL,
                INDEX idx_signup_event (event_id)
            ) DEFAULT CHARSET=utf8mb4
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_drafts (
                event_id INT NOT NULL PRIMARY KEY,
                is_public TINYINT NOT NULL DEFAULT 0
            )
        """)
    _draft_tables_ready = True


class DraftError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _draft_change(action):
    """Runs action(cursor, data, event_id) as one change. Changes of one bingo wait
    for each other, so two people can never pick the same player."""
    data = request.get_json(silent=True) or {}
    connection = None
    try:
        event_id = int(data.get('event_id') or 0)
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        _ensure_draft_tables(cursor)
        connection.commit()
        cursor.execute("SELECT id FROM bingo_events WHERE id = %s FOR UPDATE", (event_id,))
        if not cursor.fetchall():
            raise DraftError("This bingo does not exist", 404)
        message = action(cursor, data, event_id)
        connection.commit()
        return jsonify({"message": message}), 200
    except DraftError as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), err.status
    except (TypeError, ValueError, KeyError):
        if connection: connection.rollback()
        return jsonify({"error": "The request is not complete"}), 400
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


def _draft_text(value, length):
    return (str(value).strip()[:length] or None) if value is not None else None


def _draft_user(cursor, value):
    """The member's id, or None. Ids come in as text, because they are too long for JavaScript."""
    if not value:
        return None
    cursor.execute("SELECT userId FROM sanity2.users WHERE userId = %s", (int(value),))
    if not cursor.fetchall():
        raise DraftError("This member is not in the user list")
    return int(value)


def _draft_signup(cursor, event_id, signup_id):
    cursor.execute("SELECT * FROM bingo_signups WHERE id = %s AND event_id = %s", (int(signup_id), event_id))
    found = cursor.fetchall()
    if not found:
        raise DraftError("This signup does not exist anymore", 404)
    return found[0]


def _draft_team_of(cursor, event_id, user_id):
    cursor.execute("""
        SELECT t.id, t.name, t.captain_userid, t.cocaptain_userid, m.rsn
        FROM bingo_team_members m JOIN bingo_teams t ON t.id = m.team_id
        WHERE t.event_id = %s AND m.user_id = %s
    """, (event_id, user_id))
    found = cursor.fetchall()
    return found[0] if found else None


def _draft_leave(cursor, event_id, user_id):
    """Takes a player off their team. A leaving captain is followed up by the co-captain."""
    team = _draft_team_of(cursor, event_id, user_id)
    if not team:
        return None
    if team['captain_userid'] == user_id:
        if not team['cocaptain_userid'] or team['cocaptain_userid'] == user_id:
            raise DraftError(f"This is the only captain of {team['name']}. Make somebody else captain first.", 409)
        cursor.execute("UPDATE bingo_teams SET captain_userid = cocaptain_userid, cocaptain_userid = NULL WHERE id = %s",
                       (team['id'],))
    elif team['cocaptain_userid'] == user_id:
        cursor.execute("UPDATE bingo_teams SET cocaptain_userid = NULL WHERE id = %s", (team['id'],))
    cursor.execute("""
        DELETE m FROM bingo_team_members m JOIN bingo_teams t ON t.id = m.team_id
        WHERE t.event_id = %s AND m.user_id = %s
    """, (event_id, user_id))
    return team


def _draft_member_rsn(cursor, event_id, user_id, rsn):
    cursor.execute("""
        UPDATE bingo_team_members m JOIN bingo_teams t ON t.id = m.team_id
        SET m.rsn = %s WHERE t.event_id = %s AND m.user_id = %s
    """, (rsn, event_id, user_id))


def _is_bingo_admin():
    """bingo_admin_required for pages that ask often: remembered for a minute."""
    user = session.get('discord_user')
    if not user:
        return False
    known = _draft_access.get(user['id'])
    if known and time.time() - known[0] < 60:
        return known[1]
    try:
        allowed = has_bingo_access(user['id'])
    except requests.RequestException as err:
        print(f"Error checking Discord roles: {err}")
        return bool(known and known[1])
    _draft_access[user['id']] = (time.time(), allowed)
    return allowed


@app.route('/api/bingo/draft', methods=['GET'])
def get_draft():
    """The draft of ?event_id=. What people wrote in the form is only for council and bingo admins."""
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "event_id required"}), 400
    editor = _is_bingo_admin()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        _ensure_draft_tables(cursor)
        cursor.execute("SELECT is_public FROM bingo_drafts WHERE event_id = %s", (event_id,))
        is_public = any(r['is_public'] for r in cursor.fetchall())
        if not (is_public or editor):
            return jsonify({"editor": False, "public": False, "teams": [], "signups": []})
        cursor.execute("""
            SELECT id, name, image_url, CAST(captain_userid AS CHAR) AS captain, CAST(cocaptain_userid AS CHAR) AS cocaptain
            FROM bingo_teams WHERE event_id = %s ORDER BY id
        """, (event_id,))
        teams = cursor.fetchall()
        cursor.execute("""
            SELECT m.team_id, CAST(m.user_id AS CHAR) AS userId, u.displayName AS name, m.rsn
            FROM bingo_team_members m
            JOIN bingo_teams t ON t.id = m.team_id
            JOIN sanity2.users u ON u.userId = m.user_id
            WHERE t.event_id = %s
        """, (event_id,))
        members = cursor.fetchall()
        for team in teams:
            team['members'] = [m for m in members if m['team_id'] == team['id']]
        cursor.execute("""
            SELECT s.id, s.name AS signedName, COALESCE(u.displayName, s.name) AS name, CAST(u.userId AS CHAR) AS userId,
                   s.rsn, s.hours, s.captain, s.signed_at AS signedAt, s.details, s.pick_no AS pickNo
            FROM bingo_signups s LEFT JOIN sanity2.users u ON u.userId = s.user_id
            WHERE s.event_id = %s ORDER BY s.id
        """, (event_id,))
        signups = cursor.fetchall()
        for signup in signups:
            if editor:
                signup['details'] = json.loads(signup['details'] or '[]')
            else:
                for private in ('signedName', 'hours', 'captain', 'signedAt', 'details'):
                    del signup[private]
        return jsonify({"editor": editor, "public": is_public, "teams": teams, "signups": signups})
    except mysql.connector.Error as err:
        print(f"Error reading the draft: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            connection.close()


@app.route('/api/bingo/draft/import', methods=['POST'])
@bingo_admin_required
def import_draft_signups():
    """Adds the signups of a pasted sheet. Somebody who is in the list already is updated, and
    keeps the member and the account that were chosen on the site. Nobody is removed."""

    def action(cursor, data, event_id):
        cursor.execute("SELECT * FROM bingo_signups WHERE event_id = %s", (event_id,))
        known = cursor.fetchall()
        added = updated = 0
        for new in data['signups']:
            name = _draft_text(new.get('name'), 100)
            if not name:
                continue
            user_id = _draft_user(cursor, new.get('userId'))
            rsn = _draft_text(new.get('rsn'), 50)
            details = json.dumps(new.get('details') or [])
            if len(details) > 20000:
                raise DraftError(f"The answers of {name} are too long")
            rest = (_draft_text(new.get('hours'), 50), _draft_text(new.get('captain'), 50),
                    _draft_text(new.get('signedAt'), 50), details)
            old = next((k for k in known if k['name'].lower() == name.lower()), None) \
                or next((k for k in known if user_id and k['user_id'] == user_id), None)
            if old:
                if old['user_id']:
                    user_id = old['user_id']
                used_rsn = rsn if rsn != old['sheet_rsn'] else old['rsn']
                cursor.execute("""
                    UPDATE bingo_signups SET name=%s, user_id=%s, rsn=%s, sheet_rsn=%s, hours=%s, captain=%s, signed_at=%s, details=%s
                    WHERE id = %s
                """, (name, user_id, used_rsn, rsn) + rest + (old['id'],))
                if used_rsn != old['rsn'] and user_id:
                    _draft_member_rsn(cursor, event_id, user_id, used_rsn)
                old.update(name=name, user_id=user_id, rsn=used_rsn, sheet_rsn=rsn)
                updated += 1
            else:
                cursor.execute("""
                    INSERT INTO bingo_signups (event_id, name, user_id, rsn, sheet_rsn, hours, captain, signed_at, details)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, (event_id, name, user_id, rsn, rsn) + rest)
                known.append({'id': cursor.lastrowid, 'name': name, 'user_id': user_id, 'rsn': rsn, 'sheet_rsn': rsn})
                added += 1
        return f"{added} new signups, {updated} updated"

    return _draft_change(action)


@app.route('/api/bingo/draft/signup', methods=['POST'])
@bingo_admin_required
def save_draft_signup():
    """Adds one player by hand (without id), or changes the member (userId) or account (rsn) of a signup."""

    def action(cursor, data, event_id):
        if data.get('userId'):
            user_id = _draft_user(cursor, data['userId'])
            cursor.execute("SELECT id, name FROM bingo_signups WHERE event_id = %s AND user_id = %s AND id <> %s",
                           (event_id, user_id, int(data.get('id') or 0)))
            other = cursor.fetchall()
            if other:
                raise DraftError(f"This member is already in the list as {other[0]['name']}", 409)
        if not data.get('id'):
            user_id = _draft_user(cursor, data['userId'])
            cursor.execute("SELECT displayName FROM sanity2.users WHERE userId = %s", (user_id,))
            name = cursor.fetchall()[0]['displayName']
            cursor.execute("INSERT INTO bingo_signups (event_id, name, user_id, rsn, hours, details) VALUES (%s, %s, %s, %s, %s, '[]')",
                           (event_id, name, user_id, _draft_text(data.get('rsn'), 50), _draft_text(data.get('hours'), 50)))
            return f"{name} added"
        signup = _draft_signup(cursor, event_id, data['id'])
        if 'userId' in data:
            user_id = _draft_user(cursor, data['userId'])
            if user_id != signup['user_id']:
                if signup['user_id'] and _draft_team_of(cursor, event_id, signup['user_id']):
                    raise DraftError("This player is on a team. Take them off the team first.", 409)
                cursor.execute("UPDATE bingo_signups SET user_id = %s, pick_no = NULL WHERE id = %s", (user_id, signup['id']))
        if 'rsn' in data:
            rsn = _draft_text(data['rsn'], 50)
            cursor.execute("UPDATE bingo_signups SET rsn = %s WHERE id = %s", (rsn, signup['id']))
            if signup['user_id']:
                _draft_member_rsn(cursor, event_id, signup['user_id'], rsn)
        return "Saved"

    return _draft_change(action)


@app.route('/api/bingo/draft/remove_signup', methods=['POST'])
@bingo_admin_required
def remove_draft_signup():
    """Somebody who does not play after all: off their team and out of the list."""

    def action(cursor, data, event_id):
        signup = _draft_signup(cursor, event_id, data['id'])
        if signup['user_id']:
            _draft_leave(cursor, event_id, signup['user_id'])
        cursor.execute("DELETE FROM bingo_signups WHERE id = %s", (signup['id'],))
        return f"{signup['name']} removed"

    return _draft_change(action)


@app.route('/api/bingo/draft/move', methods=['POST'])
@bingo_admin_required
def move_draft_player():
    """Puts userId on team_id, or back in the list without a team_id. from_team is where the page
    showed the player, so a pick somebody else just made is not undone by accident."""

    def action(cursor, data, event_id):
        user_id = _draft_user(cursor, data['userId'])
        if not user_id:
            raise DraftError("Choose which member this is first")
        target = int(data['team_id']) if data.get('team_id') else None
        team = _draft_team_of(cursor, event_id, user_id)
        if (team['id'] if team else None) != (int(data['from_team']) if data.get('from_team') else None):
            raise DraftError(f"Somebody else just moved this player to {team['name']}" if team
                             else "Somebody else just took this player off the team", 409)
        if target == (team['id'] if team else None):
            return "Nothing changed"
        if target:
            cursor.execute("SELECT id FROM bingo_teams WHERE id = %s AND event_id = %s", (target, event_id))
            if not cursor.fetchall():
                raise DraftError("This team does not exist anymore", 404)
        cursor.execute("SELECT id, rsn FROM bingo_signups WHERE event_id = %s AND user_id = %s", (event_id, user_id))
        signup = (cursor.fetchall() or [None])[0]
        _draft_leave(cursor, event_id, user_id)
        if target:
            rsn = signup['rsn'] if signup else (team or {}).get('rsn')
            cursor.execute("INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn) VALUES (%s, %s, %s, %s)",
                           (target, user_id, event_id, rsn))
            if signup:
                cursor.execute("SELECT COALESCE(MAX(pick_no), 0) + 1 AS next FROM bingo_signups WHERE event_id = %s", (event_id,))
                cursor.execute("UPDATE bingo_signups SET pick_no = %s WHERE id = %s", (cursor.fetchall()[0]['next'], signup['id']))
            return "Picked"
        if signup:
            cursor.execute("UPDATE bingo_signups SET pick_no = NULL WHERE id = %s", (signup['id'],))
        else:
            # Was put on the team in the Builder: keep them in the list
            cursor.execute("""
                INSERT INTO bingo_signups (event_id, name, user_id, rsn, details)
                SELECT %s, displayName, userId, %s, '[]' FROM sanity2.users WHERE userId = %s
            """, (event_id, team['rsn'], user_id))
        return "Back in the list"

    return _draft_change(action)


@app.route('/api/bingo/draft/captain', methods=['POST'])
@bingo_admin_required
def set_draft_captain():
    """Makes a player of a team its captain or co-captain; the two swap if needed."""

    def action(cursor, data, event_id):
        user_id = _draft_user(cursor, data['userId'])
        team = _draft_team_of(cursor, event_id, user_id)
        if not team:
            raise DraftError("This player is not on a team")
        captain, cocaptain = team['captain_userid'], team['cocaptain_userid']
        if data.get('role') == 'captain':
            captain, cocaptain = user_id, (captain if cocaptain == user_id else cocaptain)
        elif captain == user_id:
            if not cocaptain or cocaptain == user_id:
                raise DraftError(f"This is the only captain of {team['name']}. Make somebody else captain first.", 409)
            captain, cocaptain = cocaptain, user_id
        else:
            cocaptain = user_id
        cursor.execute("UPDATE bingo_teams SET captain_userid = %s, cocaptain_userid = %s WHERE id = %s",
                       (captain, cocaptain, team['id']))
        return "Saved"

    return _draft_change(action)


@app.route('/api/bingo/draft/public', methods=['POST'])
@bingo_admin_required
def set_draft_public():
    """Shows the draft to everybody, or only to council and bingo admins."""

    def action(cursor, data, event_id):
        shown = 1 if data.get('public') else 0
        cursor.execute("DELETE FROM bingo_drafts WHERE event_id = %s", (event_id,))
        cursor.execute("INSERT INTO bingo_drafts (event_id, is_public) VALUES (%s, %s)", (event_id, shown))
        return "Everybody can see the draft" if shown else "Only council and bingo admins can see the draft"

    return _draft_change(action)


# --- MASS UPDATE ITEMS & EHB ---
@app.route('/api/bingo/mass_update_items', methods=['POST'])
@bingo_admin_required
def mass_update_items():
    """Receives full JSON array of items and replaces the list of the given event.
    Unless that bingo is over, new bingos start with this list too."""
    data = request.get_json()
    if not isinstance(data, list):
        return jsonify({"error": "Expected a JSON array of items"}), 400
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "This page is out of date. Copy your changes, reload it with Ctrl+F5 and try again."}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_event_items(connection)
        cursor.execute("SELECT end_date FROM bingo_events WHERE id = %s", (event_id,))
        found = cursor.fetchall()
        if not found:
            return jsonify({"error": "This bingo does not exist"}), 404
        rows = [(item.get('bossName', ''), item.get('item', ''), item.get('itemPoints', 0),
                 item.get('droprate', 0), item.get('hoursToGetDrop', 0)) for item in data]
        columns = "(bossName, item, itemPoints, droprate, hoursToGetDrop{}) VALUES (%s, %s, %s, %s, %s{})"
        _keep_event_items(cursor)
        cursor.execute("DELETE FROM bingo_event_items WHERE event_id = %s", (event_id,))
        for row in rows:
            cursor.execute("INSERT INTO bingo_event_items " + columns.format(", event_id", ", %s"), row + (event_id,))
        over = found[0][0] is not None and found[0][0] < datetime.datetime.utcnow()
        if not over:
            cursor.execute("DELETE FROM bingo_boss_items")
            for row in rows:
                cursor.execute("INSERT INTO bingo_boss_items " + columns.format("", ""), row)
        connection.commit()
        return jsonify({"message": f"{len(data)} items updated for this bingo"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/mass_update_ehb', methods=['POST'])
@bingo_admin_required
def mass_update_ehb():
    """Receives full JSON array and replaces ALL bingo_boss_ehb for the given event."""
    data = request.get_json()
    if not isinstance(data, list):
        return jsonify({"error": "Expected a JSON array"}), 400
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "event_id query parameter is required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        # Only this event's entries: the other bingos keep their own rates
        cursor.execute("DELETE FROM bingo_boss_ehb WHERE event_id = %s", (event_id,))
        for e in data:
            cursor.execute(
                "INSERT INTO bingo_boss_ehb (event_id, boss, ehb) VALUES (%s, %s, %s)",
                (event_id, e.get('boss', ''), e.get('ehb', 0))
            )
        connection.commit()
        return jsonify({"message": f"{len(data)} EHB entries updated"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- DROP ASSIGNMENT ---
@app.route('/api/bingo/drop_assignments', methods=['GET'])
def get_drop_assignments():
    """Returns all manual drop→tile assignments for an event."""
    event_id = request.args.get('event_id', type=int)
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        # Ensure the table exists
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_drop_assignments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                submission_id INT NOT NULL,
                tile_id INT NOT NULL
            )
        """)
        if event_id:
            cursor.execute("""
                SELECT da.id, da.submission_id, da.tile_id, t.position, t.task_name, t.tileType
                FROM bingo_drop_assignments da
                JOIN bingo_tiles t ON da.tile_id = t.id
                JOIN bingo_boards b ON t.board_id = b.id
                WHERE b.event_id = %s
                ORDER BY t.position
            """, (event_id,))
        else:
            cursor.execute("""
                SELECT da.id, da.submission_id, da.tile_id, t.position, t.task_name, t.tileType
                FROM bingo_drop_assignments da
                JOIN bingo_tiles t ON da.tile_id = t.id
                JOIN bingo_boards b ON t.board_id = b.id
                JOIN bingo_events e ON b.event_id = e.id
                WHERE e.is_active = 1
                ORDER BY t.position
            """)
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/assign_drop_to_tile', methods=['POST'])
@bingo_admin_required
def assign_drop_to_tile():
    """Manually assign a submission to a tile."""
    data = request.get_json()
    if not data.get('submission_id') or not data.get('tile_id'):
        return jsonify({"error": "submission_id and tile_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_drop_assignments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                submission_id INT NOT NULL,
                tile_id INT NOT NULL
            )
        """)
        # Upsert: remove existing assignment for this submission, then insert
        cursor.execute("DELETE FROM bingo_drop_assignments WHERE submission_id = %s", (data['submission_id'],))
        cursor.execute("INSERT INTO bingo_drop_assignments (submission_id, tile_id) VALUES (%s, %s)",
                       (data['submission_id'], data['tile_id']))
        connection.commit()
        return jsonify({"message": "Drop assigned to tile"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/unassign_drop', methods=['POST'])
@bingo_admin_required
def unassign_drop():
    """Remove a drop's tile assignment."""
    data = request.get_json()
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM bingo_drop_assignments WHERE submission_id = %s", (data['submission_id'],))
        connection.commit()
        return jsonify({"message": "Assignment removed"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- LEVELS: approved exceptions ---
# On a Levels board a drop only counts for a level the team has already
# unlocked (by completing the level before it). If a drop was approved too
# early or out of order by mistake, an admin approves it in the Builder (Drop
# Bingo tab) and it then counts as soon as the team has unlocked its level.
def _ensure_level_overrides_table(cursor):
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS bingo_level_overrides (
            id INT AUTO_INCREMENT PRIMARY KEY,
            event_id INT NOT NULL,
            submission_id INT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_level_override (event_id, submission_id)
        )
    """)


@app.route('/api/bingo/level_overrides', methods=['GET'])
def get_level_overrides():
    """Drops approved to count on a Levels board even though the team had not
    unlocked the level yet. Requires ?event_id=."""
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "event_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        _ensure_level_overrides_table(cursor)
        cursor.execute(
            "SELECT submission_id, created_at FROM bingo_level_overrides WHERE event_id = %s ORDER BY id",
            (event_id,)
        )
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        print(f"Error fetching level overrides: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/add_level_override', methods=['POST'])
@bingo_admin_required
def add_level_override():
    """Approve a drop so it counts on a Levels board despite its timing.
    Body: {event_id, submission_id}."""
    data = request.get_json() or {}
    event_id = data.get('event_id')
    submission_id = data.get('submission_id')
    if not event_id or not submission_id:
        return jsonify({"error": "event_id and submission_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_level_overrides_table(cursor)
        cursor.execute(
            "INSERT IGNORE INTO bingo_level_overrides (event_id, submission_id) VALUES (%s, %s)",
            (int(event_id), int(submission_id))
        )
        connection.commit()
        return jsonify({"message": f"Drop #{submission_id} approved: it counts once the team has unlocked its level."}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        print(f"Error adding level override: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/remove_level_override', methods=['POST'])
@bingo_admin_required
def remove_level_override():
    """Undo an approved exception. Body: {event_id, submission_id}."""
    data = request.get_json() or {}
    event_id = data.get('event_id')
    submission_id = data.get('submission_id')
    if not event_id or not submission_id:
        return jsonify({"error": "event_id and submission_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        _ensure_level_overrides_table(cursor)
        cursor.execute(
            "DELETE FROM bingo_level_overrides WHERE event_id = %s AND submission_id = %s",
            (int(event_id), int(submission_id))
        )
        connection.commit()
        return jsonify({"message": f"Approval removed from drop #{submission_id}."}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        print(f"Error removing level override: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- LEVELS: code words ---
# Every level can have its own code word, set in the Builder with the board. A team sees the
# one of the level it is on, after logging in with Discord. So a picture with that code word
# was taken after the team got there.
def _ensure_codewords_table(cursor):
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS bingo_level_codewords (
            event_id INT NOT NULL,
            level INT NOT NULL,
            codeword VARCHAR(100) NOT NULL,
            PRIMARY KEY (event_id, level)
        ) DEFAULT CHARSET=utf8mb4
    """)


def _get_codewords(event_id):
    """{level: code word}, without the levels that have none."""
    connection = mysql.connector.connect(**BINGO_DB_CONFIG)
    try:
        cursor = connection.cursor()
        _ensure_codewords_table(cursor)
        cursor.execute("SELECT level, codeword FROM bingo_level_codewords WHERE event_id = %s", (event_id,))
        return dict(cursor.fetchall())
    finally:
        connection.close()


@app.route('/api/bingo/codewords', methods=['GET'])
@bingo_admin_required
def get_level_codewords():
    """All code words of ?event_id=, for the Builder."""
    try:
        return jsonify(_get_codewords(request.args.get('event_id', type=int)))
    except mysql.connector.Error as err:
        print(f"Error fetching code words: {err}")
        return jsonify({"error": "Could not load the code words"}), 500


@app.route('/api/bingo/my_codeword', methods=['GET'])
def get_my_codeword():
    """The code word of the level that the visitor's team is on. used = False when there is nothing to show."""
    event_id = request.args.get('event_id', type=int)
    try:
        board = _cached_bingo(event_id) if event_id else None
        start, end = (board['event']['start_date'], board['event']['end_date']) if board and board['levels'] else (None, None)
        if not start or not end or not start <= datetime.datetime.utcnow() < end:
            return jsonify({"used": False})
        words = _get_codewords(event_id)
        if not words:
            return jsonify({"used": False})
        if 'discord_user' not in session:
            return jsonify({"used": True, "authenticated": False})

        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        try:
            cursor = connection.cursor()
            cursor.execute("""SELECT m.team_id FROM bingo_team_members m JOIN bingo_teams t ON t.id = m.team_id
                              WHERE t.event_id = %s AND m.user_id = %s""", (event_id, session['discord_user']['id']))
            team_ids = {row[0] for row in cursor.fetchall()}
        finally:
            connection.close()
    except mysql.connector.Error as err:
        print(f"Error fetching the code word of a team: {err}")
        return jsonify({"error": "Could not load your code word"}), 500

    team = next((t for t in board['teams'] if t['id'] in team_ids), None)
    if not team:
        return jsonify({"used": True, "authenticated": True, "team": None})
    level = min(team['levelsDone'] + 1, board['rows'])
    # A level without its own code word keeps the one before it
    word = next((words[n] for n in range(level, 0, -1) if n in words), None)
    return jsonify({"used": True, "authenticated": True, "team": team['name'], "level": level, "codeword": word})


@app.route('/api/bingo/remove_bingo_flag', methods=['POST'])
@bingo_admin_required
def remove_bingo_flag():
    """Remove the bingo flag (bingo = 0) from a submission and log the action."""
    data = request.get_json()
    submission_id = data.get('submission_id')
    if not submission_id:
        return jsonify({"error": "submission_id required"}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute(
            "UPDATE sanity2.submissions SET bingo = 0 WHERE Id = %s",
            (submission_id,)
        )
        connection.commit()

        # Audit log (best-effort, doesn't fail the removal)
        try:
            action_note = f"Removed bingo flag from submission #{submission_id}"
            audit_query = """
                INSERT INTO sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
                VALUES (%s, %s, %s, %s, NOW())
            """
            cursor.execute(audit_query, (session['discord_user']['id'], None, 10, action_note))
            connection.commit()
        except mysql.connector.Error as audit_err:
            print(f"Warning: Audit log failed: {audit_err}")

        return jsonify({"message": "Bingo flag removed"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- DROP NAMES (for Discord autocomplete) ---
@app.route('/api/bingo/drop_names', methods=['GET'])
def get_drop_names():
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name, value FROM sanity2.bingodrops ORDER BY name;")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/mass_update_drop_names', methods=['POST'])
@bingo_admin_required
def mass_update_drop_names():
    """Receives JSON array and replaces all bingodrops."""
    data = request.get_json()
    if not isinstance(data, list):
        return jsonify({"error": "Expected a JSON array"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.bingodrops")
        for d in data:
            cursor.execute(
                "INSERT INTO sanity2.bingodrops (name, value) VALUES (%s, %s)",
                (d.get('name', ''), d.get('value', 0))
            )
        connection.commit()
        return jsonify({"message": f"{len(data)} drop names updated"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/sync_drop_names', methods=['POST'])
@bingo_admin_required
def sync_drop_names():
    """Syncs sanity2.bingodrops with all tile items for an event."""
    data = request.get_json()
    event_id = data.get('event_id')
    if not event_id:
        return jsonify({"error": "event_id required"}), 400
    connection = None
    try:
        # Get all unique drop names from tile items for this event
        bingo_conn = mysql.connector.connect(**BINGO_DB_CONFIG)
        bingo_cursor = bingo_conn.cursor(dictionary=True)
        bingo_cursor.execute("SELECT DISTINCT LOWER(dropName) as name FROM bingo_tile_items WHERE eventId = %s", (event_id,))
        names = [row['name'] for row in bingo_cursor.fetchall()]
        bingo_cursor.close()
        bingo_conn.close()

        if not names:
            return jsonify({"message": "No tile items found for this event"}), 200

        # Get this bingo's point values
        bingo_conn2 = mysql.connector.connect(**BINGO_DB_CONFIG)
        points_map = {(row['item'] or '').lower(): row['itemPoints'] for row in _get_event_items(bingo_conn2, event_id)}
        bingo_conn2.close()

        connection = mysql.connector.connect(**DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("DELETE FROM sanity2.bingodrops")
        for name in names:
            value = points_map.get(name, 0)
            cursor.execute("INSERT INTO sanity2.bingodrops (name, value) VALUES (%s, %s)", (name, value))
        connection.commit()
        return jsonify({"message": f"Synced {len(names)} drop names from tile items"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- BOSS NAME MAPPING (WiseOldMan metric -> tile boss name) ---
@app.route('/api/bingo/boss_mapping', methods=['GET'])
def get_boss_mapping():
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_boss_mapping (
                wom_metric VARCHAR(64) PRIMARY KEY,
                boss_name VARCHAR(100) NOT NULL
            )
        """)
        cursor.execute("SELECT wom_metric, boss_name FROM bingo_boss_mapping ORDER BY wom_metric")
        return jsonify(cursor.fetchall())
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/save_boss_mapping', methods=['POST'])
@bingo_admin_required
def save_boss_mapping():
    """Replaces the whole mapping table. Expects JSON array of {wom_metric, boss_name}."""
    data = request.get_json()
    if not isinstance(data, list):
        return jsonify({"error": "Expected a JSON array"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_boss_mapping (
                wom_metric VARCHAR(64) PRIMARY KEY,
                boss_name VARCHAR(100) NOT NULL
            )
        """)
        cursor.execute("DELETE FROM bingo_boss_mapping")
        for row in data:
            if row.get('wom_metric') and row.get('boss_name'):
                cursor.execute(
                    "INSERT INTO bingo_boss_mapping (wom_metric, boss_name) VALUES (%s, %s)",
                    (row['wom_metric'], row['boss_name'])
                )
        connection.commit()
        return jsonify({"message": f"{len(data)} boss mappings saved"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- BOSS NAMES (other names of a boss, and groups of bosses) ---
@app.route('/api/bingo/boss_names', methods=['GET'])
def get_boss_names():
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        return jsonify(_get_boss_names(cursor))
    except mysql.connector.Error as err:
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/save_boss_names', methods=['POST'])
@bingo_admin_required
def save_boss_names():
    """Replaces all linked names. Expects a JSON array of {boss_name, other_name, is_group}."""
    data = request.get_json()
    if not isinstance(data, list) or not all(isinstance(row, dict) for row in data):
        return jsonify({"error": "Expected a JSON array"}), 400

    links, groups = {}, {}
    for row in data:
        boss, other = (str(row.get(k) or '').strip() for k in ('boss_name', 'other_name'))
        if not _boss_letters(boss) or not _boss_letters(other):
            return jsonify({"error": f"A name is missing: '{boss}' and '{other}'"}), 400
        if max(len(boss), len(other)) > 100:
            return jsonify({"error": f"This name is too long: {max(boss, other, key=len)[:60]}..."}), 400
        if _boss_letters(boss) == _boss_letters(other):
            continue  # already the same boss
        if row.get('is_group'):
            groups[(_boss_letters(boss), _boss_letters(other))] = (boss, other, 1)
            continue
        first = links.setdefault(_boss_letters(other), (boss, other, 0))
        if _boss_letters(first[0]) != _boss_letters(boss):
            return jsonify({"error": f"{other} is linked to both {first[0]} and {boss}. Choose one."}), 400
    for boss, other, _ in links.values():
        if _boss_letters(boss) in links:
            return jsonify({"error": f"{boss} is itself another name for {links[_boss_letters(boss)][0]}. "
                                     f"Put {other} there too."}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        _get_boss_names(cursor)  # makes the table if it isn't there
        cursor.execute("DELETE FROM bingo_boss_names")
        cursor.executemany(
            "REPLACE INTO bingo_boss_names (boss_name, other_name, is_group) VALUES (%s, %s, %s)",
            list(groups.values()) + list(links.values()))
        connection.commit()
        _plugin_bingo_cache.clear()
        return jsonify({"message": f"{len(links)} other names and {len(groups)} group bosses saved"}), 200
    except mysql.connector.Error as err:
        if connection: connection.rollback()
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# --- RULES ---
# Every save is a new row, so an older version is never lost. The newest one is shown.
MAX_RULES_LENGTH = 50000


def _latest_rules(cursor, event_id):
    """The newest rules of a bingo. Needs a dictionary cursor."""
    cursor.execute("SHOW TABLES LIKE 'bingo_rules'")
    if cursor.fetchall():
        cursor.execute("SELECT id, rules, saved_at FROM bingo_rules WHERE event_id = %s ORDER BY id DESC LIMIT 1",
                       (event_id,))
        row = cursor.fetchone()
        if row:
            return row
    return {'id': None, 'rules': '', 'saved_at': None}


@app.route('/api/bingo/rules', methods=['GET'])
def get_rules():
    event_id = request.args.get('event_id', type=int)
    if not event_id:
        return jsonify({"error": "event_id required"}), 400
    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        return jsonify(_latest_rules(cursor, event_id))
    except mysql.connector.Error as err:
        print(f"Error fetching the rules: {err}")
        return jsonify({"error": "Could not load the rules"}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


@app.route('/api/bingo/save_rules', methods=['POST'])
@bingo_admin_required
def save_rules():
    """Body: {event_id, rules, last_id}. last_id is the version that was open in the editor, so
    two admins can't overwrite each other's changes without noticing."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get('rules'), str) or not isinstance(data.get('event_id'), int):
        return jsonify({"error": "event_id and rules required"}), 400
    event_id, rules = data['event_id'], data['rules'].replace('\r\n', '\n').strip()
    if len(rules) > MAX_RULES_LENGTH:
        return jsonify({"error": f"The rules are too long: {len(rules)} characters, the most is {MAX_RULES_LENGTH}."}), 400

    connection = None
    try:
        connection = mysql.connector.connect(**BINGO_DB_CONFIG)
        cursor = connection.cursor(dictionary=True)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bingo_rules (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                rules MEDIUMTEXT NOT NULL,
                saved_at DATETIME NOT NULL,
                INDEX idx_rules_event (event_id)
            ) DEFAULT CHARSET=utf8mb4
        """)
        # Locks the bingo, so saves of the same rules wait for each other
        cursor.execute("SELECT id FROM bingo_events WHERE id = %s FOR UPDATE", (event_id,))
        if not cursor.fetchall():
            return jsonify({"error": "This bingo doesn't exist"}), 404
        latest = _latest_rules(cursor, event_id)
        if latest['id'] != data.get('last_id'):
            return jsonify({"error": "Somebody else changed these rules while you were editing. Copy your text, "
                                     "load the page again and put your changes in."}), 409
        if rules != latest['rules']:
            cursor.execute("INSERT INTO bingo_rules (event_id, rules, saved_at) VALUES (%s, %s, UTC_TIMESTAMP())",
                           (event_id, rules))
        connection.commit()
        return jsonify(_latest_rules(cursor, event_id))
    except mysql.connector.Error as err:
        if connection and connection.is_connected():
            connection.rollback()
        print(f"Error saving the rules: {err}")
        return jsonify({"error": str(err)}), 500
    finally:
        if connection and connection.is_connected():
            cursor.close()
            connection.close()


# Add other endpoints like /api/bingo/overview and /api/bingo/ehb here
# These can be complex and may require multiple queries similar to the /teams endpoint.
# For now, they will return mock data in the frontend.


@app.route('/')
def index():
    """
    Serves a simple message indicating the backend is running.
    The actual frontend will be served by your web server or opened directly.
    """
    return render_template("index.html")


"""if __name__ == '__main__':
    app.run(debug=True)"""
