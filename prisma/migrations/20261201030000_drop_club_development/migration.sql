-- Drops the Club Development & Assessment portal's tables.
--
-- The portal itself went in the commit before this one: the routes, the
-- libraries, the components, the seeds and the thirteen models. This is the
-- database catching up, and it is the half that cannot be undone — 48 real
-- Football Queensland clubs, 52 ambassador portfolios and some 2,900 assessor
-- scores go with it. Blake asked for the tables dropped rather than left
-- standing (2026-12-01), having been shown what that costs.
--
-- Three things worth knowing before reading the SQL.
--
-- 1. Twenty-five tables, not thirteen. Thirteen is the count of top-level
--    models; the rest are the catalogue and the structure survey hanging off
--    them (SubCriterion, StructureRole and its standards and requirements,
--    Qualification, Tier) plus the implicit `_CriterionToTier` join table.
--
-- 2. `Upload` and `User` are rebuilt rather than altered, because SQLite's
--    ALTER TABLE cannot drop a column with a foreign key on it. Every row is
--    carried across; what goes is four columns —
--    `Upload.staffMemberId`, `Upload.nonNegotiableResultId`, `User.cdu` and
--    `User.assesses`.
--
-- 3. The evidence files are deleted first, and on purpose. This app stores
--    uploads as rows, so a club's staff qualification certificates and its
--    Non-Negotiable attachments are blobs in `Upload`. Dropping the tables
--    alone would leave them there with nothing pointing at them: unreachable
--    by any route, invisible on any page, and still real people's credentials
--    sitting in the database. They are club development data and they go with
--    the rest of it. This runs before the rebuild because the rebuilt table
--    has no columns left to find them by.
--
-- `User` rows whose role is CLUB or ASSESSOR are NOT touched. They are
-- accounts, not assessments, and the `Role` enum still lists both values for
-- that reason — see the note on `Role` in `prisma/schema.prisma`.

-- DeleteClubDevelopmentEvidence
DELETE FROM "Upload" WHERE "staffMemberId" IS NOT NULL OR "nonNegotiableResultId" IS NOT NULL;

-- DropIndex
DROP INDEX "AreaNote_assessmentId_domain_area_key";

-- DropIndex
DROP INDEX "AreaNote_assessmentId_idx";

-- DropIndex
DROP INDEX "AssessorScore_assessmentId_assessorId_criterionId_key";

-- DropIndex
DROP INDEX "AssessorScore_assessorId_idx";

-- DropIndex
DROP INDEX "AssessorScore_assessmentId_idx";

-- DropIndex
DROP INDEX "Club_tierId_idx";

-- DropIndex
DROP INDEX "Club_zone_idx";

-- DropIndex
DROP INDEX "Club_slug_key";

-- DropIndex
DROP INDEX "ClubAmbassador_userId_idx";

-- DropIndex
DROP INDEX "ClubAmbassador_clubId_userId_key";

-- DropIndex
DROP INDEX "ClubAssessment_clubId_cycleId_key";

-- DropIndex
DROP INDEX "ClubAssessment_tierId_idx";

-- DropIndex
DROP INDEX "ClubAssessment_poolId_idx";

-- DropIndex
DROP INDEX "ClubAssessment_status_idx";

-- DropIndex
DROP INDEX "ClubAssessment_cycleId_idx";

-- DropIndex
DROP INDEX "ClubMembership_userId_clubId_key";

-- DropIndex
DROP INDEX "ClubMembership_clubId_idx";

-- DropIndex
DROP INDEX "ClubMetric_assessmentId_key_key";

-- DropIndex
DROP INDEX "Criterion_domain_idx";

-- DropIndex
DROP INDEX "Criterion_code_key";

-- DropIndex
DROP INDEX "CriterionAssignment_poolId_criterionId_assessorId_key";

-- DropIndex
DROP INDEX "CriterionAssignment_poolId_criterionId_slot_key";

-- DropIndex
DROP INDEX "CriterionAssignment_criterionId_idx";

