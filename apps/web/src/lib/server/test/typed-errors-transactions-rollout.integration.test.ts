import {
  AcademicsConflictError,
  AcademicsValidationError,
  academicsConflictError,
  createTerm,
  getTerm,
  updateTerm,
} from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  OrganizationsConflictError,
  OrganizationsNotFoundError,
  decideMembership,
  organizationsConflictError,
  requestMembership,
} from "@catalyst-v2/core/organizations";
import {
  RequirementsConflictError,
  removeRequirementDraft,
  requirementsConflictError,
  saveRequirementDraft,
  submitRequirement,
} from "@catalyst-v2/core/requirements";
import { withTransaction } from "@catalyst-v2/core/transaction";
import type { Database } from "@catalyst-v2/db";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

const failureOf = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error,
      onSuccess: () => null,
    })
  );

const seedRequirementFacts = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1",
    endDate: "2026-12-18",
    institutionId: institution,
    name: "2026-2027 First Semester",
    semester: "first",
    slug: "2026-1",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@rollout.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Rollout Company",
    slug: "rollout-company",
    source: "employer_registered",
    status: "verified",
  });

  const adviser = await db.orm.public.User.create({
    email: "adviser-rollout@test.local",
    givenName: "Ada",
    institutionId: institution,
    name: "Ada Adviser",
    role: "adviser",
    slug: "adviser-rollout",
    status: "active",
    surname: "Adviser",
  });

  const student = await db.orm.public.User.create({
    email: "student-rollout@test.local",
    givenName: "Rita",
    institutionId: institution,
    name: "Rita Student",
    role: "student",
    slug: "student-rollout",
    status: "active",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20260901",
    userId: student.id,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "enrollment-rollout",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  await db.orm.public.Placement.create({
    adviserId: adviser.id,
    companyId: company.id,
    confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
    enrollmentId: enrollment.id,
    officialStartDate: "2026-08-17",
    positionTitle: "OJT Intern",
    programId: program.id,
    requiredHoursSnapshot: 300,
    sectionId: section.id,
    slug: "placement-rollout",
    source: "internal",
    status: "pending_requirements",
    studentId: student.id,
  });

  const requirement = await db.orm.public.Requirement.create({
    allowedFileFormats: "pdf",
    createdById: BigInt(admin.userId),
    isCurrent: true,
    isRequired: true,
    name: "Training Plan",
    scopeProgramId: program.id,
    scopeSectionId: section.id,
    scopeTermId: term.id,
    scopeYearLevel: 3,
    slug: "training-plan",
    stage: "during",
    status: "active",
  });

  const file = await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: "training-plan.pdf",
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug: "rollout-file",
    storageKey: "test/rollout-file.pdf",
    uploadedById: student.id,
  });

  return {
    actor: {
      assignmentId: student.slug,
      role: "student",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(student.id),
    } satisfies Actor,
    file,
    requirement,
    studentId: student.id,
  };
};

const seedOrganizationFacts = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const employer = await db.orm.public.User.create({
    email: "employer-rollout@test.local",
    givenName: "Evan",
    institutionId: institution,
    name: "Evan Employer",
    role: "company_representative",
    slug: "employer-rollout",
    status: "active",
    surname: "Company Representative",
  });

  const auditor = await db.orm.public.User.create({
    email: "auditor-rollout@test.local",
    givenName: "Ari",
    institutionId: institution,
    name: "Ari Auditor",
    role: "auditor",
    slug: "auditor-rollout",
    status: "active",
    surname: "Auditor",
  });

  const company = await db.orm.public.Company.create({
    address: "1 Rollout Road",
    contactEmail: "hr@rollout-company.test",
    contactPhone: "032-123-4567",
    industry: "Logistics",
    institutionId: institution,
    registeredName: "Rollout Logistics",
    slug: "rollout-logistics",
    source: "employer_registered",
    status: "draft",
  });

  const proof = await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: "proof.pdf",
    scanStatus: "clean",
    sizeBytes: 1024n,
    slug: "rollout-proof",
    storageKey: "test/rollout-proof.pdf",
    uploadedById: employer.id,
  });

  return {
    actor: {
      assignmentId: employer.slug,
      role: "company_representative",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(employer.id),
    } satisfies Actor,
    auditorActor: {
      assignmentId: auditor.slug,
      role: "auditor",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(auditor.id),
    } satisfies Actor,
    company,
    proof,
  };
};

