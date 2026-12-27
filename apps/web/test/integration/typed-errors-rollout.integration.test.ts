import {
  DocumentValidationError,
  documentValidationError,
  recordLibraryUpload,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  IdentityConflictError,
  IdentityValidationError,
  assignRole,
  identityConflictError,
  inviteStaff,
} from "@catalyst-v2/core/identity";
import {
  InternshipConflictError,
  InternshipValidationError,
  closePosting,
  createPosting,
} from "@catalyst-v2/core/internships";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  ReportingConflictError,
  ReportingValidationError,
  decideDataRequest,
  submitDataRequest,
} from "@catalyst-v2/core/reporting";
import {
  RequestConflictError,
  RequestInputValidationError,
  createPlacementRequest,
} from "@catalyst-v2/core/requests";
import { withTransaction } from "@catalyst-v2/core/transaction";
import {
  VerificationConflictError,
  VerificationValidationError,
  decideReviewRequest,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const failureOf = async <A, E>(
  run: (
    effect: Effect.Effect<E | null, never, AppServices>
  ) => Promise<E | null>,
  effect: Effect.Effect<A, E, AppServices>
) =>
  await run(
    effect.pipe(
      Effect.match({
        onFailure: (error) => error,
        onSuccess: () => null,
      })
    )
  );

const seedInstitution = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);

  return { admin: actor, institution: BigInt(institutionId), institutionId };
};

const seedCompany = async (
  db: Database,
  input: { institutionId: bigint; slug: string }
) =>
  await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@acme.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: input.institutionId,
      registeredName: "Rollout Company",
      slug: input.slug,
      source: "employer_registered",
      status: "verified",
    },
  });

const seedProgramAndTerm = async (db: Database, institutionId: bigint) => {
  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId,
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
      institutionId,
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

  return { program, section, term };
};

const seedStudent = async (
  db: Database,
  input: { institutionId: bigint; slug: string; studentId: string }
) => {
  const user = await db.user.create({
    data: {
      email: `${input.slug}@test.local`,
      givenName: "Sofia",
      institutionId: input.institutionId,
      name: "Sofia Student",
      role: "student",
      slug: input.slug,
      status: "active",
      surname: "Student",
    },
  });

  await db.studentProfile.create({
    data: { studentId: input.studentId, userId: user.id },
  });

  return user;
};