-- DropIndex
DROP INDEX "CriterionAssignment_assessorId_idx";

-- DropIndex
DROP INDEX "Cycle_year_key";

-- DropIndex
DROP INDEX "FinalScore_assessmentId_criterionId_key";

-- DropIndex
DROP INDEX "FinalScore_assessmentId_idx";

-- DropIndex
DROP INDEX "NonNegotiable_code_key";

-- DropIndex
DROP INDEX "NonNegotiableResult_assessmentId_nonNegotiableId_key";

-- DropIndex
DROP INDEX "NonNegotiableResult_assessmentId_idx";

-- DropIndex
DROP INDEX "Pool_cycleId_name_key";

-- DropIndex
DROP INDEX "Qualification_code_key";

-- DropIndex
DROP INDEX "ReviewItem_requestId_idx";

-- DropIndex
DROP INDEX "ReviewItem_requestId_criterionId_key";

-- DropIndex
DROP INDEX "ReviewRequest_status_idx";

-- DropIndex
DROP INDEX "ReviewRequest_assessmentId_key";

-- DropIndex
DROP INDEX "ScoreEvidence_scoreId_subCriterionId_key";

-- DropIndex
DROP INDEX "ScoreEvidence_subCriterionId_idx";

-- DropIndex
DROP INDEX "StaffMember_assessmentId_idx";

-- DropIndex
DROP INDEX "StructureEntry_assessmentId_idx";

-- DropIndex
DROP INDEX "StructureEntry_assessmentId_roleId_key";

-- DropIndex
DROP INDEX "StructureRole_code_key";

-- DropIndex
DROP INDEX "StructureRoleRequirement_standardId_roleId_key";

-- DropIndex
DROP INDEX "StructureStandard_cycleId_shield_key";

-- DropIndex
DROP INDEX "SubCriterion_criterionId_idx";

-- DropIndex
DROP INDEX "Tier_code_key";

-- DropIndex
DROP INDEX "_CriterionToTier_B_index";

-- DropIndex
DROP INDEX "_CriterionToTier_AB_unique";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "AreaNote";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "AssessorScore";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Club";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ClubAmbassador";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ClubAssessment";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ClubMembership";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ClubMetric";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Criterion";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "CriterionAssignment";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Cycle";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "FinalScore";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "NonNegotiable";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "NonNegotiableResult";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Pool";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Qualification";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ReviewItem";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ReviewRequest";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ScoreEvidence";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StaffMember";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StructureEntry";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StructureRole";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StructureRoleRequirement";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StructureStandard";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SubCriterion";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Tier";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "_CriterionToTier";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Upload" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BLOB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submissionId" TEXT,
    "supportAttemptId" TEXT,
    CONSTRAINT "Upload_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Upload_supportAttemptId_fkey" FOREIGN KEY ("supportAttemptId") REFERENCES "SupportAttempt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Upload" ("createdAt", "data", "filename", "id", "mimeType", "size", "submissionId", "supportAttemptId") SELECT "createdAt", "data", "filename", "id", "mimeType", "size", "submissionId", "supportAttemptId" FROM "Upload";
DROP TABLE "Upload";
ALTER TABLE "new_Upload" RENAME TO "Upload";
CREATE INDEX "Upload_submissionId_idx" ON "Upload"("submissionId");
CREATE INDEX "Upload_supportAttemptId_idx" ON "Upload"("supportAttemptId");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "title" TEXT,
    "role" TEXT NOT NULL DEFAULT 'COACH',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "photoId" TEXT,
    "faNumber" TEXT,
    CONSTRAINT "User_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Upload" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_User" ("active", "createdAt", "email", "faNumber", "id", "name", "photoId", "role", "title") SELECT "active", "createdAt", "email", "faNumber", "id", "name", "photoId", "role", "title" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_photoId_key" ON "User"("photoId");
CREATE UNIQUE INDEX "User_faNumber_key" ON "User"("faNumber");
CREATE INDEX "User_role_idx" ON "User"("role");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