describe("typed errors and transactions for academics", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("maps a duplicate term conflict and rolls back a late failure", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const duplicate = await run(
        failureOf(
          createTerm({
            actor,
            endsAt: "2027-12-18",
            semester: "first",
            startsAt: "2027-08-16",
            state: "planned",
          })
        )
      );

      if (!(duplicate instanceof AcademicsConflictError)) {
        throw new TypeError("Expected an academics conflict error.");
      }

      expect({
        reason: duplicate.reason,
        tag: duplicate._tag,
        transient: duplicate.transient,
      }).toStrictEqual({
        reason: "term_code_exists",
        tag: "AcademicsConflictError",
        transient: false,
      });

      expect(mapModuleFailure(duplicate)).toStrictEqual({
        code: "CONFLICT",
        message: "A term for this academic year and semester already exists.",
      });

      const rollback = await run(
        failureOf(
          withTransaction(
            Effect.gen(function* lateUpdateFailure() {
              yield* updateTerm({
                actor,
                endsAt: "2028-05-31",
                id: created.id,
                semester: "second",
                startsAt: "2028-01-11",
              });

              return yield* academicsConflictError("duplicate_record");
            })
          )
        )
      );

      const unchanged = await run(getTerm({ actor, id: created.id }));

      const updateAuditCount = await db.orm.public.AuditLog.where({
        action: "term.update",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        endsAt: unchanged?.endsAt.toISOString().slice(0, 10),
        failureTag: rollback?._tag,
        name: unchanged?.name,
        updateAuditCount,
      }).toStrictEqual({
        endsAt: "2027-12-18",
        failureTag: "AcademicsConflictError",
        name: "2027-2028 A.Y. First Semester",
        updateAuditCount: 0,
      });

      const validation = await run(
        failureOf(
          createTerm({
            actor,
            endsAt: "2027-12-18",
            semester: "first",
            startsAt: "not-a-date",
            state: "planned",
          })
        )
      );

      if (!(validation instanceof AcademicsValidationError)) {
        throw new TypeError("Expected an academics validation error.");
      }

      expect(mapModuleFailure(validation)).toStrictEqual({
        code: "VALIDATION",
        message: "Enter valid start and end dates.",
      });
    });
  });
});

describe("typed errors and transactions for organizations", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rolls back request membership rows, then commits and rejects a duplicate request", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedOrganizationFacts(db);

      const rollback = await run(
        failureOf(
          withTransaction(
            Effect.gen(function* lateMembershipFailure() {
              yield* requestMembership({
                actor: seeded.actor,
                actorName: "Evan Employer",
                companyId: seeded.company.slug,
                proofFileId: seeded.proof.slug,
              });

              return yield* organizationsConflictError(
                "company_decision_invalid"
              );
            })
          )
        )
      );

      const afterRollback = {
        auditCount: await db.orm.public.AuditLog.where({
          action: "membership.request",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        claimCount: await db.orm.public.EmployerClaim.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        jobCount: await db.orm.public.Job.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        notificationCount: await db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
      };

      expect({
        afterRollback,
        failureTag: rollback?._tag,
      }).toStrictEqual({
        afterRollback: {
          auditCount: 0,
          claimCount: 0,
          jobCount: 0,
          notificationCount: 0,
        },
        failureTag: "OrganizationsConflictError",
      });

      const requested = await run(
        requestMembership({
          actor: seeded.actor,
          actorName: "Evan Employer",
          companyId: seeded.company.slug,
          proofFileId: seeded.proof.slug,
        })
      );

      const duplicate = await run(
        failureOf(
          requestMembership({
            actor: seeded.actor,
            actorName: "Evan Employer",
            companyId: seeded.company.slug,
            proofFileId: seeded.proof.slug,
          })
        )
      );

      if (!(duplicate instanceof OrganizationsConflictError)) {
        throw new TypeError("Expected an organizations conflict error.");
      }

      expect({
        auditCount: await db.orm.public.AuditLog.where({
          action: "membership.request",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        claimCount: await db.orm.public.EmployerClaim.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        duplicateReason: duplicate.reason,
        duplicateTransient: duplicate.transient,
        jobCount: await db.orm.public.Job.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        mapped: mapModuleFailure(duplicate),
        notificationCount: await db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        requestedStatus: requested.status,
      }).toStrictEqual({
        auditCount: 1,
        claimCount: 1,
        duplicateReason: "membership_claim_pending",
        duplicateTransient: false,
        jobCount: 1,
        mapped: {
          code: "CONFLICT",
          message: "A claim for this company is already pending.",
        },
        notificationCount: 1,
        requestedStatus: "pending",
      });

      const missing = await run(
        failureOf(
          decideMembership({
            actor: seeded.auditorActor,
            decision: "reject",
            membershipId: "missing-membership",
            reason: "The reason is needed for this check.",
          })
        )
      );

      if (!(missing instanceof OrganizationsNotFoundError)) {
        throw new TypeError("Expected an organizations not found error.");
      }

      expect(mapModuleFailure(missing)).toStrictEqual({
        code: "NOT_FOUND",
        message: "Membership not found.",
      });
    });
  });
});

