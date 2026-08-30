CREATE TABLE `crickhub_tournaments_fixtures` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `tournament_id` INTEGER NOT NULL,
  `team_a_id` INTEGER NOT NULL,
  `team_b_id` INTEGER NOT NULL,
  `scheduled_at` DATETIME(3) NULL,
  `status` ENUM('SCHEDULED', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'SCHEDULED',
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `crickhub_matches_matches` ADD COLUMN `fixture_id` INTEGER NULL;
CREATE UNIQUE INDEX `crickhub_matches_matches_fixture_id_key` ON `crickhub_matches_matches`(`fixture_id`);
ALTER TABLE `crickhub_tournaments_fixtures` ADD CONSTRAINT `crickhub_tournaments_fixtures_tournament_id_fkey` FOREIGN KEY (`tournament_id`) REFERENCES `crickhub_tournaments_tournaments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `crickhub_tournaments_fixtures` ADD CONSTRAINT `crickhub_tournaments_fixtures_team_a_id_fkey` FOREIGN KEY (`team_a_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `crickhub_tournaments_fixtures` ADD CONSTRAINT `crickhub_tournaments_fixtures_team_b_id_fkey` FOREIGN KEY (`team_b_id`) REFERENCES `crickhub_teams_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `crickhub_matches_matches` ADD CONSTRAINT `crickhub_matches_matches_fixture_id_fkey` FOREIGN KEY (`fixture_id`) REFERENCES `crickhub_tournaments_fixtures`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
