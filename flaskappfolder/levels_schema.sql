-- ============================================================================
-- Levels bingo. flaskApp.py adds these columns and creates these tables on its
-- own the first time the board settings / level approvals / code words are used. Only run
-- this by hand (as an admin MySQL user) if the API's database user is not
-- allowed to ALTER or CREATE tables. An ALTER that fails with "Duplicate column
-- name" means that column is already there: skip it.
-- ============================================================================

USE `sanitybingo`;

-- Board layout.
--   'normal' = 5x5, all tiles shown, bonus_points per completed row/column.
--   'levels' = grid_rows levels (rows) of grid_cols tiles. Only Level 1 is
--              shown at the start; a level is revealed once any team completes
--              the level before it. No bonus points.
ALTER TABLE `bingo_boards` ADD COLUMN `board_type` VARCHAR(16) NOT NULL DEFAULT 'normal';
ALTER TABLE `bingo_boards` ADD COLUMN `grid_rows` INT NOT NULL DEFAULT 5;
ALTER TABLE `bingo_boards` ADD COLUMN `grid_cols` INT NOT NULL DEFAULT 5;

-- Drops an admin approved (Builder > Drop Bingo) to count on a Levels board
-- even though they were approved before the team had unlocked that level.
CREATE TABLE IF NOT EXISTS `bingo_level_overrides` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_id` INT NOT NULL,
  `submission_id` INT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_level_override` (`event_id`, `submission_id`)
);

-- The code word of every level (Builder > Board).
CREATE TABLE IF NOT EXISTS `bingo_level_codewords` (
  `event_id` INT NOT NULL,
  `level` INT NOT NULL,
  `codeword` VARCHAR(100) NOT NULL,
  PRIMARY KEY (`event_id`, `level`)
) DEFAULT CHARSET=utf8mb4;
