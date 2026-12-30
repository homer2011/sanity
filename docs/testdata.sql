-- Made-up members, drops and a running bingo for your own computer. No real person is in here.
-- Load schema.sql first, then this file, into an EMPTY database:
--     mysql -u root -p < docs/schema.sql
--     mysql -u root -p < docs/testdata.sql
-- Never load it on the live server. As a safety net the first INSERT fails, and mysql stops,
-- when there are already ranks in the database.
--
-- Dates count back from today, so the pages always have something recent.
-- Member IDs are 9000000000000000001 to ...014: too big for a JavaScript number, like real Discord IDs.
-- Account names have a dot in them. No real account can have that, so nobody real is looked up.

SET NAMES utf8mb4;
SET SESSION sql_mode = CONCAT(@@sql_mode, ',NO_AUTO_VALUE_ON_ZERO');

USE sanity2;

-- ---------------------------------------------------------------- fixed lists

INSERT INTO ranks (id, name, pointRequirement, diaryPointRequirement, masterDiaryRequirement, maintenancePoints, discordRoleId) VALUES
(-1, 'QUIT', 0, 0, 0, 0, 9100000000000000001),
(0, 'RETIRED', 0, 0, 0, 0, 9100000000000000002),
(1, 'TRIALIST', 0, 0, 0, 0, 9100000000000000003),
(2, 'LOWBOB', 0, 0, 0, 0, 9100000000000000004),
(3, 'MEMBER', 1000, 0, 0, 0, 9100000000000000005),
(4, 'ADVANCED', 2500, 0, 0, 0, 9100000000000000006),
(5, 'ELITE', 5000, 0, 0, 0, 9100000000000000007),
(6, 'PRESTIGED', 8000, 0, 0, 0, 9100000000000000008),
(7, 'NOBLE', 12000, 0, 0, 0, 9100000000000000009),
(8, 'HERO', 12000, 75, 3, 0, 9100000000000000010),
(9, 'VETERAN', 16000, 0, 0, 0, 9100000000000000011),
(10, 'LEGEND', 16000, 90, 4, 0, 9100000000000000012),
(11, 'CHAMPION', 22000, 0, 0, 0, 9100000000000000013),
(12, 'MASTER', 22000, 105, 5, 0, 9100000000000000014),
(13, 'Mythic', 30000, 135, 7, 0, 9100000000000000015);

INSERT INTO submissionstatus (id, name) VALUES
(1, 'PENDING'), (2, 'APPROVED'), (3, 'DENIED'), (4, 'SUBMITTED'), (5, 'DELETED_BY_USER'), (6, 'APPROVED_MISSING_MEMBER');

INSERT INTO submissiontype (id, name) VALUES
(1, 'LOOT'), (2, 'EVENT'), (3, 'NITRO'), (4, 'REFERRAL'), (5, 'DIARY ASSISTANCE'), (6, 'GEAR CHECK'), (7, 'ADMIN');

INSERT INTO auditactiontype (id, name) VALUES
(1, 'CHAT COMMAND'), (2, 'SLASH COMMAND'), (3, 'EMBED ACTION'), (4, 'CONTEXT'), (5, 'MODAL ACTION'), (6, 'SQL'), (7, 'DROP_ACCEPT'), (8, 'LOOP'), (10, 'WEBSITE');

INSERT INTO vcTypes (id, action) VALUES
(1, 'join'), (2, 'mute_or_deaf'), (3, 'unmute_and_undeaf'), (4, 'stream_start'), (5, 'stream_end'), (6, 'video_start'),
(7, 'video_end'), (8, 'change_channel'), (9, 'leave'), (10, 'deaf'), (11, 'undeaf');

