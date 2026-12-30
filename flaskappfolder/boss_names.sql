-- ============================================================================
-- One name per boss in the bingo tables, and a picture for the bosses that had
-- none. Running it again does no harm. The bingo site finds the picture of a tile by its boss name, so the
-- names of the pictures and the tiles are changed together.
--
-- Points, items, drops and EHB rates are not touched.
-- The same names are in bingo-rebuild/old idk/src/lib/bossNames.js.
-- ============================================================================

USE `sanitybingo`;

-- A copy of how it was. If all is well after a few days, remove them with:
--   DROP TABLE bingo_bossImages_before_names, bingo_tiles_before_names, bingo_boss_mapping_before_names;
-- (If they are already there, the first copy stays.)
CREATE TABLE IF NOT EXISTS `bingo_bossImages_before_names` AS SELECT * FROM `bingo_bossImages`;
CREATE TABLE IF NOT EXISTS `bingo_tiles_before_names` AS SELECT * FROM `bingo_tiles`;
CREATE TABLE IF NOT EXISTS `bingo_boss_mapping_before_names` AS SELECT * FROM `bingo_boss_mapping`;

CREATE TEMPORARY TABLE `new_names` (
  `old` varchar(100) NOT NULL PRIMARY KEY,
  `new` varchar(100) NOT NULL
) DEFAULT CHARSET=latin1;

-- Capitals don't matter in the first column
INSERT INTO `new_names` VALUES
  ('Bandos',                 'General Graardor'),
  ('Corrupted gaunlet',      'The Corrupted Gauntlet'),
  ('Dagganoth kings',        'Dagannoth Kings'),
  ('Giant mole',             'Giant Mole'),
  ('Kalphite queen',         'Kalphite Queen'),
  ('Kree arra',              'Kree''arra'),
  ('Perlous moons',          'Moons of Peril'),
  ('The Corrupted gauntlet', 'The Corrupted Gauntlet'),
  ('Theatre of blood',       'Theatre of Blood'),
  ('Tombs of amascut',       'Tombs of Amascut'),
  ('Tormented demons',       'Tormented Demons'),
  ('Wilderness bosses',      'Wilderness Bosses');

UPDATE `bingo_bossImages` i JOIN `new_names` n ON n.`old` = i.`bossName`  SET i.`bossName` = n.`new`;
UPDATE `bingo_tiles` t      JOIN `new_names` n ON n.`old` = t.`task_name` SET t.`task_name` = n.`new`;

DROP TEMPORARY TABLE `new_names`;

-- The names WiseOldMan's kill counts are linked to. A row you changed yourself
-- stays as it is. The raids and "Whisp + levi" keep sharing one name on purpose:
-- those tiles count the kills of both.
CREATE TEMPORARY TABLE `new_mapping` (
  `metric` varchar(64) NOT NULL PRIMARY KEY,
  `old` varchar(100) NOT NULL,
  `new` varchar(100) NOT NULL
) DEFAULT CHARSET=latin1;

INSERT INTO `new_mapping` VALUES
  ('barrows_chests', 'Barrows Chests', 'Barrows'),
  ('chambers_of_xeric', 'Chambers Of Xeric', 'Chambers of Xeric'),
  ('chambers_of_xeric_challenge_mode', 'Chambers Of Xeric', 'Chambers of Xeric'),
  ('dagannoth_prime', 'Dagannoth Prime', 'Dagannoth Kings'),
  ('dagannoth_rex', 'Dagannoth Rex', 'Dagannoth Kings'),
  ('dagannoth_supreme', 'Dagannoth Supreme', 'Dagannoth Kings'),
  ('duke_sucellus', 'Duke', 'Duke Sucellus'),
  ('kreearra', 'Kree arra', 'Kree''arra'),
  ('lunar_chests', 'Lunar Chests', 'Moons of Peril'),
  ('theatre_of_blood', 'Theatre Of Blood', 'Theatre of Blood'),
  ('theatre_of_blood_hard_mode', 'Theatre Of Blood', 'Theatre of Blood'),
  ('tombs_of_amascut', 'Tombs Of Amascut', 'Tombs of Amascut'),
  ('tombs_of_amascut_expert', 'Tombs Of Amascut', 'Tombs of Amascut'),
  ('tzkal_zuk', 'Tzkal Zuk', 'Tzkal-Zuk'),
  ('tztok_jad', 'Tztok Jad', 'TzTok-Jad'),
  ('vardorvis', 'vard', 'Vardorvis'),
  ('vetion', 'Vetion', 'Vet''ion');

