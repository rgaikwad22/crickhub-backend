-- Player snapshots preserve the roster that actually appeared in a match.
CREATE TABLE `crickhub_matches_players` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `match_id` INTEGER NOT NULL,
    `user_id` INTEGER NULL,
    `side` CHAR(1) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `crickhub_matches_players_match_id_side_name_key`(`match_id`, `side`, `name`),
    INDEX `crickhub_matches_players_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Every scoring action is retained as an immutable delivery ledger.
CREATE TABLE `crickhub_matches_deliveries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `match_id` INTEGER NOT NULL,
    `innings` INTEGER NOT NULL,
    `sequence` INTEGER NOT NULL,
    `over_number` INTEGER NOT NULL,
    `ball_in_over` INTEGER NOT NULL,
    `striker_name` VARCHAR(100) NOT NULL,
    `striker_user_id` INTEGER NULL,
    `bowler_name` VARCHAR(100) NOT NULL,
    `bowler_user_id` INTEGER NULL,
    `type` VARCHAR(20) NOT NULL,
    `runs_off_bat` INTEGER NOT NULL DEFAULT 0,
    `extras` INTEGER NOT NULL DEFAULT 0,
    `bowler_runs` INTEGER NOT NULL DEFAULT 0,
    `is_legal` BOOLEAN NOT NULL,
    `dismissal` VARCHAR(30) NULL,
    `is_wicket` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `crickhub_matches_deliveries_match_id_innings_sequence_key`(`match_id`, `innings`, `sequence`),
    INDEX `crickhub_matches_deliveries_striker_user_id_idx`(`striker_user_id`),
    INDEX `crickhub_matches_deliveries_bowler_user_id_idx`(`bowler_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `crickhub_matches_players` ADD CONSTRAINT `crickhub_matches_players_match_id_fkey`
  FOREIGN KEY (`match_id`) REFERENCES `crickhub_matches_matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `crickhub_matches_deliveries` ADD CONSTRAINT `crickhub_matches_deliveries_match_id_fkey`
  FOREIGN KEY (`match_id`) REFERENCES `crickhub_matches_matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
