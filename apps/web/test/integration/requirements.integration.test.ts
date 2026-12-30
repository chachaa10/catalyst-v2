import type { Actor } from "@catalyst-v2/core/identity";
import {
  discardRequirementUpload,
  openRequirementTemplate,
  removeRequirementDraft,
  saveRequirementDraft,
  submitRequirement,
  submitRequirementFolder,
} from "@catalyst-v2/core/requirements";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import {
  listStudentRequirementsView,
  readStudentRequirementView,
} from "./requirements-view-support";

const forbiddenStudent = {
  code: "FORBIDDEN",
  message: "The requirements belong to the student account.",
};

const forbiddenFile = {
  code: "FORBIDDEN",
  message: "You can only discard a file you uploaded.",
};

interface BaseSeed {
  readonly actor: Actor;
  readonly adminId: bigint;
  readonly adviser: Actor;
  readonly adviserId: bigint;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly programId: bigint;
  readonly sectionId: bigint;
  readonly termId: bigint;
}

const seedBase = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: institution,
      name: "2026-2027 First Semester",
      semester: "first",
      slug: "2026-1",
      startDate: new Date("2026-08-16"),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: institution,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "bsit",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsit-3a",
      termId: term.id,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@requirements.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Requirements Company",
      slug: "requirements-company",
      source: "employer_registered",
      status: "verified",
    },
  });

  const adviser = await db.user.create({
    data: {
      email: "adviser-requirements@test.local",
      givenName: "Ada",
      institutionId: institution,
      name: "Ada Adviser",
      role: "adviser",
      slug: "adviser-requirements",
      status: "active",
      surname: "Adviser",
    },
  });

  await db.adviserAssignment.create({
    data: {
      adviserId: adviser.id,
      assignedById: BigInt(actor.userId),
      programId: program.id,
      sectionId: section.id,
      slug: "assignment-requirements",
      termId: term.id,
    },
  });

  return {
    actor,
    adminId: BigInt(actor.userId),
    adviser: {
      assignmentId: adviser.slug,
      role: "adviser",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(adviser.id),
    },
    adviserId: adviser.id,
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

interface SeededStudent {
  readonly actor: Actor;
  readonly enrollmentId: bigint;
  readonly id: bigint;
}

const makeStudent = async (
  db: Database,
  base: BaseSeed,
  input: {
    email: string;
    name: string;
    n: number;
    studentCode: string;
    yearLevel?: number;
  }
) => {
  const [givenName, ...rest] = input.name.split(" ");

  const user = await db.user.create({
    data: {
      email: input.email,
      givenName: givenName ?? input.name,
      institutionId: base.institutionId,
      name: input.name,
      role: "student",
      slug: `student-req-${input.n}`,
      status: "active",
      surname: rest.at(-1) ?? input.name,
    },
  });

  await db.studentProfile.create({
    data: { studentId: input.studentCode, userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: base.programId,
      sectionId: base.sectionId,
      slug: `enrollment-req-${input.n}`,
      studentId: user.id,
      termId: base.termId,
      yearLevel: input.yearLevel ?? 3,
    },
  });

  return {
    actor: {
      assignmentId: user.slug,
      role: "student",
      scopeId: base.institutionSlugId,
      scopeType: "institution",
      userId: String(user.id),
    },
    enrollmentId: enrollment.id,
    id: user.id,
  } satisfies SeededStudent;
};

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  input: {
    carryOverMinutes?: number;
    slug: string;
    status?:
      | "active"
      | "cancelled"
      | "completed"
      | "inactive"
      | "pending_deployment"
      | "pending_requirements"
      | "terminated";
    student: SeededStudent;
  }
) => {
  const requestedStatus = input.status ?? "pending_requirements";

  const placement = await db.placement.create({
    data: {
      adviserId: base.adviserId,
      carryOverMinutes: input.carryOverMinutes ?? 0,
      companyId: base.companyId,
      confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
      enrollmentId: input.student.enrollmentId,
      officialStartDate: new Date("2026-08-17"),
      pefThresholdHoursSnapshot: 300,
      positionTitle: "OJT Intern",
      programId: base.programId,
      requiredHoursSnapshot: 300,
      sectionId: base.sectionId,
      slug: input.slug,
      source: "internal",
      status: requestedStatus === "completed" ? "active" : requestedStatus,
      studentId: input.student.id,
    },
  });

  await db.placementMoaCoverage.create({
    data: {
      agreementReference: `MOA-${input.slug}`,
      companyId: base.companyId,
      coveredFrom: new Date("2026-08-17T00:00:00.000Z"),
      coveredProgramId: base.programId,
      coveredUntil: null,
      coveredWorkplace: null,
      isActive: true,
      notarized: true,
      placementId: placement.id,
      slug: `coverage-${input.slug}`,
      verifiedAt: new Date("2026-08-17T00:00:00.000Z"),
      verifiedById: base.adviserId,
    },
  });

  return requestedStatus === "completed"
    ? await db.placement.update({
        data: { status: requestedStatus },
        where: { id: placement.id },
      })
    : placement;
};

const makeRequirement = async (
  db: Database,
  base: BaseSeed,
  input: {
    allowedFileFormats?: string;
    deadline?: string | null;
    instructions?: string | null;
    name: string;
    scopeSectionId?: bigint | null;
    scopeYearLevel?: number | null;
    slug: string;
    stage: "completion" | "during" | "pre_deployment";
    status?: "active" | "archived";
  }
) =>
  await db.requirement.create({
    data: {
      allowedFileFormats: input.allowedFileFormats ?? "pdf",
      createdById: base.adminId,
      deadline:
        input.deadline === undefined || input.deadline === null
          ? null
          : new Date(`${input.deadline}T00:00:00.000Z`),
      instructions: input.instructions ?? null,
      isCurrent: true,
      isRequired: true,
      name: input.name,
      scopeProgramId: base.programId,
      scopeSectionId:
        input.scopeSectionId === undefined
          ? base.sectionId
          : input.scopeSectionId,
      scopeTermId: base.termId,
      scopeYearLevel:
        input.scopeYearLevel === undefined ? 3 : input.scopeYearLevel,
      slug: input.slug,
      stage: input.stage,
      status: input.status ?? "active",
    },
  });

const makeFile = async (
  db: Database,
  input: {
    fileName: string;
    mimeType?: string;
    scanStatus?: "clean" | "infected" | "pending";
    sizeBytes?: bigint;
    slug: string;
    uploaderId: bigint;
  }
) =>
  await db.file.create({
    data: {
      mimeType: input.mimeType ?? "application/pdf",
      originalFilename: input.fileName,
      scanStatus: input.scanStatus ?? "clean",
      sizeBytes: input.sizeBytes ?? 2048n,
      slug: input.slug,
      storageKey: `test/${input.slug}.pdf`,
      uploadedById: input.uploaderId,
    },
  });

const makeTemplate = async (
  db: Database,
  input: {
    fileName: string;
    fileSlug: string;
    requirementId: bigint;
    scanStatus?: "clean" | "pending";
    uploadedById: bigint;
    versionNo: number;
  }
) => {
  const file = await makeFile(db, {
    fileName: input.fileName,
    scanStatus: input.scanStatus ?? "clean",
    slug: input.fileSlug,
    uploaderId: input.uploadedById,
  });

  return await db.requirementTemplate.create({
    data: {
      createdAt: new Date("2026-09-01T00:00:00.000Z"),
      fileId: file.id,
      requirementId: input.requirementId,
      slug: `${input.fileSlug}-template`,
      uploadedById: input.uploadedById,
      versionNo: input.versionNo,
    },
  });
};

type SubmissionStatus =
  | "approved"
  | "needs_revision"
  | "pending_submission"
  | "rejected"
  | "submitted"
  | "superseded"
  | "under_review"
  | "waived";

const makeSubmissionFixture = async (
  db: Database,
  input: {
    fileName?: string;
    fileSlug: string;
    placementId: bigint;
    requirementId: bigint;
    reviewFeedback?: string | null;
    reviewedAt?: Date | null;
    reviewedById?: bigint | null;
    slug: string;
    status: SubmissionStatus;
    studentId: bigint;
    submittedAt?: Date | null;
    versionCreatedAt?: Date;
  }
) => {
  const file = await makeFile(db, {
    fileName: input.fileName ?? `${input.fileSlug}.pdf`,
    slug: input.fileSlug,
    uploaderId: input.studentId,
  });

  const defaultSubmittedAt =
    input.status === "pending_submission"
      ? null
      : new Date("2026-09-02T00:00:00.000Z");

  const submission = await db.documentSubmission.create({
    data: {
      createdAt: new Date("2026-09-01T00:00:00.000Z"),
      placementId: input.placementId,
      requirementId: input.requirementId,
      reviewFeedback: input.reviewFeedback ?? null,
      reviewedAt: input.reviewedAt ?? null,
      reviewedById: input.reviewedById ?? null,
      slug: input.slug,
      status: input.status,
      studentId: input.studentId,
      submittedAt:
        input.submittedAt === undefined
          ? defaultSubmittedAt
          : input.submittedAt,
    },
  });

  const version = await db.documentSubmissionVersion.create({
    data: {
      createdAt: input.versionCreatedAt ?? new Date("2026-09-01T00:00:00.000Z"),
      fileId: file.id,
      isCurrent: true,
      slug: `${input.slug}-v1`,
      submissionId: submission.id,
      uploadedById: input.studentId,
      versionNo: 1,
    },
  });

  if (input.status === "approved") {
    await db.documentSubmission.update({
      data: { approvedVersionId: version.id },
      where: { id: submission.id },
    });
  }

  return { file, submission, version };
};

const findSubmission = async (
  db: Database,
  input: { placementId: bigint; requirementId: bigint; studentId: bigint }
) =>
  await db.documentSubmission.findFirstOrThrow({
    orderBy: { createdAt: "desc" },
    where: input,
  });

const fileNames = (files: readonly { fileName: string }[]) =>
  files.map((file) => file.fileName);

const folderItemState = (list: {
  readonly initialFolder: {
    readonly items: readonly {
      readonly feedback: string | null;
      readonly label: string;
      readonly replacementReady: boolean;
      readonly statusKey: string;
      readonly statusLabel: string;
    }[];
  };
}) =>
  list.initialFolder.items.map((item) => ({
    feedback: item.feedback,
    label: item.label,
    replacementReady: item.replacementReady,
    statusKey: item.statusKey,
    statusLabel: item.statusLabel,
  }));

const readNow = new Date("2026-09-10T08:00:00.000Z");

