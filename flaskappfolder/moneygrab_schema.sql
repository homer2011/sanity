-- ============================================================================
-- Money Grab events — separate schema so money-grab tables don't crowd the
-- bingo (sanitybingo) or shared clan (sanity2) schemas.
-- Run once against the MySQL server used by flaskApp.py.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `sanitymoneygrab`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `sanitymoneygrab`;

CREATE TABLE IF NOT EXISTS `moneygrab_events` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `start_date` DATETIME DEFAULT NULL,
  `end_date` DATETIME DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 0,
  `wom_id` INT DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The 1-2 bosses that a weekend event is about.
CREATE TABLE IF NOT EXISTS `moneygrab_event_bosses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `boss_name` VARCHAR(100) NOT NULL,
  `wom_metric` VARCHAR(64) DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss` (`event_id`, `boss_name`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The specific drops that count, each with a point value and a G.E. value.
-- ge_value/ge_low/ge_high/wiki_item_id are populated by the GE price lookup.
CREATE TABLE IF NOT EXISTS `moneygrab_event_drops` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `boss_name` VARCHAR(100) NOT NULL,
  `item_name` VARCHAR(120) NOT NULL,
  `point_value` INT NOT NULL DEFAULT 0,
  `ge_value` INT DEFAULT NULL,
  `ge_low` INT DEFAULT NULL,
  `ge_high` INT DEFAULT NULL,
  `wiki_item_id` INT DEFAULT NULL,
  `ge_updated_at` DATETIME DEFAULT NULL,
  `image_url` VARCHAR(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss_item` (`event_id`, `boss_name`, `item_name`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `moneygrab_boss_images` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `boss_name` VARCHAR(100) NOT NULL,
  `image_url` VARCHAR(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_boss` (`boss_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `moneygrab_teams` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `captain_userid` BIGINT DEFAULT NULL,
  `cocaptain_userid` BIGINT DEFAULT NULL,
  `image_url` VARCHAR(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `moneygrab_team_members` (
  `team_id` INT NOT NULL,
  `user_id` BIGINT NOT NULL,
  `event_id` INT NOT NULL,
  `rsn` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`team_id`, `user_id`),
  KEY `idx_event` (`event_id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Maps an approved Discord submission (sanity2.submissions.Id) to an event drop.
-- A submission links to at most one drop (unique submission_id).
CREATE TABLE IF NOT EXISTS `moneygrab_submission_links` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `submission_id` INT NOT NULL,
  `drop_id` INT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_submission` (`submission_id`),
  KEY `idx_event` (`event_id`),
  KEY `idx_drop` (`drop_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Efficient-kills-per-hour rates for the individual EHB leaderboard.
CREATE TABLE IF NOT EXISTS `moneygrab_boss_ehb` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `boss` VARCHAR(100) NOT NULL,
  `ehb` DECIMAL(10,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss` (`event_id`, `boss`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
