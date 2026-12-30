-- Changes the PB pictures from Backblaze to Cloudflare R2.
-- Run this only after the new bot is live and the last copy to R2 is done.
-- Run the steps one by one and look at the answer of each step.

-- Step 1: look. Shows how many links there are. The number is higher than on the website,
-- because declined and waiting PBs count too.
SELECT COUNT(*) AS backblaze_links
FROM sanity2.personalbests
WHERE imageUrl LIKE 'https://f005.backblazeb2.com/file/sanityimages/%';

-- Step 2: backup of the old links, in a new table
CREATE TABLE sanity2.personalbests_old_links AS
SELECT submissionId, imageUrl
FROM sanity2.personalbests
WHERE imageUrl LIKE 'https://f005.backblazeb2.com/file/sanityimages/%';

-- Must be the same number as step 1
SELECT COUNT(*) AS saved_links FROM sanity2.personalbests_old_links;

-- Step 3: change the links. "submissionId > 0" is there for the safe mode of MySQL Workbench.
UPDATE sanity2.personalbests
SET imageUrl = REPLACE(imageUrl, 'https://f005.backblazeb2.com/file/sanityimages/', 'https://sanity-images.sanityosrs.workers.dev/')
WHERE imageUrl LIKE 'https://f005.backblazeb2.com/file/sanityimages/%' AND submissionId > 0;
COMMIT;

-- Step 4: check. The first number must be 0, the second at least the number of step 1.
SELECT SUM(imageUrl LIKE 'https://f005.backblazeb2.com/%') AS still_backblaze,
       SUM(imageUrl LIKE 'https://sanity-images.sanityosrs.workers.dev/%') AS on_r2
FROM sanity2.personalbests;


-- UNDO, only when something is wrong: puts the old links back. PBs from after the change stay as they are.
-- UPDATE sanity2.personalbests p
-- JOIN sanity2.personalbests_old_links o ON o.submissionId = p.submissionId
-- SET p.imageUrl = o.imageUrl
-- WHERE p.submissionId > 0;
-- COMMIT;

-- Clean up, some weeks later when everything works:
-- DROP TABLE sanity2.personalbests_old_links;