describe("requirements through the requirements facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("lists and reads requirements with scoped visibility, statuses and hours gating", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-1@test.local",
        name: "Rita Requirements",
        n: 1,
        studentCode: "20260001",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-requirements",
        student,
      });

      const draftRequirement = await makeRequirement(db, base, {
        name: "Training Agreement",
        slug: "draft-req",
        stage: "during",
      });

      const submittedRequirement = await makeRequirement(db, base, {
        name: "Submitted Report",
        slug: "submitted-req",
        stage: "during",
      });

      const underReviewRequirement = await makeRequirement(db, base, {
        name: "Under Review Report",
        slug: "under-review-req",
        stage: "during",
      });

      const needsRevisionRequirement = await makeRequirement(db, base, {
        name: "Needs Revision Report",
        slug: "needs-revision-req",
        stage: "during",
      });

      const rejectedRequirement = await makeRequirement(db, base, {
        name: "Rejected Report",
        slug: "rejected-req",
        stage: "during",
      });

      const approvedRequirement = await makeRequirement(db, base, {
        name: "Approved Report",
        slug: "approved-req",
        stage: "during",
      });

      const supersededRequirement = await makeRequirement(db, base, {
        name: "Superseded Report",
        slug: "superseded-req",
        stage: "during",
      });

      const waivedRequirement = await makeRequirement(db, base, {
        name: "Waived Report",
        slug: "waived-req",
        stage: "during",
      });

      const missingRequirement = await makeRequirement(db, base, {
        deadline: "2026-09-01",
        name: "Missing Report",
        slug: "missing-req",
        stage: "pre_deployment",
      });

      const performanceRequirement = await makeRequirement(db, base, {
        name: "Performance Evaluation Form",
        slug: "performance-evaluation-form",
        stage: "completion",
      });

      await makeRequirement(db, base, {
        name: "Other Year Report",
        scopeYearLevel: 4,
        slug: "other-year-req",
        stage: "during",
      });
      await makeRequirement(db, base, {
        name: "Clearance Folder",
        slug: "clearance-folder-internal",
        stage: "pre_deployment",
      });
      await makeRequirement(db, base, {
        name: "Archived Report",
        slug: "archived-req",
        stage: "during",
        status: "archived",
      });

      await makeTemplate(db, {
        fileName: "pef-template.pdf",
        fileSlug: "pef-template",
        requirementId: performanceRequirement.id,
        uploadedById: base.adminId,
        versionNo: 1,
      });

      await makeSubmissionFixture(db, {
        fileSlug: "draft-req-file",
        placementId: placement.id,
        requirementId: draftRequirement.id,
        slug: "draft-req-submission",
        status: "pending_submission",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "submitted-req-file",
        placementId: placement.id,
        requirementId: submittedRequirement.id,
        slug: "submitted-req-submission",
        status: "submitted",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "under-review-req-file",
        placementId: placement.id,
        requirementId: underReviewRequirement.id,
        slug: "under-review-req-submission",
        status: "under_review",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "needs-revision-req-file",
        fileName: "needs-revision.pdf",
        placementId: placement.id,
        requirementId: needsRevisionRequirement.id,
        reviewFeedback: "Add the signed page.",
        reviewedAt: new Date("2026-09-05T08:00:00.000Z"),
        reviewedById: base.adviserId,
        slug: "needs-revision-req-submission",
        status: "needs_revision",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "rejected-req-file",
        placementId: placement.id,
        requirementId: rejectedRequirement.id,
        reviewFeedback: "Missing signature.",
        reviewedAt: new Date("2026-09-05T08:00:00.000Z"),
        reviewedById: base.adviserId,
        slug: "rejected-req-submission",
        status: "rejected",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "approved-req-file",
        placementId: placement.id,
        requirementId: approvedRequirement.id,
        reviewFeedback: "Accepted.",
        reviewedAt: new Date("2026-09-05T08:00:00.000Z"),
        reviewedById: base.adviserId,
        slug: "approved-req-submission",
        status: "approved",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "superseded-req-file",
        placementId: placement.id,
        requirementId: supersededRequirement.id,
        slug: "superseded-req-submission",
        status: "superseded",
        studentId: student.id,
      });
      await makeSubmissionFixture(db, {
        fileSlug: "waived-req-file",
        placementId: placement.id,
        requirementId: waivedRequirement.id,
        slug: "waived-req-submission",
        status: "waived",
        studentId: student.id,
      });

      const list = await run(
        listStudentRequirementsView({ actor: student.actor, now: readNow })
      );

      const items = list.groups.flatMap((group) => group.items);
      const bySlug = new Map(items.map((item) => [item.slug, item]));

      const statusBySlug = Object.fromEntries(
        items.map((item) => [item.slug, item.statusKey])
      );

      const lockedBySlug = Object.fromEntries(
        items
          .filter((item) => item.locked)
          .map((item) => [item.slug, item.lockedReason])
      );

      const nextActionBySlug = Object.fromEntries(
        items.map((item) => [item.slug, item.nextAction])
      );

      const needsRevisionDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: readNow,
          requirementSlug: "needs-revision-req",
        })
      );

      const approvedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: readNow,
          requirementSlug: "approved-req",
        })
      );

      const performanceDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: readNow,
          requirementSlug: "performance-evaluation-form",
        })
      );

      const outOfScopeDetail = await run(
        outcomeOf(
          readStudentRequirementView({
            actor: student.actor,
            now: readNow,
            requirementSlug: "other-year-req",
          })
        )
      );

      const internalDetail = await run(
        outcomeOf(
          readStudentRequirementView({
            actor: student.actor,
            now: readNow,
            requirementSlug: "clearance-folder-internal",
          })
        )
      );

      expect({
        approvedDetail: {
          approvedVersion: approvedDetail.approvedVersion,
          canRemove: approvedDetail.canRemove,
          canSubmit: approvedDetail.canSubmit,
          canUpload: approvedDetail.canUpload,
          feedback: approvedDetail.feedback,
          nextAction: approvedDetail.nextAction,
          statusKey: approvedDetail.statusKey,
          statusLabel: approvedDetail.statusLabel,
        },
        hours: list.hours,
        initialFolder: {
          blockedReasons: list.initialFolder.blockedReasons,
          canSubmitFolder: list.initialFolder.canSubmitFolder,
          folderSummary: list.initialFolder.folderSummary,
          missingLabels: list.initialFolder.missingLabels,
          readyCount: list.initialFolder.readyCount,
          total: list.initialFolder.total,
        },
        internalDetail,
        items: items.map((item) => ({
          late: item.late,
          slug: item.slug,
          statusKey: item.statusKey,
        })),
        lockedBySlug,
        needsRevisionDetail: {
          canRemove: needsRevisionDetail.canRemove,
          canSubmit: needsRevisionDetail.canSubmit,
          canUpload: needsRevisionDetail.canUpload,
          currentVersion: needsRevisionDetail.currentVersion,
          feedback: needsRevisionDetail.feedback,
          nextAction: needsRevisionDetail.nextAction,
          replacementReady: needsRevisionDetail.replacementReady,
          status: needsRevisionDetail.status,
          statusKey: needsRevisionDetail.statusKey,
          statusLabel: needsRevisionDetail.statusLabel,
          versions: fileNames(needsRevisionDetail.versions),
        },
        nextActionBySlug,
        outOfScopeDetail,
        performanceDetail: {
          locked: performanceDetail.locked,
          lockedReason: performanceDetail.lockedReason,
          nextAction: performanceDetail.nextAction,
          statusKey: performanceDetail.statusKey,
          template: performanceDetail.template,
          templateLocked: performanceDetail.templateLocked,
          templateLockedReason: performanceDetail.templateLockedReason,
        },
        placement: list.placement,
        statusBySlug,
        supersededItem: bySlug.get("superseded-req"),
      }).toStrictEqual({
        approvedDetail: {
          approvedVersion: {
            documentId: "approved-req-file",
            fileName: "approved-req-file.pdf",
            sizeBytes: 2048,
            versionNo: 1,
          },
          canRemove: false,
          canSubmit: false,
          canUpload: false,
          feedback: {
            reviewedAt: "2026-09-05T08:00:00.000Z",
            reviewerName: "Ada Adviser",
            text: "Accepted.",
          },
          nextAction: null,
          statusKey: "approved",
          statusLabel: "Approved",
        },
        hours: {
          approvedMinutes: 0,
          blockedReason:
            "Official approved hours are 0 min of 300 h. Final requirements open when official hours reach 300 h.",
          carryOverMinutes: 0,
          gateOpen: false,
          officialMinutes: 0,
          pefGateOpen: false,
          pefThresholdMinutes: 18_000,
          targetMinutes: 18_000,
        },
        initialFolder: {
          blockedReasons: [
            "Company Acceptance Form is missing. Upload a draft first.",
            "Memorandum of Agreement (MOA) is missing. Upload a draft first.",
            "Statement of Co-Responsibility (SCR) is missing. Upload a draft first.",
            "Valid IDs (student and parent or guardian) is missing. Upload a draft first.",
            "Certificate of Matriculation (COM) is missing. Upload a draft first.",
          ],
          canSubmitFolder: false,
          folderSummary: "0 of 5 initial documents are ready.",
          missingLabels: [
            "Company Acceptance Form",
            "Memorandum of Agreement (MOA)",
            "Statement of Co-Responsibility (SCR)",
            "Valid IDs (student and parent or guardian)",
            "Certificate of Matriculation (COM)",
          ],
          readyCount: 0,
          total: 5,
        },
        internalDetail: {
          code: "NOT_FOUND",
          message: "Requirement not found.",
        },
        items: [
          { late: true, slug: "missing-req", statusKey: "missing" },
          { late: false, slug: "draft-req", statusKey: "draft" },
          { late: false, slug: "submitted-req", statusKey: "submitted" },
          { late: false, slug: "under-review-req", statusKey: "under_review" },
          {
            late: false,
            slug: "needs-revision-req",
            statusKey: "needs_revision",
          },
          { late: false, slug: "rejected-req", statusKey: "rejected" },
          { late: false, slug: "approved-req", statusKey: "approved" },
          { late: false, slug: "superseded-req", statusKey: "superseded" },
          { late: false, slug: "waived-req", statusKey: "waived" },
          {
            late: false,
            slug: "performance-evaluation-form",
            statusKey: "not_yet_available",
          },
        ],
        lockedBySlug: {
          "performance-evaluation-form":
            "The evaluation form opens after approved hours reach the target. Official approved hours are 0 min of 300 h.",
          "superseded-req": "This requirement was superseded.",
          "waived-req": "This requirement was waived.",
        },
        needsRevisionDetail: {
          canRemove: false,
          canSubmit: false,
          canUpload: true,
          currentVersion: {
            createdAt: "2026-09-01T00:00:00.000Z",
            documentId: "needs-revision-req-file",
            fileName: "needs-revision.pdf",
            href: "/student/files/needs-revision-req-file",
            isCurrent: true,
            notes: null,
            sizeBytes: 2048,
            versionNo: 1,
          },
          feedback: {
            reviewedAt: "2026-09-05T08:00:00.000Z",
            reviewerName: "Ada Adviser",
            text: "Add the signed page.",
          },
          nextAction: {
            href: "/student/requirements/needs-revision-req#upload",
            label: "Upload corrected file",
          },
          replacementReady: false,
          status: "needs_revision",
          statusKey: "needs_revision",
          statusLabel: "Needs revision",
          versions: ["needs-revision.pdf"],
        },
        nextActionBySlug: {
          "approved-req": null,
          "draft-req": {
            href: "/student/requirements/draft-req#submit",
            label: "Submit requirement",
          },
          "missing-req": {
            href: "/student/requirements/missing-req#upload",
            label: "Upload draft",
          },
          "needs-revision-req": {
            href: "/student/requirements/needs-revision-req#upload",
            label: "Upload corrected file",
          },
          "performance-evaluation-form": {
            href: "/student/records",
            label: "Wait for approved hours",
          },
          "rejected-req": {
            href: "/student/requirements/rejected-req#feedback",
            label: "View feedback",
          },
          "submitted-req": null,
          "superseded-req": null,
          "under-review-req": null,
          "waived-req": null,
        },
        outOfScopeDetail: {
          code: "NOT_FOUND",
          message: "Requirement not found.",
        },
        performanceDetail: {
          locked: true,
          lockedReason:
            "The evaluation form opens after approved hours reach the target. Official approved hours are 0 min of 300 h.",
          nextAction: {
            href: "/student/records",
            label: "Wait for approved hours",
          },
          statusKey: "not_yet_available",
          template: {
            fileName: "pef-template.pdf",
            href: "/student/requirements/performance-evaluation-form/template/1",
            publishedAt: "2026-09-01T00:00:00.000Z",
            ready: true,
            sizeBytes: 2048,
            version: 1,
          },
          templateLocked: true,
          templateLockedReason:
            "The evaluation form opens after approved hours reach the target. Official approved hours are 0 min of 300 h.",
        },
        placement: {
          companyName: "Requirements Company",
          slug: "placement-requirements",
          status: "pending_requirements",
        },
        statusBySlug: {
          "approved-req": "approved",
          "draft-req": "draft",
          "missing-req": "missing",
          "needs-revision-req": "needs_revision",
          "performance-evaluation-form": "not_yet_available",
          "rejected-req": "rejected",
          "submitted-req": "submitted",
          "superseded-req": "superseded",
          "under-review-req": "under_review",
          "waived-req": "waived",
        },
        supersededItem: {
          deadline: null,
          hasTemplate: false,
          instructions: null,
          isRequired: true,
          late: false,
          locked: true,
          lockedReason: "This requirement was superseded.",
          name: "Superseded Report",
          nextAction: null,
          slug: "superseded-req",
          statusKey: "superseded",
          statusLabel: "Superseded",
          submissionMode: "digital",
          templateVersion: null,
        },
      });

      await makeSubmissionFixture(db, {
        fileSlug: "missing-req-file",
        placementId: placement.id,
        requirementId: missingRequirement.id,
        slug: "missing-req-submission",
        status: "waived",
        studentId: student.id,
      });

      await db.placement.update({
        data: { carryOverMinutes: 18_000 },
        where: { id: placement.id },
      });

      const openList = await run(
        listStudentRequirementsView({ actor: student.actor, now: readNow })
      );

      const openItems = openList.groups.flatMap((group) => group.items);

      const openPerformance = openItems.find(
        (item) => item.slug === "performance-evaluation-form"
      );

      const openDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: readNow,
          requirementSlug: "performance-evaluation-form",
        })
      );

      expect({
        detail: {
          locked: openDetail.locked,
          lockedReason: openDetail.lockedReason,
          nextAction: openDetail.nextAction,
          statusKey: openDetail.statusKey,
          templateLocked: openDetail.templateLocked,
          templateLockedReason: openDetail.templateLockedReason,
        },
        hours: {
          blockedReason: openList.hours.blockedReason,
          gateOpen: openList.hours.gateOpen,
          officialMinutes: openList.hours.officialMinutes,
        },
        item: {
          locked: openPerformance?.locked,
          lockedReason: openPerformance?.lockedReason,
          nextAction: openPerformance?.nextAction,
          statusKey: openPerformance?.statusKey,
        },
      }).toStrictEqual({
        detail: {
          locked: false,
          lockedReason: null,
          nextAction: {
            href: "/student/requirements/performance-evaluation-form#upload",
            label: "Upload draft",
          },
          statusKey: "missing",
          templateLocked: false,
          templateLockedReason: null,
        },
        hours: {
          blockedReason: null,
          gateOpen: true,
          officialMinutes: 18_000,
        },
        item: {
          locked: false,
          lockedReason: null,
          nextAction: {
            href: "/student/requirements/performance-evaluation-form#upload",
            label: "Upload draft",
          },
          statusKey: "missing",
        },
      });
    });
  });

  it("locks requirements without a placement and on a closed placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const unplaced = await makeStudent(db, base, {
        email: "student-req-2@test.local",
        name: "Una Unplaced",
        n: 2,
        studentCode: "20260002",
      });

      const closed = await makeStudent(db, base, {
        email: "student-req-3@test.local",
        name: "Carl Closed",
        n: 3,
        studentCode: "20260003",
      });

      await makePlacement(db, base, {
        slug: "placement-closed",
        status: "completed",
        student: closed,
      });

      await makeRequirement(db, base, {
        name: "Training Plan",
        slug: "training-plan",
        stage: "pre_deployment",
      });

      const unplacedFile = await makeFile(db, {
        fileName: "unplaced.pdf",
        slug: "unplaced-file",
        uploaderId: unplaced.id,
      });

      const closedFile = await makeFile(db, {
        fileName: "closed.pdf",
        slug: "closed-file",
        uploaderId: closed.id,
      });

      const unplacedList = await run(
        listStudentRequirementsView({ actor: unplaced.actor, now: readNow })
      );

      const unplacedItems = unplacedList.groups.flatMap((group) => group.items);
      const [unplacedItem] = unplacedItems;

      const unplacedDetail = await run(
        readStudentRequirementView({
          actor: unplaced.actor,
          now: readNow,
          requirementSlug: "training-plan",
        })
      );

      const unplacedAttempts = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: unplaced.actor,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: unplaced.actor,
              documentId: unplacedFile.slug,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: unplaced.actor,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        submitFolder: await run(
          outcomeOf(
            submitRequirementFolder({
              actor: unplaced.actor,
              now: readNow,
            })
          )
        ),
      };

      const closedList = await run(
        listStudentRequirementsView({ actor: closed.actor, now: readNow })
      );

      const closedItems = closedList.groups.flatMap((group) => group.items);
      const [closedItem] = closedItems;

      const closedDetail = await run(
        readStudentRequirementView({
          actor: closed.actor,
          now: readNow,
          requirementSlug: "training-plan",
        })
      );

      const closedAttempts = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: closed.actor,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: closed.actor,
              documentId: closedFile.slug,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: closed.actor,
              now: readNow,
              requirementSlug: "training-plan",
            })
          )
        ),
        submitFolder: await run(
          outcomeOf(
            submitRequirementFolder({
              actor: closed.actor,
              now: readNow,
            })
          )
        ),
      };

      expect({
        closed: {
          attempts: closedAttempts,
          detail: {
            locked: closedDetail.locked,
            lockedReason: closedDetail.lockedReason,
            nextAction: closedDetail.nextAction,
            statusKey: closedDetail.statusKey,
          },
          initialFolder: {
            blockedReasons: closedList.initialFolder.blockedReasons,
            canSubmitFolder: closedList.initialFolder.canSubmitFolder,
          },
          item: {
            locked: closedItem?.locked,
            lockedReason: closedItem?.lockedReason,
            nextAction: closedItem?.nextAction,
            statusKey: closedItem?.statusKey,
          },
          placement: closedList.placement,
        },
        unplaced: {
          attempts: unplacedAttempts,
          detail: {
            locked: unplacedDetail.locked,
            lockedReason: unplacedDetail.lockedReason,
            nextAction: unplacedDetail.nextAction,
            statusKey: unplacedDetail.statusKey,
          },
          hours: unplacedList.hours,
          initialFolder: {
            blockedReasons: unplacedList.initialFolder.blockedReasons,
            canSubmitFolder: unplacedList.initialFolder.canSubmitFolder,
            folderSummary: unplacedList.initialFolder.folderSummary,
          },
          item: {
            locked: unplacedItem?.locked,
            lockedReason: unplacedItem?.lockedReason,
            nextAction: unplacedItem?.nextAction,
            statusKey: unplacedItem?.statusKey,
          },
          placement: unplacedList.placement,
        },
      }).toStrictEqual({
        closed: {
          attempts: {
            remove: {
              code: "CONFLICT",
              message: "This placement is closed. Records are read-only.",
            },
            save: {
              code: "CONFLICT",
              message: "This placement is closed. Records are read-only.",
            },
            submit: {
              code: "CONFLICT",
              message: "This placement is closed. Records are read-only.",
            },
            submitFolder: {
              code: "CONFLICT",
              message: "This placement is closed. Records are read-only.",
            },
          },
          detail: {
            locked: true,
            lockedReason: "This placement is closed. Records are read-only.",
            nextAction: null,
            statusKey: "missing",
          },
          initialFolder: {
            blockedReasons: [
              "This placement is closed. Records are read-only.",
            ],
            canSubmitFolder: false,
          },
          item: {
            locked: true,
            lockedReason: "This placement is closed. Records are read-only.",
            nextAction: null,
            statusKey: "missing",
          },
          placement: {
            companyName: "Requirements Company",
            slug: "placement-closed",
            status: "completed",
          },
        },
        unplaced: {
          attempts: {
            remove: {
              code: "CONFLICT",
              message: "Requirements open after placement confirmation.",
            },
            save: {
              code: "CONFLICT",
              message: "Requirements open after placement confirmation.",
            },
            submit: {
              code: "CONFLICT",
              message: "Requirements open after placement confirmation.",
            },
            submitFolder: {
              code: "CONFLICT",
              message:
                "Confirm your placement before submitting the initial folder.",
            },
          },
          detail: {
            locked: true,
            lockedReason: "Requirements open after placement confirmation.",
            nextAction: null,
            statusKey: "not_yet_available",
          },
          hours: {
            approvedMinutes: 0,
            blockedReason:
              "Confirm your placement to see the approved hours gate.",
            carryOverMinutes: 0,
            gateOpen: false,
            officialMinutes: 0,
            pefGateOpen: false,
            pefThresholdMinutes: null,
            targetMinutes: null,
          },
          initialFolder: {
            blockedReasons: [
              "Confirm your placement before submitting the initial folder.",
            ],
            canSubmitFolder: false,
            folderSummary: "0 of 5 initial documents are ready.",
          },
          item: {
            locked: true,
            lockedReason: "Requirements open after placement confirmation.",
            nextAction: null,
            statusKey: "not_yet_available",
          },
          placement: null,
        },
      });
    });
  });

  it("saves a draft, replaces its file, submits it and blocks later changes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-4@test.local",
        name: "Dina Draft",
        n: 4,
        studentCode: "20260004",
      });

      await makePlacement(db, base, {
        slug: "placement-draft",
        status: "pending_deployment",
        student,
      });

      const requirement = await makeRequirement(db, base, {
        name: "Monthly Report",
        slug: "monthly-report",
        stage: "during",
      });

      const firstFile = await makeFile(db, {
        fileName: "draft-v1.pdf",
        slug: "draft-file-1",
        uploaderId: student.id,
      });

      const secondFile = await makeFile(db, {
        fileName: "draft-v2.pdf",
        slug: "draft-file-2",
        uploaderId: student.id,
      });

      const orphanFile = await makeFile(db, {
        fileName: "orphan.pdf",
        slug: "draft-orphan",
        uploaderId: student.id,
      });

      const t1 = new Date("2026-09-10T08:00:00.000Z");
      const t2 = new Date("2026-09-10T09:00:00.000Z");
      const t3 = new Date("2026-09-10T10:00:00.000Z");

      const initialDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t1,
          requirementSlug: requirement.slug,
        })
      );

      const saved = await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: firstFile.slug,
          notes: "First upload",
          now: t1,
          requirementSlug: requirement.slug,
        })
      );

      const draftDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t2,
          requirementSlug: requirement.slug,
        })
      );

      const replaced = await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: secondFile.slug,
          notes: "Revised upload",
          now: t2,
          requirementSlug: requirement.slug,
        })
      );

      const replacedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t2,
          requirementSlug: requirement.slug,
        })
      );

      const submitted = await run(
        submitRequirement({
          actor: student.actor,
          now: t3,
          requirementSlug: requirement.slug,
        })
      );

      const submittedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t3,
          requirementSlug: requirement.slug,
        })
      );

      const blocked = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: student.actor,
              now: t3,
              requirementSlug: requirement.slug,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: student.actor,
              documentId: firstFile.slug,
              now: t3,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: student.actor,
              now: t3,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      const discards = {
        orphan: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: orphanFile.slug,
            requirementSlug: requirement.slug,
          })
        ),
        referencedFirst: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: firstFile.slug,
            requirementSlug: requirement.slug,
          })
        ),
        referencedSecond: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: secondFile.slug,
            requirementSlug: requirement.slug,
          })
        ),
      };

      expect({
        blocked,
        discards,
        draftDetail: {
          canRemove: draftDetail.canRemove,
          canReplace: draftDetail.canReplace,
          canSubmit: draftDetail.canSubmit,
          canUpload: draftDetail.canUpload,
          currentVersion: {
            documentId: draftDetail.currentVersion?.documentId,
            fileName: draftDetail.currentVersion?.fileName,
            isCurrent: draftDetail.currentVersion?.isCurrent,
            notes: draftDetail.currentVersion?.notes,
            versionNo: draftDetail.currentVersion?.versionNo,
          },
          nextAction: draftDetail.nextAction,
          statusKey: draftDetail.statusKey,
          statusLabel: draftDetail.statusLabel,
        },
        initialDetail: {
          canRemove: initialDetail.canRemove,
          canReplace: initialDetail.canReplace,
          canSubmit: initialDetail.canSubmit,
          canUpload: initialDetail.canUpload,
          currentVersion: initialDetail.currentVersion,
          statusKey: initialDetail.statusKey,
          versions: initialDetail.versions,
        },
        replaced,
        replacedDetail: {
          currentVersion: {
            documentId: replacedDetail.currentVersion?.documentId,
            fileName: replacedDetail.currentVersion?.fileName,
            notes: replacedDetail.currentVersion?.notes,
            versionNo: replacedDetail.currentVersion?.versionNo,
          },
          nextAction: replacedDetail.nextAction,
          statusKey: replacedDetail.statusKey,
          versions: replacedDetail.versions.map((version) => ({
            documentId: version.documentId,
            fileName: version.fileName,
            isCurrent: version.isCurrent,
            notes: version.notes,
            versionNo: version.versionNo,
          })),
        },
        saved,
        submitted,
        submittedDetail: {
          canRemove: submittedDetail.canRemove,
          canReplace: submittedDetail.canReplace,
          canSubmit: submittedDetail.canSubmit,
          canUpload: submittedDetail.canUpload,
          currentVersion: {
            documentId: submittedDetail.currentVersion?.documentId,
            fileName: submittedDetail.currentVersion?.fileName,
            versionNo: submittedDetail.currentVersion?.versionNo,
          },
          nextAction: submittedDetail.nextAction,
          status: submittedDetail.status,
          statusKey: submittedDetail.statusKey,
          submittedAt: submittedDetail.submittedAt,
        },
      }).toStrictEqual({
        blocked: {
          remove: {
            code: "CONFLICT",
            message:
              "Submitted files cannot be removed while waiting for review.",
          },
          save: {
            code: "CONFLICT",
            message: "This file is already submitted for adviser review.",
          },
          submit: {
            code: "CONFLICT",
            message:
              "This requirement is already submitted for adviser review.",
          },
        },
        discards: {
          orphan: { removed: true },
          referencedFirst: { removed: false },
          referencedSecond: { removed: false },
        },
        draftDetail: {
          canRemove: true,
          canReplace: true,
          canSubmit: true,
          canUpload: true,
          currentVersion: {
            documentId: "draft-file-1",
            fileName: "draft-v1.pdf",
            isCurrent: true,
            notes: "First upload",
            versionNo: 1,
          },
          nextAction: {
            href: "/student/requirements/monthly-report#submit",
            label: "Submit requirement",
          },
          statusKey: "draft",
          statusLabel: "Draft",
        },
        initialDetail: {
          canRemove: false,
          canReplace: false,
          canSubmit: false,
          canUpload: true,
          currentVersion: null,
          statusKey: "missing",
          versions: [],
        },
        replaced: {
          fileName: "draft-v2.pdf",
          slug: "monthly-report",
          statusKey: "draft",
          statusLabel: "Draft",
          versionNo: 2,
        },
        replacedDetail: {
          currentVersion: {
            documentId: "draft-file-2",
            fileName: "draft-v2.pdf",
            notes: "Revised upload",
            versionNo: 2,
          },
          nextAction: {
            href: "/student/requirements/monthly-report#submit",
            label: "Submit requirement",
          },
          statusKey: "draft",
          versions: [
            {
              documentId: "draft-file-1",
              fileName: "draft-v1.pdf",
              isCurrent: false,
              notes: "First upload",
              versionNo: 1,
            },
            {
              documentId: "draft-file-2",
              fileName: "draft-v2.pdf",
              isCurrent: true,
              notes: "Revised upload",
              versionNo: 2,
            },
          ],
        },
        saved: {
          fileName: "draft-v1.pdf",
          slug: "monthly-report",
          statusKey: "draft",
          statusLabel: "Draft",
          versionNo: 1,
        },
        submitted: {
          fileName: "draft-v2.pdf",
          isRevision: false,
          slug: "monthly-report",
          statusLabel: "Submitted",
          submittedAt: "2026-09-10T10:00:00.000Z",
          versionNo: 2,
        },
        submittedDetail: {
          canRemove: false,
          canReplace: false,
          canSubmit: false,
          canUpload: false,
          currentVersion: {
            documentId: "draft-file-2",
            fileName: "draft-v2.pdf",
            versionNo: 2,
          },
          nextAction: null,
          status: "submitted",
          statusKey: "submitted",
          submittedAt: "2026-09-10T10:00:00.000Z",
        },
      });
    });
  });

  it("removes a saved draft submission and clears it from the requirement view", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-5@test.local",
        name: "Remy Remove",
        n: 5,
        studentCode: "20260005",
      });

      await makePlacement(db, base, {
        slug: "placement-remove",
        student,
      });

      const requirement = await makeRequirement(db, base, {
        name: "Monthly Report",
        slug: "remove-report",
        stage: "during",
      });

      const file = await makeFile(db, {
        fileName: "remove-draft.pdf",
        slug: "remove-draft-file",
        uploaderId: student.id,
      });

      const t1 = new Date("2026-09-10T08:00:00.000Z");
      const t2 = new Date("2026-09-10T09:00:00.000Z");

      const noDraft = await run(
        outcomeOf(
          removeRequirementDraft({
            actor: student.actor,
            now: t1,
            requirementSlug: requirement.slug,
          })
        )
      );

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: file.slug,
          now: t1,
          requirementSlug: requirement.slug,
        })
      );

      const removed = await run(
        removeRequirementDraft({
          actor: student.actor,
          now: t2,
          requirementSlug: requirement.slug,
        })
      );

      const afterRemove = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t2,
          requirementSlug: requirement.slug,
        })
      );

      const secondRemove = await run(
        outcomeOf(
          removeRequirementDraft({
            actor: student.actor,
            now: t2,
            requirementSlug: requirement.slug,
          })
        )
      );

      expect({
        afterRemove: {
          canRemove: afterRemove.canRemove,
          canSubmit: afterRemove.canSubmit,
          canUpload: afterRemove.canUpload,
          currentVersion: afterRemove.currentVersion,
          statusKey: afterRemove.statusKey,
          versions: afterRemove.versions,
        },
        noDraft,
        removed,
        secondRemove,
      }).toStrictEqual({
        afterRemove: {
          canRemove: false,
          canSubmit: false,
          canUpload: true,
          currentVersion: null,
          statusKey: "missing",
          versions: [],
        },
        noDraft: { code: "CONFLICT", message: "There is no draft to remove." },
        removed: {
          fileName: "remove-draft.pdf",
          mode: "submission",
          removed: true,
          requirementName: "Monthly Report",
          requirementSlug: "remove-report",
          statusLabel: "Missing",
        },
        secondRemove: {
          code: "CONFLICT",
          message: "There is no draft to remove.",
        },
      });
    });
  });

  it("handles correction requests, revision resubmission and review state transitions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-6@test.local",
        name: "Ria Revision",
        n: 6,
        studentCode: "20260006",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-revision",
        student,
      });

      const requirement = await makeRequirement(db, base, {
        name: "Monthly Report",
        slug: "revision-report",
        stage: "during",
      });

      const originalFile = await makeFile(db, {
        fileName: "original.pdf",
        slug: "revision-original",
        uploaderId: student.id,
      });

      const correctedFile = await makeFile(db, {
        fileName: "corrected.pdf",
        slug: "revision-corrected",
        uploaderId: student.id,
      });

      const tSave = new Date("2026-09-01T08:00:00.000Z");
      const tSubmit = new Date("2026-09-02T08:00:00.000Z");
      const tReview = new Date("2026-09-05T08:00:00.000Z");
      const tCorrect = new Date("2026-09-06T08:00:00.000Z");
      const tRemove = new Date("2026-09-07T08:00:00.000Z");
      const tCorrectAgain = new Date("2026-09-08T08:00:00.000Z");
      const tResubmit = new Date("2026-09-09T08:00:00.000Z");
      const tApprove = new Date("2026-09-10T08:00:00.000Z");
      const tReject = new Date("2026-09-11T08:00:00.000Z");

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: originalFile.slug,
          now: tSave,
          requirementSlug: requirement.slug,
        })
      );
      await run(
        submitRequirement({
          actor: student.actor,
          now: tSubmit,
          requirementSlug: requirement.slug,
        })
      );

      const submission = await findSubmission(db, {
        placementId: placement.id,
        requirementId: requirement.id,
        studentId: student.id,
      });

      await db.documentSubmission.update({
        data: { status: "under_review" },
        where: { id: submission.id },
      });

      const underReviewDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tReview,
          requirementSlug: requirement.slug,
        })
      );

      const underReviewBlocked = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: student.actor,
              now: tReview,
              requirementSlug: requirement.slug,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: student.actor,
              documentId: correctedFile.slug,
              now: tReview,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: student.actor,
              now: tReview,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      await db.documentSubmission.update({
        data: {
          reviewFeedback: "Add the signed page.",
          reviewedAt: tReview,
          reviewedById: base.adviserId,
          status: "needs_revision",
        },
        where: { id: submission.id },
      });

      const revisionDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tReview,
          requirementSlug: requirement.slug,
        })
      );

      const revisionBlocked = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: student.actor,
              now: tReview,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: student.actor,
              now: tReview,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      const savedCorrection = await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: correctedFile.slug,
          notes: "Added the signed page.",
          now: tCorrect,
          requirementSlug: requirement.slug,
        })
      );

      const correctedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tCorrect,
          requirementSlug: requirement.slug,
        })
      );

      const removedCorrection = await run(
        removeRequirementDraft({
          actor: student.actor,
          now: tRemove,
          requirementSlug: requirement.slug,
        })
      );

      const afterCorrectionRemove = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tRemove,
          requirementSlug: requirement.slug,
        })
      );

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: correctedFile.slug,
          notes: "Added the signed page again.",
          now: tCorrectAgain,
          requirementSlug: requirement.slug,
        })
      );

      const resubmitted = await run(
        submitRequirement({
          actor: student.actor,
          now: tResubmit,
          requirementSlug: requirement.slug,
        })
      );

      const afterResubmit = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tResubmit,
          requirementSlug: requirement.slug,
        })
      );

      const correctedVersion =
        await db.documentSubmissionVersion.findFirstOrThrow({
          where: { submissionId: submission.id, versionNo: 2 },
        });

      await db.documentSubmission.update({
        data: {
          approvedVersionId: correctedVersion.id,
          reviewFeedback: "Accepted.",
          reviewedAt: tApprove,
          reviewedById: base.adviserId,
          status: "approved",
        },
        where: { id: submission.id },
      });

      const approvedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tApprove,
          requirementSlug: requirement.slug,
        })
      );

      const approvedBlocked = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: student.actor,
              now: tApprove,
              requirementSlug: requirement.slug,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: student.actor,
              documentId: correctedFile.slug,
              now: tApprove,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: student.actor,
              now: tApprove,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      await db.documentSubmission.update({
        data: {
          approvedVersionId: null,
          reviewFeedback: "Missing signature.",
          reviewedAt: tReject,
          reviewedById: base.adviserId,
          status: "rejected",
        },
        where: { id: submission.id },
      });

      const rejectedDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: tReject,
          requirementSlug: requirement.slug,
        })
      );

      const rejectedBlocked = {
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: student.actor,
              now: tReject,
              requirementSlug: requirement.slug,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: student.actor,
              documentId: correctedFile.slug,
              now: tReject,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: student.actor,
              now: tReject,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      expect({
        afterCorrectionRemove: {
          canRemove: afterCorrectionRemove.canRemove,
          canSubmit: afterCorrectionRemove.canSubmit,
          canUpload: afterCorrectionRemove.canUpload,
          currentVersion: {
            documentId: afterCorrectionRemove.currentVersion?.documentId,
            fileName: afterCorrectionRemove.currentVersion?.fileName,
            isCurrent: afterCorrectionRemove.currentVersion?.isCurrent,
            versionNo: afterCorrectionRemove.currentVersion?.versionNo,
          },
          replacementReady: afterCorrectionRemove.replacementReady,
          statusKey: afterCorrectionRemove.statusKey,
          versions: afterCorrectionRemove.versions.map((version) => ({
            documentId: version.documentId,
            isCurrent: version.isCurrent,
            versionNo: version.versionNo,
          })),
        },
        afterResubmit: {
          canRemove: afterResubmit.canRemove,
          canSubmit: afterResubmit.canSubmit,
          canUpload: afterResubmit.canUpload,
          currentVersion: {
            documentId: afterResubmit.currentVersion?.documentId,
            notes: afterResubmit.currentVersion?.notes,
            versionNo: afterResubmit.currentVersion?.versionNo,
          },
          feedback: afterResubmit.feedback,
          replacementReady: afterResubmit.replacementReady,
          status: afterResubmit.status,
          statusKey: afterResubmit.statusKey,
          submittedAt: afterResubmit.submittedAt,
        },
        approvedBlocked,
        approvedDetail: {
          approvedVersion: approvedDetail.approvedVersion,
          canRemove: approvedDetail.canRemove,
          canSubmit: approvedDetail.canSubmit,
          canUpload: approvedDetail.canUpload,
          feedback: approvedDetail.feedback,
          locked: approvedDetail.locked,
          nextAction: approvedDetail.nextAction,
          statusKey: approvedDetail.statusKey,
        },
        correctedDetail: {
          canRemove: correctedDetail.canRemove,
          canSubmit: correctedDetail.canSubmit,
          canUpload: correctedDetail.canUpload,
          currentVersion: {
            documentId: correctedDetail.currentVersion?.documentId,
            fileName: correctedDetail.currentVersion?.fileName,
            notes: correctedDetail.currentVersion?.notes,
            versionNo: correctedDetail.currentVersion?.versionNo,
          },
          nextAction: correctedDetail.nextAction,
          replacementReady: correctedDetail.replacementReady,
          statusKey: correctedDetail.statusKey,
          versions: correctedDetail.versions.map((version) => ({
            isCurrent: version.isCurrent,
            versionNo: version.versionNo,
          })),
        },
        rejectedBlocked,
        rejectedDetail: {
          canRemove: rejectedDetail.canRemove,
          canSubmit: rejectedDetail.canSubmit,
          canUpload: rejectedDetail.canUpload,
          feedback: rejectedDetail.feedback,
          nextAction: rejectedDetail.nextAction,
          status: rejectedDetail.status,
          statusKey: rejectedDetail.statusKey,
        },
        removedCorrection,
        resubmitted,
        revisionBlocked,
        revisionDetail: {
          canRemove: revisionDetail.canRemove,
          canSubmit: revisionDetail.canSubmit,
          canUpload: revisionDetail.canUpload,
          feedback: revisionDetail.feedback,
          nextAction: revisionDetail.nextAction,
          replacementReady: revisionDetail.replacementReady,
          statusKey: revisionDetail.statusKey,
          versions: fileNames(revisionDetail.versions),
        },
        savedCorrection,
        underReviewBlocked,
        underReviewDetail: {
          canRemove: underReviewDetail.canRemove,
          canSubmit: underReviewDetail.canSubmit,
          canUpload: underReviewDetail.canUpload,
          feedback: underReviewDetail.feedback,
          nextAction: underReviewDetail.nextAction,
          status: underReviewDetail.status,
          statusKey: underReviewDetail.statusKey,
        },
      }).toStrictEqual({
        afterCorrectionRemove: {
          canRemove: false,
          canSubmit: false,
          canUpload: true,
          currentVersion: {
            documentId: "revision-original",
            fileName: "original.pdf",
            isCurrent: true,
            versionNo: 1,
          },
          replacementReady: false,
          statusKey: "needs_revision",
          versions: [
            {
              documentId: "revision-original",
              isCurrent: true,
              versionNo: 1,
            },
          ],
        },
        afterResubmit: {
          canRemove: false,
          canSubmit: false,
          canUpload: false,
          currentVersion: {
            documentId: "revision-corrected",
            notes: "Added the signed page again.",
            versionNo: 2,
          },
          feedback: null,
          replacementReady: false,
          status: "submitted",
          statusKey: "submitted",
          submittedAt: "2026-09-09T08:00:00.000Z",
        },
        approvedBlocked: {
          remove: {
            code: "CONFLICT",
            message:
              "Approved files cannot be removed. Request a correction through Help and requests.",
          },
          save: {
            code: "CONFLICT",
            message:
              "Approved files cannot be replaced. Request a correction through Help and requests.",
          },
          submit: {
            code: "CONFLICT",
            message: "This requirement is already approved.",
          },
        },
        approvedDetail: {
          approvedVersion: {
            documentId: "revision-corrected",
            fileName: "corrected.pdf",
            sizeBytes: 2048,
            versionNo: 2,
          },
          canRemove: false,
          canSubmit: false,
          canUpload: false,
          feedback: {
            reviewedAt: "2026-09-10T08:00:00.000Z",
            reviewerName: "Ada Adviser",
            text: "Accepted.",
          },
          locked: false,
          nextAction: null,
          statusKey: "approved",
        },
        correctedDetail: {
          canRemove: true,
          canSubmit: true,
          canUpload: true,
          currentVersion: {
            documentId: "revision-corrected",
            fileName: "corrected.pdf",
            notes: "Added the signed page.",
            versionNo: 2,
          },
          nextAction: {
            href: "/student/requirements/revision-report#submit",
            label: "Submit revision",
          },
          replacementReady: true,
          statusKey: "needs_revision",
          versions: [
            { isCurrent: false, versionNo: 1 },
            { isCurrent: true, versionNo: 2 },
          ],
        },
        rejectedBlocked: {
          remove: {
            code: "CONFLICT",
            message: "Rejected files cannot be removed.",
          },
          save: {
            code: "CONFLICT",
            message:
              "Rejected files cannot be replaced. Request a correction through Help and requests.",
          },
          submit: {
            code: "CONFLICT",
            message:
              "Rejected files cannot be submitted. Request a correction through Help and requests.",
          },
        },
        rejectedDetail: {
          canRemove: false,
          canSubmit: false,
          canUpload: false,
          feedback: {
            reviewedAt: "2026-09-11T08:00:00.000Z",
            reviewerName: "Ada Adviser",
            text: "Missing signature.",
          },
          nextAction: {
            href: "/student/requirements/revision-report#feedback",
            label: "View feedback",
          },
          status: "rejected",
          statusKey: "rejected",
        },
        removedCorrection: {
          fileName: "corrected.pdf",
          mode: "version",
          removed: true,
          requirementName: "Monthly Report",
          requirementSlug: "revision-report",
          statusLabel: "Needs revision",
        },
        resubmitted: {
          fileName: "corrected.pdf",
          isRevision: true,
          slug: "revision-report",
          statusLabel: "Submitted",
          submittedAt: "2026-09-09T08:00:00.000Z",
          versionNo: 2,
        },
        revisionBlocked: {
          remove: {
            code: "CONFLICT",
            message:
              "Only the corrected file uploaded after the review can be removed.",
          },
          submit: {
            code: "VALIDATION",
            message:
              "Upload the corrected file before you submit the revision.",
          },
        },
        revisionDetail: {
          canRemove: false,
          canSubmit: false,
          canUpload: true,
          feedback: {
            reviewedAt: "2026-09-05T08:00:00.000Z",
            reviewerName: "Ada Adviser",
            text: "Add the signed page.",
          },
          nextAction: {
            href: "/student/requirements/revision-report#upload",
            label: "Upload corrected file",
          },
          replacementReady: false,
          statusKey: "needs_revision",
          versions: ["original.pdf"],
        },
        savedCorrection: {
          fileName: "corrected.pdf",
          slug: "revision-report",
          statusKey: "needs_revision",
          statusLabel: "Needs revision",
          versionNo: 2,
        },
        underReviewBlocked: {
          remove: {
            code: "CONFLICT",
            message:
              "Submitted files cannot be removed while waiting for review.",
          },
          save: {
            code: "CONFLICT",
            message:
              "This file is under adviser review. Wait for the review decision.",
          },
          submit: {
            code: "CONFLICT",
            message:
              "This requirement is already submitted for adviser review.",
          },
        },
        underReviewDetail: {
          canRemove: false,
          canSubmit: false,
          canUpload: false,
          feedback: null,
          nextAction: null,
          status: "under_review",
          statusKey: "under_review",
        },
      });
    });
  });

  it("submits the initial folder and sends a corrected folder item while retaining reviewed items", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-7@test.local",
        name: "Faye Folder",
        n: 7,
        studentCode: "20260007",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-folder-submit",
        student,
      });

      const acceptance = await makeRequirement(db, base, {
        name: "Company Acceptance Form",
        slug: "company-acceptance-form",
        stage: "pre_deployment",
      });

      const memorandum = await makeRequirement(db, base, {
        name: "Memorandum of Agreement (MOA)",
        slug: "moa",
        stage: "pre_deployment",
      });

      const statement = await makeRequirement(db, base, {
        name: "Statement of Co-Responsibility (SCR)",
        slug: "scr",
        stage: "pre_deployment",
      });

      const validIds = await makeRequirement(db, base, {
        name: "Valid IDs (student and parent or guardian)",
        slug: "valid-ids",
        stage: "pre_deployment",
      });

      const com = await makeRequirement(db, base, {
        name: "Certificate of Matriculation (COM)",
        slug: "com",
        stage: "pre_deployment",
      });

      const acceptanceFile = await makeFile(db, {
        fileName: "acceptance.pdf",
        slug: "folder-acceptance",
        uploaderId: student.id,
      });

      const memorandumFile = await makeFile(db, {
        fileName: "moa.pdf",
        slug: "folder-moa",
        uploaderId: student.id,
      });

      const statementFile = await makeFile(db, {
        fileName: "scr.pdf",
        slug: "folder-scr",
        uploaderId: student.id,
      });

      const correctedMemorandumFile = await makeFile(db, {
        fileName: "moa-corrected.pdf",
        slug: "folder-moa-corrected",
        uploaderId: student.id,
      });

      const validIdsFile = await makeFile(db, {
        fileName: "valid-ids.pdf",
        slug: "folder-valid-ids",
        uploaderId: student.id,
      });

      const comFile = await makeFile(db, {
        fileName: "com.pdf",
        slug: "folder-com",
        uploaderId: student.id,
      });

      const t1 = new Date("2026-09-10T08:00:00.000Z");
      const t2 = new Date("2026-09-10T09:00:00.000Z");
      const t3 = new Date("2026-09-11T08:00:00.000Z");
      const t4 = new Date("2026-09-12T08:00:00.000Z");
      const t5 = new Date("2026-09-12T09:00:00.000Z");

      const emptyFolderSubmit = await run(
        outcomeOf(submitRequirementFolder({ actor: student.actor, now: t1 }))
      );

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: acceptanceFile.slug,
          now: t1,
          requirementSlug: acceptance.slug,
        })
      );
      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: memorandumFile.slug,
          now: t1,
          requirementSlug: memorandum.slug,
        })
      );
      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: statementFile.slug,
          now: t1,
          requirementSlug: statement.slug,
        })
      );
      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: validIdsFile.slug,
          now: t1,
          requirementSlug: validIds.slug,
        })
      );
      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: comFile.slug,
          now: t1,
          requirementSlug: com.slug,
        })
      );

      const readyList = await run(
        listStudentRequirementsView({ actor: student.actor, now: t2 })
      );

      const folderSubmitted = await run(
        submitRequirementFolder({ actor: student.actor, now: t2 })
      );

      const afterFolderList = await run(
        listStudentRequirementsView({ actor: student.actor, now: t2 })
      );

      const duplicateFolderSubmit = await run(
        outcomeOf(submitRequirementFolder({ actor: student.actor, now: t2 }))
      );

      const acceptanceSubmission = await findSubmission(db, {
        placementId: placement.id,
        requirementId: acceptance.id,
        studentId: student.id,
      });

      const memorandumSubmission = await findSubmission(db, {
        placementId: placement.id,
        requirementId: memorandum.id,
        studentId: student.id,
      });

      const statementSubmission = await findSubmission(db, {
        placementId: placement.id,
        requirementId: statement.id,
        studentId: student.id,
      });

      const acceptanceVersion =
        await db.documentSubmissionVersion.findFirstOrThrow({
          where: { submissionId: acceptanceSubmission.id, versionNo: 1 },
        });

      await db.documentSubmission.update({
        data: {
          approvedVersionId: acceptanceVersion.id,
          reviewFeedback: "Accepted.",
          reviewedAt: t3,
          reviewedById: base.adviserId,
          status: "approved",
        },
        where: { id: acceptanceSubmission.id },
      });
      await db.documentSubmission.update({
        data: { status: "under_review" },
        where: { id: statementSubmission.id },
      });
      await db.documentSubmission.update({
        data: {
          reviewFeedback: "Replace page 2.",
          reviewedAt: t3,
          reviewedById: base.adviserId,
          status: "needs_revision",
        },
        where: { id: memorandumSubmission.id },
      });

      const partialList = await run(
        listStudentRequirementsView({ actor: student.actor, now: t3 })
      );

      const savedCorrection = await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: correctedMemorandumFile.slug,
          now: t4,
          requirementSlug: memorandum.slug,
        })
      );

      const correctedList = await run(
        listStudentRequirementsView({ actor: student.actor, now: t4 })
      );

      const revisionFolderSubmit = await run(
        submitRequirementFolder({ actor: student.actor, now: t5 })
      );

      const memorandumDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: t5,
          requirementSlug: memorandum.slug,
        })
      );

      const finalList = await run(
        listStudentRequirementsView({ actor: student.actor, now: t5 })
      );

      expect({
        afterFolder: {
          blockedReasons: afterFolderList.initialFolder.blockedReasons,
          canSubmitFolder: afterFolderList.initialFolder.canSubmitFolder,
          folderSummary: afterFolderList.initialFolder.folderSummary,
          items: folderItemState(afterFolderList),
        },
        corrected: {
          blockedReasons: correctedList.initialFolder.blockedReasons,
          canSubmitFolder: correctedList.initialFolder.canSubmitFolder,
          folderSummary: correctedList.initialFolder.folderSummary,
          items: folderItemState(correctedList),
        },
        duplicateFolderSubmit,
        emptyFolderSubmit,
        final: {
          blockedReasons: finalList.initialFolder.blockedReasons,
          canSubmitFolder: finalList.initialFolder.canSubmitFolder,
          folderSummary: finalList.initialFolder.folderSummary,
          items: folderItemState(finalList),
        },
        folderSubmitted,
        memorandumAfterSubmit: {
          currentVersion: {
            documentId: memorandumDetail.currentVersion?.documentId,
            fileName: memorandumDetail.currentVersion?.fileName,
            versionNo: memorandumDetail.currentVersion?.versionNo,
          },
          feedback: memorandumDetail.feedback,
          status: memorandumDetail.status,
          statusKey: memorandumDetail.statusKey,
          submittedAt: memorandumDetail.submittedAt,
        },
        partial: {
          blockedReasons: partialList.initialFolder.blockedReasons,
          canSubmitFolder: partialList.initialFolder.canSubmitFolder,
          folderSummary: partialList.initialFolder.folderSummary,
          items: folderItemState(partialList),
          missingLabels: partialList.initialFolder.missingLabels,
          readyCount: partialList.initialFolder.readyCount,
        },
        ready: {
          blockedReasons: readyList.initialFolder.blockedReasons,
          canSubmitFolder: readyList.initialFolder.canSubmitFolder,
          folderSummary: readyList.initialFolder.folderSummary,
          items: folderItemState(readyList),
          missingLabels: readyList.initialFolder.missingLabels,
          readyCount: readyList.initialFolder.readyCount,
        },
        revisionFolderSubmit,
        savedCorrection,
      }).toStrictEqual({
        afterFolder: {
          blockedReasons: [
            "All required initial documents are already submitted or approved.",
          ],
          canSubmitFolder: false,
          folderSummary: "5 of 5 initial documents are ready.",
          items: [
            {
              feedback: null,
              label: "Company Acceptance Form",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Memorandum of Agreement (MOA)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Statement of Co-Responsibility (SCR)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Valid IDs (student and parent or guardian)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Certificate of Matriculation (COM)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
          ],
        },
        corrected: {
          blockedReasons: [],
          canSubmitFolder: true,
          folderSummary:
            "5 of 5 initial documents are ready. Submit the folder to send drafts and corrections for review.",
          items: [
            {
              feedback: "Accepted.",
              label: "Company Acceptance Form",
              replacementReady: false,
              statusKey: "approved",
              statusLabel: "Approved",
            },
            {
              feedback: "Replace page 2.",
              label: "Memorandum of Agreement (MOA)",
              replacementReady: true,
              statusKey: "needs_revision",
              statusLabel: "Needs revision",
            },
            {
              feedback: null,
              label: "Statement of Co-Responsibility (SCR)",
              replacementReady: false,
              statusKey: "under_review",
              statusLabel: "Under review",
            },
            {
              feedback: null,
              label: "Valid IDs (student and parent or guardian)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Certificate of Matriculation (COM)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
          ],
        },
        duplicateFolderSubmit: {
          code: "CONFLICT",
          message:
            "The initial folder was already submitted. Reload the page to see the current status.",
        },
        emptyFolderSubmit: {
          code: "VALIDATION",
          message:
            "Company Acceptance Form is missing. Upload a draft first. Memorandum of Agreement (MOA) is missing. Upload a draft first. Statement of Co-Responsibility (SCR) is missing. Upload a draft first. Valid IDs (student and parent or guardian) is missing. Upload a draft first. Certificate of Matriculation (COM) is missing. Upload a draft first.",
        },
        final: {
          blockedReasons: [
            "All required initial documents are already submitted or approved.",
          ],
          canSubmitFolder: false,
          folderSummary: "5 of 5 initial documents are ready.",
          items: [
            {
              feedback: "Accepted.",
              label: "Company Acceptance Form",
              replacementReady: false,
              statusKey: "approved",
              statusLabel: "Approved",
            },
            {
              feedback: null,
              label: "Memorandum of Agreement (MOA)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Statement of Co-Responsibility (SCR)",
              replacementReady: false,
              statusKey: "under_review",
              statusLabel: "Under review",
            },
            {
              feedback: null,
              label: "Valid IDs (student and parent or guardian)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Certificate of Matriculation (COM)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
          ],
        },
        folderSubmitted: {
          retainedApproved: [],
          submitted: [
            {
              label: "Company Acceptance Form",
              slug: "company-acceptance-form",
            },
            { label: "Memorandum of Agreement (MOA)", slug: "moa" },
            {
              label: "Statement of Co-Responsibility (SCR)",
              slug: "scr",
            },
            {
              label: "Valid IDs (student and parent or guardian)",
              slug: "valid-ids",
            },
            {
              label: "Certificate of Matriculation (COM)",
              slug: "com",
            },
          ],
        },
        memorandumAfterSubmit: {
          currentVersion: {
            documentId: "folder-moa-corrected",
            fileName: "moa-corrected.pdf",
            versionNo: 2,
          },
          feedback: null,
          status: "submitted",
          statusKey: "submitted",
          submittedAt: "2026-09-12T09:00:00.000Z",
        },
        partial: {
          blockedReasons: [
            "Memorandum of Agreement (MOA) needs a corrected file after the adviser's feedback.",
          ],
          canSubmitFolder: false,
          folderSummary: "4 of 5 initial documents are ready.",
          items: [
            {
              feedback: "Accepted.",
              label: "Company Acceptance Form",
              replacementReady: false,
              statusKey: "approved",
              statusLabel: "Approved",
            },
            {
              feedback: "Replace page 2.",
              label: "Memorandum of Agreement (MOA)",
              replacementReady: false,
              statusKey: "needs_revision",
              statusLabel: "Needs revision",
            },
            {
              feedback: null,
              label: "Statement of Co-Responsibility (SCR)",
              replacementReady: false,
              statusKey: "under_review",
              statusLabel: "Under review",
            },
            {
              feedback: null,
              label: "Valid IDs (student and parent or guardian)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
            {
              feedback: null,
              label: "Certificate of Matriculation (COM)",
              replacementReady: false,
              statusKey: "submitted",
              statusLabel: "Submitted",
            },
          ],
          missingLabels: ["Memorandum of Agreement (MOA)"],
          readyCount: 4,
        },
        ready: {
          blockedReasons: [],
          canSubmitFolder: true,
          folderSummary:
            "5 of 5 initial documents are ready. Submit the folder to send drafts and corrections for review.",
          items: [
            {
              feedback: null,
              label: "Company Acceptance Form",
              replacementReady: false,
              statusKey: "draft",
              statusLabel: "Draft",
            },
            {
              feedback: null,
              label: "Memorandum of Agreement (MOA)",
              replacementReady: false,
              statusKey: "draft",
              statusLabel: "Draft",
            },
            {
              feedback: null,
              label: "Statement of Co-Responsibility (SCR)",
              replacementReady: false,
              statusKey: "draft",
              statusLabel: "Draft",
            },
            {
              feedback: null,
              label: "Valid IDs (student and parent or guardian)",
              replacementReady: false,
              statusKey: "draft",
              statusLabel: "Draft",
            },
            {
              feedback: null,
              label: "Certificate of Matriculation (COM)",
              replacementReady: false,
              statusKey: "draft",
              statusLabel: "Draft",
            },
          ],
          missingLabels: [],
          readyCount: 5,
        },
        revisionFolderSubmit: {
          retainedApproved: [
            "Company Acceptance Form",
            "Statement of Co-Responsibility (SCR)",
            "Valid IDs (student and parent or guardian)",
            "Certificate of Matriculation (COM)",
          ],
          submitted: [{ label: "Memorandum of Agreement (MOA)", slug: "moa" }],
        },
        savedCorrection: {
          fileName: "moa-corrected.pdf",
          slug: "moa",
          statusKey: "needs_revision",
          statusLabel: "Needs revision",
          versionNo: 2,
        },
      });
    });
  });

  it("discards only the student's own unreferenced upload and validates input", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-8@test.local",
        name: "Dora Discard",
        n: 8,
        studentCode: "20260008",
      });

      const otherStudent = await makeStudent(db, base, {
        email: "student-req-9@test.local",
        name: "Owen Other",
        n: 9,
        studentCode: "20260009",
      });

      await makePlacement(db, base, {
        slug: "placement-discard",
        student,
      });

      const requirement = await makeRequirement(db, base, {
        name: "Discard Report",
        slug: "discard-report",
        stage: "during",
      });

      const ownerDraftFile = await makeFile(db, {
        fileName: "owned-draft.pdf",
        slug: "discard-owned-draft",
        uploaderId: student.id,
      });

      const ownerOrphanFile = await makeFile(db, {
        fileName: "owned-orphan.pdf",
        slug: "discard-owned-orphan",
        uploaderId: student.id,
      });

      const otherFile = await makeFile(db, {
        fileName: "other.pdf",
        slug: "discard-other",
        uploaderId: otherStudent.id,
      });

      const adviserFile = await makeFile(db, {
        fileName: "adviser.pdf",
        slug: "discard-adviser",
        uploaderId: base.adviserId,
      });

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: ownerDraftFile.slug,
          now: readNow,
          requirementSlug: requirement.slug,
        })
      );

      expect({
        adviser: await run(
          outcomeOf(
            discardRequirementUpload({
              actor: base.adviser,
              documentId: adviserFile.slug,
              requirementSlug: requirement.slug,
            })
          )
        ),
        blank: await run(
          outcomeOf(
            discardRequirementUpload({
              actor: student.actor,
              documentId: "   ",
              requirementSlug: requirement.slug,
            })
          )
        ),
        otherFile: await run(
          outcomeOf(
            discardRequirementUpload({
              actor: student.actor,
              documentId: otherFile.slug,
              requirementSlug: requirement.slug,
            })
          )
        ),
        ownDraft: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: ownerDraftFile.slug,
            requirementSlug: requirement.slug,
          })
        ),
        ownOrphan: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: ownerOrphanFile.slug,
            requirementSlug: requirement.slug,
          })
        ),
        unknown: await run(
          discardRequirementUpload({
            actor: student.actor,
            documentId: "discard-missing",
            requirementSlug: requirement.slug,
          })
        ),
      }).toStrictEqual({
        adviser: forbiddenStudent,
        blank: {
          code: "VALIDATION",
          message:
            "Choose the uploaded file again. We could not find your upload.",
        },
        otherFile: forbiddenFile,
        ownDraft: { removed: false },
        ownOrphan: { removed: true },
        unknown: { removed: false },
      });
    });
  });

  it("opens requirement templates and enforces the PEF hours gate and scan readiness", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-10@test.local",
        name: "Tina Template",
        n: 10,
        studentCode: "20260010",
      });

      const outOfScopeStudent = await makeStudent(db, base, {
        email: "student-req-11@test.local",
        name: "Yuri Yearfour",
        n: 11,
        studentCode: "20260011",
        yearLevel: 4,
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-template",
        status: "active",
        student,
      });

      const performance = await makeRequirement(db, base, {
        name: "Performance Evaluation Form",
        slug: "performance-evaluation-form",
        stage: "completion",
      });

      const training = await makeRequirement(db, base, {
        name: "Training Plan",
        slug: "training-plan",
        stage: "during",
      });

      await makeTemplate(db, {
        fileName: "pef-template.pdf",
        fileSlug: "pef-template",
        requirementId: performance.id,
        uploadedById: base.adminId,
        versionNo: 1,
      });
      await makeTemplate(db, {
        fileName: "training-plan.pdf",
        fileSlug: "training-template",
        requirementId: training.id,
        uploadedById: base.adminId,
        versionNo: 1,
      });
      await makeTemplate(db, {
        fileName: "training-plan-v2.pdf",
        fileSlug: "training-template-pending",
        requirementId: training.id,
        scanStatus: "pending",
        uploadedById: base.adminId,
        versionNo: 2,
      });

      const pefLocked = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: student.actor,
            now: readNow,
            requirementSlug: performance.slug,
            versionNo: 1,
          })
        )
      );

      const opened = await run(
        openRequirementTemplate({
          actor: student.actor,
          now: readNow,
          requirementSlug: training.slug,
          versionNo: 1,
        })
      );

      const pendingVersion = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: student.actor,
            now: readNow,
            requirementSlug: training.slug,
            versionNo: 2,
          })
        )
      );

      const missingVersion = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: student.actor,
            now: readNow,
            requirementSlug: training.slug,
            versionNo: 99,
          })
        )
      );

      const invalidVersion = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: student.actor,
            now: readNow,
            requirementSlug: training.slug,
            versionNo: 0,
          })
        )
      );

      await db.placement.update({
        data: { carryOverMinutes: 18_000 },
        where: { id: placement.id },
      });

      const noInitialRequirements = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: student.actor,
            now: readNow,
            requirementSlug: performance.slug,
            versionNo: 1,
          })
        )
      );

      expect(noInitialRequirements).toStrictEqual(pefLocked);

      const initial = await makeRequirement(db, base, {
        name: "Initial clearance",
        slug: "initial-clearance",
        stage: "pre_deployment",
      });

      await makeSubmissionFixture(db, {
        fileSlug: "initial-clearance-file",
        placementId: placement.id,
        requirementId: initial.id,
        slug: "initial-clearance-submission",
        status: "waived",
        studentId: student.id,
      });

      const pefOpened = await run(
        openRequirementTemplate({
          actor: student.actor,
          now: readNow,
          requirementSlug: performance.slug,
          versionNo: 1,
        })
      );

      const wrongRole = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: base.adviser,
            now: readNow,
            requirementSlug: training.slug,
            versionNo: 1,
          })
        )
      );

      const outOfScope = await run(
        outcomeOf(
          openRequirementTemplate({
            actor: outOfScopeStudent.actor,
            now: readNow,
            requirementSlug: training.slug,
            versionNo: 1,
          })
        )
      );

      expect({
        invalidVersion,
        missingVersion,
        opened,
        outOfScope,
        pefLocked,
        pefOpened,
        pendingVersion,
        wrongRole,
      }).toStrictEqual({
        invalidVersion: {
          code: "VALIDATION",
          message: "Choose a valid template version.",
        },
        missingVersion: {
          code: "NOT_FOUND",
          message: "Template not found.",
        },
        opened: {
          fileName: "training-plan.pdf",
          requirementSlug: "training-plan",
          storageKey: "test/training-template.pdf",
          versionNo: 1,
        },
        outOfScope: {
          code: "NOT_FOUND",
          message: "Template not found.",
        },
        pefLocked: {
          code: "CONFLICT",
          message:
            "The evaluation form opens after approved hours reach the target.",
        },
        pefOpened: {
          fileName: "pef-template.pdf",
          requirementSlug: "performance-evaluation-form",
          storageKey: "test/pef-template.pdf",
          versionNo: 1,
        },
        pendingVersion: {
          code: "CONFLICT",
          message: "The template file is not ready.",
        },
        wrongRole: forbiddenStudent,
      });
    });
  });

  it("denies wrong role and wrong owner actions across the requirements use cases", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        email: "student-req-12@test.local",
        name: "Sora Student",
        n: 12,
        studentCode: "20260012",
      });

      const otherStudent = await makeStudent(db, base, {
        email: "student-req-13@test.local",
        name: "Owen Other",
        n: 13,
        studentCode: "20260013",
      });

      const outOfScopeStudent = await makeStudent(db, base, {
        email: "student-req-14@test.local",
        name: "Yuri Yearfour",
        n: 14,
        studentCode: "20260014",
        yearLevel: 4,
      });

      await makePlacement(db, base, {
        slug: "placement-denial-owner",
        status: "active",
        student,
      });
      await makePlacement(db, base, {
        slug: "placement-denial-other",
        status: "active",
        student: otherStudent,
      });

      const requirement = await makeRequirement(db, base, {
        name: "Denial Report",
        slug: "denial-report",
        stage: "during",
      });

      await makeTemplate(db, {
        fileName: "denial-template.pdf",
        fileSlug: "denial-template",
        requirementId: requirement.id,
        uploadedById: base.adminId,
        versionNo: 1,
      });

      const ownFile = await makeFile(db, {
        fileName: "own.pdf",
        slug: "denial-own",
        uploaderId: student.id,
      });

      const otherFile = await makeFile(db, {
        fileName: "other.pdf",
        slug: "denial-other",
        uploaderId: otherStudent.id,
      });

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: ownFile.slug,
          now: readNow,
          requirementSlug: requirement.slug,
        })
      );

      const otherDetail = await run(
        readStudentRequirementView({
          actor: otherStudent.actor,
          now: readNow,
          requirementSlug: requirement.slug,
        })
      );

      const roleDenials = {
        discard: await run(
          outcomeOf(
            discardRequirementUpload({
              actor: base.adviser,
              documentId: ownFile.slug,
              requirementSlug: requirement.slug,
            })
          )
        ),
        list: await run(
          outcomeOf(
            listStudentRequirementsView({ actor: base.adviser, now: readNow })
          )
        ),
        openTemplate: await run(
          outcomeOf(
            openRequirementTemplate({
              actor: base.adviser,
              now: readNow,
              requirementSlug: requirement.slug,
              versionNo: 1,
            })
          )
        ),
        read: await run(
          outcomeOf(
            readStudentRequirementView({
              actor: base.adviser,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        remove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: base.adviser,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: base.adviser,
              documentId: ownFile.slug,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitRequirement({
              actor: base.adviser,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        submitFolder: await run(
          outcomeOf(
            submitRequirementFolder({ actor: base.adviser, now: readNow })
          )
        ),
      };

      const ownerDenials = {
        discardOtherFile: await run(
          outcomeOf(
            discardRequirementUpload({
              actor: student.actor,
              documentId: otherFile.slug,
              requirementSlug: requirement.slug,
            })
          )
        ),
        otherRemove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: otherStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        otherSave: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: otherStudent.actor,
              documentId: ownFile.slug,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        otherSubmit: await run(
          outcomeOf(
            submitRequirement({
              actor: otherStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        otherSubmitFolder: await run(
          outcomeOf(
            submitRequirementFolder({
              actor: otherStudent.actor,
              now: readNow,
            })
          )
        ),
        outOfScopeOpenTemplate: await run(
          outcomeOf(
            openRequirementTemplate({
              actor: outOfScopeStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
              versionNo: 1,
            })
          )
        ),
        outOfScopeRead: await run(
          outcomeOf(
            readStudentRequirementView({
              actor: outOfScopeStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        outOfScopeRemove: await run(
          outcomeOf(
            removeRequirementDraft({
              actor: outOfScopeStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        outOfScopeSave: await run(
          outcomeOf(
            saveRequirementDraft({
              actor: outOfScopeStudent.actor,
              documentId: ownFile.slug,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
        outOfScopeSubmit: await run(
          outcomeOf(
            submitRequirement({
              actor: outOfScopeStudent.actor,
              now: readNow,
              requirementSlug: requirement.slug,
            })
          )
        ),
      };

      const studentDetail = await run(
        readStudentRequirementView({
          actor: student.actor,
          now: readNow,
          requirementSlug: requirement.slug,
        })
      );

      const otherList = await run(
        listStudentRequirementsView({ actor: otherStudent.actor, now: readNow })
      );

      const studentList = await run(
        listStudentRequirementsView({ actor: student.actor, now: readNow })
      );

      expect({
        otherDetail: {
          currentVersion: otherDetail.currentVersion,
          statusKey: otherDetail.statusKey,
          versions: otherDetail.versions,
        },
        otherList: otherList.groups
          .flatMap((group) => group.items)
          .map((item) => ({ slug: item.slug, statusKey: item.statusKey })),
        ownerDenials,
        roleDenials,
        studentAfterDenials: {
          statusKey: studentDetail.statusKey,
          versions: fileNames(studentDetail.versions),
        },
        studentList: studentList.groups
          .flatMap((group) => group.items)
          .map((item) => ({ slug: item.slug, statusKey: item.statusKey })),
      }).toStrictEqual({
        otherDetail: {
          currentVersion: null,
          statusKey: "missing",
          versions: [],
        },
        otherList: [{ slug: "denial-report", statusKey: "missing" }],
        ownerDenials: {
          discardOtherFile: {
            code: "FORBIDDEN",
            message: "You can only discard a file you uploaded.",
          },
          otherRemove: {
            code: "CONFLICT",
            message: "There is no draft to remove.",
          },
          otherSave: {
            code: "FORBIDDEN",
            message: "You can only use a file you uploaded.",
          },
          otherSubmit: {
            code: "VALIDATION",
            message: "Upload a file before you submit this requirement.",
          },
          otherSubmitFolder: {
            code: "VALIDATION",
            message:
              "Company Acceptance Form is missing. Upload a draft first. Memorandum of Agreement (MOA) is missing. Upload a draft first. Statement of Co-Responsibility (SCR) is missing. Upload a draft first. Valid IDs (student and parent or guardian) is missing. Upload a draft first. Certificate of Matriculation (COM) is missing. Upload a draft first.",
          },
          outOfScopeOpenTemplate: {
            code: "NOT_FOUND",
            message: "Template not found.",
          },
          outOfScopeRead: {
            code: "NOT_FOUND",
            message: "Requirement not found.",
          },
          outOfScopeRemove: {
            code: "NOT_FOUND",
            message: "Requirement not found.",
          },
          outOfScopeSave: {
            code: "NOT_FOUND",
            message: "Requirement not found.",
          },
          outOfScopeSubmit: {
            code: "NOT_FOUND",
            message: "Requirement not found.",
          },
        },
        roleDenials: {
          discard: forbiddenStudent,
          list: forbiddenStudent,
          openTemplate: forbiddenStudent,
          read: forbiddenStudent,
          remove: forbiddenStudent,
          save: forbiddenStudent,
          submit: forbiddenStudent,
          submitFolder: forbiddenStudent,
        },
        studentAfterDenials: {
          statusKey: "draft",
          versions: ["own.pdf"],
        },
        studentList: [{ slug: "denial-report", statusKey: "draft" }],
      });
    });
  });
});
