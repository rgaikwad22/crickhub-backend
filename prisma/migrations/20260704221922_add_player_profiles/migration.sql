-- CreateTable
CREATE TABLE `crickhub_players_profiles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `batting_style` ENUM('RIGHT_HANDED', 'LEFT_HANDED') NOT NULL DEFAULT 'RIGHT_HANDED',
    `bowling_style` ENUM('NONE', 'RIGHT_ARM_FAST', 'RIGHT_ARM_MEDIUM', 'RIGHT_ARM_SPIN', 'LEFT_ARM_FAST', 'LEFT_ARM_MEDIUM', 'LEFT_ARM_SPIN') NOT NULL DEFAULT 'NONE',
    `playing_role` ENUM('BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER') NOT NULL DEFAULT 'BATTER',
    `date_of_birth` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `crickhub_players_profiles_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `crickhub_players_profiles` ADD CONSTRAINT `crickhub_players_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
