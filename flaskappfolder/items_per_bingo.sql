-- ============================================================================
-- Item points per bingo. flaskApp.py makes this table on its own the first time
-- somebody opens a bingo. Only run this by hand (as an admin MySQL user) if the
-- API's database user is not allowed to make tables. Then every bingo shows the
-- standard list and the API log says "bingo_event_items is missing".
-- ============================================================================

USE `sanitybingo`;

DROP TABLE IF EXISTS `bingo_event_items_new`;

-- Every bingo starts with a copy of the values as they are now.
CREATE TABLE `bingo_event_items_new` (
  `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `event_id` INT NOT NULL,
  INDEX `idx_event` (`event_id`)
)
SELECT e.id AS event_id, i.bossName, i.item, i.itemPoints, i.droprate, i.hoursToGetDrop
FROM `bingo_events` e CROSS JOIN `bingo_boss_items` i
ORDER BY e.id, i.id;

-- Summer Bingo 2026 (event 5) was played with 6 points for an Echo Crystal.
UPDATE `bingo_event_items_new` SET `itemPoints` = 6 WHERE `event_id` = 5 AND `item` = 'Echo Crystal';

-- Fails with "already exists" if the table is already there: then all is fine.
RENAME TABLE `bingo_event_items_new` TO `bingo_event_items`;