INSERT INTO miscmodes (modeName, modeStatus) VALUES ('bingo', 1), ('aprilfools', 0);
INSERT INTO setupValues (Id, Name, Value) VALUES
(1, 'elite diary carry', 25), (2, 'master diary carry', 50), (3, 'point cap', 250), (4, 'trial point cap', 250), (5, 'elite team pb', 50), (6, 'master team pb', 100);
INSERT INTO diarytypes (Id, difficulty, diaryPoints, flavourText) VALUES
(1, 1, 1, 'Easy'), (2, 2, 2, 'Medium'), (3, 3, 3, 'Hard'), (4, 4, 4, 'Elite'), (5, 5, 5, 'Master');
INSERT INTO diaryrewards (diaryTier, points, diaryPointsReq) VALUES (1, 125, 7), (2, 250, 20), (3, 500, 40), (4, 1000, 67), (5, 2000, 100);
INSERT INTO discordelotiers (tier, tierName, tierEmoji, tierPointReq) VALUES
(1, 'Easy', '1', 0), (2, 'Medium', '2', 1520), (3, 'Hard', '3', 2550), (4, 'Elite', '4', 4465), (5, 'Master', '5', 5896);
INSERT INTO osrsRankMapping (id, osrsName, discordRankId) VALUES
(1, 'Dogsbody', 1), (2, 'Recruit', 2), (3, 'Pawn', 3), (4, 'Corporal', 4), (5, 'Sergeant', 5), (6, 'Cadet', 6), (7, 'Lieutenant', 7),
(8, 'Proselyte', 8), (9, 'Captain', 9), (10, 'Major', 10), (11, 'General', 11), (12, 'Master', 12), (13, 'Astral', 13);
INSERT INTO channels (id, name) VALUES
(9200000000000000001, 'audit-log'), (9200000000000000002, 'drop-submissions'), (9200000000000000003, 'hiscore'),
(9200000000000000004, 'posted-drops'), (9200000000000000005, 'posted-pbs'), (9200000000000000006, 'rank-updates');
INSERT INTO roles (name, discordRoleId, acceptDrops, adminCommands, pbAcceptor, hasRoleIcon, bingoAdmin) VALUES
('COUNCIL', 9100000000000000101, 1, 1, 1, 1, 1),
('DROP-ACCEPTOR', 9100000000000000102, 1, 0, 1, 0, 0),
('BINGO-ADMIN', 9100000000000000103, 0, 0, 0, 0, 1),
('MOTM', 9100000000000000104, 0, 0, 0, 1, 0);
INSERT INTO ranksgraceperiod (gracePeriod) VALUES (CURDATE() + INTERVAL 30 DAY);
INSERT INTO wiseoldmannamechanges (latestnamechangeid) VALUES (1);
INSERT INTO pointtrackerOverTimeEvents (eventName, date) VALUES
('Test boss release', CURDATE() - INTERVAL 200 DAY), ('Test bingo 1', CURDATE() - INTERVAL 120 DAY);

INSERT INTO bosses (id, name, imageUrl) VALUES
(1, 'Chambers of Xeric', NULL), (2, 'Chambers of Xeric (Challenge Mode)', NULL), (3, 'Theatre of Blood', NULL),
(4, 'Theatre of Blood (Hard Mode)', NULL), (5, 'TzKal-Zuk', NULL), (6, 'TzTok-Jad', NULL), (7, 'Tombs of Amascut', NULL),
(40, 'Corrupted Gauntlet', NULL), (43, 'Fortis Colosseum', NULL);

INSERT INTO diarytimes (diaryId, bossId, scale, maxDifficulty, timeEasy, timeMedium, timeHard, timeElite, timeMaster) VALUES
(1, 2, 1, 5, '40:00', '37:00', '34:00', '31:00', '28:00'),
(2, 2, 3, 5, '30:00', '27:00', '24:00', '21:00', '19:00'),
(3, 3, 2, 5, '28:00', '26:00', '24:00', '22:00', '20:00'),
(4, 3, 4, 5, '20:00', '18:00', '16:30', '15:00', '14:00'),
(5, 5, 1, 5, '70:00', '65:00', '60:00', '55:00', '50:00'),
(6, 6, 1, 5, '45:00', '40:00', '35:00', '30:00', '26:00'),
(7, 7, 1, 5, '35:00', '32:00', '29:00', '26:00', '24:00'),
(8, 40, 1, 5, '10:00', '9:00', '8:00', '7:15', '6:30'),
(9, 43, 1, 5, '40:00', '35:00', '30:00', '26:00', '22:00');

INSERT INTO drops (id, name, value, geValue) VALUES
(1, 'Twisted bow', 25, 0), (2, 'Scythe of vitur', 25, 0), (3, 'Tumeken''s shadow', 25, 0), (4, 'Elder maul', 6, 0),
(5, 'Dragon claws', 5, 0), (6, 'Ancestral hat', 4, 0), (7, 'Avernic defender hilt', 4, 0), (8, 'Ghrazi rapier', 6, 0),
(9, 'Osmumten''s fang', 2, 0), (10, 'Lightbearer', 2, 0), (11, 'Enhanced crystal weapon seed', 6, 0), (12, 'Draconic visage', 1, 0);
INSERT INTO pets (id, name, value) VALUES (1, 'Olmlet', 10), (2, 'Lil'' zik', 10), (3, 'Tumeken''s guardian', 8), (4, 'Youngllef', 8);

