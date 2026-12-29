from discord.ext import commands
from discord import Embed
from ..util.CoreUtil import format_thousands, TEST_MODE
import mysql.connector
from mysql.connector import Error
from math import ceil
from dateutil import relativedelta
import datetime
import os
from dotenv import load_dotenv
import pathlib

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

# Access your API keys
live_api_key = os.getenv("live_disc_api")
#print(f"PRINT TEST {live_api_key}")
test_api_key = os.getenv("test_disc_api")
mysql_user = os.getenv("mysql_user")
mysql_pw = os.getenv("mysql_pw")
db_conection = os.getenv("db_connection_ip")
db_password = os.getenv("db_password")  # password of the database user on this machine
if not db_password:
    print("Warning: db_password is missing in botsetup.env, the database login will fail.")
api_key_wom = (os.getenv("WOM_API_KEY") or "").strip()  # optional: WiseOldMan works without a key too, only slower
BOT_HEADERS = {"User-Agent": "SanityDiscordBot/1.0"}  # tells WiseOldMan and the OSRS Wiki who is asking

def STARTup():  # live bot, or your own test bot with TEST_MODE=1 in botsetup.env
    if not TEST_MODE:
        db_user = "admin"
        token = live_api_key
        testingservers = [305380209366925312, 301755382160818177] #sanity 301755382160818177
        bot_prefix = "!"
    else:
        db_user = "root"
        token = test_api_key  # TWITCH BOT REAL #april_fools test'
        server = (os.getenv("TEST_SERVER_ID") or "305380209366925312").strip()
        if not token or not server.isdigit():
            raise SystemExit("TEST MODE: fill in test_disc_api and TEST_SERVER_ID (only numbers) in botsetup.env.")
        testingservers = [int(server)]
        bot_prefix = "¤"
        print(f"TEST MODE: commands go to server {server}, database user {db_user}")

    return db_user, token, testingservers, bot_prefix

def create_server_connection(host_name, user_name, user_password, database_name=None):  # setup SQL
    connection = None
    try:
        connection = mysql.connector.connect(
            host=host_name,
            user=user_name,
            passwd=user_password,
            database=database_name
        )
        print(f"MySQL Database connection successful") #
    except Error as err:
        print(f"Error: '{err}'")

    return connection

db_user, token, testingservers, bot_prefix = STARTup()
SANITY_GUILD_ID = testingservers[0] if TEST_MODE else 301755382160818177  # for commands that are only for Sanity's own server
#db = create_server_connection(f"{db_connection_ip}", f"{mysql_user}", f"{mysql_pw}") #change this
db = create_server_connection("localhost", db_user, db_password)


mycursor = db.cursor(buffered=True)  # connection to Mysql


def get_all_users():
    mycursor.execute(
        "select userId, displayName, mainRSN, altRSN, rankId, points, isActive, joinDate, leaveDate, referredBy, birthday "
        "from sanity2.users"
    )

    sql_users_list = mycursor.fetchall()

    return sql_users_list

def get_all_active_users():
    mycursor.execute(
        "select userId, displayName, mainRSN, altRSN, rankId, points, isActive, joinDate, leaveDate, referredBy, birthday, diaryPoints, masterDiaryPoints, diaryTierClaimed "
        "from sanity2.users where isActive = 1"
    )

    sql_users_list = mycursor.fetchall()

    return sql_users_list

def get_all_inactive_users():
    mycursor.execute(
        "select userId, displayName, mainRSN, altRSN, rankId, points, isActive, joinDate, leaveDate, referredBy, birthday, diaryPoints, masterDiaryPoints, diaryTierClaimed "
        "from sanity2.users where isActive = 0"
    )

    sql_users_list = mycursor.fetchall()

    return sql_users_list

def get_role(roleName: str):
    mycursor.execute(
        f"select * from sanity2.roles where name = '{roleName}'"
    )
    output = mycursor.fetchall()
    if output:
        return output[0][1]
    else:
        return None