describe("typed errors and transactions for requirements", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rolls back a late draft failure and rejects the repeated submission", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedRequirementFacts(db);
      const now = new Date("2026-09-10T08:00:00.000Z");

      const rollback = await run(
        failureOf(
          withTransaction(
            Effect.gen(function* lateDraftFailure() {
              yield* saveRequirementDraft({
                actor: seeded.actor,
                documentId: seeded.file.slug,
                now,
                requirementSlug: seeded.requirement.slug,
              });

              return yield* requirementsConflictError("template_not_ready");
            })
          )
        )
      );

      const afterRollback = {
        auditCount: await db.orm.public.AuditLog.where({
          action: "requirement.draft_save",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        submissionCount: await db.orm.public.DocumentSubmission.aggregate(
          (a) => ({
            total: a.count(),
          })
        ).then((r) => r.total),
        versionCount: await db.orm.public.DocumentSubmissionVersion.aggregate(
          (a) => ({ total: a.count() })
        ).then((r) => r.total),
      };

      expect({
        afterRollback,
        failureTag: rollback?._tag,
      }).toStrictEqual({
        afterRollback: {
          auditCount: 0,
          submissionCount: 0,
          versionCount: 0,
        },
        failureTag: "RequirementsConflictError",
      });

      const saved = await run(
        saveRequirementDraft({
          actor: seeded.actor,
          documentId: seeded.file.slug,
          now,
          requirementSlug: seeded.requirement.slug,
        })
      );

      const submitted = await run(
        submitRequirement({
          actor: seeded.actor,
          now,
          requirementSlug: seeded.requirement.slug,
        })
      );

      const duplicate = await run(
        failureOf(
          submitRequirement({
            actor: seeded.actor,
            now,
            requirementSlug: seeded.requirement.slug,
          })
        )
      );

      if (!(duplicate instanceof RequirementsConflictError)) {
        throw new TypeError("Expected a requirements conflict error.");
      }

      const storedSubmission = await db.orm.public.DocumentSubmission.where({
        studentId: seeded.studentId,
      }).firstOrThrow();

      expect({
        auditCount: await db.orm.public.AuditLog.where({
          action: "requirement.submit",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        duplicateReason: duplicate.reason,
        duplicateTransient: duplicate.transient,
        mapped: mapModuleFailure(duplicate),
        savedVersionNo: saved.versionNo,
        submissionStatus: storedSubmission.status,
        submittedVersionNo: submitted.versionNo,
      }).toStrictEqual({
        auditCount: 1,
        duplicateReason: "already_submitted_review",
        duplicateTransient: false,
        mapped: {
          code: "CONFLICT",
          message: "This requirement is already submitted for adviser review.",
        },
        savedVersionNo: 1,
        submissionStatus: "submitted",
        submittedVersionNo: 1,
      });

      const removedNoDraft = await run(
        failureOf(
          removeRequirementDraft({
            actor: seeded.actor,
            now,
            requirementSlug: seeded.requirement.slug,
          })
        )
      );

      expect({
        tag: removedNoDraft?._tag,
        mapped:
          removedNoDraft instanceof RequirementsConflictError
            ? mapModuleFailure(removedNoDraft)
            : null,
      }).toStrictEqual({
        tag: "RequirementsConflictError",
        mapped: {
          code: "CONFLICT",
          message:
            "Submitted files cannot be removed while waiting for review.",
        },
      });
    });
  });
});
