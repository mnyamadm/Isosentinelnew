-- ============================================================================
-- ISOSENTINEL Cyber Security Academy — Safe Non-Destructive Initial Seed
-- Uses INSERT IGNORE so existing records are never overwritten.
-- Contains ONLY default platform settings, core categories, and bootstrap flag.
-- ============================================================================

SET NAMES utf8mb4;

INSERT IGNORE INTO `schema_migrations` (`id`, `version`, `description`, `appliedAt`) VALUES
('001_initial_schema', 1, 'Initialize core MySQL tables for ISOSENTINEL LMS and Admin CMS', '2026-01-01T00:00:00.000Z'),
('002_indexes_and_integrity', 2, 'Create query indexes for public publishing, lookups, and audit history', '2026-01-01T00:00:00.000Z'),
('003_topic_studio_subtopics_versions', 3, 'Topic Studio metadata, nested subtopics, and content version history', '2026-01-01T00:00:00.000Z'),
('004_default_core_categories', 4, 'Ensure core ISOSENTINEL categories (Notes, Tutorial Videos, Tutorial Qns) exist', '2026-01-01T00:00:00.000Z');

INSERT IGNORE INTO `bootstrap_config` (`id`, `initialized`, `firstAdminUid`, `firstAdminEmail`, `lockedAt`) VALUES
('adminSetup', 0, NULL, NULL, NULL);

INSERT IGNORE INTO `categories` (`id`, `name`, `slug`, `description`, `icon`, `imageUrl`, `color`, `displayOrder`, `status`, `createdAt`, `updatedAt`) VALUES
('cat_notes', 'Notes', 'notes', 'Structured cybersecurity study notes, technical guides, and reference sheets.', 'BookOpen', '', 'cyber-cyan', 0, 'active', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
('cat_tutorial_videos', 'Tutorial Videos', 'tutorial-videos', 'Step-by-step cybersecurity walkthroughs and lab video demonstrations.', 'Video', '', 'cyber-pink', 1, 'active', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
('cat_tutorial_qns', 'Tutorial Qns', 'tutorial-qns', 'Practice questions, review scenarios, and interactive lab challenges.', 'HelpCircle', '', 'emerald-400', 2, 'active', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

INSERT IGNORE INTO `site_settings` (`id`, `data`, `updatedAt`) VALUES
(
  'public',
  '{"platformName":"ISOSENTINEL","tagline":"Cyber Security Academy","heroHeading":"Master the Art of Cyber Security","heroSubheading":"Access premium learning resources, hands-on tutorials, and real-world scenarios. ISOSENTINEL is your gateway to becoming a professional security expert.","contactEmail":"isosentinel@gmail.com","contactWhatsApp":"+255 626 425 950","headquarters":"Arusha, Tanzania","marqueeText":"Welcome To Cyber Security Platform • ISO-SENTINEL ACADEMY","maintenanceMode":false,"allowStudentRegistration":false,"defaultPassingScore":70,"certificateIssuerTitle":"Director of Academy Intelligence"}',
  '2026-01-01T00:00:00.000Z'
);
