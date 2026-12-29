-- ============================================================================
-- Copies of RuneProfile data. flaskApp.py makes this table on its own the first
-- time a profile is opened. Only run this by hand (as an admin MySQL user) if the
-- API's database user is not allowed to make tables.
-- ============================================================================

USE `sanity2`;

-- One row per account of a member, and '@pets' for the newest pets of the clan.
-- found: 1 = on RuneProfile, 0 = not (yet), empty = not known. next_check = when to
-- ask again (Unix time). profile and model are compressed with gzip.
-- The table can always be emptied: it fills itself again.
CREATE TABLE IF NOT EXISTS `runeprofile_copies` (
  `rsn` VARCHAR(50) NOT NULL PRIMARY KEY,
  `found` TINYINT NULL,
  `next_check` BIGINT NOT NULL DEFAULT 0,
  `profile` MEDIUMBLOB NULL,
  `synced_at` VARCHAR(40) NULL,
  `model` MEDIUMBLOB NULL,
  `model_for` VARCHAR(40) NULL,
  `model_at` BIGINT NOT NULL DEFAULT 0
) DEFAULT CHARSET=utf8mb4;

-- The API's database user must be allowed to use the table. Without this the API answers
-- "The copies can not be read". Fill in the name: it is "flaskuser" in flask.env.
-- "There is no such grant"/"not allowed to create a user" means the part after @ is
-- another one: SELECT user, host FROM mysql.user;
-- GRANT SELECT, INSERT, UPDATE ON `sanity2`.`runeprofile_copies` TO 'NAME'@'localhost';