def get_all_ranks(name : str = None):
    if name:
        mycursor.execute(
            "select id,name,discordRoleId,pointRequirement,diaryPointRequirement,masterDiaryRequirement,maintenancePoints "
            "from sanity2.ranks "
            f"where name like \'{name}\'"
        )
    else:
        mycursor.execute(
            "select id,name,discordRoleId,pointRequirement,diaryPointRequirement,masterDiaryRequirement,maintenancePoints "
            "from sanity2.ranks "
        )

    role_id_list = mycursor.fetchall()

    return role_id_list

def get_channel(name : str):
    mycursor.execute(
        f"select * from sanity2.channels where name like \'{name}\' "
    )

    channel_info = mycursor.fetchall()

    return channel_info[0][0]


def get_user_points(user_id):
    ### CHECK if user is in clan
    mycursor.execute(
        f"select points from sanity2.users where userId = {user_id}"
    )
    points = mycursor.fetchall()

    if len(points) > 0:
        #print(f"{user_id} HAS {points[0][0]} points")
        return int(points[0][0])
    else:
        #print(f"{user_id} NEGATIVE")
        print(f"{user_id} is NOT in the database")
        return None


def getPointsBought(user_id:int):
    mycursor.execute(
        f"select pointsBought from sanityApril.users where userId = {user_id}"
    )
    points = mycursor.fetchall()

    if len(points) > 0:
        # print(f"{user_id} HAS {points[0][0]} points")
        return int(points[0][0])
    else:
        # print(f"{user_id} NEGATIVE")
        print(f"{user_id} is NOT in the database")
        return None

def get_user_points_april_fools(user_id):
    ### CHECK if user is in clan
    mycursor.execute(
        f"select points from sanityApril.users where userId = {user_id}"
    )
    points = mycursor.fetchall()

    if len(points) > 0:
        #print(f"{user_id} HAS {points[0][0]} points")
        return int(points[0][0])
    else:
        #print(f"{user_id} NEGATIVE")
        print(f"{user_id} is NOT in the database")
        return None

def update_user_points(userId : int, pointGain : int):
    currentPoints = get_user_points(userId)
    #print(f"{userId} has {currentPoints} points UPDATEUSERPOINTS")
    if currentPoints+1 > 0:
        new_points = int(currentPoints + pointGain)
        #print(f"NEW POIUNTS {new_points}")

        mycursor.execute(
            f"update sanity2.users set points = {new_points} where userId = {userId} "
        )

        db.commit()

def update_user_points_aprilfools(userId : int, pointGain : int):
    currentPoints = get_user_points_april_fools(userId)
    #print(f"{userId} has {currentPoints} points UPDATEUSERPOINTS")
    if currentPoints+1 > 0:
        new_points = int(currentPoints + pointGain)
        #print(f"NEW POIUNTS {new_points}")

        mycursor.execute(
            f"update sanityApril.users set points = {new_points} where userId = {userId} "
        )

        db.commit()

def insert_drop_into_submissions(userId : int, typeId : int, status : int, participants, value : int, imageUrl : str, submittedDate, notes : str):
    mycursor.execute(
        "insert into sanity2.submissions (userId, typeId, status, participants, value, imageUrl, submittedDate, notes)"
        "VALUES (%s,%s,%s,%s,%s,%s,%s, %s)",
        (userId, typeId, status, participants, value, imageUrl, submittedDate, notes)
    )

    db.commit()

    return mycursor.lastrowid

def update_drop_submission(Id : int, reviewedBy : int, reviewDate, status : int, bingoVal : int = None, reviewNote = None, messageUrl:str =None):
    if not bingoVal:
        bingoVal = 0

    if reviewNote:
        mycursor.execute(
            f"update sanity2.submissions set reviewedBy={reviewedBy}, reviewedDate = '{reviewDate}', status={status}, bingo = {bingoVal}, reviewNote = {reviewNote} where Id = {Id}"
        )
    else:
        mycursor.execute(
            f"update sanity2.submissions set reviewedBy={reviewedBy}, reviewedDate = '{reviewDate}', status={status}, bingo = {bingoVal} where Id = {Id}"
        )

    if messageUrl:
        mycursor.execute(
            f"update sanity2.submissions set messageUrl = '{messageUrl}' where Id = {Id}"
        )

    db.commit()

