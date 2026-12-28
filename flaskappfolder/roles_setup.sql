-- ============================================================================
-- Who may use the bingo builder. Run this once, before or right after
-- uploading flaskApp.py. Until then only the council roles in flask.env
-- (COUNCIL_ROLE_IDS) can use the builder.
--
-- The role icons on the website need nothing here: every role with
-- hasRoleIcon = 1 is shown. To add one in Discord:
--   /addrole  role: @ToB Board
--   /editrole role: @ToB Board  roleforprofile: 1
-- ============================================================================

USE `sanity2`;

-- New permission: 1 = may use the bingo builder. Must stay the last column.
ALTER TABLE `roles` ADD COLUMN `bingoAdmin` BIT(1) DEFAULT b'0';

UPDATE `roles` SET `bingoAdmin` = b'1' WHERE `discordRoleId` IN (
    301755871992742899,   -- COUNCIL
    456561385896280085,   -- OFFICIALS
    1462070640742895738   -- homertest role
);

-- Later, for a separate bingo-admin role: add it with /addrole, then run this
-- with its role ID.
-- UPDATE `roles` SET `bingoAdmin` = b'1' WHERE `discordRoleId` = 0;

-- Check: who may use the builder, and which roles show an icon.
SELECT `name`, `discordRoleId`, `hasRoleIcon` + 0 AS icon, `bingoAdmin` + 0 AS bingo_builder
FROM `roles` ORDER BY bingo_builder DESC, icon DESC, `name`;