-- -------------------------------------------------------------------- members

INSERT INTO users (userId, displayName, mainRSN, altRSN, rankId, points, isActive, joinDate, leaveDate, referredBy, birthday, diaryPoints, masterDiaryPoints, diaryTierClaimed, nationality, alt2RSN) VALUES
(9000000000000000001, 'Test Anna', 'Anna.Test', 'Anna.Alt', 13, 0, 1, CURDATE() - INTERVAL 1500 DAY, NULL, NULL, '1990-01-01', 140, 7, 5, 'DK', 'Anna.Two'),
(9000000000000000002, 'Test Bob', 'Bob.Test', NULL, 12, 0, 1, CURDATE() - INTERVAL 1300 DAY, NULL, '9000000000000000001', NULL, 110, 5, 5, 'GB', NULL),
(9000000000000000003, 'Test Carl', 'Carl.Test', 'Carl.Alt', 11, 0, 1, CURDATE() - INTERVAL 1100 DAY, NULL, '9000000000000000001', NULL, 70, 2, 4, 'SE', NULL),
(9000000000000000004, 'Test Dina', 'Dina.Test', NULL, 10, 0, 1, CURDATE() - INTERVAL 900 DAY, NULL, NULL, '1995-06-15', 92, 4, 4, 'NL', NULL),
(9000000000000000005, 'Test Emil', 'Emil.Test', NULL, 9, 0, 1, CURDATE() - INTERVAL 800 DAY, NULL, NULL, NULL, 45, 0, 3, 'US', NULL),
(9000000000000000006, 'Test Fia', 'Fia.Test', NULL, 8, 0, 1, CURDATE() - INTERVAL 700 DAY, NULL, '9000000000000000003', NULL, 78, 3, 4, 'DE', NULL),
(9000000000000000007, 'Test Gus', 'Gus.Test', NULL, 7, 0, 1, CURDATE() - INTERVAL 600 DAY, NULL, NULL, NULL, 22, 0, 2, 'NO', NULL),
(9000000000000000008, 'Test Hugo', 'Hugo.Test', NULL, 6, 0, 1, CURDATE() - INTERVAL 500 DAY, NULL, NULL, NULL, 10, 0, 1, 'FI', NULL),
(9000000000000000009, 'Test Ida', 'Ida.Test', NULL, 5, 0, 1, CURDATE() - INTERVAL 440 DAY, NULL, '9000000000000000002', NULL, 8, 0, 1, 'CA', NULL),
(9000000000000000010, 'Test Jon', 'Jon.Test', NULL, 4, 0, 1, CURDATE() - INTERVAL 420 DAY, NULL, NULL, NULL, 0, 0, 0, 'AU', NULL),
(9000000000000000011, 'Test Kim', 'Kim.Test', NULL, 3, 0, 1, CURDATE() - INTERVAL 400 DAY, NULL, NULL, NULL, 0, 0, 0, 'AQ', NULL),
(9000000000000000012, 'Test Liv', 'Liv.Test', NULL, 1, 0, 1, CURDATE() - INTERVAL 380 DAY, NULL, NULL, NULL, 0, 0, 0, 'AQ', NULL),
(9000000000000000013, 'Test Max (left)', 'Max.Test', NULL, -1, 0, 0, CURDATE() - INTERVAL 900 DAY, CURDATE() - INTERVAL 60 DAY, NULL, NULL, 12, 0, 1, 'FR', NULL),
(9000000000000000014, 'Test Nina (left)', 'Nina.Test', NULL, 0, 0, 0, CURDATE() - INTERVAL 1400 DAY, CURDATE() - INTERVAL 300 DAY, NULL, NULL, 30, 0, 2, 'ES', NULL);

