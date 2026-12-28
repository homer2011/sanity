-- Sanmas 2026 challenge table
-- NOTE: the bot also creates this table and seeds the challenges automatically on load.
-- This file is for manual setup / reset / reference. It is idempotent (safe to re-run).

CREATE TABLE IF NOT EXISTS sanity2.sanmaschallenges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    challenge_name VARCHAR(255) NOT NULL,
    bonus_points VARCHAR(255) NOT NULL,
    used TINYINT NOT NULL DEFAULT 0,
    priority INT NOT NULL DEFAULT 0,
    day_number INT DEFAULT NULL,
    thread_id BIGINT DEFAULT NULL,
    posted_date DATETIME DEFAULT NULL,
    UNIQUE KEY uk_sanmas_name (challenge_name)
);

-- If you already created the table before the priority column existed, run just this:
-- ALTER TABLE sanity2.sanmaschallenges ADD COLUMN priority INT NOT NULL DEFAULT 0;

INSERT IGNORE INTO sanity2.sanmaschallenges (challenge_name, bonus_points) VALUES
('Corrupted Gauntlet Completion', 'Slowest Time'),
('15 Deep Delves', 'Deepest Delve'),
('Bloodied Blows Contract Completion', 'Fastest Time'),
('Awakened Vardorvis Completion', 'Fastest Time'),
('PK Kill (5m Gear Setup Max)', 'Highest GP Kill'),
('Any Zulrah Unique', 'First to Submit'),
('500 Invocation TOA Completion', 'Lowest Value Chest Loot'),
('Solo CM Completion', 'Highest Value Chest Loot'),
('2020 Setup Trio TOB Completion', 'Fastest Time'),
('416 Trio TOB Completion', 'Fastest Time'),
('Hallowed Sepulchre Levels 1-5 Run', 'Fastest Time'),
('6 Jad Challenge Completion', 'Fastest Time'),
('Vorkath Fremmenik Way Kill', 'Fastest Time'),
('WDR Duo TFA Completion', 'Fastest Time'),
('Any 2 GWD Uniques', 'First to Submit'),
('All Praise Zebak Completion', 'Fastest Time'),
('Colosseum Completion (Inventory Given)', 'Fastest Time'),
('Fight Caves Completion (Inventory Given)', 'Fastest Time');
