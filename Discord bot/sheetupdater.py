from time import sleep
import gspread
import mysql
from mysql.connector import Error
import datetime
from datetime import time
import sys
import os
import pathlib
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parent / "botsetup.env")

def create_server_connection(host_name, user_name, user_password, database_name=None):  # setup SQL
    connection = None
    try:
        connection = mysql.connector.connect(
            host=host_name,
            user=user_name,
            passwd=user_password,
            database=database_name
        )
        print("MySQL Database connection successful")
    except Error as err:
        print(f"Error: '{err}'")

    return connection

db_user = "admin"
db_password = os.getenv("db_password")  # in botsetup.env
if not db_password:
    print("Warning: db_password is missing in botsetup.env, the database login will fail.")


def datetime_to_string(rows):
    for line in rows:
        for i, item in enumerate(line):
            if isinstance(item, datetime.date):
                line[i] = str(item)
            if item == "":
                line[i] = None
            if isinstance(item, int):
                line[i] = str(item)

# Convert 6 hours into seconds (6 * 60 * 60 = 21600 seconds)
interval =  1 * 60 * 30

while True:
    if db_user == "admin":

        db = create_server_connection("localhost", db_user, db_password)  # live test
        mycursor = db.cursor(buffered=True)  # connection to Mysql #buffered=True

        print("==========UPDATING SHEETS STARTED==========")

        sheetlist = [("personalbests", "submissionId"), ("pointtracker", "Id"), ("users", "userId"),
                     ("submissions", "Id")]

        for item in sheetlist:
            sheetname = item[0]
            orderbyitem = item[1]

            try:
                sa = gspread.service_account("sanitydb-v-363222050972.json")
                sheet = sa.open(f"{sheetname}")
                test = 1
            except gspread.exceptions.APIError:
                test = 0
                print("API ERROR UPDATING GSPREAD sheet")

            if test == 1:
                mycursor.execute(
                    f"SELECT * from sanity2.{sheetname} order by {orderbyitem} desc limit 5000"
                )
                table = mycursor.fetchall()
                descriptions = [[str(item[0]) for item in mycursor.description]]
                actualTable = [list(tuple) for tuple in table]

                datetime_to_string(actualTable)  # gspread doesnt like datetime.datetime obj -> converts to string
                # print(test)
                # print(F"====== DESCRIPTIONS==============")
                # print(descriptions)

                # print(F"======= TABLE =========")
                # print(actualTable)

                # Write the array to worksheet starting from the A2 cell
                try:
                    workSheet = sheet.worksheet("Ark1")
                    workSheet.clear() #delete all from sheet
                    workSheet.update(values=descriptions, range_name='A1')  # insert description / header
                    workSheet.update(values=actualTable, range_name='A2')  # insert data
                except:
                    print(f"{sheetname} update FAILED - API unavilable usually!!!")

                try:
                    print(f"Sheet **{sheetname}** has been updated")
                except:
                    print(f"Sheet **{sheetname}** has been updated")
            else:
                print(f"sheet did not update - api error!")

        ##### update drops
        print("==========UPDATING SHEETS FINISHED==========")

        db.close()
    sleep(interval)  # Sleep for a second and check again