INSERT INTO miscRoles (roleName, userId) VALUES ('leader', 9000000000000000001), ('motm', 9000000000000000005), ('moty', 9000000000000000002);
INSERT INTO referrals (userId, referralIds) VALUES
(9000000000000000001, '9000000000000000002,9000000000000000003'), (9000000000000000002, '9000000000000000009'), (9000000000000000003, '9000000000000000006');
INSERT INTO bingoWinners (bingoId, bingoName, teamName, participants) VALUES
(1, 'Test Bingo 1', 'Test Team Red', '9000000000000000001,9000000000000000004,9000000000000000007,9000000000000000010');
INSERT INTO discordelo (userId, discordElo, discordElo2024, discordEloChange, discordElo2025)
SELECT userId, 1200 + points + (userId % 97) * 40, 1300, userId % 9 - 4, 1500 FROM users WHERE isActive = 1;
INSERT INTO userStats (displayName, ehbWeeklyEhb, chambers_of_xericWeeklyEHB, theatre_of_bloodWeeklyEHB)
SELECT displayName, userId % 11, userId % 5, userId % 4 FROM users WHERE isActive = 1;
INSERT INTO bingobosskc (RSN, chambers_of_xeric, theatre_of_blood, tombs_of_amascut_expert, zulrah, vorkath)
SELECT mainRSN, userId % 13 * 50, userId % 7 * 40, userId % 5 * 90, userId % 11 * 100, userId % 3 * 200 FROM users WHERE isActive = 1;

-- Numbers 0 to 299, to make many rows at once. Deleted again at the end.
CREATE TABLE testdata_n (n INT PRIMARY KEY);
INSERT INTO testdata_n
SELECT a.d + 10 * b.d + 100 * c.d FROM
 (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) a
 JOIN (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) b
 JOIN (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2) c;

-- ---------------------------------------------------------------------- drops
-- 300 drops, one every 29 hours. The newest three wait for review, some are denied.
-- A drop has one, two or three players: everybody in "participants" shares it.

INSERT INTO submissions (Id, userId, typeId, status, participants, value, notes, submittedDate, reviewedBy, reviewedDate, bingo)
SELECT 300 - t.n,
       9000000000000000001 + t.n * 5 % 12,
       1,
       CASE WHEN t.n < 3 THEN 4 WHEN t.n % 17 = 0 THEN 3 ELSE 2 END,
       CONCAT_WS(',', 9000000000000000001 + t.n * 5 % 12,
                 IF(t.n % 3 > 0, 9000000000000000001 + (t.n * 5 + 1) % 12, NULL),
                 IF(t.n % 3 > 1, 9000000000000000001 + (t.n * 5 + 2) % 12, NULL)),
       d.value, d.name,
       NOW() - INTERVAL t.n * 29 + 1 HOUR,
       IF(t.n < 3, NULL, 9000000000000000001 + t.n % 2),
       IF(t.n < 3, NULL, NOW() - INTERVAL t.n * 29 HOUR),
       0
FROM testdata_n t JOIN drops d ON d.id = 1 + t.n * 7 % 12
ORDER BY t.n DESC;

INSERT INTO submission_participants (dropId, userId)
SELECT s.Id, u.userId FROM submissions s JOIN users u ON FIND_IN_SET(u.userId, s.participants) ORDER BY s.Id, u.userId;

-- Like the bot does it: a * behind the ID of a trial. And the newest approved drop got somebody extra with
-- the Edit button, who is then only in "participants"
UPDATE submissions SET participants = REPLACE(participants, '9000000000000000012', '9000000000000000012*');
UPDATE submissions SET participants = CONCAT(participants, ',9000000000000000008') WHERE Id = 297;

-- Points: a start amount that fits the rank, then the share of every approved drop, then two events
INSERT INTO pointtracker (userId, points, notes, date)
SELECT u.userId, r.pointRequirement, 'Test start points', u.joinDate + INTERVAL 1 DAY FROM users u JOIN ranks r ON r.id = u.rankId WHERE r.pointRequirement > 0;
INSERT INTO pointtracker (userId, points, notes, dropId, date)
SELECT p.userId, ROUND(s.value / (1 + LENGTH(s.participants) - LENGTH(REPLACE(s.participants, ',', '')))), s.notes, s.Id, s.reviewedDate
FROM submissions s JOIN submission_participants p ON p.dropId = s.Id WHERE s.status = 2 ORDER BY s.Id;
INSERT INTO pointtracker (userId, points, notes, date)
SELECT userId, 150, 'Test Bingo 1 participation', CURDATE() - INTERVAL 105 DAY FROM users WHERE isActive = 1 AND joinDate < CURDATE() - INTERVAL 120 DAY;

