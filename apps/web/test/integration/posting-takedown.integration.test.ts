import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  applyToPosting,
  respondToOffer,
  reviewApplication,
  scheduleInterview,
  sendOffer,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  closePosting,
  correctPublishedPosting,
  createPosting,
  deletePostingDraft,
  defaultDiscoveryCriteria,
  discoverPostings,
  duplicatePosting,
  runScheduledPostingPublications,
  savePublicationDraft,
  schedulePostingPublication,
  getPosting,
  getDiscoveryPosting,
  getVerifiedCompanyProfile,
  listSavedBookmarks,
  listPostings,
  publishPosting,
  reopenPosting,
  runPostingDeadlineJobs,
  setPostingBookmark,
  requestPostingRepublishReview,
  reviewPostingRepublish,
  takeDownPosting,
  updatePosting,
} from "@catalyst-v2/core/internships";
import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  decideEvidence,
  defineEvidenceRule,
  evidenceDateKey,
  evidenceDesk,
  evidenceToday,
  requestEvidenceCompliance,
  submitEvidence,
  updateVerification,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime, Option, Result, Schema } from "effect";
import { TestClock } from "effect/testing";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";
import { truncateTestDatabase } from "./truncate";

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

const auditMetadataSchema = Schema.Struct({ category: Schema.String });

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const seedWorld = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();

  const makeUser = async (
    slug: string,
    role: "auditor" | "company_representative" | "student"
  ) =>
    await db.orm.public.User.create({
      email: `${slug}@takedown.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const auditor = await makeUser("takedown-auditor", "auditor");

  const representative = await makeUser(
    "takedown-representative",
    "company_representative"
  );

  const firstStudent = await makeUser("takedown-student-one", "student");
  const secondStudent = await makeUser("takedown-student-two", "student");
  const thirdStudent = await makeUser("takedown-student-three", "student");

  await Promise.all(
    [firstStudent, secondStudent, thirdStudent].map(
      async (student, index) =>
        await db.orm.public.StudentProfile.create({
          studentId: `2026122${index}`,
          userId: student.id,
        })
    )
  );

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "12345",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Takedown Test Company",
    slug: "takedown-test-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Director",
    slug: "takedown-representative-member",
    status: "active",
    userId: representative.id,
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "TAKEDOWN-2026-1",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "Takedown Term",
    semester: "first",
    slug: "takedown-term",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "takedown-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "takedown-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollments = new Map<string, { id: bigint }>();

  await Promise.all(
    [firstStudent, secondStudent, thirdStudent].map(async (student, index) => {
      const enrollment = await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: `takedown-enrollment-${index}`,
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      });

      enrollments.set(String(student.id), { id: enrollment.id });
    })
  );

  const postingData = {
    availableSlots: 3,
    companyId: company.id,
    createdById: representative.id,
    deadline: addDays(now, 30).toISOString().slice(0, 10),
    description: "Build and test software applications with the team.",
    eligibleAllPrograms: true,
    expectedStartDate: addDays(now, 35).toISOString().slice(0, 10),
    location: "Manila",
    positionTitle: "OJT Developer",
    publishedAt: now,
    workArrangement: "onsite" as const,
  };

  const posting = await db.orm.public.Posting.create({
    ...postingData,
    slug: "affected-posting",
    status: "published",
  });

  const otherPosting = await db.orm.public.Posting.create({
    ...postingData,
    positionTitle: "Other Developer",
    slug: "other-posting",
    status: "published",
  });

  const placement = await db.orm.public.Placement.create({
    companyId: company.id,
    confirmedAt: addDays(now, -10),
    creditCeilingHoursSnapshot: 480,
    deployedAt: addDays(now, -5),
    enrollmentId: enrollments.get(String(thirdStudent.id))?.id ?? null,
    officialStartDate: addDays(now, -5).toISOString().slice(0, 10),
    positionTitle: posting.positionTitle,
    postingId: posting.id,
    programId: program.id,
    requiredHoursSnapshot: 300,
    sectionId: section.id,
    slug: "takedown-placement",
    source: "internal",
    status: "active",
    studentId: thirdStudent.id,
  });

  return {
    auditor,
    auditorActor: actorOf(auditor, "auditor", institutionId, "institution"),
    company,
    enrollmentFor: (userId: string) => enrollments.get(userId)?.id ?? null,
    firstStudent,
    firstStudentActor: actorOf(
      firstStudent,
      "student",
      institutionId,
      "institution"
    ),
    now,
    otherPosting,
    placement,
    posting,
    program,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    secondStudent,
    secondStudentActor: actorOf(
      secondStudent,
      "student",
      institutionId,
      "institution"
    ),
    section,
    term,
    thirdStudent,
    thirdStudentActor: actorOf(
      thirdStudent,
      "student",
      institutionId,
      "institution"
    ),
  };
};

describe("posting takedown", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("takes down one posting with a category and explanation, hides only it and preserves placements", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.representativeActor,
              category: "misleading_information",
              explanation: "The role duties are misleading.",
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.firstStudentActor,
              category: "misleading_information",
              explanation: "The role duties are misleading.",
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.auditorActor,
              category: "not_a_category",
              explanation: "The role duties are misleading.",
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "VALIDATION",
          message: "Choose a valid takedown category.",
        }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.auditorActor,
              category: "misleading_information",
              explanation: "  ",
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "VALIDATION",
          message: "Write a takedown explanation with 5 characters or more.",
        }
      );

      const takenDown = await run(
        takeDownPosting({
          actor: world.auditorActor,
          category: "misleading_information",
          explanation: "The role duties are misleading.",
          postingId: world.posting.slug,
        })
      );

      assert.equal(takenDown.takedownStatus, "taken_down");
      assert.equal(takenDown.takedownCategory, "misleading_information");
      assert.equal(
        takenDown.takedownExplanation,
        "The role duties are misleading."
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            requestPostingRepublishReview({
              actor: {
                ...world.representativeActor,
                scopeId: "another-company",
              },
              postingId: world.posting.slug,
            })
          )
        ),
        { code: "NOT_FOUND", message: "Posting not found." }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            getPosting({
              actor: world.firstStudentActor,
              postingId: world.posting.slug,
            })
          )
        ),
        { code: "NOT_FOUND", message: "Posting not found." }
      );

      const other = await run(
        getPosting({
          actor: world.firstStudentActor,
          postingId: world.otherPosting.slug,
        })
      );

      assert.equal(other.takedownStatus, null);

      const repView = await run(
        getPosting({
          actor: world.representativeActor,
          postingId: world.posting.slug,
        })
      );

      assert.equal(repView.takedownCategory, "misleading_information");
      assert.equal(
        repView.takedownExplanation,
        "The role duties are misleading."
      );

      const visible = await run(
        listPostings({
          actor: world.firstStudentActor,
          scope: "all",
          search: "",
        })
      );

      assert.equal(
        visible.some((posting) => posting.id === world.posting.slug),
        false
      );
      assert.equal(
        visible.some((posting) => posting.id === world.otherPosting.slug),
        true
      );

      const placement = await db.orm.public.Placement.where({
        id: world.placement.id,
      }).firstOrThrow();

      assert.equal(placement.status, "active");
      assert.equal(placement.postingId, world.posting.id);

      const audits = await db.orm.public.AuditLog.where({
        action: "posting.takedown",
        entitySlug: world.posting.slug,
        entityType: "posting",
      })
        .select("action", "entitySlug", "newValues")
        .all();

      assert.equal(audits.length, 1);
      const [firstAudit] = audits;

      assert.ok(firstAudit);

      const auditMetadata = Schema.decodeUnknownOption(auditMetadataSchema)(
        firstAudit.newValues
      );

      assert.equal(
        Option.isSome(auditMetadata) ? auditMetadata.value.category : null,
        "misleading_information"
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            updatePosting({
              actor: world.representativeActor,
              input: {
                applicationDeadline: addDays(world.now, 25)
                  .toISOString()
                  .slice(0, 10),
                conditions: "Updated conditions",
                description:
                  "Corrected description of the internship role and duties.",
                endsAt: addDays(world.now, 45).toISOString().slice(0, 10),
                location: "Manila",
                programId: world.program.slug,
                slots: 3,
                startsAt: addDays(world.now, 35).toISOString().slice(0, 10),
                title: "Corrected OJT Developer",
                workMode: "onsite",
              },
              postingId: world.posting.slug,
            })
          )
        ),
        { code: "ok", message: "" }
      );
    });
  });

  it("blocks recruitment actions, cancels upcoming interviews and reminders once, and sends role-appropriate notices", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const firstApplication = await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.firstStudent.id)),
        postingId: world.posting.id,
        slug: "affected-application",
        status: "submitted",
        studentId: world.firstStudent.id,
      });

      const secondApplication = await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.secondStudent.id)),
        postingId: world.posting.id,
        slug: "offer-application",
        status: "submitted",
        studentId: world.secondStudent.id,
      });

      const otherApplication = await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.secondStudent.id)),
        postingId: world.otherPosting.id,
        slug: "other-application",
        status: "submitted",
        studentId: world.secondStudent.id,
      });

      await run(
        scheduleInterview({
          actor: world.representativeActor,
          applicationId: firstApplication.slug,
          mode: "video",
          notes: "Bring your portfolio",
          scheduledAt: addDays(world.now, 2).toISOString(),
        })
      );

      const sentOffer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: secondApplication.slug,
          responseDeadline: addDays(world.now, 7).toISOString(),
        })
      );

      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${firstApplication.slug}:%`)
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        4
      );

      await run(
        takeDownPosting({
          actor: world.auditorActor,
          category: "misleading_information",
          explanation: "The role duties are misleading.",
          postingId: world.posting.slug,
        })
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.auditorActor,
              category: "misleading_information",
              explanation: "The role duties are misleading.",
              postingId: world.posting.slug,
            })
          )
        ),
        { code: "CONFLICT", message: "The posting is already taken down." }
      );

      const cancels = await db.orm.public.AuditLog.where({
        action: "application.interview_cancel",
        entitySlug: firstApplication.slug,
        entityType: "application",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(cancels, 1);
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${firstApplication.slug}:%`)
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      const repNotices = await db.orm.public.Notification.where({
        recipientId: world.representative.id,
      })
        .select("body", "title")
        .orderBy((x) => x.id.asc())
        .all();

      const takedownNotice = repNotices.find((notice) =>
        notice.title.includes("Posting taken down")
      );

      assert.ok(takedownNotice);
      assert.match(takedownNotice.body ?? "", /Misleading information/u);
      assert.match(
        takedownNotice.body ?? "",
        /The role duties are misleading\./u
      );
      assert.match(takedownNotice.body ?? "", /Correct the posting/u);

      const studentNotices = await db.orm.public.Notification.where({
        recipientId: world.firstStudent.id,
      })
        .select("body", "title")
        .all();

      assert.ok(studentNotices.length >= 1);
      assert.equal(
        studentNotices.some(
          (notice) =>
            (notice.body ?? "").includes("misleading") ||
            (notice.body ?? "").includes("Misleading") ||
            (notice.body ?? "").includes("role duties")
        ),
        false
      );
      assert.equal(
        studentNotices.some(
          (notice) =>
            notice.title.toLowerCase().includes("unavailable") ||
            notice.title.toLowerCase().includes("cancelled")
        ),
        true
      );

      const unavailable = {
        code: "CONFLICT",
        message: "The posting is unavailable.",
      };

      assert.deepEqual(
        await run(
          outcomeOf(
            applyToPosting({
              actor: world.thirdStudentActor,
              consent: true,
              endorsementDocumentId: "endorsement",
              postingId: world.posting.slug,
              resumeDocumentId: "resume",
              sharingAcknowledged: true,
            })
          )
        ),
        unavailable
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            reviewApplication({
              actor: world.representativeActor,
              applicationId: firstApplication.slug,
              status: "shortlisted",
            })
          )
        ),
        unavailable
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            scheduleInterview({
              actor: world.representativeActor,
              applicationId: firstApplication.slug,
              mode: "video",
              scheduledAt: addDays(world.now, 3).toISOString(),
            })
          )
        ),
        unavailable
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            sendOffer({
              actor: world.representativeActor,
              applicationId: firstApplication.slug,
              responseDeadline: addDays(world.now, 7).toISOString(),
            })
          )
        ),
        unavailable
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            respondToOffer({
              acknowledged: true,
              actor: world.secondStudentActor,
              offerId: sentOffer.offer.id,
              response: "accept",
            })
          )
        ),
        unavailable
      );

      const stillActive = await db.orm.public.Placement.where({
        id: world.placement.id,
      }).firstOrThrow();

      assert.equal(stillActive.status, "active");

      assert.deepEqual(
        await run(
          outcomeOf(
            reviewApplication({
              actor: world.representativeActor,
              applicationId: otherApplication.slug,
              status: "shortlisted",
            })
          )
        ),
        { code: "ok", message: "" }
      );
    });
  });

  it("requires correction and Auditor review before republication while ordinary publication and closure stay separate", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.firstStudent.id)),
        postingId: world.posting.id,
        slug: "correction-application",
        status: "submitted",
        studentId: world.firstStudent.id,
      });

      await run(
        takeDownPosting({
          actor: world.auditorActor,
          category: "fraudulent_recruitment",
          explanation: "The posting asks for recruitment fees.",
          postingId: world.posting.slug,
        })
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            publishPosting({
              actor: world.representativeActor,
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "CONFLICT",
          message: "The posting needs Auditor review before republication.",
        }
      );

      const correctedInput = {
        applicationDeadline: addDays(world.now, 25).toISOString().slice(0, 10),
        conditions: "No fees are required.",
        description:
          "Corrected description of the internship role with no fees.",
        endsAt: addDays(world.now, 45).toISOString().slice(0, 10),
        location: "Manila",
        programId: world.program.slug,
        slots: 3,
        startsAt: addDays(world.now, 35).toISOString().slice(0, 10),
        title: "Corrected OJT Developer",
        workMode: "onsite" as const,
      };

      const corrected = await run(
        updatePosting({
          actor: world.representativeActor,
          input: correctedInput,
          postingId: world.posting.slug,
        })
      );

      assert.equal(corrected.title, "Corrected OJT Developer");

      const requested = await run(
        requestPostingRepublishReview({
          actor: world.representativeActor,
          postingId: world.posting.slug,
        })
      );

      assert.equal(requested.takedownStatus, "pending_review");
      assert.ok(requested.takedownRequestedAt !== null);

      assert.deepEqual(
        await run(
          outcomeOf(
            updatePosting({
              actor: world.representativeActor,
              input: correctedInput,
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "CONFLICT",
          message: "The posting correction is under Auditor review.",
        }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            reviewPostingRepublish({
              actor: world.representativeActor,
              decision: "approve",
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        }
      );

      const returned = await run(
        reviewPostingRepublish({
          actor: world.auditorActor,
          decision: "return",
          note: "Add the corrected schedule.",
          postingId: world.posting.slug,
        })
      );

      assert.equal(returned.takedownStatus, "returned");
      assert.equal(returned.takedownReviewNote, "Add the corrected schedule.");

      await run(
        requestPostingRepublishReview({
          actor: world.representativeActor,
          postingId: world.posting.slug,
        })
      );

      const approved = await run(
        reviewPostingRepublish({
          actor: world.auditorActor,
          decision: "approve",
          note: "Correction reviewed.",
          postingId: world.posting.slug,
        })
      );

      assert.equal(approved.takedownStatus, "approved");
      assert.equal(approved.status, "draft");

      const repNotices = await db.orm.public.Notification.where({
        recipientId: world.representative.id,
      })
        .select("title")
        .all();

      assert.equal(
        repNotices.some((notice) =>
          notice.title.includes("Posting approved for republication")
        ),
        true
      );

      const republished = await run(
        publishPosting({
          actor: world.representativeActor,
          postingId: world.posting.slug,
        })
      );

      assert.equal(republished.takedownStatus, "cleared");
      assert.equal(republished.status, "published");

      const visible = await run(
        getPosting({
          actor: world.firstStudentActor,
          postingId: world.posting.slug,
        })
      );

      assert.equal(visible.title, "Corrected OJT Developer");

      const draft = await run(
        createPosting({
          actor: world.representativeActor,
          input: {
            applicationDeadline: addDays(world.now, 20)
              .toISOString()
              .slice(0, 10),
            conditions: null,
            description: "Ordinary direct publication posting description.",
            endsAt: addDays(world.now, 50).toISOString().slice(0, 10),
            location: "Manila",
            programId: world.program.slug,
            slots: 2,
            startsAt: addDays(world.now, 30).toISOString().slice(0, 10),
            title: "Ordinary Developer",
            workMode: "onsite",
          },
        })
      );

      assert.equal(draft.takedownStatus, null);

      const direct = await run(
        publishPosting({
          actor: world.representativeActor,
          postingId: draft.id,
        })
      );

      assert.equal(direct.status, "published");
      assert.equal(direct.takedownStatus, null);

      const closed = await run(
        closePosting({
          actor: world.representativeActor,
          postingId: draft.id,
          reason: "Intake is complete for this term.",
        })
      );

      assert.equal(closed.status, "closed");
      assert.equal(closed.takedownStatus, null);
      assert.equal(closed.closeReason, "Intake is complete for this term.");

      const ordinaryTakedownNotices = await db.orm.public.Notification.where({
        recipientId: world.representative.id,
      })
        .select("body", "title")
        .all();

      assert.equal(
        ordinaryTakedownNotices.some((notice) =>
          notice.title.includes("Posting taken down: Ordinary Developer")
        ),
        false
      );

      const ordinaryAudits = await db.orm.public.AuditLog.where({
        action: "posting.takedown",
        entitySlug: draft.id,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(ordinaryAudits, 0);
    });
  });

  it("keeps a posting takedown in force after another restriction approval", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const image = readFileSync(
        new URL("../registration-1.jpg", import.meta.url)
      ).toString("base64");

      const today = evidenceToday(new Date());
      const futureExpiry = evidenceDateKey(addDays(today, 30));

      const rule = await run(
        defineEvidenceRule(world.auditorActor, {
          alternatives: "",
          applicability: "all",
          correctionInstructions: "Upload a clear current copy.",
          formats: "JPEG,PNG",
          instructions: "Upload the current business permit.",
          justification: "Annual policy review",
          maxKb: 1024,
          name: "Business permit",
          organizationTypes: "*",
          required: true,
          trackExpiry: true,
        })
      );

      assert.ok(rule);

      const requested = await run(
        requestEvidenceCompliance(world.auditorActor, {
          companyId: String(world.company.id),
          ruleId: rule.id,
        })
      );

      assert.ok(requested);

      await run(
        takeDownPosting({
          actor: world.auditorActor,
          category: "unauthorized_fees",
          explanation: "The posting asks for training fees.",
          postingId: world.posting.slug,
        })
      );

      const submitted = await run(
        submitEvidence(world.representativeActor, {
          expiry: futureExpiry,
          id: requested.obligationId,
          image,
          version: "0",
        })
      );

      assert.ok(submitted);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const desk = await run(evidenceDesk(world.representativeActor));

      assert.ok(desk);

      const item = desk.items.find((entry) => entry.name === "Business permit");

      assert.ok(item);

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: requested.obligationId,
          submissionRevision: 1,
          version: String(item.version),
        })
      );

      assert.ok(approved);
      assert.equal(approved.action, "approved");

      const repView = await run(
        getPosting({
          actor: world.representativeActor,
          postingId: world.posting.slug,
        })
      );

      assert.equal(repView.takedownStatus, "taken_down");
      assert.equal(repView.takedownCategory, "unauthorized_fees");

      assert.deepEqual(
        await run(
          outcomeOf(
            publishPosting({
              actor: world.representativeActor,
              postingId: world.posting.slug,
            })
          )
        ),
        {
          code: "CONFLICT",
          message: "The posting needs Auditor review before republication.",
        }
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            getPosting({
              actor: world.firstStudentActor,
              postingId: world.posting.slug,
            })
          )
        ),
        { code: "NOT_FOUND", message: "Posting not found." }
      );
    });
  });

  it("takes down a closed posting with live commitments and refuses a draft posting", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const firstApplication = await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.firstStudent.id)),
        postingId: world.posting.id,
        slug: "closed-posting-interview-application",
        status: "submitted",
        studentId: world.firstStudent.id,
      });

      const secondApplication = await db.orm.public.Application.create({
        enrollmentId: world.enrollmentFor(String(world.secondStudent.id)),
        postingId: world.posting.id,
        slug: "closed-posting-offer-application",
        status: "submitted",
        studentId: world.secondStudent.id,
      });

      await run(
        scheduleInterview({
          actor: world.representativeActor,
          applicationId: firstApplication.slug,
          mode: "video",
          notes: "Bring your portfolio",
          scheduledAt: addDays(world.now, 2).toISOString(),
        })
      );

      await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: secondApplication.slug,
          responseDeadline: addDays(world.now, 7).toISOString(),
        })
      );

      const closed = await run(
        closePosting({
          actor: world.representativeActor,
          postingId: world.posting.slug,
          reason: "Intake ended for this term.",
        })
      );

      assert.equal(closed.status, "closed");
      assert.equal(closed.takedownStatus, null);

      const takenDown = await run(
        takeDownPosting({
          actor: world.auditorActor,
          category: "misleading_information",
          explanation: "The closed posting still misleads applicants.",
          postingId: world.posting.slug,
        })
      );

      assert.equal(takenDown.takedownStatus, "taken_down");

      const stored = await db.orm.public.Posting.where({
        id: world.posting.id,
      }).firstOrThrow();

      assert.equal(stored.status, "inactive");
      assert.equal(stored.takedownStatus, "taken_down");
      assert.equal(
        await db.orm.public.Application.where({ postingId: world.posting.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        2
      );
      assert.equal(
        await db.orm.public.AuditLog.where({
          action: "application.interview_cancel",
          entitySlug: firstApplication.slug,
          entityType: "application",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );

      const draft = await run(
        createPosting({
          actor: world.representativeActor,
          input: {
            applicationDeadline: addDays(world.now, 20)
              .toISOString()
              .slice(0, 10),
            conditions: null,
            description: "Draft posting description for refusal check.",
            endsAt: addDays(world.now, 50).toISOString().slice(0, 10),
            location: "Manila",
            programId: world.program.slug,
            slots: 2,
            startsAt: addDays(world.now, 30).toISOString().slice(0, 10),
            title: "Draft Refusal Developer",
            workMode: "onsite",
          },
        })
      );

      assert.deepEqual(
        await run(
          outcomeOf(
            takeDownPosting({
              actor: world.auditorActor,
              category: "misleading_information",
              explanation: "Draft postings are not takedown eligible.",
              postingId: draft.id,
            })
          )
        ),
        {
          code: "CONFLICT",
          message: "Only a published or closed posting can be taken down.",
        }
      );
    });
  });
});

const raceDatabaseUrl = testDatabaseUrl();
const raceSeed = createPrismaClient({ DATABASE_URL: raceDatabaseUrl });
const raceFirst = createPrismaClient({ DATABASE_URL: raceDatabaseUrl });
const raceSecond = createPrismaClient({ DATABASE_URL: raceDatabaseUrl });
const raceRuntimeOne = ManagedRuntime.make(createAppLayer(raceFirst));
const raceRuntimeTwo = ManagedRuntime.make(createAppLayer(raceSecond));

const runRace: TestSuite["run"] = async (effect) =>
  await raceRuntimeOne.runPromise(effect);

describe("posting takedown and publication concurrency", () => {
  afterAll(async () => {
    await raceRuntimeOne.dispose();
    await raceRuntimeTwo.dispose();
    await Promise.all([
      raceSeed.close(),
      raceFirst.close(),
      raceSecond.close(),
    ]);
  });

  it("takes down a posting once when two Auditor requests race", async () => {
    await truncateTestDatabase(raceSeed);
    const world = await seedWorld(raceSeed);

    const outcomes = await Effect.runPromise(
      Effect.all(
        [
          Effect.promise(
            async () =>
              await raceRuntimeOne.runPromise(
                outcomeOf(
                  takeDownPosting({
                    actor: world.auditorActor,
                    category: "duplicate_or_spam",
                    explanation: "The posting duplicates another posting.",
                    postingId: world.posting.slug,
                  })
                )
              )
          ),
          Effect.promise(
            async () =>
              await raceRuntimeTwo.runPromise(
                outcomeOf(
                  takeDownPosting({
                    actor: world.auditorActor,
                    category: "duplicate_or_spam",
                    explanation: "The posting duplicates another posting.",
                    postingId: world.posting.slug,
                  })
                )
              )
          ),
        ],
        { concurrency: "unbounded" }
      )
    );

    assert.equal(outcomes.filter((outcome) => outcome.code === "ok").length, 1);
    assert.equal(
      outcomes.some((outcome) => outcome.code === "CONFLICT"),
      true
    );

    const audits = await raceSeed.orm.public.AuditLog.where({
      action: "posting.takedown",
      entitySlug: world.posting.slug,
      entityType: "posting",
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    assert.equal(audits, 1);

    const notices = await raceSeed.orm.public.Notification.where({
      recipientId: world.representative.id,
    })
      .where((x) => x.title.like(`%Posting taken down%`))
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    assert.equal(notices, 1);

    await truncateTestDatabase(raceSeed);
  });

  it("skips stale jobs for deleted, cancelled and replaced schedules in the same batch", async () => {
    const db = raceSeed;
    await truncateTestDatabase(db);

    try {
      const world = await seedWorld(db);

      const { actor, draft, postingId } = await createPublicationFixture(
        db,
        runRace,
        world
      );

      const [deleted, cancelled, replaced] = await Promise.all([
        runRace(savePublicationDraft({ actor, draft })),
        runRace(savePublicationDraft({ actor, draft })),
        runRace(savePublicationDraft({ actor, draft })),
      ]);

      const now = addDays(world.now, 3);
      const scheduledFor = manilaTimeInput(now);

      const schedule = async (id: string, time: string | null) =>
        await runRace(
          schedulePostingPublication({
            actor,
            postingId: id,
            scheduledFor: time,
          })
        );

      await Promise.all([
        schedule(postingId, manilaTimeInput(addDays(world.now, 2))),
        schedule(deleted.id, scheduledFor),
        schedule(cancelled.id, scheduledFor),
        schedule(replaced.id, scheduledFor),
      ]);

      const { batch } = await db.transaction(
        async (blocker) => {
          const [backend] = await blocker.query(
            blocker.raw.sql`SELECT pg_backend_pid() AS pid`
              .returnsRow({ pid: "pg/int4@1" })
              .build()
          );

          const pid = backend?.pid ?? 0;
          await blocker.orm.public.Posting.where({ slug: postingId })
            .forUpdate()
            .first();

          const runningBatch = raceRuntimeTwo.runPromise(
            runScheduledPostingPublications({ now })
          );

          await expect
            .poll(
              async () => {
                const [row] = await db.query(
                  db.raw.sql`
            SELECT EXISTS (
              SELECT 1 FROM pg_stat_activity
              WHERE datname = current_database()
                AND ${pid}::integer = ANY(pg_blocking_pids(pid))
            ) AS waiting`
                    .returnsRow({ waiting: "pg/bool@1" })
                    .build()
                );

                return row?.waiting;
              },
              { timeout: 4000 }
            )
            .toBe(true);

          await Promise.all([
            schedule(cancelled.id, null),
            schedule(replaced.id, scheduledFor),
            schedule(deleted.id, null),
          ]);
          await runRace(deletePostingDraft({ actor, postingId: deleted.id }));

          return { batch: runningBatch };
        },
        { timeout: 15_000 }
      );

      assert.deepEqual(await batch, [
        "published",
        "skipped",
        "skipped",
        "skipped",
      ]);

      const cancelledDraft = await runRace(
        getPosting({ actor, postingId: cancelled.id })
      );

      const replacedDraft = await runRace(
        getPosting({ actor, postingId: replaced.id })
      );

      assert.equal(cancelledDraft.status, "draft");
      assert.equal(replacedDraft.status, "draft");
      assert.deepEqual(
        await runRace(runScheduledPostingPublications({ now })),
        ["published"]
      );
      assert.deepEqual(
        await runRace(runScheduledPostingPublications({ now })),
        []
      );
    } finally {
      await truncateTestDatabase(db);
    }
  });
});

const manilaTimeInput = (date: Date) =>
  new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16);

const createPublicationFixture = async (
  db: Database,
  run: TestSuite["run"],
  world: Awaited<ReturnType<typeof seedWorld>>,
  deadline = addDays(world.now, 7).toISOString().slice(0, 10)
) => {
  const locations = await db.orm.public.CompanyBranch.createAll(
    ["Manila", "Quezon City"].map((address) => ({
      address,
      companyId: world.company.id,
    }))
  );

  const actor = world.representativeActor;

  const draft = {
    allowanceCategory: "with_allowance",
    allowReapply: true,
    branches: locations.map((location) => ({
      locationId: String(location.id),
      target: location.address === "Manila" ? 3 : 2,
    })),
    deadline,
    department: "Engineering",
    description: "Support the development and testing of internal software.",
    eligibleAllPrograms: false,
    expectedStart: "",
    programIds: [world.program.slug],
    qualifications: "",
    responsibilities: "Write tests and review changes with a mentor.",
    title: "Branch publication intern",
  } satisfies Parameters<typeof savePublicationDraft>[0]["draft"];

  const posting = await run(savePublicationDraft({ actor, draft }));

  return { actor, draft, postingId: posting.id };
};

const atTime = <A, E, R>(iso: string, effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(Date.parse(iso)).pipe(
    Effect.andThen(effect),
    Effect.provide(TestClock.layer())
  );

describe("branch application intake", () => {
  it("enforces the Manila target cutoff before jobs run and requires an override to reopen", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, postingId } = await createPublicationFixture(
        db,
        run,
        world,
        "2027-03-31"
      );

      const publication = await run(
        atTime("2027-03-09T04:00:00Z", publishPosting({ actor, postingId }))
      );

      const [branch, other] = publication.publication?.branches ?? [];
      assert.ok(branch && other);
      const target = { actor, postingId, branchId: branch.id };
      const student = { actor: world.firstStudentActor, postingId };
      const before = "2027-03-17T15:59:59.999Z";
      const cutoff = "2027-03-17T16:00:00.000Z";
      await db.orm.public.PostingBranch.where({
        id: BigInt(branch.id),
      }).updateFirst({ targetReachedAt: new Date("2027-03-09T16:01:00Z") });
      await run(
        atTime(before, setPostingBookmark({ ...student, saved: true }))
      );
      const initial = await run(atTime(before, getDiscoveryPosting(student)));
      assert.equal(initial.cutoff, cutoff);
      assert.equal(initial.branches?.[0]?.cutoff, cutoff);
      assert.equal(initial.branches?.[0]?.accepting, true);

      const query = {
        ...defaultDiscoveryCriteria,
        page: 1,
        posting: null,
        savedSearch: null,
      };

      const search = await run(
        atTime(cutoff, discoverPostings({ actor: student.actor, query }))
      );

      const saved = await run(
        atTime(cutoff, listSavedBookmarks({ actor: student.actor }))
      );

      const detail = await run(atTime(cutoff, getDiscoveryPosting(student)));

      for (const item of [
        search.items.find((row) => row.slug === postingId),
        saved.available.find((row) => row.slug === postingId),
        detail,
      ]) {
        assert.deepEqual(
          item?.branches?.map((row) => [row.accepting, row.cutoff]),
          [
            [false, cutoff],
            [true, "2027-04-07T16:00:00.000Z"],
          ]
        );
      }

      const denied = await run(
        atTime(
          cutoff,
          Effect.result(
            applyToPosting({
              ...student,
              branchId: branch.id,
              consent: true,
              sharingAcknowledged: true,
              resumeDocumentId: "resume",
              endorsementDocumentId: "endorsement",
            })
          )
        )
      );

      assert.equal(
        Result.isFailure(denied) && denied.failure.reason,
        "posting_not_open"
      );

      const conflict = await run(
        atTime(cutoff, Effect.result(reopenPosting(target)))
      );

      assert.equal(
        Result.isFailure(conflict) && conflict.failure.reason,
        "reached_target_requires_override"
      );
      await run(
        atTime(cutoff, reopenPosting({ ...target, overrideTarget: true }))
      );
      const reopened = await run(atTime(cutoff, getDiscoveryPosting(student)));
      assert.equal(reopened.branches?.[0]?.accepting, true);
      assert.equal(reopened.branches?.[0]?.cutoff, "2027-04-07T16:00:00.000Z");
    });
  });

  it("retains the target clock across deadline extension and removes only that clock with Keep open", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, postingId, draft } = await createPublicationFixture(
        db,
        run,
        world,
        "2027-03-10"
      );

      const published = await run(
        atTime("2027-03-09T04:00:00Z", publishPosting({ actor, postingId }))
      );

      const [branch] = published.publication?.branches ?? [];
      assert.ok(branch);
      const now = "2027-03-12T04:00:00Z";
      await db.orm.public.PostingBranch.where({
        id: BigInt(branch.id),
      }).updateFirst({ targetReachedAt: new Date(now) });

      const read = async () =>
        await run(
          atTime(
            now,
            getDiscoveryPosting({ actor: world.firstStudentActor, postingId })
          )
        );

      const initialDeadline = await read();
      assert.equal(
        initialDeadline.branches?.[0]?.cutoff,
        "2027-03-17T16:00:00.000Z"
      );
      await run(
        atTime(
          now,
          correctPublishedPosting({
            actor,
            postingId,
            description: draft.description,
            deadline: "2027-03-31",
          })
        )
      );
      const extended = await read();
      assert.equal(extended.branches?.[0]?.cutoff, "2027-03-19T16:00:00.000Z");
      await run(
        atTime(
          now,
          reopenPosting({
            actor,
            postingId,
            branchId: branch.id,
            keepOpen: true,
          })
        )
      );
      const keptOpen = await read();
      assert.equal(keptOpen.branches?.[0]?.cutoff, "2027-04-07T16:00:00.000Z");
      assert.deepEqual(
        await run(
          runPostingDeadlineJobs({ now: new Date("2027-03-20T00:00:00Z") })
        ),
        []
      );
      assert.deepEqual(
        await run(
          runPostingDeadlineJobs({ now: new Date("2027-04-07T16:00:00Z") })
        ),
        ["skipped", "skipped", "processed"]
      );
    });
  });

  it("keeps discovery, bookmarks and submission in sync through the Manila deadline with delayed processing", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, postingId } = await createPublicationFixture(
        db,
        run,
        world,
        "2027-03-31"
      );

      const student = world.firstStudentActor;
      const lastMoment = "2027-04-07T15:59:59.999Z";
      const cutoff = "2027-04-07T16:00:00.000Z";

      const published = await run(
        atTime("2027-03-30T04:00:00.000Z", publishPosting({ actor, postingId }))
      );

      const [manila, quezon] = published.publication?.branches ?? [];
      assert.ok(manila && quezon);
      await run(
        atTime(
          lastMoment,
          setPostingBookmark({ actor: student, postingId, saved: true })
        )
      );

      const atDeadline = await run(
        atTime(lastMoment, getDiscoveryPosting({ actor: student, postingId }))
      );

      assert.equal(atDeadline.deadline, "2027-04-07");
      assert.equal(atDeadline.cutoff, cutoff);

      await run(
        atTime(
          lastMoment,
          closePosting({
            actor,
            branchId: manila.id,
            postingId,
            reason: "The Manila training team is unavailable.",
          })
        )
      );

      const query = {
        ...defaultDiscoveryCriteria,
        page: 1,
        posting: null,
        savedSearch: null,
      };

      const search = await run(
        atTime(lastMoment, discoverPostings({ actor: student, query }))
      );

      const company = await run(
        atTime(
          lastMoment,
          getVerifiedCompanyProfile({
            actor: student,
            companyId: world.company.slug,
          })
        )
      );

      const saved = await run(
        atTime(lastMoment, listSavedBookmarks({ actor: student }))
      );

      const detail = await run(
        atTime(lastMoment, getDiscoveryPosting({ actor: student, postingId }))
      );

      for (const posting of [
        search.items.find(({ slug }) => slug === postingId),
        company.openings.find(({ slug }) => slug === postingId),
        saved.available.find(({ slug }) => slug === postingId),
        detail,
      ]) {
        assert.deepEqual(
          posting?.branches?.map(({ accepting, address }) => [
            address,
            accepting,
          ]),
          [
            ["Manila", false],
            ["Quezon City", true],
          ]
        );
      }

      const submission = {
        actor: student,
        consent: true,
        endorsementDocumentId: "endorsement",
        postingId,
        resumeDocumentId: "resume",
        sharingAcknowledged: true,
      };

      const deniedBranch = await run(
        atTime(
          lastMoment,
          Effect.result(applyToPosting({ ...submission, branchId: manila.id }))
        )
      );

      assert.equal(
        Result.isFailure(deniedBranch) && deniedBranch.failure.reason,
        "posting_not_open"
      );

      const eligibleBranch = await run(
        atTime(
          lastMoment,
          Effect.result(applyToPosting({ ...submission, branchId: quezon.id }))
        )
      );

      assert.equal(
        Result.isFailure(eligibleBranch) && eligibleBranch.failure.reason,
        "resume_document_missing"
      );

      const late = await run(
        atTime(
          cutoff,
          Effect.result(applyToPosting({ ...submission, branchId: quezon.id }))
        )
      );

      assert.equal(
        Result.isFailure(late) && late.failure.reason,
        "application_deadline_passed"
      );

      const unavailable = await run(
        atTime(cutoff, listSavedBookmarks({ actor: student }))
      );

      assert.equal(
        unavailable.unavailable.find(
          ({ postingSlug }) => postingSlug === postingId
        )?.state,
        "deadline_passed"
      );

      const hidden = await run(
        atTime(
          cutoff,
          Effect.result(getDiscoveryPosting({ actor: student, postingId }))
        )
      );

      assert.equal(
        Result.isFailure(hidden) && hidden.failure.reason,
        "posting_not_found"
      );

      assert.deepEqual(
        await run(runPostingDeadlineJobs({ now: new Date(cutoff) })),
        ["skipped", "skipped", "processed"]
      );
      assert.deepEqual(
        await run(runPostingDeadlineJobs({ now: new Date(cutoff) })),
        []
      );
      const closed = await run(getPosting({ actor, postingId }));
      assert.equal(
        closed.publication?.branches.find(({ id }) => id === quezon.id)
          ?.closedAt,
        cutoff
      );
      assert.equal(
        closed.publication?.branches.find(({ id }) => id === manila.id)
          ?.closeReason,
        "The Manila training team is unavailable."
      );
    });
  });

  it("replaces deadline notices after extension and keeps closed locations closed until an eligible representative reopens them", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, draft, postingId } = await createPublicationFixture(
        db,
        run,
        world,
        "2027-03-31"
      );

      const initial = "2027-03-30T04:00:00.000Z";

      const publication = await run(
        atTime(initial, publishPosting({ actor, postingId }))
      );

      const [branch] = publication.publication?.branches ?? [];
      assert.ok(branch);

      const missingReason = await run(
        atTime(
          initial,
          Effect.result(
            closePosting({ actor, branchId: branch.id, postingId, reason: "" })
          )
        )
      );

      assert.equal(
        Result.isFailure(missingReason) && missingReason.failure.reason,
        "write_a_reason_with_5_characters_or_more"
      );
      await run(
        atTime(
          initial,
          closePosting({
            actor,
            postingId,
            reason: "Training has been rescheduled.",
          })
        )
      );

      const reopenAt = "2027-04-03T04:00:00.000Z";

      const expiredDate = await run(
        atTime(
          reopenAt,
          Effect.result(
            reopenPosting({ actor, branchId: branch.id, postingId })
          )
        )
      );

      assert.equal(
        Result.isFailure(expiredDate) && expiredDate.failure.reason,
        "a_posting_reopens_before_its_deadline_while_the_term_is_active"
      );

      const updated = await run(
        atTime(
          reopenAt,
          correctPublishedPosting({
            actor,
            deadline: "2027-04-20",
            description: draft.description,
            postingId,
          })
        )
      );

      assert.equal(updated.status, "closed");
      assert.ok(
        updated.publication?.branches.every(
          ({ closedAt }) => closedAt !== null
        ) === true
      );

      const reopened = await run(
        atTime(
          reopenAt,
          reopenPosting({ actor, branchId: branch.id, postingId })
        )
      );

      assert.equal(reopened.status, "published");
      assert.equal(
        reopened.publication?.branches.find(({ id }) => id === branch.id)
          ?.closedAt,
        null
      );
      assert.equal(
        reopened.publication?.branches.filter(
          ({ closedAt }) => closedAt === null
        ).length,
        1
      );

      assert.deepEqual(
        await run(
          runPostingDeadlineJobs({ now: new Date("2027-04-07T16:00:00.000Z") })
        ),
        []
      );
      assert.deepEqual(
        await run(
          runPostingDeadlineJobs({ now: new Date("2027-04-20T16:00:00.000Z") })
        ),
        ["processed"]
      );

      const visible = await run(
        atTime(
          "2027-04-20T16:00:00.000Z",
          getDiscoveryPosting({ actor: world.firstStudentActor, postingId })
        )
      );

      assert.equal(visible.deadline, "2027-04-27");
    });
  });
});

describe("branch publication lifecycle", () => {
  it("publishes the scheduled draft once when its registered workplaces and programs are eligible", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, draft, postingId } = await createPublicationFixture(
        db,
        run,
        world
      );

      const due = new Date(
        `${addDays(world.now, 2).toISOString().slice(0, 16)}:00.000Z`
      );

      const schedule = await run(
        schedulePostingPublication({
          actor,
          postingId,
          scheduledFor: manilaTimeInput(due),
        })
      );

      assert.equal(schedule.status, "draft");
      assert.equal(schedule.publication?.scheduledAt, due.toISOString());
      assert.deepEqual(
        await run(
          runScheduledPostingPublications({ now: new Date(due.getTime() - 1) })
        ),
        []
      );

      const studentRead = await run(
        outcomeOf(getPosting({ actor: world.firstStudentActor, postingId }))
      );

      assert.equal(studentRead.code, "NOT_FOUND");
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: due })),
        ["published"]
      );
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: due })),
        []
      );

      const published = await run(getPosting({ actor, postingId }));
      assert.equal(published.status, "published");
      assert.deepEqual(
        published.publication?.branches.map(({ address, target }) => [
          address,
          target,
        ]),
        [
          ["Manila", 3],
          ["Quezon City", 2],
        ]
      );

      const staleSave = await run(
        outcomeOf(
          savePublicationDraft({
            actor,
            draft: { ...draft, branches: draft.branches.slice(0, 1) },
            postingId,
          })
        )
      );

      assert.equal(staleSave.code, "CONFLICT");

      const description =
        "Corrected description of the work with the team's mentor.";

      await run(
        correctPublishedPosting({
          actor,
          deadline: draft.deadline,
          description,
          postingId,
        })
      );

      const audit = await db.orm.public.AuditLog.where({
        action: "posting.correct",
        entitySlug: postingId,
      }).firstOrThrow();

      assert.equal(JSON.stringify(audit.newValues).includes(description), true);
      assert.equal(
        JSON.stringify(audit.newValues).includes(draft.description),
        true
      );

      const copy = await run(duplicatePosting({ actor, postingId }));
      assert.equal(copy.status, "draft");
      assert.equal(copy.publication?.scheduledAt, null);
      assert.equal(copy.publication?.deadline, "");
      assert.deepEqual(
        copy.publication?.branches.map(({ target }) => target),
        [3, 2]
      );

      const blockedDelete = await run(
        outcomeOf(deletePostingDraft({ actor, postingId }))
      );

      assert.equal(blockedDelete.code, "CONFLICT");
      await run(deletePostingDraft({ actor, postingId: copy.id }));

      const deleted = await run(
        outcomeOf(getPosting({ actor, postingId: copy.id }))
      );

      assert.equal(deleted.code, "NOT_FOUND");
    });
  });

  it("returns a scheduled draft to private when eligibility has changed", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, draft, postingId } = await createPublicationFixture(
        db,
        run,
        world
      );

      const due = addDays(world.now, 2);
      await run(
        schedulePostingPublication({
          actor,
          postingId,
          scheduledFor: manilaTimeInput(due),
        })
      );

      await db.orm.public.Company.where({ id: world.company.id }).updateFirst({
        status: "suspended",
      });
      await db.orm.public.CompanyRepresentative.create({
        companyId: world.company.id,
        email: world.firstStudent.email,
        fullName: "Company contact",
        isAuthorizedRepresentative: false,
        slug: "publication-company-contact",
        status: "active",
        userId: world.firstStudent.id,
      });
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: due })),
        ["returned"]
      );
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: due })),
        []
      );
      const posting = await run(getPosting({ actor, postingId }));
      assert.equal(posting.status, "draft");
      assert.equal(posting.publishedAt, null);
      assert.equal(posting.publication?.scheduledAt, null);
      assert.match(posting.publication?.failure ?? "", /eligibility changed/u);

      const notices = await db.orm.public.Notification.where({
        subjectSlug: postingId,
      })
        .where((x) => x.title.like(`Scheduled publication failed%`))
        .select("recipientId")
        .all();

      assert.deepEqual(
        notices.map(({ recipientId }) => recipientId),
        [world.representative.id]
      );

      await db.orm.public.Company.where({ id: world.company.id }).updateFirst({
        status: "verified",
      });
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: due })),
        []
      );

      await run(
        schedulePostingPublication({ actor, postingId, scheduledFor: null })
      );

      const edited = await run(
        savePublicationDraft({
          actor,
          draft: {
            ...draft,
            description:
              "Update the role description before publishing it manually.",
          },
          postingId,
        })
      );

      assert.equal(edited.publication?.failure, posting.publication?.failure);

      const reschedule = await run(
        outcomeOf(
          schedulePostingPublication({
            actor,
            postingId,
            scheduledFor: manilaTimeInput(addDays(due, 1)),
          })
        )
      );

      assert.equal(reschedule.code, "CONFLICT");

      const published = await run(publishPosting({ actor, postingId }));
      assert.equal(published.status, "published");
      assert.equal(published.publication?.failure, null);
    });
  });

  it("rechecks the Philippine deadline when a publication job runs late", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const { actor, draft, postingId } = await createPublicationFixture(
        db,
        run,
        world
      );

      await run(
        schedulePostingPublication({
          actor,
          postingId,
          scheduledFor: `${draft.deadline}T23:59`,
        })
      );

      const nextManilaDay = new Date(`${draft.deadline}T16:00:00Z`);
      assert.deepEqual(
        await run(runScheduledPostingPublications({ now: nextManilaDay })),
        ["returned"]
      );
      const posting = await run(getPosting({ actor, postingId }));
      assert.equal(posting.status, "draft");
      assert.equal(posting.publication?.scheduledAt, null);
      assert.equal(
        posting.publication?.failure,
        "The application deadline passed."
      );
    });
  });
});
