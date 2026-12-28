-- ============================================================================
-- Collection log item nicknames. flaskApp.py creates this table on its own the
-- first time /api/clog/config is called. Only run this by hand (as an admin
-- MySQL user) if the API's database user is not allowed to CREATE tables.
-- The app seeds the default nicknames into it when it is empty.
-- ============================================================================

USE `sanitybingo`;

CREATE TABLE IF NOT EXISTS `clog_item_aliases` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `item_name` VARCHAR(120) NOT NULL,
  `alias` VARCHAR(120) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_alias` (`alias`)
);

-- Items whose default nicknames have been added, so new items get seeded once.
CREATE TABLE IF NOT EXISTS `clog_seeded_items` (
  `item_name` VARCHAR(120) NOT NULL,
  PRIMARY KEY (`item_name`)
);