UPDATE users u JOIN (SELECT userId, SUM(points) AS total FROM pointtracker GROUP BY userId) p ON p.userId = u.userId SET u.points = p.total;

INSERT INTO auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
SELECT 9000000000000000001, userId, 8, CONCAT('UPDATED ', userId, ' RANK from ', rankId - 1, ' to ', rankId), NOW() - INTERVAL rankId * 6 DAY
FROM users WHERE rankId > 1;
INSERT INTO auditlogs (userId, affectedUsers, actionType, actionNote, actionDate)
SELECT reviewedBy, participants, 7, CONCAT(notes, ':', value), reviewedDate FROM submissions WHERE status = 2;

-- ------------------------------------------------------------- personal bests

INSERT INTO personalbests (submitterUserId, members, status, bossId, scale, time, submittedDate, reviewedBy, reviewedDate)
SELECT 9000000000000000001 + t.n % 12,
       CONCAT_WS(',', 9000000000000000001 + t.n % 12,
                 IF(d.scale > 1, 9000000000000000001 + (t.n + 1) % 12, NULL),
                 IF(d.scale > 2, 9000000000000000001 + (t.n + 2) % 12, NULL),
                 IF(d.scale > 3, 9000000000000000001 + (t.n + 3) % 12, NULL)),
       IF(t.n < 2, 1, 2), d.bossId, d.scale,
       CONCAT(SUBSTRING_INDEX(d.timeMaster, ':', 1) + t.n % 13, ':', LPAD(t.n * 7 % 60, 2, '0'), IF(t.n % 2, '.60', '')),
       NOW() - INTERVAL t.n * 3 DAY, IF(t.n < 2, NULL, 9000000000000000002), IF(t.n < 2, NULL, NOW() - INTERVAL t.n * 3 DAY)
FROM testdata_n t JOIN diarytimes d ON d.diaryId = 1 + t.n % 9
WHERE t.n < 90 ORDER BY t.n DESC;

-- ----------------------------------------------------------- Discord activity

INSERT INTO loggedmsgs (messageID, authorID, messageChan, guildID, messageContent, datetimeMSG)
SELECT 1000000 - t.n * 3 - k.d, 9000000000000000001 + (t.n * 5 + k.d) % 12, 9200000000000000101, 9000000000000000100, 'test message', UTC_TIMESTAMP() - INTERVAL t.n * 31 + k.d HOUR
FROM testdata_n t JOIN (SELECT 0 d UNION ALL SELECT 1 UNION ALL SELECT 2) k;
INSERT INTO userdaily (`day`, userId, vcSeconds, socialSeconds, messages)
SELECT CURDATE() - INTERVAL t.n DAY, 9000000000000000001 + t.n * 5 % 12, 9000, 7200, 3 FROM testdata_n t WHERE t.n < 60;
INSERT INTO vctracker (userId, channelId, status, datetime)
SELECT 9000000000000000001 + t.n % 12, 9200000000000000102, k.s, NOW() - INTERVAL t.n * 12 + k.h HOUR
FROM testdata_n t JOIN (SELECT 1 s, 3 h UNION ALL SELECT 9, 1) k WHERE t.n < 120 ORDER BY t.n DESC, k.h DESC;
INSERT INTO vcmonthstats (year, month, hoursspent)
SELECT YEAR(CURDATE() - INTERVAL n MONTH), MONTH(CURDATE() - INTERVAL n MONTH), 200 + n * 13 FROM testdata_n WHERE n BETWEEN 1 AND 12;

-- ---------------------------------------------------------------------- bingo
-- Event 1 is finished. Event 2 runs now: it began 5 days ago and ends in 9 days.
-- wom_id is empty, so the API doesn't ask WiseOldMan for kill counts.

USE sanitybingo;

INSERT INTO bingo_events (id, name, start_date, end_date, is_active, wom_id) VALUES
(1, 'Test Bingo 1', CURDATE() - INTERVAL 120 DAY, CURDATE() - INTERVAL 106 DAY, 0, NULL),
(2, 'Test Bingo 2', CURDATE() - INTERVAL 5 DAY, CURDATE() + INTERVAL 9 DAY, 1, NULL);
INSERT INTO bingo_boards (id, event_id, bonus_points, board_type, grid_rows, grid_cols) VALUES (1, 1, 0, 'normal', 5, 5), (2, 2, 10, 'normal', 5, 5);

