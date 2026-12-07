-- ============================================================================
-- ISOSENTINEL Cyber Security Academy — MySQL 8.0 / MariaDB Schema
-- Compatible with InfinityFree MySQL / MariaDB (InnoDB + utf8mb4_unicode_ci)
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` VARCHAR(64) NOT NULL,
  `version` INT NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `appliedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `uid` VARCHAR(128) NOT NULL,
  `fullName` VARCHAR(160) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `passwordHash` VARCHAR(255) NOT NULL,
  `photoURL` TEXT NOT NULL,
  `role` VARCHAR(40) NOT NULL DEFAULT 'admin',
  `accountStatus` VARCHAR(32) NOT NULL DEFAULT 'active',
  `bio` TEXT NOT NULL,
  `adminNotes` TEXT NOT NULL,
  `enrolledCourseIds` LONGTEXT NOT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  `lastLoginAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`uid`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admins` (
  `uid` VARCHAR(128) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `fullName` VARCHAR(160) NOT NULL,
  `role` VARCHAR(40) NOT NULL DEFAULT 'admin',
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `createdBy` VARCHAR(128) NOT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`uid`),
  KEY `idx_admins_status` (`status`),
  CONSTRAINT `fk_admins_user` FOREIGN KEY (`uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bootstrap_config` (
  `id` VARCHAR(64) NOT NULL,
  `initialized` TINYINT(1) NOT NULL DEFAULT 0,
  `firstAdminUid` VARCHAR(128) DEFAULT NULL,
  `firstAdminEmail` VARCHAR(191) DEFAULT NULL,
  `lockedAt` VARCHAR(40) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(140) NOT NULL,
  `slug` VARCHAR(140) NOT NULL,
  `description` TEXT NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'Shield',
  `imageUrl` TEXT NOT NULL,
  `color` VARCHAR(40) NOT NULL DEFAULT 'cyber-cyan',
  `displayOrder` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_categories_status_order` (`status`, `displayOrder`),
  KEY `idx_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `courses` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(180) NOT NULL,
  `shortDescription` TEXT NOT NULL,
  `description` MEDIUMTEXT NOT NULL,
  `categoryIds` LONGTEXT NOT NULL,
  `thumbnailUrl` TEXT NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'Shield',
  `difficulty` VARCHAR(40) NOT NULL DEFAULT 'Beginner',
  `instructorId` VARCHAR(128) NOT NULL DEFAULT '',
  `instructorName` VARCHAR(120) NOT NULL DEFAULT '',
  `learningObjectives` LONGTEXT NOT NULL,
  `prerequisites` LONGTEXT NOT NULL,
  `estimatedDuration` VARCHAR(80) NOT NULL DEFAULT '4 Hours',
  `language` VARCHAR(60) NOT NULL DEFAULT 'English',
  `displayOrder` INT NOT NULL DEFAULT 0,
  `seoTitle` VARCHAR(160) NOT NULL DEFAULT '',
  `seoDescription` VARCHAR(320) NOT NULL DEFAULT '',
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `publishedAt` VARCHAR(40) DEFAULT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_courses_status_order` (`status`, `displayOrder`),
  KEY `idx_courses_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lessons` (
  `id` VARCHAR(128) NOT NULL,
  `courseId` VARCHAR(128) NOT NULL DEFAULT '',
  `categoryId` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `subtitle` VARCHAR(240) NOT NULL DEFAULT '',
  `slug` VARCHAR(180) NOT NULL,
  `description` TEXT NOT NULL,
  `introHTML` LONGTEXT NOT NULL,
  `coverImage` TEXT NOT NULL,
  `difficulty` VARCHAR(40) NOT NULL DEFAULT 'Intermediate',
  `seoDescription` VARCHAR(320) NOT NULL DEFAULT '',
  `relatedLessonIds` LONGTEXT NOT NULL,
  `contentJSON` LONGTEXT NOT NULL,
  `sanitizedContentHTML` LONGTEXT NOT NULL,
  `attachments` LONGTEXT NOT NULL,
  `videoReferences` LONGTEXT NOT NULL,
  `learningObjectives` LONGTEXT NOT NULL,
  `lessonOrder` INT NOT NULL DEFAULT 0,
  `estimatedDuration` VARCHAR(60) NOT NULL DEFAULT '25 mins',
  `tags` LONGTEXT NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'Terminal',
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `authorId` VARCHAR(128) NOT NULL DEFAULT '',
  `authorName` VARCHAR(120) NOT NULL DEFAULT '',
  `publishedAt` VARCHAR(40) DEFAULT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lessons_status_order` (`status`, `lessonOrder`),
  KEY `idx_lessons_category` (`categoryId`),
  KEY `idx_lessons_slug` (`slug`),
  KEY `idx_lessons_updated` (`updatedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subtopics` (
  `id` VARCHAR(128) NOT NULL,
  `lessonId` VARCHAR(128) NOT NULL,
  `parentSubtopicId` VARCHAR(128) DEFAULT NULL,
  `title` VARCHAR(200) NOT NULL,
  `slug` VARCHAR(180) NOT NULL,
  `description` TEXT NOT NULL,
  `contentJSON` LONGTEXT NOT NULL,
  `sanitizedContentHTML` LONGTEXT NOT NULL,
  `icon` VARCHAR(60) NOT NULL DEFAULT 'FileText',
  `attachments` LONGTEXT NOT NULL,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `publishedAt` VARCHAR(40) DEFAULT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_subtopics_lesson` (`lessonId`, `sortOrder`),
  KEY `idx_subtopics_parent` (`parentSubtopicId`, `sortOrder`),
  KEY `idx_subtopics_status` (`status`),
  KEY `idx_subtopics_slug` (`lessonId`, `slug`),
  CONSTRAINT `fk_subtopics_lesson` FOREIGN KEY (`lessonId`) REFERENCES `lessons` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_subtopics_parent` FOREIGN KEY (`parentSubtopicId`) REFERENCES `subtopics` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `content_versions` (
  `id` VARCHAR(128) NOT NULL,
  `entityType` VARCHAR(32) NOT NULL,
  `entityId` VARCHAR(128) NOT NULL,
  `versionNumber` INT NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `subtitle` VARCHAR(240) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `introHTML` LONGTEXT NOT NULL,
  `sanitizedContentHTML` LONGTEXT NOT NULL,
  `contentJSON` LONGTEXT NOT NULL,
  `attachments` LONGTEXT NOT NULL,
  `metadataSnapshot` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `changeSummary` VARCHAR(240) NOT NULL DEFAULT '',
  `createdBy` VARCHAR(128) NOT NULL DEFAULT '',
  `createdByEmail` VARCHAR(191) NOT NULL DEFAULT '',
  `createdAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_content_versions_entity` (`entityType`, `entityId`, `versionNumber`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `videos` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `courseId` VARCHAR(128) NOT NULL DEFAULT '',
  `categoryId` VARCHAR(128) NOT NULL DEFAULT '',
  `videoUrl` TEXT NOT NULL,
  `storagePath` VARCHAR(500) NOT NULL DEFAULT '',
  `thumbnailUrl` TEXT NOT NULL,
  `duration` VARCHAR(40) NOT NULL DEFAULT '10:00',
  `tags` LONGTEXT NOT NULL,
  `displayOrder` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_videos_status_order` (`status`, `displayOrder`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `media` (
  `id` VARCHAR(128) NOT NULL,
  `fileName` VARCHAR(255) NOT NULL,
  `originalName` VARCHAR(255) NOT NULL DEFAULT '',
  `storagePath` VARCHAR(500) NOT NULL DEFAULT '',
  `downloadURL` TEXT NOT NULL,
  `mimeType` VARCHAR(120) NOT NULL,
  `size` BIGINT NOT NULL DEFAULT 0,
  `folder` VARCHAR(40) NOT NULL DEFAULT 'cms-media',
  `sourceType` VARCHAR(20) NOT NULL DEFAULT 'upload',
  `externalProvider` VARCHAR(60) NOT NULL DEFAULT '',
  `uploadedBy` VARCHAR(128) NOT NULL DEFAULT '',
  `createdAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_media_folder` (`folder`, `createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessments` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `courseId` VARCHAR(128) NOT NULL DEFAULT '',
  `lessonId` VARCHAR(128) NOT NULL DEFAULT '',
  `difficulty` VARCHAR(40) NOT NULL DEFAULT 'Intermediate',
  `duration` INT NOT NULL DEFAULT 20,
  `passingScore` INT NOT NULL DEFAULT 70,
  `maximumAttempts` INT NOT NULL DEFAULT 5,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_assessments_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_questions` (
  `id` VARCHAR(128) NOT NULL,
  `assessmentId` VARCHAR(128) NOT NULL,
  `question` TEXT NOT NULL,
  `questionType` VARCHAR(40) NOT NULL DEFAULT 'multiple_choice',
  `options` LONGTEXT NOT NULL,
  `correctAnswer` TEXT NOT NULL,
  `explanation` TEXT NOT NULL,
  `points` INT NOT NULL DEFAULT 1,
  `difficulty` VARCHAR(40) NOT NULL DEFAULT 'Intermediate',
  `sortOrder` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `createdAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_assessment_questions_assessment` (`assessmentId`, `sortOrder`),
  CONSTRAINT `fk_questions_assessment` FOREIGN KEY (`assessmentId`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `assessment_attempts` (
  `id` VARCHAR(128) NOT NULL,
  `studentId` VARCHAR(128) NOT NULL,
  `assessmentId` VARCHAR(128) NOT NULL,
  `assessmentTitle` VARCHAR(200) NOT NULL DEFAULT '',
  `submittedAnswers` LONGTEXT NOT NULL,
  `score` INT NOT NULL DEFAULT 0,
  `percentage` INT NOT NULL DEFAULT 0,
  `passed` TINYINT(1) NOT NULL DEFAULT 0,
  `attemptNumber` INT NOT NULL DEFAULT 1,
  `timeTaken` INT NOT NULL DEFAULT 0,
  `submittedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_assessment_attempts_assessment` (`assessmentId`, `submittedAt`),
  KEY `idx_assessment_attempts_student` (`studentId`, `assessmentId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_progress` (
  `id` VARCHAR(128) NOT NULL,
  `studentId` VARCHAR(128) NOT NULL,
  `courseId` VARCHAR(128) NOT NULL DEFAULT '',
  `completedLessonIds` LONGTEXT NOT NULL,
  `passedAssessmentIds` LONGTEXT NOT NULL,
  `lastAccessedAt` VARCHAR(40) NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_student_progress_updated` (`updatedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `certificates` (
  `id` VARCHAR(128) NOT NULL,
  `certificateId` VARCHAR(128) NOT NULL,
  `studentId` VARCHAR(128) NOT NULL,
  `courseId` VARCHAR(128) NOT NULL DEFAULT '',
  `assessmentId` VARCHAR(128) NOT NULL DEFAULT '',
  `studentName` VARCHAR(160) NOT NULL,
  `courseTitle` VARCHAR(200) NOT NULL,
  `score` INT NOT NULL DEFAULT 0,
  `issueDate` VARCHAR(40) NOT NULL,
  `verificationStatus` VARCHAR(32) NOT NULL DEFAULT 'verified',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_certificates_cert_id` (`certificateId`),
  KEY `idx_certificates_issue_date` (`issueDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `contact_messages` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `subject` VARCHAR(160) NOT NULL DEFAULT 'General Inquiry',
  `message` TEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'unread',
  `createdAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_contact_created` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(128) NOT NULL,
  `recipientId` VARCHAR(128) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `message` TEXT NOT NULL,
  `type` VARCHAR(32) NOT NULL DEFAULT 'info',
  `read` TINYINT(1) NOT NULL DEFAULT 0,
  `createdAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_created` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` VARCHAR(128) NOT NULL,
  `actorId` VARCHAR(128) NOT NULL,
  `actorEmail` VARCHAR(191) NOT NULL DEFAULT '',
  `action` VARCHAR(120) NOT NULL,
  `resourceType` VARCHAR(80) NOT NULL,
  `resourceId` VARCHAR(128) NOT NULL DEFAULT '',
  `details` TEXT NOT NULL,
  `createdAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_activity_logs_created` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `site_settings` (
  `id` VARCHAR(64) NOT NULL,
  `data` LONGTEXT NOT NULL,
  `updatedAt` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rate_limits` (
  `rate_key` VARCHAR(191) NOT NULL,
  `hit_count` INT NOT NULL DEFAULT 1,
  `reset_at` BIGINT NOT NULL,
  PRIMARY KEY (`rate_key`),
  KEY `idx_rate_limits_reset` (`reset_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
