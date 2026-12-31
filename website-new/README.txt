SANITY WEBSITE (29 December 2026)

Open it
  Double-click index.html. You need internet.
  On the web server all files go in the site root, next to admin.html.
  Rename the old index.html there to old.html first, so you can switch back.
  Addresses of the old site (#drops, #userprofile?user=...) are sent on: OLD in app.js.
  test.html only sends people on to the main page.

What it does
  It only reads. Nothing you click changes the clan data.
  Data comes live from sanityosrs.com/api, WiseOldMan and RuneProfile.
  The first time a page needs all drops or all points it downloads about 10 MB each.
  After that the browser keeps them and only asks for the newest ones.

What is not in it yet
  Room times and gear, automatic approval, the bingo Builder (stays on the bingo site),
  and drawing a Levels board (the event page links to the bingo site).

Files
  index.html   header, footer and the 3D character. After a change in any other file: raise the number after ?v= here,
               then browsers get all new files at once
  style.css    colours are at the top
  data.js      gets and keeps the data
  calc.js      PB format, ranks, activity, events, matching drops to log items
  scene.js     the landscapes
  parade.js    the walking characters on the front page, and their backgrounds
  wrapped.js   Wrapped, the year in slides (#wrapped). Its numbers come from /api/wrapped, which collects them in
               December and January. For a new year: change WRAP_YEAR at the top,
               the menu item in index.html, and the month the front page shows it (wrapBar in app.js)
               The titles of members (The Chatterbox) are in WRAP_TYPES and WRAP_ODD
               The titles of two members (Driver and Luggage) are in duoType, the texts for a rival in RIVAL
               The subjects of messages are in TALK, the words for them in CHAT_WORDS in flaskApp.py
  wrapped-pics Pictures for the slide with messages, not in git. pics.json has the list: june (members with most
               messages in June 2026 get one of these) and own (a picture for one member)
  app.js       all pages. EVENT_BOSS near the top picks the boss picture per event
  items.js     item icons and boss pictures
  archive/     finished events, already worked out
               New one after an event: node tools/build-archive.mjs 7
               and add archive/event-7.js to index.html, next to the other two.
               Without this it still works, only slower.

The bingo site
  It shows this site's menu and look to everybody.
  To go back to its old look: bingo-rebuild/old idk/src/lib/site.js, set FOR_EVERYONE to false, and build.
  The menu is in two places: index.html and bingo-rebuild/old idk/src/components/NewLayout.jsx.