def updateDropStatus(dropId : int , status : int, participants : str):
    mycursor.execute(
        f"update sanity2.submissions set status={status}, participants = '{participants}' where Id = {dropId}"
    )

    db.commit()

def updateDropStatusONLY(dropId : int, status : int):
    mycursor.execute(
        f"update sanity2.submissions set status={status} where Id = {dropId}"
    )

    db.commit()

def get_drop_names():
    mycursor.execute(
        f"select * from sanity2.drops"
    )

    list = mycursor.fetchall()
    name_list = [drop[1] for drop in list]

    return name_list

def get_bingo_drop_names():
    mycursor.execute(
        f"select * from sanity2.bingodrops"
    )

    list = mycursor.fetchall()
    name_list = [drop[1] for drop in list]

    return name_list

def turnListOfIds_into_names(listOfIds):
    sql_format = f"({','.join(str(clannie) for clannie in listOfIds)})"
    mycursor.execute(
        f"select * from sanity2.users where userId in {str(sql_format)}"
    )
    sql_clannies_list = mycursor.fetchall()

    clannies_names = ', '.join([tupleObj[1] for tupleObj in sql_clannies_list])
    clannie_ids = [tupleObj[0] for tupleObj in sql_clannies_list]

    return clannies_names, clannie_ids

def add_boss(name : str, imageUrl : str = None):
    mycursor.execute(
        f"insert into sanity2.bosses (name, imageUrl)"
        f"Values (%s, %s)",
        (name, imageUrl)
    )
    db.commit()


def update_boss_url(name : str, imageUrl : str = None):
    mycursor.execute(
        f"update sanity2.bosses set imageUrl = '{imageUrl}' where name = '{name}'",
    )
    db.commit()

def add_drop(name : str, value : int = None):
    mycursor.execute(
        f"insert into sanity2.drops (name, value)"
        f"Values (%s, %s)",
        (name, value)
    )
    db.commit()

def get_adminCommands_roles():
    mycursor.execute(
        "select * from sanity2.roles where adminCommands = 1"
    )
    table = mycursor.fetchall()

    return table


def insert_audit_Logs(userId, actionType, actionDate, actionNote = None, affectedUsers = None):
    mycursor.execute(
        f"insert into sanity2.auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)"
        f"Values (%s, %s, %s, %s, %s)",
        (userId, affectedUsers, actionType, actionNote, actionDate)
    )

    db. commit()


def insert_Point_Tracker(userId : int, points : int, date, notes = None, dropId = None):
    mycursor.execute(
        f"insert into sanity2.pointtracker (userId, points, date, notes, dropId)"
        f"Values (%s, %s, %s, %s, %s)",
        (userId, points, date, notes, dropId)
    )

    db.commit()


def get_bosses():
    mycursor.execute(
        "select * from sanity2.bosses"
    )
    table = mycursor.fetchall()
    boss_names = [boss[1] for boss in table]
    boss_ids = [boss[0] for boss in table]

    return boss_names, boss_ids

def add_channel(channelName : str, channelId : int):
    mycursor.execute(
        f"insert into sanity2.channels (id, name)"
        f"Values (%s, %s)",
        (channelId, channelName)
    )
    db.commit()


def add_user_todb(userId : int, displayName : str, rankId : int, points : int, isActive : int, joinDate, referredBy : str):
    displayName = displayName.replace("`","")

    mycursor.execute(
        f"insert into sanity2.users (userId, displayName, rankId, points, isActive, joinDate, referredBy) "
        f" Values (%s, %s, %s, %s, %s, %s, %s)",
        (userId, displayName, rankId, points, isActive, joinDate, referredBy)
    )

    db.commit()


def insert_Personal_Best(userId : int, members, bossId : int, status :int,
                         scale : int, time, submissionDate, imageUrl):
    mycursor.execute(
        f"insert into sanity2.personalbests (submitterUserId, members, status, bossId, scale, time, submittedDate, imageUrl)"
        f"Values (%s, %s, %s, %s, %s, %s, %s, %s)",
        (userId, members, status, bossId, scale, time, submissionDate, imageUrl)
    )

    pbId = mycursor.lastrowid

    db.commit()

    return pbId

