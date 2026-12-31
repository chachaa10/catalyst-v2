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
  createPosting,
  listPostings,
  publishPosting,
  updatePosting,
} from "@catalyst-v2/core/internships";
import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import {
  authorityDesk,
  authorityReview,
  checkRecruitmentGate,
  decideAuthority,
  requestAuthority,
  updateVerification,
  vacateRepresentative,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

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

const seedVacancyWorld = async (db: Database) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();

  const makeUser = async (
    slug: string,
    role: "adviser" | "auditor" | "company_representative" | "student"
  ) => {
    const user = await db.orm.public.User.create({
      email: `${slug}@vacancy.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

    if (role === "student") {
      await db.orm.public.StudentProfile.create({
        studentId: String(user.id).slice(0, 8),
        userId: user.id,
      });
    }

    return user;
  };

  const representative = await makeUser(
    "vacancy-rep",
    "company_representative"
  );

  const incoming = await makeUser("vacancy-incoming", "company_representative");
  const auditor = await makeUser("vacancy-auditor", "auditor");
  const adviser = await makeUser("vacancy-adviser", "adviser");
  const student = await makeUser("vacancy-student", "student");
  const offerStudent = await makeUser("vacancy-offer-student", "student");

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "12345",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Vacancy Test Company",
    slug: "vacancy-test-company",
    source: "employer_registered",
    status: "verified",
  });

  const representativeRow = await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Director",
    slug: "vacancy-representative-row",
    status: "active",
    userId: representative.id,
  });

  await db.orm.public.CompanyVerificationReview.create({
    companyId: company.id,
    decision: "approved",
    newStatus: "verified",
    previousStatus: "pending_verification",
    reason: "Verified business identity.",
    reviewerId: auditor.id,
    slug: "vacancy-company-review",
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "VACANCY-2026-1",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "Vacancy Term",
    semester: "first",
    slug: "vacancy-term",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "vacancy-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "vacancy-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "vacancy-enrollment",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  const posting = await db.orm.public.Posting.create({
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
    slug: "vacancy-posting",
    status: "published",
    workArrangement: "onsite",
  });

  const application = await db.orm.public.Application.create({
    enrollmentId: enrollment.id,
    postingId: posting.id,
    slug: "vacancy-application",
    status: "submitted",
    studentId: student.id,
  });

  const internalPlacement = await db.orm.public.Placement.create({
    companyId: company.id,
    confirmedAt: addDays(now, -10),
    creditCeilingHoursSnapshot: 480,
    enrollmentId: enrollment.id,
    officialStartDate: addDays(now, -5).toISOString().slice(0, 10),
    positionTitle: posting.positionTitle,
    postingId: posting.id,
    programId: program.id,
    requiredHoursSnapshot: 300,
    sectionId: section.id,
    slug: "vacancy-internal-placement",
    source: "internal",
    status: "active",
    studentId: student.id,
  });

  const offerEnrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "vacancy-offer-enrollment",
    studentId: offerStudent.id,
    termId: term.id,
    yearLevel: 3,
  });

  const offerApplication = await db.orm.public.Application.create({
    enrollmentId: offerEnrollment.id,
    postingId: posting.id,
    slug: "vacancy-offer-application",
    status: "submitted",
    studentId: offerStudent.id,
  });

  const externalStudent = await makeUser("vacancy-external-student", "student");

  const externalEnrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "vacancy-external-enrollment",
    studentId: externalStudent.id,
    termId: term.id,
    yearLevel: 3,
  });

  const externalPlacement = await db.orm.public.Placement.create({
    companyId: company.id,
    confirmedAt: addDays(now, -9),
    enrollmentId: externalEnrollment.id,
    officialStartDate: addDays(now, -4).toISOString().slice(0, 10),
    positionTitle: "External Intern",
    programId: program.id,
    requiredHoursSnapshot: 300,
    sectionId: section.id,
    slug: "vacancy-external-placement",
    source: "external",
    status: "active",
    studentId: externalStudent.id,
  });

  const session = await db.orm.public.Session.create({
    expiresAt: addDays(now, 1),
    token: "vacancy-representative-session",
    userId: representative.id,
  });

  return {
    adminActor,
    adviser,
    adviserActor: actorOf(adviser, "adviser", institutionId, "institution"),
    application,
    auditor,
    auditorActor: actorOf(auditor, "auditor", institutionId, "institution"),
    company,
    enrollment,
    externalPlacement,
    externalStudent,
    institution,
    internalPlacement,
    incoming,
    now,
    offerApplication,
    offerEnrollment,
    offerStudent,
    posting,
    program,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    representativeRow,
    section,
    session,
    student,
    studentActor: actorOf(
      student,
      "student",
      String(student.id),
      "institution"
    ),
    offerStudentActor: actorOf(
      offerStudent,
      "student",
      String(offerStudent.id),
      "institution"
    ),
    term,
  };
};

const authorityEvidence = readFileSync(
  new URL("../registration-1.jpg", import.meta.url)
).toString("base64");

describe("representative vacancy", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("denies Admin, Adviser, Student and Representative vacancy attempts without changing state", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      const target = {
        companyId: world.company.slug,
        reason: "Representative left the company.",
        userId: String(world.representative.id),
      };

      const outcomes = await run(
        Effect.forEach(
          [
            world.adminActor,
            world.adviserActor,
            world.studentActor,
            world.representativeActor,
          ],
          (actor) => outcomeOf(vacateRepresentative(actor, target))
        )
      );

      assert.deepEqual(outcomes, [
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      ]);

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      const representative = await db.orm.public.User.where({
        id: world.representative.id,
      }).firstOrThrow();

      assert.equal(company.employerUserId, world.representative.id);
      assert.equal(company.vacantAt, null);
      assert.equal(representative.status, "active");
      assert.equal(representative.banned, false);
      assert.equal(
        await db.orm.public.Session.where({ userId: world.representative.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
      assert.equal(
        await db.orm.public.AuditLog.where((x) =>
          x.action.in(["account.deactivated", "company.representative_vacancy"])
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      const vacated = await run(
        vacateRepresentative(world.auditorActor, target)
      );

      assert.equal(vacated.vacated, true);
    });
  });

  it("preserves verification, placements and history when deactivation leaves no successor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      const vacated = await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      assert.equal(vacated.vacated, true);

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      assert.equal(company.status, "verified");
      assert.equal(company.suspendedAt, null);
      assert.equal(company.employerUserId, null);
      assert.notEqual(company.vacantAt, null);

      const representativeRow = await db.orm.public.CompanyRepresentative.where(
        { id: world.representativeRow.id }
      ).firstOrThrow();

      assert.equal(representativeRow.status, "replaced");
      assert.equal(representativeRow.isAuthorizedRepresentative, false);
      assert.notEqual(representativeRow.validTo, null);

      const oldAccount = await db.orm.public.User.where({
        id: world.representative.id,
      }).firstOrThrow();

      assert.equal(oldAccount.status, "deactivated");

      assert.equal(
        await db.orm.public.Session.where({ userId: world.representative.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
      assert.equal(
        await db.orm.public.CompanyVerificationReview.where({
          companyId: world.company.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );

      const internalPlacement = await db.orm.public.Placement.where({
        id: world.internalPlacement.id,
      }).firstOrThrow();

      const externalPlacement = await db.orm.public.Placement.where({
        id: world.externalPlacement.id,
      }).firstOrThrow();

      assert.equal(internalPlacement.status, "active");
      assert.equal(externalPlacement.status, "active");

      const duplicate = await run(
        outcomeOf(
          vacateRepresentative(world.auditorActor, {
            companyId: world.company.slug,
            reason: "Representative left the company.",
            userId: String(world.representative.id),
          })
        )
      );

      assert.notEqual(duplicate.code, "ok");
    });
  });

  it("blocks recruitment, cancels upcoming interviews and reminders once, and preserves applications without rejecting them", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      await run(
        scheduleInterview({
          actor: world.representativeActor,
          applicationId: world.application.slug,
          mode: "video",
          notes: "Bring a portfolio.",
          scheduledAt: addDays(world.now, 2).toISOString(),
        })
      );

      const sent = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: world.offerApplication.slug,
          responseDeadline: addDays(world.now, 7).toISOString(),
        })
      );

      const draft = await run(
        createPosting({
          actor: world.representativeActor,
          input: {
            applicationDeadline: addDays(world.now, 20)
              .toISOString()
              .slice(0, 10),
            conditions: null,
            description: "A draft posting prepared before the vacancy.",
            endsAt: addDays(world.now, 50).toISOString().slice(0, 10),
            location: "Manila",
            programId: world.program.slug,
            slots: 1,
            startsAt: addDays(world.now, 30).toISOString().slice(0, 10),
            title: "Vacancy Draft",
            workMode: "onsite",
          },
        })
      );

      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(
            `interview-reminder:${world.application.slug}:%`
          )
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        4
      );

      await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      await run(
        outcomeOf(
          vacateRepresentative(world.auditorActor, {
            companyId: world.company.slug,
            reason: "Representative left the company.",
            userId: String(world.representative.id),
          })
        )
      );

      assert.equal(
        await db.orm.public.AuditLog.where({
          action: "application.interview_cancel",
          entitySlug: world.application.slug,
          entityType: "application",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );

      const cancelledRound = await db.orm.public.InterviewRound.where({
        applicationId: world.application.id,
      }).firstOrThrow();

      assert.notEqual(cancelledRound.cancelledAt, null);
      assert.equal(cancelledRound.cancelKind, "vacancy");
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(
            `interview-reminder:${world.application.slug}:%`
          )
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      const application = await db.orm.public.Application.where({
        id: world.application.id,
      }).firstOrThrow();

      const offerApplication = await db.orm.public.Application.where({
        id: world.offerApplication.id,
      }).firstOrThrow();

      assert.equal(application.status, "submitted");
      assert.equal(application.rejectionReason, null);
      assert.equal(offerApplication.status, "offered");

      const studentNotices = await db.orm.public.Notification.where({
        recipientId: world.student.id,
      }).all();

      const cancellationNotice = studentNotices.find((notice) =>
        /cancelled/iu.test(notice.title)
      );

      assert.ok(cancellationNotice);
      assert.doesNotMatch(cancellationNotice.body ?? "", /@vacancy\.test/u);
      assert.doesNotMatch(
        cancellationNotice.body ?? "",
        /external|placement/iu
      );

      const gate = await run(
        outcomeOf(
          checkRecruitmentGate({
            companyId: world.company.slug,
            userId: String(world.representative.id),
          })
        )
      );

      assert.deepEqual(gate, {
        code: "FORBIDDEN",
        message:
          "The company has no active representative. Recruitment is paused until a successor is approved.",
      });

      const offerBlocked = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: world.application.slug,
            responseDeadline: addDays(world.now, 7).toISOString(),
          })
        )
      );

      assert.equal(offerBlocked.code, "CONFLICT");

      const reviewBlocked = await run(
        outcomeOf(
          reviewApplication({
            actor: world.representativeActor,
            applicationId: world.application.slug,
            status: "shortlisted",
          })
        )
      );

      assert.equal(reviewBlocked.code, "CONFLICT");

      const interviewBlocked = await run(
        outcomeOf(
          scheduleInterview({
            actor: world.representativeActor,
            applicationId: world.application.slug,
            mode: "video",
            notes: "Try again.",
            scheduledAt: addDays(world.now, 4).toISOString(),
          })
        )
      );

      assert.equal(interviewBlocked.code, "CONFLICT");

      const applyBlocked = await run(
        outcomeOf(
          applyToPosting({
            actor: world.studentActor,
            consent: true,
            endorsementDocumentId: "endorsement",
            postingId: world.posting.slug,
            resumeDocumentId: "resume",
            sharingAcknowledged: true,
          })
        )
      );

      assert.equal(applyBlocked.code, "CONFLICT");
      assert.match(applyBlocked.message, /no active representative/iu);

      const publishBlocked = await run(
        outcomeOf(
          publishPosting({
            actor: world.representativeActor,
            postingId: draft.id,
          })
        )
      );

      assert.equal(publishBlocked.code, "FORBIDDEN");
      assert.match(publishBlocked.message, /active company membership/iu);

      const createBlocked = await run(
        outcomeOf(
          createPosting({
            actor: world.representativeActor,
            input: {
              applicationDeadline: addDays(world.now, 20)
                .toISOString()
                .slice(0, 10),
              conditions: null,
              description: "A new posting created while the company is vacant.",
              endsAt: addDays(world.now, 50).toISOString().slice(0, 10),
              location: "Manila",
              programId: world.program.slug,
              slots: 1,
              startsAt: addDays(world.now, 30).toISOString().slice(0, 10),
              title: "New Vacancy Posting",
              workMode: "onsite",
            },
          })
        )
      );

      assert.equal(createBlocked.code, "CONFLICT");

      const updateBlocked = await run(
        outcomeOf(
          updatePosting({
            actor: world.representativeActor,
            input: {
              applicationDeadline: addDays(world.now, 21)
                .toISOString()
                .slice(0, 10),
              conditions: null,
              description:
                "A draft posting updated while the company is vacant.",
              endsAt: addDays(world.now, 50).toISOString().slice(0, 10),
              location: "Manila",
              programId: world.program.slug,
              slots: 1,
              startsAt: addDays(world.now, 30).toISOString().slice(0, 10),
              title: "Vacancy Draft",
              workMode: "onsite",
            },
            postingId: draft.id,
          })
        )
      );

      assert.equal(updateBlocked.code, "CONFLICT");

      const acceptance = await run(
        outcomeOf(
          respondToOffer({
            acknowledged: true,
            actor: world.offerStudentActor,
            offerId: sent.offer.id,
            response: "accept",
          })
        )
      );

      assert.equal(acceptance.code, "CONFLICT");
      assert.equal(
        await db.orm.public.Offer.where({
          slug: sent.offer.id,
          status: "pending",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
    });
  });

  it("allows a new claim during vacancy and restores recruitment after successor approval", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      await run(
        scheduleInterview({
          actor: world.representativeActor,
          applicationId: world.application.slug,
          mode: "video",
          notes: "Bring a portfolio.",
          scheduledAt: addDays(world.now, 2).toISOString(),
        })
      );

      await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      const incomingBefore = actorOf(
        world.incoming,
        "company_representative",
        String(world.institution),
        "institution"
      );

      const hiddenPostings = await run(
        listPostings({
          actor: world.studentActor,
          scope: "all",
          search: "Vacancy Test",
        })
      );

      assert.equal(hiddenPostings.length, 0);

      const desk = await run(authorityDesk(incomingBefore, "Vacancy Test"));

      assert.equal(desk?.length, 1);
      assert.equal(desk?.[0]?.slug, world.company.slug);
      assert.equal(desk?.[0]?.represented, false);

      const reference = await run(
        requestAuthority(incomingBefore, {
          company: world.company.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Take over the vacant company.",
          value: "",
        })
      );

      assert.ok(reference !== null);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: reference ?? "",
        })
      );

      const review = await run(
        authorityReview(world.auditorActor, reference ?? "")
      );

      assert.ok(review);

      const approved = await run(
        decideAuthority(
          world.auditorActor,
          reference ?? "",
          "approve",
          "Successor approved."
        )
      );

      assert.equal(approved, true);

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      assert.equal(company.employerUserId, world.incoming.id);
      assert.equal(company.vacantAt, null);
      assert.equal(company.vacancyReason, null);
      assert.equal(company.status, "verified");
      assert.equal(company.suspendedAt, null);

      const representatives = await db.orm.public.CompanyRepresentative.where({
        companyId: world.company.id,
      })
        .orderBy((x) => x.id.asc())
        .all();

      assert.equal(
        representatives.filter(
          (row) =>
            row.status === "active" &&
            row.isAuthorizedRepresentative &&
            row.userId === world.incoming.id
        ).length,
        1
      );
      assert.equal(
        representatives.filter(
          (row) =>
            row.status === "active" &&
            row.isAuthorizedRepresentative &&
            row.userId === world.representative.id
        ).length,
        0
      );

      const gate = await run(
        checkRecruitmentGate({
          companyId: world.company.slug,
          userId: String(world.incoming.id),
        })
      );

      assert.equal(gate.allowed, true);
      assert.equal(gate.code, "allowed");

      const visiblePostings = await run(
        listPostings({
          actor: world.studentActor,
          scope: "all",
          search: "Vacancy Test",
        })
      );

      assert.equal(visiblePostings.length, 1);
      assert.equal(visiblePostings[0]?.id, world.posting.slug);

      const successorActor = actorOf(
        world.incoming,
        "company_representative",
        world.company.slug,
        "company"
      );

      await run(
        scheduleInterview({
          actor: successorActor,
          applicationId: world.application.slug,
          mode: "video",
          notes: "Rescheduled after succession.",
          scheduledAt: addDays(world.now, 5).toISOString(),
        })
      );

      const interviews = await db.orm.public.AuditLog.where({
        action: "application.interview",
        entitySlug: world.application.slug,
        entityType: "application",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(interviews, 2);

      const rounds = await db.orm.public.InterviewRound.where({
        applicationId: world.application.id,
      })
        .orderBy((x) => x.roundNumber.asc())
        .all();

      assert.equal(rounds.length, 2);
      assert.equal(rounds[0]?.cancelKind, "vacancy");
      assert.equal(rounds[1]?.roundNumber, 2);
      assert.equal(rounds[1]?.cancelledAt, null);
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(
            `interview-reminder:${world.application.slug}:%`
          )
        )
          .where({ status: "pending" })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        4
      );

      const storedApplication = await db.orm.public.Application.where({
        id: world.application.id,
      }).firstOrThrow();

      assert.equal(storedApplication.status, "submitted");
      assert.equal(storedApplication.rejectionReason, null);
    });
  });

  it("resolves a replacement request racing a vacancy into one successor or a clean vacancy", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      const outgoing = actorOf(
        world.representative,
        "company_representative",
        world.company.slug,
        "company"
      );

      const incoming = actorOf(
        world.incoming,
        "company_representative",
        String(world.institution),
        "institution"
      );

      const reference = await run(
        requestAuthority(incoming, {
          company: world.company.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Take over through replacement.",
          value: "",
        })
      );

      assert.ok(reference !== null);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: reference ?? "",
        })
      );

      const vacancy = await run(
        outcomeOf(
          vacateRepresentative(world.auditorActor, {
            companyId: world.company.slug,
            reason: "Representative left the company.",
            userId: String(world.representative.id),
          })
        )
      );

      assert.equal(vacancy.code, "ok");

      const decision = await run(
        decideAuthority(
          world.auditorActor,
          reference ?? "",
          "approve",
          "Successor approved."
        )
      );

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      const activeRepresentatives =
        await db.orm.public.CompanyRepresentative.where({
          companyId: world.company.id,
          isAuthorizedRepresentative: true,
          status: "active",
        })
          .where((x) => x.userId.isNotNull())
          .all();

      assert.equal(activeRepresentatives.length, 0);
      assert.equal(company.employerUserId, null);
      assert.notEqual(company.vacantAt, null);

      const request = await db.orm.public.VerificationRequest.where({
        reference: reference ?? "",
      }).firstOrThrow();

      assert.equal(request.status, "withdrawn");
      assert.notEqual(request.completedAt, null);
      assert.equal(decision, false);

      const nextClaim = await run(
        requestAuthority(incoming, {
          company: world.company.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Claim the vacant company.",
          value: "",
        })
      );

      assert.ok(nextClaim !== null);

      const oldAccount = await db.orm.public.User.where({
        id: world.representative.id,
      }).firstOrThrow();

      assert.equal(oldAccount.status, "deactivated");

      assert.equal(
        await db.orm.public.CompanyRepresentative.where({
          companyId: world.company.id,
          isAuthorizedRepresentative: true,
          status: "active",
          userId: world.representative.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      assert.equal(outgoing.role, "company_representative");
    });
  });

  it("lets replacement win cleanly when it commits before the outgoing deactivation", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      const incoming = actorOf(
        world.incoming,
        "company_representative",
        String(world.institution),
        "institution"
      );

      const reference = await run(
        requestAuthority(incoming, {
          company: world.company.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Take over through replacement.",
          value: "",
        })
      );

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: reference ?? "",
        })
      );

      const approved = await run(
        decideAuthority(
          world.auditorActor,
          reference ?? "",
          "approve",
          "Successor approved."
        )
      );

      assert.equal(approved, true);

      const revoked = await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      assert.equal(revoked.vacated, false);

      const oldAccount = await db.orm.public.User.where({
        id: world.representative.id,
      }).firstOrThrow();

      assert.equal(oldAccount.status, "deactivated");

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      assert.equal(company.employerUserId, world.incoming.id);
      assert.equal(company.vacantAt, null);
      assert.equal(company.vacancyReason, null);
      assert.equal(
        await db.orm.public.CompanyRepresentative.where({
          companyId: world.company.id,
          isAuthorizedRepresentative: true,
          status: "active",
          userId: world.incoming.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
      assert.equal(
        await db.orm.public.CompanyRepresentative.where({
          companyId: world.company.id,
          isAuthorizedRepresentative: true,
          status: "active",
          userId: world.representative.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
    });
  });

  it("keeps recruitment paused after successor approval until other eligibility checks pass", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      const incoming = actorOf(
        world.incoming,
        "company_representative",
        String(world.institution),
        "institution"
      );

      const rule = await db.orm.public.EvidenceRule.create({
        actorId: world.auditor.id,
        alternatives: "",
        applicability: "all",
        correctionInstructions: "Upload a current copy.",
        formats: "JPEG",
        institutionId: world.institution,
        instructions: "Provide a current registration certificate.",
        justification: "Verify current company registration.",
        maxKb: 1000,
        name: "Registration certificate",
        organizationTypes: "*",
        required: true,
        trackExpiry: true,
        version: 1,
      });

      await db.orm.public.EvidenceObligation.create({
        companyId: world.company.id,
        corrections: 0,
        expiry: addDays(world.now, -60).toISOString().slice(0, 10),
        name: "Registration certificate",
        pending: false,
        required: true,
        ruleId: rule.id,
        submitted: null,
      });

      await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      const reference = await run(
        requestAuthority(incoming, {
          company: world.company.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Take over the vacant company.",
          value: "",
        })
      );

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: reference ?? "",
        })
      );
      assert.equal(
        await run(
          decideAuthority(
            world.auditorActor,
            reference ?? "",
            "approve",
            "Successor approved."
          )
        ),
        true
      );

      const blocked = await run(
        outcomeOf(
          checkRecruitmentGate({
            companyId: world.company.slug,
            userId: String(world.incoming.id),
          })
        )
      );

      assert.equal(blocked.code, "FORBIDDEN");
      assert.match(blocked.message, /evidence/iu);

      await db.orm.public.EvidenceObligation.where({
        companyId: world.company.id,
        name: "Registration certificate",
      }).updateFirst({
        expiry: addDays(world.now, 30).toISOString().slice(0, 10),
      });

      const allowed = await run(
        checkRecruitmentGate({
          companyId: world.company.slug,
          userId: String(world.incoming.id),
        })
      );

      assert.equal(allowed.allowed, true);
      assert.equal(allowed.code, "allowed");
    });
  });

  it("continues external host placement verification independently during vacancy", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      const student = await db.orm.public.User.create({
        email: "vacancy-external-proposal@vacancy.test",
        givenName: "External",
        institutionId: world.institution,
        name: "External Proposal",
        role: "student",
        slug: "vacancy-external-proposal",
        status: "active",
        surname: "Student",
      });

      const file = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "proof.pdf",
        scanStatus: "clean",
        sizeBytes: 20n,
        slug: "vacancy-external-proof",
        storageKey: "vacancy-external-proof",
        uploadedById: student.id,
      });

      const requestReference = "vacancy-external-request";
      await db.orm.public.ExternalPlacementRequest.create({
        companyId: world.company.id,
        positionTitle: "External Developer",
        proofOfAcceptanceFileId: file.id,
        responsibilities: "Build systems",
        schedule: "Weekdays",
        slug: requestReference,
        status: "draft",
        studentId: student.id,
        studentNotes: `ext-meta: ${JSON.stringify({
          companyMode: "verified",
          evidenceType: "acceptance_letter",
          evidenceVersion: "1",
          supervisorPosition: "Director",
        })}`,
        supervisorContact: "supervisor@example.org",
        supervisorName: "Supervisor",
        workLocation: "Manila",
      });

      const service = createExternalRegistrationService();

      const applicant = {
        assignmentId: student.slug,
        role: "student",
        scopeId: String(world.institution),
        scopeType: "institution",
        userId: String(student.id),
      } satisfies Actor;

      await run(
        service.submitRequest({
          actor: applicant,
          business: "",
          requestId: requestReference,
        })
      );

      const request = await db.orm.public.ExternalPlacementRequest.where({
        slug: requestReference,
      }).firstOrThrow();

      const company = await db.orm.public.Company.where({
        id: world.company.id,
      }).firstOrThrow();

      assert.equal(request.status, "submitted");
      assert.equal(request.companyReviewStatus, "not_required");
      assert.equal(company.status, "verified");
      assert.notEqual(company.vacantAt, null);
      assert.equal(
        await db.orm.public.VerificationRequest.where({
          reference: requestReference,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
    });
  });

  it("notifies pending offer and application students through the notice outbox and records vacancy history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedVacancyWorld(db);

      await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: world.offerApplication.slug,
          responseDeadline: addDays(world.now, 7).toISOString(),
        })
      );

      await run(
        vacateRepresentative(world.auditorActor, {
          companyId: world.company.slug,
          reason: "Representative left the company.",
          userId: String(world.representative.id),
        })
      );

      const notices = await db.orm.public.Notification.where((x) =>
        x.recipientId.in([world.student.id, world.offerStudent.id])
      )
        .where({ subjectType: "application" })
        .orderBy((x) => x.id.asc())
        .all();

      assert.equal(notices.length, 2);

      for (const notice of notices) {
        const title = notice.title ?? "";
        const body = notice.body ?? "";

        assert.match(title, /Recruitment paused/iu);
        assert.doesNotMatch(body, /@vacancy\.test/u);
        assert.doesNotMatch(body, /external|placement/iu);
      }

      const noticeIds = notices.map((notice) => notice.id);

      const jobs = await db.orm.public.Job.where({ status: "pending" })
        .where((x) => x.subjectId.in(noticeIds))
        .where({ subjectType: "notification" })
        .orderBy((x) => x.id.asc())
        .all();

      assert.equal(jobs.length, 2);
      assert.deepEqual(
        jobs
          .map((job) => job.idempotencyKey ?? "")
          .toSorted((a, b) => a.localeCompare(b)),
        notices
          .map((notice) => `notification:${notice.slug}`)
          .toSorted((a, b) => a.localeCompare(b))
      );

      const vacancyAudit = await db.orm.public.AuditLog.where({
        action: "company.representative_vacancy",
        entityId: world.company.id,
        entityType: "company",
      }).firstOrThrow();

      const previousText = JSON.stringify(vacancyAudit.previousValues);
      const nextText = JSON.stringify(vacancyAudit.newValues);

      assert.equal(vacancyAudit.actorRole, "auditor");
      assert.equal(vacancyAudit.actorId, world.auditor.id);
      assert.match(
        previousText,
        new RegExp(`"employerUserId":"${String(world.representative.id)}"`, "u")
      );
      assert.match(previousText, /"recordVersion":\d+/u);
      assert.match(previousText, /"status":"verified"/u);
      assert.match(nextText, /"employerUserId":null/u);
      assert.match(nextText, /"outcome":"done"/u);
      assert.match(nextText, /"recruitment":"disabled"/u);
      assert.match(nextText, /"status":"verified"/u);
      assert.match(nextText, /"vacantAt":"\d{4}-\d\d-\d\dT/u);
    });
  });
});
