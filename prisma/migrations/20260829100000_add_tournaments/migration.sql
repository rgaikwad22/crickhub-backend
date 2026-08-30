CREATE TABLE `crickhub_tournaments_tournaments` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `organizer_id` INTEGER NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `format` ENUM('LEAGUE', 'KNOCKOUT') NOT NULL DEFAULT 'LEAGUE',
  `status` ENUM('DRAFT', 'ACTIVE', 'COMPLETED') NOT NULL DEFAULT 'DRAFT',
  `start_date` DATETIME(3) NULL,
  `description` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `crickhub_tournaments_teams` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `tournament_id` INTEGER NOT NULL,
  `team_id` INTEGER NOT NULL,
  UNIQUE INDEX `crickhub_tournaments_teams_tournament_id_team_id_key`(`tournament_id`, `team_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `crickhub_tournaments_tournaments` ADD CONSTRAINT `crickhub_tournaments_tournaments_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `crickhub_auth_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `crickhub_tournaments_teams` ADD CONSTRAINT `crickhub_tournaments_teams_tournament_id_fkey` FOREIGN KEY (`tournament_id`) REFERENCES `crickhub_tournaments_tournaments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `crickhub_tournaments_teams` ADD CONSTRAINT `crickhub_tournaments_teams_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