-- Team names have to be different, also between events
INSERT INTO bingo_teams (id, event_id, name, captain_userid, cocaptain_userid) VALUES
(1, 1, 'Test Team Red', 9000000000000000001, 9000000000000000004), (2, 1, 'Test Team Blue', 9000000000000000002, NULL), (3, 1, 'Test Team Green', 9000000000000000003, NULL),
(4, 2, 'Test Team Dragon', 9000000000000000001, 9000000000000000004), (5, 2, 'Test Team Goblin', 9000000000000000002, NULL), (6, 2, 'Test Team Demon', 9000000000000000003, NULL);
INSERT INTO bingo_team_members (team_id, user_id, bingo_id, rsn)
SELECT t.id, u.userId, t.event_id, u.mainRSN FROM bingo_teams t JOIN sanity2.users u ON u.isActive = 1 AND (u.userId - 9000000000000000001) % 3 = (t.id - 1) % 3 ORDER BY t.id, u.userId;

INSERT INTO bingo_boss_items (bossName, item, itemPoints, droprate, hoursToGetDrop) VALUES
('Chambers Of Xeric', 'Twisted bow', 100, 1000, 40), ('Chambers Of Xeric', 'Elder maul', 80, 1000, 35), ('Chambers Of Xeric', 'Dragon claws', 60, 700, 25), ('Chambers Of Xeric', 'Ancestral hat', 60, 700, 25),
('Theatre Of Blood', 'Scythe of vitur', 100, 170, 45), ('Theatre Of Blood', 'Ghrazi rapier', 70, 90, 30), ('Theatre Of Blood', 'Avernic defender hilt', 25, 20, 8),
('Tombs Of Amascut Expert', 'Tumeken''s shadow', 100, 350, 50), ('Tombs Of Amascut Expert', 'Osmumten''s fang', 15, 50, 6), ('Tombs Of Amascut Expert', 'Lightbearer', 15, 50, 6),
('The Corrupted Gauntlet', 'Enhanced crystal weapon seed', 60, 400, 50), ('Vorkath', 'Draconic visage', 60, 5000, 150);
INSERT INTO bingo_event_items (event_id, bossName, item, itemPoints, droprate, hoursToGetDrop)
SELECT e.id, i.bossName, i.item, i.itemPoints, i.droprate, i.hoursToGetDrop FROM bingo_events e JOIN bingo_boss_items i ORDER BY e.id, i.id;
INSERT INTO bingo_boss_mapping (wom_metric, boss_name) VALUES
('chambers_of_xeric', 'Chambers Of Xeric'), ('theatre_of_blood', 'Theatre Of Blood'), ('tombs_of_amascut_expert', 'Tombs Of Amascut Expert'),
('the_corrupted_gauntlet', 'The Corrupted Gauntlet'), ('vorkath', 'Vorkath');
-- The same as BOSS_NAME_LINKS and BOSS_NAME_GROUPS in flaskApp.py
INSERT INTO bingo_boss_names (boss_name, other_name, is_group) VALUES
('General Graardor', 'Bandos', 0), ('Barrows', 'Barrows Chests', 0), ('Chambers of Xeric CM', 'Chambers of Xeric Challenge Mode', 0),
('The Corrupted Gauntlet', 'Corrupted gaunlet', 0), ('Dagannoth Kings', 'Dagganoth Kings', 0), ('Delve', 'Doom of Mokhaiotl', 0),
('Duke Sucellus', 'Duke', 0), ('The Leviathan', 'Levi', 0), ('Moons of Peril', 'Lunar Chests', 0),
('Moons of Peril', 'Perilous Moons', 0), ('Moons of Peril', 'Perlous Moons', 0), ('Theatre of Blood HM', 'Theatre of Blood Hard Mode', 0),
('Vardorvis', 'Vard', 0), ('The Whisperer', 'Whisp', 0), ('Dagannoth Kings', 'Dagannoth Prime', 1),
('Dagannoth Kings', 'Dagannoth Rex', 1), ('Dagannoth Kings', 'Dagannoth Supreme', 1);
INSERT INTO bingo_boss_ehb (event_id, boss, ehb)
SELECT e.id, b.boss, b.ehb FROM bingo_events e JOIN (SELECT 'Chambers Of Xeric' boss, 3 ehb UNION ALL SELECT 'Theatre Of Blood', 3 UNION ALL SELECT 'Tombs Of Amascut Expert', 3
 UNION ALL SELECT 'The Corrupted Gauntlet', 7.2 UNION ALL SELECT 'Vorkath', 34) b;

