-- Structure of the live databases, without any rows. See DATABASE.md.
-- Exported 2026-12-29. Do not edit by hand: export again after a change.

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `sanity2` /*!40100 DEFAULT CHARACTER SET latin1 */;

USE `sanity2`;

CREATE TABLE `auditactiontype` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `auditlogs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `userId` bigint(20) NOT NULL,
  `affectedUsers` varchar(1000) CHARACTER SET utf8 DEFAULT NULL,
  `actionType` int(11) NOT NULL,
  `actionNote` varchar(850) CHARACTER SET utf8 DEFAULT NULL,
  `actionDate` datetime NOT NULL,
  `posted` binary(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `id` (`id`),
  KEY `userId` (`userId`),
  KEY `auditlogs_ibfk_1` (`actionType`),
  KEY `idx_auditlog_date` (`actionDate`),
  KEY `idx_auditlog_date_type` (`actionDate`,`actionType`),
  KEY `idx_auditlog_userid` (`userId`),
  KEY `idx_auditlog_actiontype` (`actionType`),
  CONSTRAINT `auditlogs_FK` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON UPDATE CASCADE,
  CONSTRAINT `auditlogs_ibfk_1` FOREIGN KEY (`actionType`) REFERENCES `auditactiontype` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingoWinners` (
  `bingoId` int(11) NOT NULL AUTO_INCREMENT,
  `bingoName` varchar(100) DEFAULT NULL,
  `teamName` varchar(100) DEFAULT NULL,
  `participants` varchar(300) DEFAULT NULL,
  PRIMARY KEY (`bingoId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingoboard` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `sheetsUrl` varchar(200) DEFAULT NULL,
  `width` int(11) DEFAULT NULL,
  `height` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingobosskc` (
  `RSN` varchar(35) NOT NULL,
  `abyssal_sire` int(11) DEFAULT '0',
  `alchemical_hydra` int(11) DEFAULT '0',
  `artio` int(11) DEFAULT '0',
  `barrows_chests` int(11) DEFAULT '0',
  `bryophyta` int(11) DEFAULT '0',
  `callisto` int(11) DEFAULT '0',
  `calvarion` int(11) DEFAULT '0',
  `cerberus` int(11) DEFAULT '0',
  `chambers_of_xeric` int(11) DEFAULT '0',
  `chambers_of_xeric_challenge_mode` int(11) DEFAULT '0',
  `chaos_elemental` int(11) DEFAULT '0',
  `chaos_fanatic` int(11) DEFAULT '0',
  `commander_zilyana` int(11) DEFAULT '0',
  `corporeal_beast` int(11) DEFAULT '0',
  `crazy_archaeologist` int(11) DEFAULT '0',
  `dagannoth_prime` int(11) DEFAULT '0',
  `dagannoth_rex` int(11) DEFAULT '0',
  `dagannoth_supreme` int(11) DEFAULT '0',
  `deranged_archaeologist` int(11) DEFAULT '0',
  `duke_sucellus` int(11) DEFAULT '0',
  `general_graardor` int(11) DEFAULT '0',
  `giant_mole` int(11) DEFAULT '0',
  `grotesque_guardians` int(11) DEFAULT '0',
  `hespori` int(11) DEFAULT '0',
  `kalphite_queen` int(11) DEFAULT '0',
  `king_black_dragon` int(11) DEFAULT '0',
  `kraken` int(11) DEFAULT '0',
  `kreearra` int(11) DEFAULT '0',
  `kril_tsutsaroth` int(11) DEFAULT '0',
  `lunar_chests` int(11) DEFAULT '0',
  `mimic` int(11) DEFAULT '0',
  `nex` int(11) DEFAULT '0',
  `nightmare` int(11) DEFAULT '0',
  `phosanis_nightmare` int(11) DEFAULT '0',
  `obor` int(11) DEFAULT '0',
  `phantom_muspah` int(11) DEFAULT '0',
  `sarachnis` int(11) DEFAULT '0',
  `scorpia` int(11) DEFAULT '0',
  `scurrius` int(11) DEFAULT '0',
  `skotizo` int(11) DEFAULT '0',
  `sol_heredit` int(11) DEFAULT '0',
  `spindel` int(11) DEFAULT '0',
  `tempoross` int(11) DEFAULT '0',
  `the_gauntlet` int(11) DEFAULT '0',
  `the_corrupted_gauntlet` int(11) DEFAULT '0',
  `the_leviathan` int(11) DEFAULT '0',
  `the_whisperer` int(11) DEFAULT '0',
  `theatre_of_blood` int(11) DEFAULT '0',
  `theatre_of_blood_hard_mode` int(11) DEFAULT '0',
  `thermonuclear_smoke_devil` int(11) DEFAULT '0',
  `tombs_of_amascut` int(11) DEFAULT '0',
  `tombs_of_amascut_expert` int(11) DEFAULT '0',
  `tzkal_zuk` int(11) DEFAULT '0',
  `tztok_jad` int(11) DEFAULT '0',
  `vardorvis` int(11) DEFAULT '0',
  `venenatis` int(11) DEFAULT '0',
  `vetion` int(11) DEFAULT '0',
  `vorkath` int(11) DEFAULT '0',
  `wintertodt` int(11) DEFAULT '0',
  `zalcano` int(11) DEFAULT '0',
  `zulrah` int(11) DEFAULT '0',
  `yama` int(11) DEFAULT NULL,
  `brutus` int(11) DEFAULT '0',
  `the_royal_titans` int(11) DEFAULT '0',
  `maggot_king` int(11) DEFAULT '0',
  `the_hueycoatl` int(11) DEFAULT '0',
  `mad_angel` int(11) DEFAULT '0',
  `araxxor` int(11) DEFAULT '0',
  `doom_of_mokhaiotl` int(11) DEFAULT '0',
  `amoxliatl` int(11) DEFAULT '0',
  `shellbane_gryphon` int(11) DEFAULT '0',
  PRIMARY KEY (`RSN`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingodrops` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  `value` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bosses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 NOT NULL,
  `imageUrl` varchar(250) CHARACTER SET utf8 DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  KEY `idx_bosses_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `buddydaily` (
  `day` date NOT NULL,
  `userA` bigint(20) NOT NULL,
  `userB` bigint(20) NOT NULL,
  `vcSeconds` int(11) NOT NULL DEFAULT '0',
  `vcWeighted` int(11) NOT NULL DEFAULT '0',
  `chatTurns` int(11) NOT NULL DEFAULT '0',
  `replies` int(11) NOT NULL DEFAULT '0',
  `mentions` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`day`,`userA`,`userB`),
  KEY `buddydaily_a` (`userA`,`day`),
  KEY `buddydaily_b` (`userB`,`day`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `channels` (
  `id` bigint(20) NOT NULL,
  `name` varchar(60) CHARACTER SET utf8 NOT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `deathTable` (
  `msgID` varchar(45) DEFAULT NULL,
  `time` varchar(45) DEFAULT NULL,
  `rsn` varchar(45) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `diaryrewards` (
  `diaryTier` int(11) NOT NULL,
  `points` int(11) DEFAULT NULL,
  `diaryPointsReq` int(11) DEFAULT NULL COMMENT 'percentage of total diary points',
  PRIMARY KEY (`diaryTier`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `diarytimes` (
  `diaryId` int(11) NOT NULL DEFAULT '0',
  `bossId` int(11) NOT NULL,
  `scale` int(11) DEFAULT NULL,
  `maxDifficulty` int(11) DEFAULT NULL,
  `timeEasy` varchar(20) CHARACTER SET utf8mb4 DEFAULT '0',
  `timeMedium` varchar(20) CHARACTER SET utf8mb4 DEFAULT '0',
  `timeHard` varchar(20) CHARACTER SET utf8mb4 DEFAULT '0',
  `timeElite` varchar(20) CHARACTER SET utf8mb4 DEFAULT '0',
  `timeMaster` varchar(20) CHARACTER SET utf8mb4 DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `diarytypes` (
  `Id` int(11) NOT NULL AUTO_INCREMENT,
  `difficulty` int(11) NOT NULL,
  `diaryPoints` int(11) NOT NULL,
  `flavourText` varchar(15) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `diaryPoints_UNIQUE` (`diaryPoints`),
  UNIQUE KEY `difficulty_UNIQUE` (`difficulty`),
  UNIQUE KEY `flavourText_UNIQUE` (`flavourText`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `discordProfileImageUrl` (
  `userId` bigint(20) NOT NULL,
  `discordProfileImageUrl` varchar(345) DEFAULT NULL,
  PRIMARY KEY (`userId`),
  CONSTRAINT `foreign_key_discord_profile_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `discordelo` (
  `userId` bigint(20) NOT NULL,
  `discordElo` int(11) DEFAULT '1200',
  `discordElo2024` int(11) DEFAULT '0',
  `discordEloChange` int(11) DEFAULT '0',
  `discordElo2025` int(11) DEFAULT NULL,
  PRIMARY KEY (`userId`),
  CONSTRAINT `user_id_key` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `discordelodays` (
  `day` date NOT NULL,
  PRIMARY KEY (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `discordelotiers` (
  `tier` int(11) NOT NULL,
  `tierName` varchar(45) DEFAULT NULL,
  `tierEmoji` varchar(45) DEFAULT NULL,
  `tierPointReq` int(11) DEFAULT NULL,
  PRIMARY KEY (`tier`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `drops` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 NOT NULL,
  `value` int(15) DEFAULT '0',
  `geValue` int(15) DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `eventWinnerMultiplier` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `winnerUserId` bigint(20) NOT NULL,
  `mutliplier` float NOT NULL,
  `numberOfDays` int(11) NOT NULL,
  `date` datetime NOT NULL,
  `isActive` binary(1) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `userid_idx` (`winnerUserId`),
  CONSTRAINT `userIdWinnerTable` FOREIGN KEY (`winnerUserId`) REFERENCES `users` (`userId`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `loggedmsgs` (
  `messageID` bigint(20) NOT NULL,
  `authorID` bigint(20) DEFAULT NULL,
  `messageChan` bigint(20) DEFAULT NULL,
  `guildID` bigint(20) DEFAULT NULL,
  `messageContent` varchar(1000) CHARACTER SET latin1 DEFAULT NULL,
  `datetimeMSG` datetime DEFAULT NULL,
  PRIMARY KEY (`messageID`),
  KEY `primary_index` (`datetimeMSG`,`authorID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 ROW_FORMAT=DYNAMIC;

CREATE TABLE `miscRoles` (
  `roleName` varchar(100) NOT NULL,
  `userId` bigint(20) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `miscmodes` (
  `modeName` varchar(50) NOT NULL,
  `modeStatus` int(11) NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `msgreplies` (
  `messageID` bigint(20) NOT NULL,
  `authorID` bigint(20) NOT NULL,
  `repliedToID` bigint(20) NOT NULL,
  `datetimeMSG` datetime NOT NULL,
  PRIMARY KEY (`messageID`),
  KEY `msgreplies_date` (`datetimeMSG`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `new_table` (
  `userId` int(11) NOT NULL,
  `avatarHash` varchar(95) DEFAULT NULL,
  PRIMARY KEY (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `osrsRankMapping` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `osrsName` varchar(100) DEFAULT NULL,
  `discordRankId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `rankId_idx` (`discordRankId`),
  CONSTRAINT `rankId` FOREIGN KEY (`discordRankId`) REFERENCES `ranks` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `personalbests` (
  `submissionId` int(11) NOT NULL AUTO_INCREMENT,
  `submitterUserId` bigint(20) NOT NULL,
  `members` varchar(650) CHARACTER SET utf8 DEFAULT NULL,
  `status` int(11) NOT NULL,
  `bossId` int(11) NOT NULL,
  `scale` int(11) NOT NULL,
  `time` varchar(20) CHARACTER SET utf8 NOT NULL,
  `imageUrl` varchar(250) DEFAULT NULL,
  `submittedDate` datetime DEFAULT NULL,
  `reviewedBy` bigint(20) DEFAULT NULL,
  `reviewedDate` datetime DEFAULT NULL,
  `reviewNote` varchar(100) CHARACTER SET utf8 DEFAULT NULL,
  PRIMARY KEY (`submissionId`),
  KEY `u_uid` (`submitterUserId`),
  KEY `sub_date` (`submittedDate`),
  KEY `personalbests_ibfk_3` (`reviewedBy`),
  KEY `personalbests_ibfk_2` (`bossId`),
  KEY `personalbests_FK` (`status`),
  KEY `idx_pb_status` (`status`),
  KEY `idx_pb_submitted_date` (`submittedDate`),
  KEY `idx_pb_reviewed_by` (`reviewedBy`),
  KEY `idx_pb_boss_scale_status` (`bossId`,`scale`,`status`),
  CONSTRAINT `personalbests_FK` FOREIGN KEY (`status`) REFERENCES `submissionstatus` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `personalbests_ibfk_1` FOREIGN KEY (`submitterUserId`) REFERENCES `users` (`userId`) ON UPDATE CASCADE,
  CONSTRAINT `personalbests_ibfk_2` FOREIGN KEY (`bossId`) REFERENCES `bosses` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `personalbests_ibfk_3` FOREIGN KEY (`reviewedBy`) REFERENCES `users` (`userId`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `personalbests_users` (
  `Id` int(11) NOT NULL,
  `userId` bigint(20) DEFAULT NULL,
  `pbId` int(11) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `userId_idx` (`userId`),
  KEY `FK_UserID_idx` (`userId`),
  KEY `FK_PBID_idx` (`pbId`),
  CONSTRAINT `FK_PBID` FOREIGN KEY (`pbId`) REFERENCES `personalbests` (`submissionId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `FK_UserID` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `pets` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 NOT NULL,
  `value` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `pluginlog` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `receivedAt` datetime NOT NULL,
  `result` varchar(10) NOT NULL,
  `reason` varchar(500) DEFAULT NULL,
  `type` varchar(10) DEFAULT NULL,
  `submissionId` int(11) DEFAULT NULL,
  `userId` bigint(20) DEFAULT NULL,
  `messageId` bigint(20) NOT NULL,
  `data` text,
  PRIMARY KEY (`id`),
  KEY `pluginlog_date` (`receivedAt`),
  KEY `pluginlog_submission` (`type`,`submissionId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `pointtracker` (
  `Id` int(11) NOT NULL AUTO_INCREMENT,
  `userId` bigint(20) NOT NULL,
  `points` int(11) NOT NULL,
  `notes` varchar(500) DEFAULT NULL,
  `dropId` int(11) DEFAULT NULL,
  `date` datetime NOT NULL,
  PRIMARY KEY (`Id`),
  KEY `pointtracker_FK` (`userId`),
  KEY `pointtracker_FK_1` (`dropId`),
  KEY `idx_points_user_date` (`userId`,`date`),
  CONSTRAINT `pointtracker_FK` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON UPDATE CASCADE,
  CONSTRAINT `pointtracker_FK_1` FOREIGN KEY (`dropId`) REFERENCES `submissions` (`Id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `pointtrackerOverTimeEvents` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `eventName` varchar(100) DEFAULT NULL,
  `date` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `ranks` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `pointRequirement` int(11) DEFAULT NULL,
  `diaryPointRequirement` int(11) DEFAULT '0',
  `masterDiaryRequirement` int(11) DEFAULT '0',
  `maintenancePoints` int(11) NOT NULL DEFAULT '0',
  `discordRoleId` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `discordRoleId` (`discordRoleId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `ranksgraceperiod` (
  `gracePeriod` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `rankupdelay` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `memberID` bigint(20) DEFAULT NULL,
  `dateDelayedFrom` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `referrals` (
  `userId` bigint(20) NOT NULL,
  `referralIds` varchar(450) NOT NULL,
  UNIQUE KEY `userId` (`userId`),
  KEY `u_uid` (`userId`),
  CONSTRAINT `referrals_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `roles` (
  `name` varchar(50) NOT NULL,
  `discordRoleId` bigint(20) DEFAULT NULL,
  `acceptDrops` bit(1) DEFAULT b'0',
  `adminCommands` bit(1) DEFAULT b'0',
  `pbAcceptor` bit(1) DEFAULT b'0',
  `hasRoleIcon` bit(1) DEFAULT b'0',
  `bingoAdmin` bit(1) DEFAULT b'0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `runeprofile_copies` (
  `rsn` varchar(50) NOT NULL,
  `found` tinyint(4) DEFAULT NULL,
  `next_check` bigint(20) NOT NULL DEFAULT '0',
  `profile` mediumblob,
  `synced_at` varchar(40) DEFAULT NULL,
  `model` mediumblob,
  `model_for` varchar(40) DEFAULT NULL,
  `model_at` bigint(20) NOT NULL DEFAULT '0',
  PRIMARY KEY (`rsn`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `sanmaschallenges` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `challenge_name` varchar(255) NOT NULL,
  `bonus_points` varchar(255) NOT NULL,
  `used` tinyint(4) NOT NULL DEFAULT '0',
  `day_number` int(11) DEFAULT NULL,
  `thread_id` bigint(20) DEFAULT NULL,
  `posted_date` datetime DEFAULT NULL,
  `priority` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sanmas_name` (`challenge_name`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `setupValues` (
  `Id` int(11) NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) DEFAULT NULL,
  `Value` int(11) DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `submission_participants` (
  `dropId` int(11) DEFAULT NULL,
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `userId` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `submission dropID_idx` (`dropId`),
  KEY `users userId_idx` (`userId`),
  CONSTRAINT `dropid_foreignkey` FOREIGN KEY (`dropId`) REFERENCES `submissions` (`Id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `userid_foreignkey` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `submissions` (
  `Id` int(11) NOT NULL AUTO_INCREMENT,
  `userId` bigint(20) NOT NULL,
  `typeId` int(11) NOT NULL,
  `status` int(11) NOT NULL,
  `participants` varchar(850) CHARACTER SET utf8 DEFAULT NULL,
  `value` int(11) DEFAULT NULL,
  `imageUrl` varchar(320) CHARACTER SET utf8 DEFAULT NULL,
  `notes` varchar(100) CHARACTER SET utf8 DEFAULT NULL,
  `submittedDate` datetime NOT NULL,
  `reviewedBy` bigint(20) DEFAULT NULL,
  `reviewedDate` datetime DEFAULT NULL,
  `reviewNote` varchar(100) CHARACTER SET utf8 DEFAULT NULL,
  `bingo` int(2) DEFAULT '0',
  `messageUrl` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `u_uid` (`userId`),
  KEY `sub_date` (`submittedDate`),
  KEY `submissions_FK_1` (`status`),
  KEY `submissions_ibfk_2` (`typeId`),
  KEY `submissions_ibfk_4` (`reviewedBy`),
  KEY `idx_drops_status` (`status`),
  KEY `idx_drops_submitted_date` (`submittedDate`),
  KEY `idx_drops_userid` (`userId`),
  CONSTRAINT `submissions_FK` FOREIGN KEY (`status`) REFERENCES `submissionstatus` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `submissions_FK_1` FOREIGN KEY (`status`) REFERENCES `submissionstatus` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `submissions_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON UPDATE CASCADE,
  CONSTRAINT `submissions_ibfk_2` FOREIGN KEY (`typeId`) REFERENCES `submissiontype` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `submissions_ibfk_4` FOREIGN KEY (`reviewedBy`) REFERENCES `users` (`userId`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `submissionstatus` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `submissiontype` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8 NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `userStats` (
  `displayName` varchar(50) NOT NULL,
  `ehbWeeklyEhb` float DEFAULT '0',
  `chambers_of_xericWeeklyEHB` float DEFAULT '0',
  `chambers_of_xeric_challenge_modeWeeklyEHB` float DEFAULT '0',
  `the_corrupted_gauntletWeeklyEHB` float DEFAULT '0',
  `sol_hereditWeeklyEHB` float DEFAULT '0',
  `theatre_of_bloodWeeklyEHB` float DEFAULT '0',
  `theatre_of_blood_hard_modeWeeklyEHB` float DEFAULT '0',
  `tombs_of_amascut_expertWeeklyEHB` float DEFAULT '0',
  `tzkal_zukWeeklyEHB` float DEFAULT '0',
  `tztok_jadWeeklyEHB` float DEFAULT '0',
  `doom_of_mokhaiotlWeeklyEHB` float DEFAULT NULL,
  PRIMARY KEY (`displayName`),
  KEY `idx_userstats_displayname` (`displayName`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `userdaily` (
  `day` date NOT NULL,
  `userId` bigint(20) NOT NULL,
  `vcSeconds` int(11) NOT NULL DEFAULT '0',
  `socialSeconds` int(11) NOT NULL DEFAULT '0',
  `mutedSeconds` int(11) NOT NULL DEFAULT '0',
  `streamSeconds` int(11) NOT NULL DEFAULT '0',
  `videoSeconds` int(11) NOT NULL DEFAULT '0',
  `messages` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`day`,`userId`),
  KEY `userdaily_user` (`userId`,`day`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `users` (
  `userId` bigint(20) NOT NULL,
  `displayName` varchar(32) NOT NULL,
  `mainRSN` varchar(15) DEFAULT NULL,
  `altRSN` varchar(15) DEFAULT NULL,
  `rankId` int(11) NOT NULL,
  `points` int(10) unsigned NOT NULL,
  `isActive` bit(1) NOT NULL DEFAULT b'0',
  `joinDate` date DEFAULT NULL,
  `leaveDate` date DEFAULT NULL,
  `referredBy` varchar(500) DEFAULT NULL,
  `birthday` date DEFAULT NULL,
  `diaryPoints` int(11) DEFAULT '0',
  `masterDiaryPoints` int(11) DEFAULT '0',
  `diaryTierClaimed` int(11) DEFAULT '0',
  `nationality` varchar(5) DEFAULT 'AQ',
  `customQuote` varchar(100) DEFAULT NULL,
  `alt2RSN` varchar(12) DEFAULT NULL,
  PRIMARY KEY (`userId`),
  KEY `u_uid` (`userId`),
  KEY `users_ibfk_1` (`rankId`),
  KEY `idx_users_displayname` (`displayName`),
  KEY `idx_users_rankid` (`rankId`),
  KEY `idx_users_points` (`points`),
  KEY `idx_users_mainrsn` (`mainRSN`),
  KEY `idx_users_altrsn` (`altRSN`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`rankId`) REFERENCES `ranks` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `vcTypes` (
  `id` int(11) NOT NULL,
  `action` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `vcmonthstats` (
  `year` int(11) NOT NULL,
  `month` int(11) NOT NULL,
  `hoursspent` float NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `vctracker` (
  `Id` int(11) NOT NULL AUTO_INCREMENT,
  `userId` bigint(20) NOT NULL,
  `channelId` bigint(20) DEFAULT '0',
  `status` int(11) NOT NULL,
  `datetime` datetime NOT NULL,
  PRIMARY KEY (`Id`),
  KEY `userId_idx` (`userId`),
  KEY `vcAction_idx` (`status`),
  KEY `vctracker_date` (`datetime`),
  CONSTRAINT `userId` FOREIGN KEY (`userId`) REFERENCES `users` (`userId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `vcAction` FOREIGN KEY (`status`) REFERENCES `vcTypes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `wiseoldmannamechanges` (
  `latestnamechangeid` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `sanitybingo` /*!40100 DEFAULT CHARACTER SET latin1 */;

USE `sanitybingo`;

CREATE TABLE `bingo_boards` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `bonus_points` int(11) DEFAULT '0',
  `board_type` varchar(16) NOT NULL DEFAULT 'normal',
  `grid_rows` int(11) NOT NULL DEFAULT '5',
  `grid_cols` int(11) NOT NULL DEFAULT '5',
  PRIMARY KEY (`id`),
  KEY `event_id` (`event_id`),
  CONSTRAINT `bingo_boards_ibfk_1` FOREIGN KEY (`event_id`) REFERENCES `bingo_events` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_bossImages` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bossName` varchar(100) DEFAULT NULL,
  `bossImageUrl` varchar(445) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_boss_ehb` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `boss` varchar(255) NOT NULL,
  `ehb` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `event_id` (`event_id`),
  CONSTRAINT `bingo_boss_ehb_ibfk_1` FOREIGN KEY (`event_id`) REFERENCES `bingo_events` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_boss_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bossName` varchar(100) DEFAULT NULL,
  `item` varchar(100) DEFAULT NULL,
  `itemPoints` int(11) DEFAULT NULL,
  `droprate` int(11) DEFAULT NULL,
  `hoursToGetDrop` float DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_boss_mapping` (
  `wom_metric` varchar(64) NOT NULL,
  `boss_name` varchar(100) NOT NULL,
  PRIMARY KEY (`wom_metric`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_boss_names` (
  `boss_name` varchar(100) NOT NULL,
  `other_name` varchar(100) NOT NULL,
  `is_group` tinyint(4) NOT NULL DEFAULT '0',
  PRIMARY KEY (`boss_name`,`other_name`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_drafts` (
  `event_id` int(11) NOT NULL,
  `is_public` tinyint(4) NOT NULL DEFAULT '0',
  PRIMARY KEY (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_drop_assignments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `submission_id` int(11) NOT NULL,
  `tile_id` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_event_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `bossName` varchar(100) DEFAULT NULL,
  `item` varchar(100) DEFAULT NULL,
  `itemPoints` int(11) DEFAULT NULL,
  `droprate` int(11) DEFAULT NULL,
  `hoursToGetDrop` float DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_events` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `start_date` datetime NOT NULL,
  `end_date` datetime NOT NULL,
  `is_active` tinyint(1) DEFAULT '0',
  `wom_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_item_values` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `boss` varchar(255) NOT NULL,
  `item` varchar(255) NOT NULL,
  `points` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `event_id` (`event_id`),
  CONSTRAINT `bingo_item_values_ibfk_1` FOREIGN KEY (`event_id`) REFERENCES `bingo_events` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_kc_snapshots` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `snapshot_time` datetime NOT NULL,
  `data` longtext NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_event_time` (`event_id`,`snapshot_time`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_level_codewords` (
  `event_id` int(11) NOT NULL,
  `level` int(11) NOT NULL,
  `codeword` varchar(100) NOT NULL,
  PRIMARY KEY (`event_id`,`level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingo_level_overrides` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `submission_id` int(11) NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_level_override` (`event_id`,`submission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_rules` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `rules` mediumtext NOT NULL,
  `saved_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_rules_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingo_signups` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `user_id` bigint(20) DEFAULT NULL,
  `rsn` varchar(50) DEFAULT NULL,
  `sheet_rsn` varchar(50) DEFAULT NULL,
  `hours` varchar(50) DEFAULT NULL,
  `captain` varchar(50) DEFAULT NULL,
  `signed_at` varchar(50) DEFAULT NULL,
  `details` text,
  `pick_no` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_signup_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `bingo_team_icons` (
  `team_id` int(11) NOT NULL,
  `icon` text NOT NULL,
  PRIMARY KEY (`team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_team_members` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `team_id` int(11) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `bingo_id` int(11) NOT NULL,
  `rsn` varchar(35) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `team_id` (`team_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `bingo_team_members_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `bingo_teams` (`id`),
  CONSTRAINT `bingo_team_members_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `sanity2`.`users` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_teams` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `captain_userid` bigint(20) NOT NULL,
  `cocaptain_userid` bigint(20) DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  KEY `event_id` (`event_id`),
  KEY `captain_userid` (`captain_userid`),
  KEY `cocaptain_userid` (`cocaptain_userid`),
  CONSTRAINT `bingo_teams_ibfk_1` FOREIGN KEY (`event_id`) REFERENCES `bingo_events` (`id`),
  CONSTRAINT `bingo_teams_ibfk_2` FOREIGN KEY (`captain_userid`) REFERENCES `sanity2`.`users` (`userId`),
  CONSTRAINT `bingo_teams_ibfk_3` FOREIGN KEY (`cocaptain_userid`) REFERENCES `sanity2`.`users` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_tile_completion` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tile_id` int(11) NOT NULL,
  `team_id` int(11) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `submission_id` int(11) DEFAULT NULL,
  `completion_date` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `tile_id` (`tile_id`),
  KEY `team_id` (`team_id`),
  KEY `user_id` (`user_id`),
  KEY `submission_id` (`submission_id`),
  CONSTRAINT `bingo_tile_completion_ibfk_1` FOREIGN KEY (`tile_id`) REFERENCES `bingo_tiles` (`id`),
  CONSTRAINT `bingo_tile_completion_ibfk_2` FOREIGN KEY (`team_id`) REFERENCES `bingo_teams` (`id`),
  CONSTRAINT `bingo_tile_completion_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `sanity2`.`users` (`userId`),
  CONSTRAINT `bingo_tile_completion_ibfk_4` FOREIGN KEY (`submission_id`) REFERENCES `sanity2`.`submissions` (`Id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_tile_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `eventId` int(11) DEFAULT NULL,
  `dropName` varchar(100) DEFAULT NULL,
  `tileId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_tiles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `board_id` int(11) NOT NULL,
  `position` int(11) NOT NULL,
  `task_name` varchar(255) NOT NULL,
  `description` text,
  `points` int(11) NOT NULL,
  `tileType` varchar(255) DEFAULT NULL,
  `dropOrPointReq` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `board_id` (`board_id`),
  CONSTRAINT `bingo_tiles_ibfk_1` FOREIGN KEY (`board_id`) REFERENCES `bingo_boards` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `bingo_wom_sync_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) DEFAULT NULL,
  `finished_at` datetime DEFAULT NULL,
  `status` varchar(20) DEFAULT NULL,
  `message` text,
  `players` int(11) DEFAULT '0',
  `cells` int(11) DEFAULT '0',
  `added_bosses` int(11) DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `checklists` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `data` longtext NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `clog_item_aliases` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_name` varchar(120) NOT NULL,
  `alias` varchar(120) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_alias` (`alias`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `clog_rsn_kc` (
  `rsn` varchar(64) NOT NULL,
  `kc_json` text NOT NULL,
  `fetched_at` datetime NOT NULL,
  PRIMARY KEY (`rsn`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `clog_seeded_items` (
  `item_name` varchar(120) NOT NULL,
  PRIMARY KEY (`item_name`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `sanitymoneygrab` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `sanitymoneygrab`;

CREATE TABLE `moneygrab_boss_ehb` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `boss` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ehb` decimal(10,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss` (`event_id`,`boss`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_boss_images` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `boss_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_boss` (`boss_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_event_bosses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `boss_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `wom_metric` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss` (`event_id`,`boss_name`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_event_drops` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `boss_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `item_name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `point_value` int(11) NOT NULL DEFAULT '0',
  `ge_value` int(11) DEFAULT NULL,
  `ge_low` int(11) DEFAULT NULL,
  `ge_high` int(11) DEFAULT NULL,
  `wiki_item_id` int(11) DEFAULT NULL,
  `ge_updated_at` datetime DEFAULT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_boss_item` (`event_id`,`boss_name`,`item_name`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_events` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` datetime DEFAULT NULL,
  `end_date` datetime DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '0',
  `wom_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_submission_links` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `submission_id` int(11) NOT NULL,
  `drop_id` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_submission` (`submission_id`),
  KEY `idx_event` (`event_id`),
  KEY `idx_drop` (`drop_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_team_members` (
  `team_id` int(11) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `event_id` int(11) NOT NULL,
  `rsn` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`team_id`,`user_id`),
  KEY `idx_event` (`event_id`),
  KEY `idx_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `moneygrab_teams` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `event_id` int(11) NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `captain_userid` bigint(20) DEFAULT NULL,
  `cocaptain_userid` bigint(20) DEFAULT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_event` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `dicerollbingo` /*!40100 DEFAULT CHARACTER SET latin1 */;

USE `dicerollbingo`;

CREATE TABLE `rolls` (
  `rollId` int(11) NOT NULL AUTO_INCREMENT,
  `teamName` varchar(100) DEFAULT NULL,
  `diceRoll` int(11) DEFAULT NULL,
  `startTile` int(11) DEFAULT NULL,
  `endTile` int(11) DEFAULT NULL,
  `tileDone` binary(1) DEFAULT '0' COMMENT 'true or false',
  `dropId` varchar(200) DEFAULT NULL COMMENT 'set dropid from submissionms table',
  `dropAmountReceived` int(11) DEFAULT '0',
  `timestamp` datetime DEFAULT NULL,
  PRIMARY KEY (`rollId`),
  KEY `teamName_idx` (`teamName`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `teamColor` (
  `teamName` varchar(100) DEFAULT NULL,
  `color` varchar(100) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `teamTable` (
  `teamName` varchar(40) DEFAULT NULL,
  `teamMemberIds` varchar(400) DEFAULT NULL,
  `position` int(11) DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `tiles` (
  `tileId` int(11) DEFAULT NULL,
  `tileType` varchar(100) DEFAULT NULL COMMENT 'drop, snake or ladder',
  `targetTile` int(11) DEFAULT NULL COMMENT 'if snake/ladder',
  `bossName` varchar(200) DEFAULT NULL COMMENT 'text for display',
  `dropDescription` varchar(200) DEFAULT NULL COMMENT 'text for display',
  `dropAmountReq` int(11) DEFAULT NULL COMMENT 'track multidrop tiles',
  `dropItems` varchar(300) DEFAULT NULL COMMENT 'dropN names for bot'
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `tilesBackup` (
  `tileId` int(11) DEFAULT NULL,
  `tileType` varchar(100) DEFAULT NULL COMMENT 'drop, snake or ladder',
  `targetTile` int(11) DEFAULT NULL COMMENT 'if snake/ladder',
  `bossName` varchar(200) DEFAULT NULL COMMENT 'text for display',
  `dropDescription` varchar(200) DEFAULT NULL COMMENT 'text for display',
  `dropAmountReq` int(11) DEFAULT NULL COMMENT 'track multidrop tiles',
  `dropItems` varchar(300) DEFAULT NULL COMMENT 'dropN names for bot'
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

CREATE TABLE `wrapped_copies` (
  `year` smallint(6) NOT NULL,
  `name` varchar(50) NOT NULL,
  `saved_at` bigint(20) NOT NULL,
  `data` mediumblob NOT NULL,
  PRIMARY KEY (`year`,`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

