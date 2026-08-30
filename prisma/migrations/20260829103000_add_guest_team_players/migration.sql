ALTER TABLE `crickhub_teams_members` MODIFY `user_id` INTEGER NULL;
ALTER TABLE `crickhub_teams_members` ADD COLUMN `player_name` VARCHAR(100) NULL;
ALTER TABLE `crickhub_teams_members` ADD COLUMN `email` VARCHAR(150) NULL;
