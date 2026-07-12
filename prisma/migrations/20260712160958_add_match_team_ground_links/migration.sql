-- AlterTable
ALTER TABLE `crickhub_matches_matches` ADD COLUMN `ground_id` INTEGER NULL,
    ADD COLUMN `team_a_id` INTEGER NULL,
    ADD COLUMN `team_b_id` INTEGER NULL;

-- CreateTable
CREATE TABLE `crickhub_grounds_grounds` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `contact_phone` VARCHAR(20) NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `crickhub_matches_matches` ADD CONSTRAINT `crickhub_matches_matches_team_a_id_fkey` FOREIGN KEY (`team_a_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_matches_matches` ADD CONSTRAINT `crickhub_matches_matches_team_b_id_fkey` FOREIGN KEY (`team_b_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_matches_matches` ADD CONSTRAINT `crickhub_matches_matches_ground_id_fkey` FOREIGN KEY (`ground_id`) REFERENCES `crickhub_grounds_grounds`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_grounds_grounds` ADD CONSTRAINT `crickhub_grounds_grounds_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
