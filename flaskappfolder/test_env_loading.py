#!/usr/bin/env python3
"""
Quick test to see if flask.env variables are loading
Run this in your flaskappfolder directory
"""
import os
import pathlib
from dotenv import load_dotenv

current_dir = pathlib.Path(__file__).parent
dotenv_path = current_dir / 'flask.env'

print("="*60)
print("TESTING FLASK.ENV LOADING")
print("="*60)

print(f"\nCurrent directory: {current_dir}")
print(f"Looking for flask.env at: {dotenv_path}")
print(f"File exists: {dotenv_path.exists()}")

if dotenv_path.exists():
    print("\n[OK] flask.env found!")
    load_dotenv(dotenv_path)
    
    print("\nChecking Discord OAuth variables:")
    print(f"  DISCORD_CLIENT_ID: {os.getenv('DISCORD_CLIENT_ID')}")
    print(f"  DISCORD_CLIENT_SECRET: {os.getenv('DISCORD_CLIENT_SECRET')[:10]}..." if os.getenv('DISCORD_CLIENT_SECRET') else "  DISCORD_CLIENT_SECRET: None")
    print(f"  DISCORD_REDIRECT_URI: {os.getenv('DISCORD_REDIRECT_URI')}")
    print(f"  DISCORD_BOT_TOKEN: {os.getenv('DISCORD_BOT_TOKEN')[:20]}..." if os.getenv('DISCORD_BOT_TOKEN') else "  DISCORD_BOT_TOKEN: None")
    print(f"  DISCORD_GUILD_ID: {os.getenv('DISCORD_GUILD_ID')}")
    print(f"  COUNCIL_ROLE_IDS: {os.getenv('COUNCIL_ROLE_IDS')}")
    
    print("\nChecking MySQL variables:")
    print(f"  flaskuser: {os.getenv('flaskuser')}")
    print(f"  flaskpassword: {'***' if os.getenv('flaskpassword') else 'None'}")
    
    # Check for common issues
    print("\n" + "="*60)
    if not os.getenv('DISCORD_CLIENT_ID'):
        print("[ERROR] DISCORD_CLIENT_ID is not set!")
        print("Check your flask.env file for:")
        print("  - Typos in variable names")
        print("  - Spaces around the = sign")
        print("  - Comments (# should be on new line, not after value)")
    else:
        print("[OK] All Discord variables appear to be set!")
else:
    print("\n[ERROR] flask.env NOT FOUND!")
    print("Make sure flask.env is in the same directory as flaskApp.py")
    
print("="*60)
