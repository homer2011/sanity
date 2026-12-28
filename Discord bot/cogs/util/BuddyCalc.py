"""Turns raw voice events and messages into small daily totals. No database or Discord calls in here.

rollup() returns two dicts:
    pairs[(day, userA, userB)] = [vcSeconds, vcWeighted, chatTurns, replies, mentions]     (userA < userB)
    users[(day, userId)]       = [vcSeconds, socialSeconds, mutedSeconds, streamSeconds, videoSeconds, messages]

vcWeighted splits time by room size: an hour alone with one friend is a full hour,
an hour in a room of 11 is 1/10 of an hour with each of the other 10.
socialSeconds is time in VC with at least one other person who isn't deafened.
"""
import datetime
import re
from collections import defaultdict

# status numbers in sanity2.vctracker
JOIN, LEAVE = 1, 9
MUTED, STREAM, VIDEO, DEAFENED = (2, 3), (4, 5), (6, 7), (10, 11)  # (start, end)

CHAT_GAP = 300  # seconds: posting this soon after someone else in the same channel counts as chatting with them

MENTION = re.compile(r"<@!?(\d+)>")


def getSpans(events, live, now):
    """events: (when, userId, channelId, status), oldest first. live: {userId: channelId} for people in VC right now.

    Returns stays {userId: [(start, end, channelId)]} and extras {status pair: {userId: [(start, end)]}}.
    A join without a leave is dropped, unless that person is still sitting in the channel.
    """
    stays, open_stay, last_leave = defaultdict(list), {}, {}
    pairs = (MUTED, STREAM, VIDEO, DEAFENED)
    starts = {p[0]: p for p in pairs}
    ends = {p[1]: p for p in pairs}
    extras = {p: defaultdict(list) for p in pairs}
    open_extra = {}

    def close(pair, user, when):
        start = open_extra.pop((pair, user), None)
        if start and when > start:
            extras[pair][user].append((start, when))

    for when, user, channel, status in events:
        if status == JOIN:
            if user in last_leave and last_leave[user] != when:  # fresh join, not a move: mute etc. starts over
                for pair in pairs:
                    close(pair, user, last_leave[user])
            open_stay[user] = (when, channel)
        elif status == LEAVE:
            start = open_stay.pop(user, None)
            if start and start[1] == channel and when > start[0]:
                stays[user].append((start[0], when, channel))
            last_leave[user] = when
        elif status in starts:
            open_extra.setdefault((starts[status], user), when)
        elif status in ends:
            close(ends[status], user, when)

    for user, (start, channel) in open_stay.items():
        if live.get(user) == channel and now > start:
            stays[user].append((start, now, channel))
    for pair, user in list(open_extra):
        close(pair, user, now if user in live else last_leave.get(user, now))
    return stays, extras


def cut(spans, holes):
    """Removes holes [(start, end)] from spans [(start, end, channelId)]."""
    for hole_start, hole_end in holes:
        left = []
        for start, end, channel in spans:
            if hole_end <= start or hole_start >= end:
                left.append((start, end, channel))
                continue
            if start < hole_start:
                left.append((start, hole_start, channel))
            if hole_end < end:
                left.append((hole_end, end, channel))
        spans = left
    return spans


def overlapSeconds(span, others):
    return sum(max(0.0, (min(span[1], o[1]) - max(span[0], o[0])).total_seconds()) for o in others)


def byDay(start, end, first_day, last_day):
    """Cuts a time span at midnight, keeping only the wanted days."""
    day = max(start.date(), first_day)
    while day <= min(end.date(), last_day):
        midnight = datetime.datetime.combine(day, datetime.time())
        a, b = max(start, midnight), min(end, midnight + datetime.timedelta(days=1))
        if b > a:
            yield day, a, b
        day += datetime.timedelta(days=1)


def addVoice(pairs, users, events, first_day, last_day, now, live, skip_channels):
    stays, extras = getSpans(events, live, now)
    moves = []
    for user, spans in stays.items():
        spans = [s for s in spans if s[2] not in skip_channels]
        for start, end, channel in spans:
            for day, a, b in byDay(start, end, first_day, last_day):
                row = users[(day, user)]
                row[0] += (b - a).total_seconds()
                row[2] += overlapSeconds((a, b), extras[MUTED][user])
                row[3] += overlapSeconds((a, b), extras[STREAM][user])
                row[4] += overlapSeconds((a, b), extras[VIDEO][user])
        for start, end, channel in cut(spans, extras[DEAFENED][user]):  # deafened = not really there
            for day, a, b in byDay(start, end, first_day, last_day):
                moves.append((a, 1, user, channel, day))
                moves.append((b, 0, user, channel, day))

    # Walk through all joins and leaves once. Two clocks run per channel, so a leave only has to look
    # at who is still in the room: `shared` runs at 1/(others in the room), `company` runs when nobody is alone.
    moves.sort(key=lambda m: (m[0], m[1]))
    rooms = defaultdict(dict)
    shared, company, last = defaultdict(float), defaultdict(float), {}
    for when, joining, user, channel, day in moves:
        room = rooms[channel]
        if len(room) > 1:
            passed = (when - last[channel]).total_seconds()
            shared[channel] += passed / (len(room) - 1)
            company[channel] += passed
        last[channel] = when
        if joining:
            room[user] = (when, shared[channel], company[channel])
            continue
        joined, shared_then, company_then = room.pop(user)
        users[(day, user)][1] += company[channel] - company_then
        for other, (other_joined, other_shared, _) in room.items():
            row = pairs[(day, min(user, other), max(user, other))]
            row[0] += (when - max(joined, other_joined)).total_seconds()
            row[1] += shared[channel] - max(shared_then, other_shared)


def addChat(pairs, users, messages, replies, first_day, last_day):
    """messages: (when, authorId, channelId, text), oldest first. replies: (when, authorId, repliedToId)."""
    previous = {}

    def add(day, a, b, column):
        if a != b:
            pairs[(day, min(a, b), max(a, b))][column] += 1

    for when, author, channel, text in messages:
        day = when.date()
        before = previous.get(channel)
        previous[channel] = (when, author)
        if not first_day <= day <= last_day:
            continue
        users[(day, author)][5] += 1
        if before and (when - before[0]).total_seconds() <= CHAT_GAP:
            add(day, author, before[1], 2)
        for mentioned in {int(m) for m in MENTION.findall(text or "")}:
            add(day, author, mentioned, 4)
    for when, author, replied_to in replies:
        if first_day <= when.date() <= last_day:
            add(when.date(), author, replied_to, 3)


def rollup(events, messages, replies, first_day, last_day, now, live=None, skip_channels=()):
    pairs = defaultdict(lambda: [0.0, 0.0, 0, 0, 0])
    users = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0, 0.0, 0])
    addVoice(pairs, users, events, first_day, last_day, now, live or {}, skip_channels)
    addChat(pairs, users, messages, replies, first_day, last_day)
    return pairs, users


def setup(bot):  # bot.py loads every file in cogs/ as an extension, so this has to exist
    pass