const studentActor = (
  institutionId: bigint,
  user: { id: bigint; slug: string }
) =>
  ({
    assignmentId: user.slug,
    role: "student",
    scopeId: String(institutionId),
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

describe("typed errors rollout through the public facades", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("pins identity validation and duplicate invitation errors", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin } = await seedInstitution(db);

      const invalid = await failureOf(
        run,
        inviteStaff({
          actor: admin,
          email: "not-an-email",
          name: "Bad Email",
          role: "adviser",
        })
      );

      const first = await run(
        inviteStaff({
          actor: admin,
          email: "repeat.staff@test.local",
          name: "Repeat Staff",
          role: "adviser",
        })
      );

      const duplicate = await failureOf(
        run,
        inviteStaff({
          actor: admin,
          email: "repeat.staff@test.local",
          name: "Repeat Staff",
          role: "adviser",
        })
      );

      expect({
        duplicateError:
          duplicate instanceof IdentityConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        first: first.email,
        invalidError:
          invalid instanceof IdentityValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
      }).toStrictEqual({
        duplicateError: {
          reason: "an_account_with_this_email_already_exists",
          transient: false,
        },
        first: "repeat.staff@test.local",
        invalidError: { reason: "enter_a_valid_email", transient: false },
      });
    });
  });

  it("pins internship validation and repeated close conflicts", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institution } = await seedInstitution(db);

      const company = await seedCompany(db, {
        institutionId: institution,
        slug: "rollout-company",
      });

      const employer = await db.user.create({
        data: {
          email: "employer-rollout@test.local",
          givenName: "Evan",
          institutionId: institution,
          name: "Evan Employer",
          role: "company_representative",
          slug: "rollout-employer",
          status: "active",
          surname: "Company Representative",
        },
      });

      await db.company.update({
        data: { employerUserId: employer.id },
        where: { id: company.id },
      });

      const actor: Actor = {
        assignmentId: employer.slug,
        role: "company_representative",
        scopeId: company.slug,
        scopeType: "company",
        userId: String(employer.id),
      };

      const invalid = await failureOf(
        run,
        createPosting({
          actor,
          input: {
            applicationDeadline: "not-a-date",
            conditions: "",
            description: "A valid internship description for testing.",
            endsAt: "2027-05-01",
            location: "Cebu City",
            programId: "bsit",
            slots: 2,
            startsAt: "2027-04-01",
            title: "OJT Developer",
            workMode: "onsite",
          },
        })
      );

      await db.posting.create({
        data: {
          availableSlots: 2,
          companyId: company.id,
          createdById: employer.id,
          deadline: new Date("2027-05-01"),
          description: "A valid internship description for testing.",
          location: "Cebu City",
          positionTitle: "OJT Developer",
          slug: "rollout-posting",
          status: "published",
          workArrangement: "onsite",
        },
      });

      await run(
        closePosting({
          actor,
          postingId: "rollout-posting",
          reason: "The role is filled for this term",
        })
      );

      const duplicate = await failureOf(
        run,
        closePosting({
          actor,
          postingId: "rollout-posting",
          reason: "The role is filled for this term",
        })
      );

      expect({
        duplicateError:
          duplicate instanceof InternshipConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        invalidError:
          invalid instanceof InternshipValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
      }).toStrictEqual({
        duplicateError: {
          reason: "only_a_published_posting_closes",
          transient: false,
        },
        invalidError: { reason: "enter_a_valid_date", transient: false },
      });
    });
  });

  it("pins document validation and repeated resume replacement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institution } = await seedInstitution(db);

      const student = await seedStudent(db, {
        institutionId: institution,
        slug: "rollout-document-student",
        studentId: "20269001",
      });

      const actor = studentActor(institution, student);
      const bytes = new TextEncoder().encode("%PDF-1.7 test");

      const invalid = await failureOf(
        run,
        recordLibraryUpload({
          actor,
          bytes: new Uint8Array([0, 1, 2]),
          declaredType: "application/pdf",
          fileName: "broken.pdf",
          kind: "resume",
          sizeBytes: 3,
          storageKey: "files/2026/12/11111111-1111-1111-1111-111111111111",
        })
      );

      const first = await run(
        recordLibraryUpload({
          actor,
          bytes,
          declaredType: "application/pdf",
          fileName: "first-resume.pdf",
          kind: "resume",
          sizeBytes: bytes.byteLength,
          storageKey: "files/2026/12/22222222-2222-2222-2222-222222222222",
        })
      );

      const repeat = await run(
        recordLibraryUpload({
          actor,
          bytes,
          declaredType: "application/pdf",
          fileName: "second-resume.pdf",
          kind: "resume",
          sizeBytes: bytes.byteLength,
          storageKey: "files/2026/12/33333333-3333-3333-3333-333333333333",
        })
      );

      expect({
        invalidError:
          invalid instanceof DocumentValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
        replaced: repeat.replacedResume?.id === first.file.id,
        replacedName: repeat.replacedResume?.fileName,
        repeatName: repeat.file.fileName,
      }).toStrictEqual({
        invalidError: { reason: "bytes_mismatch", transient: false },
        replaced: true,
        replacedName: "first-resume.pdf",
        repeatName: "second-resume.pdf",
      });
    });
  });

  it("pins request validation and duplicate pending placement requests", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institution } = await seedInstitution(db);
      const program = await seedProgramAndTerm(db, institution);

      const company = await seedCompany(db, {
        institutionId: institution,
        slug: "rollout-request-company",
      });

      const student = await seedStudent(db, {
        institutionId: institution,
        slug: "rollout-request-student",
        studentId: "20269002",
      });

      const actor = studentActor(institution, student);

      const draft = {
        acknowledgment: true,
        category: "schedule_conflict",
        effectiveDate: "2030-01-01",
        reason: "Please correct the recorded schedule details.",
        replacementReadiness: "",
        requestType: "detail_correction",
      };

      const missingPlacement = await failureOf(
        run,
        createPlacementRequest({ actor, draft })
      );

      const enrollment = await db.enrollment.create({
        data: {
          programId: program.program.id,
          sectionId: program.section.id,
          slug: "rollout-request-enrollment",
          studentId: student.id,
          termId: program.term.id,
          yearLevel: 3,
        },
      });

      const placement = await db.placement.create({
        data: {
          companyId: company.id,
          confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
          enrollmentId: enrollment.id,
          officialStartDate: new Date("2026-08-17"),
          positionTitle: "OJT Intern",
          programId: program.program.id,
          requiredHoursSnapshot: 300,
          sectionId: program.section.id,
          slug: "rollout-request-placement",
          source: "internal",
          status: "pending_requirements",
          studentId: student.id,
        },
      });

      const created = await run(createPlacementRequest({ actor, draft }));

      const duplicate = await failureOf(
        run,
        createPlacementRequest({ actor, draft })
      );

      expect({
        createdSlug: created.slug.length > 0,
        duplicateError:
          duplicate instanceof RequestConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        missingPlacementError:
          missingPlacement instanceof RequestInputValidationError
            ? {
                reason: missingPlacement.reason,
                transient: missingPlacement.transient,
              }
            : null,
        placementId: placement.slug,
      }).toStrictEqual({
        createdSlug: true,
        duplicateError: {
          reason:
            "you_already_have_a_pending_request_of_this_type_with_the_same_explanation",
          transient: false,
        },
        missingPlacementError: {
          reason:
            "you_do_not_have_a_current_placement_to_change_contact_your_adviser_or_the_ojt_of",
          transient: false,
        },
        placementId: "rollout-request-placement",
      });
    });
  });

  it("rolls back identity role assignment and audit rows on a late failure", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, institution } = await seedInstitution(db);

      const student = await seedStudent(db, {
        institutionId: institution,
        slug: "rollout-rollback-student",
        studentId: "20269003",
      });

      const failure = await failureOf(
        run,
        withTransaction(
          Effect.gen(function* lateRoleFailure() {
            yield* assignRole({
              actor: admin,
              role: "adviser",
              scopeId: String(institution),
              scopeType: "institution",
              userId: String(student.id),
            });

            return yield* identityConflictError("this_role_is_already_active");
          })
        )
      );

      const user = await db.user.findUniqueOrThrow({
        where: { id: student.id },
      });

      const auditCount = await db.auditLog.count({
        where: { action: "identity.role.assign" },
      });

      expect({
        failureTag: failure?._tag ?? null,
        role: user.role,
        auditCount,
      }).toStrictEqual({
        auditCount: 0,
        failureTag: "IdentityConflictError",
        role: "student",
      });
    });
  });

  it("rolls back document library upload and audit rows on a late failure", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institution } = await seedInstitution(db);

      const student = await seedStudent(db, {
        institutionId: institution,
        slug: "rollout-document-rollback",
        studentId: "20269004",
      });

      const actor = studentActor(institution, student);
      const bytes = new TextEncoder().encode("%PDF-1.7 rollback");

      const failure = await failureOf(
        run,
        withTransaction(
          Effect.gen(function* lateDocumentFailure() {
            yield* recordLibraryUpload({
              actor,
              bytes,
              declaredType: "application/pdf",
              fileName: "rollback.pdf",
              kind: "resume",
              sizeBytes: bytes.byteLength,
              storageKey: "files/2026/12/44444444-4444-4444-4444-444444444444",
            });

            return yield* documentValidationError("bytes_mismatch");
          })
        )
      );

      const fileCount = await db.file.count({
        where: { originalFilename: "rollback.pdf" },
      });

      const auditCount = await db.auditLog.count({
        where: { action: "document.library_upload" },
      });

      expect({
        failureTag: failure?._tag ?? null,
        fileCount,
        auditCount,
      }).toStrictEqual({
        auditCount: 0,
        failureTag: "DocumentValidationError",
        fileCount: 0,
      });
    });
  });

  it("pins reporting validation and repeated decision errors", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, institution } = await seedInstitution(db);

      const student = await seedStudent(db, {
        institutionId: institution,
        slug: "typed-reporting-student",
        studentId: "20269090",
      });

      const requester = studentActor(institution, student);
      const now = new Date("2026-06-01T12:00:00.000Z");

      const invalid = await failureOf(
        run,
        submitDataRequest({
          actor: requester,
          details: "Please share my records.",
          now,
          type: "bogus",
        })
      );

      const submitted = await run(
        submitDataRequest({
          actor: requester,
          details: "Please share my records.",
          now,
          type: "access",
        })
      );

      await run(
        decideDataRequest({
          actionTaken: "Record copy sent",
          actor: admin,
          decision: "approved",
          id: submitted.id,
          now,
          reason: "Request verified with the requester",
        })
      );

      const duplicate = await failureOf(
        run,
        decideDataRequest({
          actionTaken: "Record copy sent again",
          actor: admin,
          decision: "approved",
          id: submitted.id,
          now,
          reason: "Request verified with the requester",
        })
      );

      expect({
        duplicate:
          duplicate instanceof ReportingConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        invalid:
          invalid instanceof ReportingValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
      }).toStrictEqual({
        duplicate: {
          reason: "the_request_already_has_a_decision",
          transient: false,
        },
        invalid: { reason: "choose_a_request_type", transient: false },
      });
    });
  });

  it("pins verification validation and repeated decision errors", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institution } = await seedInstitution(db);

      const manager = await db.user.create({
        data: {
          email: "manager-typed@test.local",
          givenName: "Mia",
          institutionId: institution,
          name: "Mia Manager",
          role: "auditor",
          slug: "typed-manager",
          status: "active",
          surname: "Manager",
        },
      });

      const managerActor: Actor = {
        assignmentId: manager.slug,
        role: "auditor",
        scopeId: String(institution),
        scopeType: "institution",
        userId: String(manager.id),
      };

      const file = await db.file.create({
        data: {
          mimeType: "application/pdf",
          originalFilename: "registration.pdf",
          sizeBytes: 1024n,
          slug: "typed-registration-file",
          storageKey: "test/typed-registration.pdf",
          uploadedById: manager.id,
        },
      });

      const company = await db.company.create({
        data: {
          address: "1 Typed Street",
          contactEmail: "typed@example.com",
          contactPhone: "+63 2 555 0109",
          industry: "Technology",
          institutionId: institution,
          registeredName: "Typed Company",
          slug: "typed-company",
          source: "employer_registered",
          status: "pending_verification",
          submittedById: manager.id,
        },
      });

      await db.companyDocument.create({
        data: {
          companyId: company.id,
          documentType: "registration",
          fileId: file.id,
          slug: "typed-registration-v1",
          status: "submitted",
          versionNo: 1,
        },
      });

      const invalid = await failureOf(
        run,
        decideReviewRequest({
          actor: managerActor,
          decision: "return",
          expectedRevision: 1,
          reason: "abcd",
          requestId: company.slug,
        })
      );

      const decided = await run(
        decideReviewRequest({
          actor: managerActor,
          decision: "approve",
          expectedRevision: 1,
          reason: "Evidence is complete",
          requestId: company.slug,
        })
      );

      const duplicate = await failureOf(
        run,
        decideReviewRequest({
          actor: managerActor,
          decision: "approve",
          expectedRevision: 1,
          reason: "Evidence is complete",
          requestId: company.slug,
        })
      );

      expect({
        decided: decided.id,
        duplicate:
          duplicate instanceof VerificationConflictError
            ? { reason: duplicate.reason, transient: duplicate.transient }
            : null,
        invalid:
          invalid instanceof VerificationValidationError
            ? { reason: invalid.reason, transient: invalid.transient }
            : null,
      }).toStrictEqual({
        decided: company.slug,
        duplicate: {
          reason:
            "this_request_holds_a_decision_reload_the_request_to_read_the_check",
          transient: false,
        },
        invalid: {
          reason: "write_a_reason_with_5_characters_or_more",
          transient: false,
        },
      });
    });
  });
});
