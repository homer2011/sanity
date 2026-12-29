-- ============================================================================
-- Bingo draft. flaskApp.py makes these tables on its own the first time the draft
-- page is opened. Only run this by hand (as an admin MySQL user) if the API's
-- database user is not allowed to make tables.
-- ============================================================================

USE `sanitybingo`;

-- What people filled in on the signup form. user_id = the member (sanity2.users).
-- rsn = the account they play on, sheet_rsn = as it was in the sheet, pick_no =
-- the order of the picks. The teams themselves are in bingo_team_members.
CREATE TABLE IF NOT EXISTS `bingo_signups` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `event_id` INT NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `user_id` BIGINT NULL,
  `rsn` VARCHAR(50) NULL,
  `sheet_rsn` VARCHAR(50) NULL,
  `hours` VARCHAR(50) NULL,
  `captain` VARCHAR(50) NULL,
  `signed_at` VARCHAR(50) NULL,
  `details` TEXT NULL,
  `pick_no` INT NULL,
  INDEX `idx_signup_event` (`event_id`)
) DEFAULT CHARSET=utf8mb4;

-- is_public = 1: everybody can see the draft page of this bingo.
CREATE TABLE IF NOT EXISTS `bingo_drafts` (
  `event_id` INT NOT NULL PRIMARY KEY,
  `is_public` TINYINT NOT NULL DEFAULT 0
);