UPDATE `bingo_boss_mapping` m JOIN `new_mapping` n ON n.`metric` = m.`wom_metric` AND n.`old` = m.`boss_name`
SET m.`boss_name` = n.`new`;

DROP TEMPORARY TABLE `new_mapping`;

-- Pictures from the OSRS Wiki, only for bosses that don't have one yet.
CREATE TEMPORARY TABLE `new_pictures` (
  `name` varchar(100) NOT NULL PRIMARY KEY,
  `url` varchar(445) NOT NULL
) DEFAULT CHARSET=latin1;

INSERT INTO `new_pictures` VALUES
  ('Abyssal Sire', 'https://oldschool.runescape.wiki/images/thumb/Abyssal_Sire_%28phase_1%29.png/280px-Abyssal_Sire_%28phase_1%29.png'),
  ('Amoxliatl', 'https://oldschool.runescape.wiki/images/thumb/Amoxliatl.png/280px-Amoxliatl.png'),
  ('Callisto', 'https://oldschool.runescape.wiki/images/thumb/Callisto.png/280px-Callisto.png'),
  ('Chambers of Xeric CM', 'https://oldschool.runescape.wiki/images/thumb/Great_Olm.png/280px-Great_Olm.png'),
  ('Chaos Elemental', 'https://oldschool.runescape.wiki/images/thumb/Chaos_Elemental.png/280px-Chaos_Elemental.png'),
  ('Commander Zilyana', 'https://oldschool.runescape.wiki/images/thumb/Commander_Zilyana.png/280px-Commander_Zilyana.png'),
  ('Corporeal Beast', 'https://oldschool.runescape.wiki/images/thumb/Corporeal_Beast.png/280px-Corporeal_Beast.png'),
  ('Duke Sucellus', 'https://oldschool.runescape.wiki/images/thumb/Duke_Sucellus.png/280px-Duke_Sucellus.png'),
  ('King Black Dragon', 'https://oldschool.runescape.wiki/images/thumb/King_Black_Dragon.png/280px-King_Black_Dragon.png'),
  ('Phosanis Nightmare', 'https://oldschool.runescape.wiki/images/thumb/The_Nightmare.png/280px-The_Nightmare.png'),
  ('Scorpia', 'https://oldschool.runescape.wiki/images/thumb/Scorpia.png/280px-Scorpia.png'),
  ('The Hueycoatl', 'https://oldschool.runescape.wiki/images/thumb/The_Hueycoatl.png/280px-The_Hueycoatl.png'),
  ('The Leviathan', 'https://oldschool.runescape.wiki/images/thumb/The_Leviathan.png/280px-The_Leviathan.png'),
  ('The Royal Titans', 'https://oldschool.runescape.wiki/images/thumb/Branda_the_Fire_Queen.png/280px-Branda_the_Fire_Queen.png'),
  ('The Whisperer', 'https://oldschool.runescape.wiki/images/thumb/The_Whisperer.png/280px-The_Whisperer.png'),
  ('Thermonuclear Smoke Devil', 'https://oldschool.runescape.wiki/images/thumb/Thermonuclear_smoke_devil.png/280px-Thermonuclear_smoke_devil.png'),
  ('Tzkal-Zuk', 'https://oldschool.runescape.wiki/images/thumb/TzKal-Zuk.png/280px-TzKal-Zuk.png'),
  ('TzTok-Jad', 'https://oldschool.runescape.wiki/images/thumb/TzTok-Jad.png/280px-TzTok-Jad.png'),
  ('Venenatis', 'https://oldschool.runescape.wiki/images/thumb/Venenatis.png/280px-Venenatis.png'),
  ('Vet''ion', 'https://oldschool.runescape.wiki/images/thumb/Vet%27ion.png/280px-Vet%27ion.png');

INSERT INTO `bingo_bossImages` (`bossName`, `bossImageUrl`)
SELECT p.`name`, p.`url` FROM `new_pictures` p
LEFT JOIN `bingo_bossImages` i ON i.`bossName` = p.`name` WHERE i.`id` IS NULL;

DROP TEMPORARY TABLE `new_pictures`;

-- Check: 54 bosses, every one once.
SELECT `bossName`, COUNT(*) AS pictures FROM `bingo_bossImages` GROUP BY `bossName` ORDER BY `bossName`;
