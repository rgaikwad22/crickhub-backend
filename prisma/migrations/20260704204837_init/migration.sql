-- CreateTable
CREATE TABLE `crickhub_auth_users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('SUPER_ADMIN', 'ORGANIZER', 'TEAM_ADMIN', 'PLAYER', 'SCORER', 'VIEWER') NOT NULL DEFAULT 'VIEWER',
    `phone` VARCHAR(20) NULL,
    `bio` VARCHAR(280) NULL,
    `avatar_url` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `crickhub_auth_users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crickhub_matches_matches` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `team_a` VARCHAR(100) NOT NULL,
    `team_b` VARCHAR(100) NOT NULL,
    `overs` INTEGER NOT NULL,
    `screen` VARCHAR(30) NOT NULL DEFAULT 'toss',
    `state` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crickhub_teams_teams` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `logo_url` VARCHAR(500) NULL,
    `admin_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crickhub_teams_members` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `team_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `role` ENUM('ADMIN', 'CAPTAIN', 'PLAYER') NOT NULL DEFAULT 'PLAYER',
    `status` ENUM('INVITED', 'ACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `jersey_no` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `crickhub_teams_members_team_id_user_id_key`(`team_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `crickhub_matches_matches` ADD CONSTRAINT `crickhub_matches_matches_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_teams_teams` ADD CONSTRAINT `crickhub_teams_teams_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_teams_members` ADD CONSTRAINT `crickhub_teams_members_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crickhub_teams_members` ADD CONSTRAINT `crickhub_teams_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