def update_Personal_best(submissionId : int, status : int, imageUrl : str = None):
    if imageUrl:
        mycursor.execute(
            f"update sanity2.personalbests set status = {status}, imageUrl = '{imageUrl}' where submissionId = {submissionId}"
        )
    else:
        mycursor.execute(
            f"update sanity2.personalbests set status = {status} where submissionId = {submissionId}"
        )

    db.commit()

def accept_decline_personalBest(submissionId : int, status:int, reviewedBy : int, reviewedDate, reviewNote : str = None):
    mycursor.execute(
        f"update sanity2.personalbests set status = {status}, reviewedBy = {reviewedBy}, reviewedDate = '{reviewedDate}' where submissionId = {submissionId} "
    )

    db.commit()

def bingoModeCheck():
    mycursor.execute(
        "select * from sanity2.miscmodes where modeName = 'bingo'"
    )

    table = mycursor.fetchall()[0][1]


    return table

def aprilFoolsCheck():
    mycursor.execute(
        "select * from sanity2.miscmodes where modeName = 'aprilfools'"
    )

    table = mycursor.fetchall()[0][1]

    return table


def enableCompMode(modeName:str, on_or_off : int):
    mycursor.execute(
        f"update sanity2.miscmodes set modeStatus = {on_or_off} where modeName = '{modeName}'"
    )
    db.commit()

rsnColumns = {1: "mainRSN", 0: "altRSN", 2: "alt2RSN"}  # main: 1 = main, 0 = alt, 2 = alt 2

def getrsn(userId, main):
    mycursor.execute(
        f"select {rsnColumns[main]} from sanity2.users where userId = {userId}"
    )

    table = mycursor.fetchall()

    return table[0][0]

def updatersn(userId : int, main : int, rsn:str):
    mycursor.execute(
        f"update sanity2.users set {rsnColumns[main]} = %s where userId = %s",
        (rsn, userId)
    )

    db.commit()

def updateGracePeriod(datetimethingy):
    mycursor.execute(
        f"update sanity2.ranksgraceperiod set gracePeriod = '{datetimethingy}'"
    )

    db.commit()

def fetchranksGracePeriod():
    mycursor.execute(
        "select * from sanity2.ranksgraceperiod"
    )
    table = mycursor.fetchall()

    return table[0][0]


def pageinatorGetPages(rowName, rowId):
    mycursor.execute(
        f"select * from sanity2.users where {rowName} > 0 and isActive = 1 order by {rowName} desc"
    )
    table = mycursor.fetchall()
    numMembersInTable = len(table)
    # print(numMembersInTable)
    # print(table[0])

    test = []

    multiplierx25 = 0
    for y in range(ceil(len(table) / 25)):
        stringf = ""
        for x in range(25):
            if numMembersInTable > x + multiplierx25:
                # print(x+multiplierx25)
                stringf += f"{x + multiplierx25 + 1}. {table[x + multiplierx25][1]} - `{format_thousands(table[x + multiplierx25][rowId])}`\n"
                # print(table[x+multiplierx25])
            else:
                # print(f"DONE AT {x+multiplierx25}")
                break

        test.append(Embed(title=f"Sanity Point leaderboard - {y + 1}", description=f"**{rowName} Leaderboard** \n\n {stringf}"))

        multiplierx25 += 25

    return test


def getPointsMonthly(month, year):
    mycursor.execute(
        f"select u.userId, u.displayName, CASE 	when sum(points) > 0 then sum(points) 	else 0 END as 'points'"
        f" from (select u.userId, u.displayName from sanity2.users u where u.isActive = 1) u"
        f" left join (select p.userId,p.points from sanity2.pointtracker p where month(p.date) = {month} and year(p.date) = {year}) p on p.userId = u.userId"
        f" group by u.userId, u.displayName order by sum(points) desc"
    )
    table = mycursor.fetchall()

    return table

def getUserData(userId):
    mycursor.execute(
        f"select * from sanity2.users where userId = {userId}"
    )

    table = mycursor.fetchall()

    try: #if nothing
        data = table[0]
    except:
        data = []

    return data