-- 25 tiles: twelve ask for one item, twelve for a number of points at one boss, the middle one for any big drop
INSERT INTO bingo_tiles (board_id, position, task_name, description, points, tileType, dropOrPointReq)
SELECT b.id, i.id, CONCAT(i.bossName, ' ', i.id), CONCAT('Get 1 ', i.item), 10 + i.id, 'Unique', 1 FROM bingo_boards b JOIN bingo_boss_items i
UNION ALL SELECT b.id, 13, 'Any big drop', 'Twisted bow, Scythe of vitur or Tumeken''s shadow', 50, 'Unique', 1 FROM bingo_boards b
UNION ALL SELECT b.id, 13 + i.id, CONCAT(i.bossName, ' points ', i.id), CONCAT('Get 100 points at ', i.bossName), 15, 'Points', 100 FROM bingo_boards b JOIN bingo_boss_items i
ORDER BY 1, 2;
INSERT INTO bingo_tile_items (eventId, dropName, tileId)
SELECT b.event_id, LOWER(i.item), t.id FROM bingo_tiles t JOIN bingo_boards b ON b.id = t.board_id JOIN bingo_boss_items i
WHERE (t.position < 13 AND i.id = t.position)
   OR (t.position = 13 AND i.itemPoints = 100)
   OR (t.position > 13 AND i.bossName = (SELECT x.bossName FROM bingo_boss_items x WHERE x.id = t.position - 13))
ORDER BY t.id, i.id;

-- Bingo drops are normal drops with bingo = 1: 30 in the finished event, 18 in the running one
INSERT INTO sanity2.submissions (Id, userId, typeId, status, participants, value, notes, submittedDate, reviewedBy, reviewedDate, bingo)
SELECT 301 + t.n, 9000000000000000001 + t.n * 5 % 12, 1, IF(t.n > 45, 4, 2), 9000000000000000001 + t.n * 5 % 12, 0, d.name,
       x.d, IF(t.n > 45, NULL, 9000000000000000002), IF(t.n > 45, NULL, x.d + INTERVAL 10 MINUTE), 1
FROM sanity2.testdata_n t JOIN sanity2.drops d ON d.id = 1 + t.n * 7 % 12
JOIN (SELECT n, IF(n < 30, CURDATE() - INTERVAL 2870 - n * 11 HOUR, CURDATE() - INTERVAL 119 - (n - 30) * 6 HOUR) AS d FROM sanity2.testdata_n) x ON x.n = t.n
WHERE t.n < 48;
INSERT INTO sanity2.submission_participants (dropId, userId) SELECT Id, userId FROM sanity2.submissions WHERE Id > 300;

INSERT INTO bingo_kc_snapshots (event_id, snapshot_time, data) VALUES
(2, CURDATE() - INTERVAL 4 DAY, '{"Anna.Test":{"chambers_of_xeric":10},"Bob.Test":{"theatre_of_blood":8}}'),
(2, CURDATE() - INTERVAL 1 DAY, '{"Anna.Test":{"chambers_of_xeric":45,"vorkath":20},"Bob.Test":{"theatre_of_blood":31},"Carl.Test":{"the_corrupted_gauntlet":40}}');

INSERT INTO bingo_drafts (event_id, is_public) VALUES (2, 1);
INSERT INTO bingo_rules (event_id, rules, saved_at) VALUES
(2, '# Objective\nFinish as many tiles as you can with your team.\n\n# Rules\n- Post drops as soon as you get them.\n  - The **code word** has to be in the picture.\n- Have fun.', UTC_TIMESTAMP());
INSERT INTO bingo_signups (event_id, name, user_id, rsn, hours, captain, signed_at, details, pick_no)
SELECT 2, displayName, userId, mainRSN, CONCAT(10 + userId % 30, ' hours'), IF(userId < 9000000000000000004, 'Yes', 'No'), 'test', '[]', userId - 9000000000000000000
FROM sanity2.users WHERE isActive = 1 ORDER BY userId;

INSERT INTO checklists (id, name, data) VALUES (1, 'Test checklist', '{}');

DROP TABLE sanity2.testdata_n;