def updateUserRank(userId : int , rankId : int):
    if rankId == 0:
        mycursor.execute(
            f"update sanity2.users set rankId = {rankId}, isActive = 0 where userId = {userId}"
        )
    else:
        mycursor.execute(
            f"update sanity2.users set rankId = {rankId}, isActive = 1 where userId = {userId}"
        )

    db.commit()

def updateUserId(old : int, new : int):
    """Moves a member to a new discord id. Everything is changed together, or nothing at all if something fails."""
    # Tables that point to users but don't follow by themselves (no ON UPDATE CASCADE): the database would refuse the change
    mycursor.execute(
        "select k.TABLE_SCHEMA, k.TABLE_NAME, k.COLUMN_NAME from information_schema.KEY_COLUMN_USAGE k "
        "join information_schema.REFERENTIAL_CONSTRAINTS r "
        " on r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA and r.CONSTRAINT_NAME = k.CONSTRAINT_NAME and r.TABLE_NAME = k.TABLE_NAME "
        "where k.REFERENCED_TABLE_SCHEMA = 'sanity2' and k.REFERENCED_TABLE_NAME = 'users' "
        " and k.REFERENCED_COLUMN_NAME = 'userId' and r.UPDATE_RULE <> 'CASCADE'"
    )
    tables = mycursor.fetchall()

    try:
        # Move those first, with the check off because the new id isn't in users yet
        mycursor.execute("set foreign_key_checks = 0")
        for schema, table, column in tables:
            mycursor.execute(f"update `{schema}`.`{table}` set `{column}` = {new} where `{column}` = {old}")

        # The check has to be on here, otherwise the other tables (drops, points, pbs, ...) don't follow
        mycursor.execute("set foreign_key_checks = 1")
        mycursor.execute(f"update sanity2.users set userId = {new} where userId = {old}")

        # These two are lists of ids in a text column
        mycursor.execute(
            f"update sanity2.submissions set participants = replace(participants,'{old}','{new}') where participants like '%{old}%'"
        )
        mycursor.execute(
            f"update sanity2.personalbests set members = replace(members,'{old}','{new}') where members like '%{old}%'"
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        mycursor.execute("set foreign_key_checks = 1")

"""def getBingoBoard():
    mycursor.execute(
        "select * from sanity2.bingoboard where id = 1"
    )
    table = mycursor.fetchall()

    url = table[0][1]
    width = table[0][2]
    height = table[0][3]

    return url, width, height"""

def updateBingoBoard(gsheetsUrl, width : int = None, height : int = None):
    if width:
        width = f"and width = {width}"
    else:
        width = ""

    if height:
        height = f"and width = {height}"
    else:
        height = ""

    mycursor.execute(
        f"update sanity2.bingoboard set sheetsUrl = '{gsheetsUrl}' {width}  {height} where id = 1"
    )

    db.commit()

def setUserDiaryPoints(userId : int, diaryPoints : int, masterDiaryPoints : int):
    mycursor.execute(
        f"update sanity2.users set diaryPoints = {diaryPoints}, masterDiaryPoints = {masterDiaryPoints} where userId = {userId}"
    )

    db.commit()


def getMemberAge(userId: int):
    #print("hello world")

    mycursor.execute(f"select joinDate from sanity2.users where userId = {userId}")

    dateTimeObj = mycursor.fetchone()[0]
    now = datetime.datetime.now()
    #print(f"DATTIMEOBJ {dateTimeObj} ----- now {now}")

    relativeDif = relativedelta.relativedelta(now,dateTimeObj)
    #print(relativeDif)

    if dateTimeObj is None:
        return None
    else:
        return relativeDif

class DBHandler(commands.Cog):
    def __init__(self, bot):
        self.client = bot


    @commands.command(hidden=True)
    async def auditlogger(self, ctx):
        from bot import bot
        audit_log_id = get_channel("audit-log")
        audit_log_channel = await bot.fetch_channel(audit_log_id)
        await audit_log_channel.send("lol")


def setup(bot):
    bot.add_cog(DBHandler(bot))
