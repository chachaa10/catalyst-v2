import assert from "node:assert/strict";

import {
  approveInterviewReschedule,
  cancelInterview,
  changeInterview,
  confirmInterviewAttendance,
  declineInterviewReschedule,
  getApplication,
  getStudentApplicationDetail,
  listStudentApplications,
  proposeInterviewAlternative,
  recordInterviewAttendance,
  requestInterviewReschedule,
  respondInterviewAlternative,
  respondToOffer,
  reviewApplication,
  scheduleInterview,
  sendOffer,
  withdrawApplication,
} from "@catalyst-v2/core/applications";
import type { StudentInterviewSummary } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { closePosting } from "@catalyst-v2/core/internships";
import { NoticeMailer, relayEmailJobs } from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect, Option, Schema, Layer } from "effect";
import { TestClock } from "effect/testing";
import { afterAll, describe, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const requiredString = (value: string | undefined) => {
  if (value === undefined || value.length === 0) {
    throw new Error("Missing required test value");
  }

  return value;
};

const roundOf = (detail: { interview?: StudentInterviewSummary | null }) => {
  const round = detail.interview;

  if (round === null || round === undefined) {
    throw new Error("Missing interview round");
  }

  return round;
};

const requestAt = (round: StudentInterviewSummary, index: number) => {
  const request = round.rescheduleRequests[index];

  if (request === undefined) {
    throw new Error("Missing reschedule request");
  }

  return request;
};

const lastRequestOf = (round: StudentInterviewSummary) =>
  requestAt(round, round.rescheduleRequests.length - 1);

const requestWithStatus = (round: StudentInterviewSummary, status: string) => {
  const request = round.rescheduleRequests.find(
    (item) => item.status === status
  );

  if (request === undefined) {
    throw new Error(`Missing ${status} reschedule request`);
  }

  return request;
};

const requestById = (round: StudentInterviewSummary, id: string) => {
  const request = round.rescheduleRequests.find((item) => item.id === id);

  if (request === undefined) {
    throw new Error("Missing reschedule request by id");
  }

  return request;
};

const roundIdOf = (detail: { interview?: StudentInterviewSummary | null }) =>
  requiredString(roundOf(detail).id);

const jobPayloadSchema = Schema.Struct({ template: Schema.String });

const jobTemplate = (job: { readonly payload: unknown }) => {
  const decoded = Schema.decodeUnknownOption(jobPayloadSchema)(job.payload);

  return Option.isSome(decoded) ? decoded.value.template : null;
};

const addMillis = (date: Date, millis: number) =>
  new Date(date.getTime() + millis);

const hours = (count: number) => count * 3_600_000;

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

const atTime = <A, E, R>(iso: string, effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(Date.parse(iso)).pipe(
    Effect.andThen(effect),
    Effect.provide(TestClock.layer())
  );

const isoAt = (base: Date, offsetMillis: number) =>
  addMillis(base, offsetMillis).toISOString();

const seedWorld = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date("2027-06-01T00:00:00.000Z");

  const makeUser = async (
    slug: string,
    role: "company_representative" | "student"
  ) =>
    await db.orm.public.User.create({
      email: `${slug}@interview.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const repA = await makeUser("interview-rep-a", "company_representative");
  const repB = await makeUser("interview-rep-b", "company_representative");
  const student1 = await makeUser("interview-student-one", "student");
  const student2 = await makeUser("interview-student-two", "student");
  const student3 = await makeUser("interview-student-three", "student");

  await Promise.all(
    [student1, student2, student3].map(
      async (student, index) =>
        await db.orm.public.StudentProfile.create({
          studentId: `2026300${index}`,
          userId: student.id,
        })
    )
  );

  const makeCompany = async (slug: string, name: string, rep: typeof repA) => {
    const company = await db.orm.public.Company.create({
      address: "Manila",
      contactEmail: rep.email,
      contactPhone: "1234567",
      employerUserId: rep.id,
      industry: "Technology",
      institutionId: institution,
      registeredName: name,
      slug,
      source: "employer_registered",
      status: "verified",
    });

    await db.orm.public.CompanyRepresentative.create({
      companyId: company.id,
      email: rep.email,
      fullName: rep.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: `${slug}-representative`,
      status: "active",
      userId: rep.id,
    });

    return company;
  };

  const companyA = await makeCompany("interview-company-a", "Alpha Labs", repA);
  const companyB = await makeCompany("interview-company-b", "Beta Works", repB);

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "INTERVIEW-2026-1",
    endDate: addMillis(now, hours(24 * 180))
      .toISOString()
      .slice(0, 10),
    institutionId: institution,
    name: "Interview Term",
    semester: "first",
    slug: "interview-term",
    startDate: addMillis(now, -hours(24 * 30))
      .toISOString()
      .slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "interview-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "interview-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollments = new Map<string, bigint>();

  const createdEnrollments = await Promise.all(
    [student1, student2, student3].map(
      async (student, index) =>
        await db.orm.public.Enrollment.create({
          programId: program.id,
          sectionId: section.id,
          slug: `interview-enrollment-${index}`,
          studentId: student.id,
          termId: term.id,
          yearLevel: 3,
        })
    )
  );

  for (const [index, student] of [student1, student2, student3].entries()) {
    const enrollment = createdEnrollments[index];

    if (enrollment !== undefined) {
      enrollments.set(String(student.id), enrollment.id);
    }
  }

  const postingBase = {
    availableSlots: 2,
    createdById: repA.id,
    deadline: addMillis(now, hours(24 * 30))
      .toISOString()
      .slice(0, 10),
    description: "Build and test applications with the team.",
    eligibleAllPrograms: true,
    expectedStartDate: addMillis(now, hours(24 * 35))
      .toISOString()
      .slice(0, 10),
    location: "Manila",
    publishedAt: now,
    workArrangement: "onsite" as const,
  };

  const postingA = await db.orm.public.Posting.create({
    ...postingBase,
    companyId: companyA.id,
    positionTitle: "Developer Intern",
    slug: "interview-posting-a",
    status: "published",
  });

  const postingB = await db.orm.public.Posting.create({
    ...postingBase,
    companyId: companyB.id,
    createdById: repB.id,
    positionTitle: "Support Intern",
    slug: "interview-posting-b",
    status: "published",
  });

  const makeApplication = async (input: {
    postingId: bigint;
    slug: string;
    status: "submitted" | "under_review" | "shortlisted" | "offered";
    studentId: bigint;
  }) =>
    await db.orm.public.Application.create({
      enrollmentId: enrollments.get(String(input.studentId)) ?? null,
      postingId: input.postingId,
      slug: input.slug,
      status: input.status,
      studentId: input.studentId,
    });

  const appA1 = await makeApplication({
    postingId: postingA.id,
    slug: "interview-app-a1",
    status: "submitted",
    studentId: student1.id,
  });

  const appA2 = await makeApplication({
    postingId: postingA.id,
    slug: "interview-app-a2",
    status: "submitted",
    studentId: student2.id,
  });

  const appA3 = await makeApplication({
    postingId: postingA.id,
    slug: "interview-app-a3",
    status: "submitted",
    studentId: student3.id,
  });

  const appB1 = await makeApplication({
    postingId: postingB.id,
    slug: "interview-app-b1",
    status: "submitted",
    studentId: student1.id,
  });

  const appB2 = await makeApplication({
    postingId: postingB.id,
    slug: "interview-app-b2",
    status: "submitted",
    studentId: student2.id,
  });

  return {
    appA1,
    appA2,
    appA3,
    appB1,
    appB2,
    companyA,
    companyB,
    now,
    postingA,
    postingB,
    program,
    repA,
    repAActor: actorOf(
      repA,
      "company_representative",
      companyA.slug,
      "company"
    ),
    repB,
    repBActor: actorOf(
      repB,
      "company_representative",
      companyB.slug,
      "company"
    ),
    student1,
    student1Actor: actorOf(student1, "student", institutionId, "institution"),
    student2,
    student2Actor: actorOf(student2, "student", institutionId, "institution"),
    student3,
    student3Actor: actorOf(student3, "student", institutionId, "institution"),
  };
};

describe("interview rounds", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rechecks reminder recipients and drops elapsed reminders and open changes", async () => {
    const delivered: string[] = [];

    const noticeMailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message) =>
          Effect.sync(() => {
            delivered.push(message.subject);
          }),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const world = await seedWorld(db);
        const at = (hour: number) => isoAt(world.now, hours(hour));

        const detail = await run(
          atTime(
            at(0),
            scheduleInterview({
              actor: world.repAActor,
              applicationId: world.appA1.slug,
              mode: "video",
              scheduledAt: at(48),
            })
          )
        );

        const round = roundOf(detail);
        await run(
          atTime(
            at(1),
            requestInterviewReschedule({
              actor: world.student1Actor,
              applicationId: world.appA1.slug,
              interviewId: round.id,
              reason: "Request another time.",
            })
          )
        );
        await db.orm.public.User.where({ id: world.student1.id }).updateFirst({
          banned: true,
        });
        await run(relayEmailJobs({ now: new Date(at(24)) }));

        const reminders = await db.orm.public.Notification.where((x) =>
          x.slug.like(`interview-reminder-%`)
        )
          .where({ subjectSlug: world.appA1.slug })
          .all();

        assert.equal(reminders.length, 1);
        assert.notEqual(reminders[0]?.recipientId, world.student1.id);
        assert.equal(delivered.length, 1);
        await db.orm.public.User.where({ id: world.student1.id }).updateFirst({
          banned: false,
        });
        await run(relayEmailJobs({ now: new Date(at(49)) }));
        assert.equal(delivered.length, 1);
        await run(
          atTime(
            at(50),
            withdrawApplication({
              actor: world.student1Actor,
              applicationId: world.appA1.slug,
              reason: "Withdrawing after missed appointment.",
            })
          )
        );

        const savedRescheduleRequest =
          await db.orm.public.InterviewRescheduleRequest.where({
            interviewId: BigInt(round.id ?? "0"),
          }).firstOrThrow();

        assert.equal(savedRescheduleRequest.status, "cancelled");

        const savedRound = await db.orm.public.InterviewRound.where({
          id: BigInt(round.id ?? "0"),
        }).firstOrThrow();

        assert.equal(savedRound.cancelledAt, null);
      },
      { noticeMailer }
    );
  });

  it("schedules individual rounds with Philippine times, 30-minute defaults, scoped overlap warnings and reminder cutoffs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;
      const startA1 = "2027-06-03T09:00:00+08:00";

      const detail = await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            instructions: "Bring a portfolio.",
            location: "Meeting room 2",
            mode: "video",
            notes: "Bring a portfolio.",
            scheduledAt: startA1,
            title: "Technical interview",
            videoLink: "https://meet.example/room-a",
          })
        )
      );

      assert.equal(detail.interviews?.length, 1);
      const round = detail.interviews?.[0];
      assert.ok(round);
      assert.equal(round.title, "Technical interview");
      assert.equal(round.mode, "video");
      assert.equal(round.durationMinutes, 30);
      assert.equal(round.videoLink, "https://meet.example/room-a");
      assert.equal(round.location, "Meeting room 2");
      assert.equal(round.originalStartsAt, round.scheduledAt);
      assert.equal(round.scheduleVersion, 1);
      assert.equal(round.cancelled, false);
      assert.equal(round.confirmed, false);
      assert.deepEqual(round.overlapWarnings, {
        representativeConflict: false,
        studentConflict: false,
      });
      assert.equal(round.scheduledAt, "2027-06-03T01:00:00.000Z");

      const stored = await db.orm.public.InterviewRound.where({
        applicationId: world.appA1.id,
      }).firstOrThrow();

      assert.equal(
        stored.originalStartsAt.toISOString(),
        "2027-06-03T01:00:00.000Z"
      );

      const jobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`interview-reminder:${world.appA1.slug}:%`)
      )
        .orderBy((x) => x.nextAttemptAt.asc())
        .all();

      assert.equal(jobs.length, 4);
      assert.deepEqual(
        [
          ...new Set(jobs.map((job) => job.nextAttemptAt?.toISOString() ?? "")),
        ].toSorted((left, right) => left.localeCompare(right)),
        ["2027-06-02T01:00:00.000Z", "2027-06-03T00:00:00.000Z"]
      );
      assert.equal(
        jobs.filter((job) => jobTemplate(job) === "student_interview_reminder")
          .length,
        2
      );
      assert.equal(
        jobs.filter(
          (job) => jobTemplate(job) === "representative_interview_reminder"
        ).length,
        2
      );

      const invalidDuration = await run(
        outcomeOf(
          atTime(
            isoAt(base, 0),
            scheduleInterview({
              actor: world.repAActor,
              applicationId: world.appA3.slug,
              durationMinutes: 0,
              mode: "onsite",
              scheduledAt: isoAt(base, hours(48)),
            })
          )
        )
      );

      assert.equal(invalidDuration.code, "VALIDATION");

      const overlappingSameCompany = await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            mode: "phone",
            phoneContact: "Call the front desk",
            scheduledAt: startA1,
          })
        )
      );

      const repRound = overlappingSameCompany.interviews?.[0];
      assert.ok(repRound);
      assert.deepEqual(repRound.overlapWarnings, {
        representativeConflict: true,
        studentConflict: false,
      });
      assert.equal(
        JSON.stringify(overlappingSameCompany).includes(world.student1.name),
        false
      );

      const overlappingStudent = await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repBActor,
            applicationId: world.appB1.slug,
            mode: "video",
            scheduledAt: startA1,
          })
        )
      );

      const otherCompanyRound = overlappingStudent.interviews?.[0];
      assert.ok(otherCompanyRound);
      assert.deepEqual(otherCompanyRound.overlapWarnings, {
        representativeConflict: false,
        studentConflict: true,
      });
      const serialized = JSON.stringify(overlappingStudent);
      assert.equal(serialized.includes("Alpha Labs"), false);
      assert.equal(serialized.includes(world.student2.name), false);

      const shortNotice = await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repBActor,
            applicationId: world.appB2.slug,
            mode: "onsite",
            scheduledAt: isoAt(base, hours(5)),
          })
        )
      );

      assert.ok(shortNotice.interviews?.[0]);

      const shortJobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`interview-reminder:${world.appB2.slug}:%`)
      ).all();

      assert.equal(shortJobs.length, 2);
      assert.ok(
        shortJobs.every(
          (job) => job.nextAttemptAt?.toISOString() === isoAt(base, hours(4))
        )
      );

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA3.slug,
            mode: "onsite",
            scheduledAt: isoAt(base, hours(24)),
          })
        )
      );

      const boundaryJobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`interview-reminder:${world.appA3.slug}:%`)
      ).all();

      assert.equal(boundaryJobs.length, 4);

      const elapsed = await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repBActor,
            applicationId: world.appB2.slug,
            mode: "onsite",
            scheduledAt: isoAt(base, hours(0.5)),
          })
        )
      );

      assert.ok(elapsed.interviews?.length === 2);
      const elapsedNew = elapsed.interviews?.[1];
      assert.ok(elapsedNew);

      const elapsedRound = await db.orm.public.InterviewRound.where({
        applicationId: world.appB2.id,
        roundNumber: 2,
      }).firstOrThrow();

      const elapsedJobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(
          `interview-reminder:${world.appB2.slug}:${elapsedRound.slug}:%`
        )
      ).all();

      assert.equal(elapsedJobs.length, 0);
    });
  });

  it("keeps RSVP optional, resets it on approved changes, and supports alternative and declined reschedules", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;
      const firstStart = isoAt(base, hours(48));

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "video",
            scheduledAt: firstStart,
          })
        )
      );

      const confirmed = await run(
        atTime(
          isoAt(base, 0),
          confirmInterviewAttendance({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
          })
        )
      );

      assert.equal(roundOf(confirmed).confirmed, true);

      const confirmedAgain = await run(
        atTime(
          isoAt(base, 0),
          confirmInterviewAttendance({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
          })
        )
      );

      assert.equal(roundOf(confirmedAgain).confirmed, true);
      assert.equal(
        await db.orm.public.AuditLog.where({
          action: "application.interview_confirm",
          entitySlug: world.appA1.slug,
          entityType: "application",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );

      const proposed = isoAt(base, hours(72));

      const requested = await run(
        atTime(
          isoAt(base, hours(1)),
          requestInterviewReschedule({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
            proposedStartsAt: proposed,
            reason: "Course conflict in the afternoon.",
          })
        )
      );

      assert.equal(roundOf(requested).scheduledAt, firstStart);
      assert.equal(roundOf(requested).pendingReschedule, true);
      assert.equal(requestAt(roundOf(requested), 0).status, "pending");
      assert.equal(requestAt(roundOf(requested), 0).proposedStartsAt, proposed);
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${world.appA1.slug}:%`)
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        4
      );
      assert.notEqual(
        await db.orm.public.Notification.where({ recipientId: world.repA.id })
          .where((x) => x.title.like(`%Reschedule requested%`))
          .first(),
        null
      );

      const duplicateRequest = await run(
        outcomeOf(
          atTime(
            isoAt(base, hours(1)),
            requestInterviewReschedule({
              actor: world.student1Actor,
              applicationId: world.appA1.slug,
              reason: "Second request while one is open.",
            })
          )
        )
      );

      assert.equal(duplicateRequest.code, "CONFLICT");

      const requestId = requiredString(requestAt(roundOf(requested), 0).id);

      const approved = await run(
        atTime(
          isoAt(base, hours(2)),
          approveInterviewReschedule({
            actor: world.repAActor,
            requestId,
            reason: "Approved the student alternative.",
          })
        )
      );

      assert.equal(roundOf(approved).scheduledAt, proposed);
      assert.equal(roundOf(approved).originalStartsAt, firstStart);
      assert.equal(roundOf(approved).scheduleVersion, 2);
      assert.equal(roundOf(approved).confirmed, false);
      assert.equal(roundOf(approved).pendingReschedule, false);
      assert.equal(requestAt(roundOf(approved), 0).status, "approved");

      const approvedJobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`interview-reminder:${world.appA1.slug}:%`)
      )
        .orderBy((x) => x.nextAttemptAt.asc())
        .all();

      assert.equal(approvedJobs.length, 4);
      assert.deepEqual(
        [
          ...new Set(
            approvedJobs.map((job) => job.nextAttemptAt?.toISOString() ?? "")
          ),
        ].toSorted((left, right) => left.localeCompare(right)),
        [isoAt(base, hours(48)), isoAt(base, hours(71))]
      );
      assert.notEqual(
        await db.orm.public.Notification.where({
          recipientId: world.student1.id,
        })
          .where((x) => x.title.like(`%Interview reschedule approved%`))
          .first(),
        null
      );
      assert.notEqual(
        await db.orm.public.Notification.where({ recipientId: world.repA.id })
          .where((x) => x.title.like(`%Interview reschedule approved%`))
          .first(),
        null
      );

      const reconfirmed = await run(
        atTime(
          isoAt(base, hours(2)),
          confirmInterviewAttendance({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
          })
        )
      );

      assert.equal(roundOf(reconfirmed).confirmed, true);

      const alternativeStart = isoAt(base, hours(96));

      const secondRequest = await run(
        atTime(
          isoAt(base, hours(3)),
          requestInterviewReschedule({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
            reason: "Need an evening slot instead.",
          })
        )
      );

      assert.equal(
        await run(
          atTime(
            isoAt(base, hours(3)),
            proposeInterviewAlternative({
              actor: world.repAActor,
              reason: "Can you do this time?",
              requestId: requiredString(
                requestWithStatus(roundOf(secondRequest), "pending").id
              ),
              scheduledAt: alternativeStart,
            })
          )
        ).then((value) => roundOf(value).scheduledAt),
        proposed
      );

      const afterAlternative = await run(
        atTime(
          isoAt(base, hours(3)),
          getStudentApplicationDetail({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
          })
        )
      );

      assert.equal(roundOf(afterAlternative).scheduledAt, proposed);
      assert.equal(
        lastRequestOf(roundOf(afterAlternative)).status,
        "alternative_proposed"
      );

      const accepted = await run(
        atTime(
          isoAt(base, hours(4)),
          respondInterviewAlternative({
            actor: world.student1Actor,
            requestId: requiredString(
              lastRequestOf(roundOf(afterAlternative)).id
            ),
            response: "accept",
          })
        )
      );

      assert.equal(roundOf(accepted).scheduledAt, alternativeStart);
      assert.equal(roundOf(accepted).originalStartsAt, firstStart);
      assert.equal(roundOf(accepted).confirmed, false);
      assert.equal(roundOf(accepted).scheduleVersion, 3);

      const thirdRequest = await run(
        atTime(
          isoAt(base, hours(5)),
          requestInterviewReschedule({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
            reason: "One more conflict appeared.",
          })
        )
      );

      const declinedId = requiredString(
        requestWithStatus(roundOf(thirdRequest), "pending").id
      );

      const declined = await run(
        atTime(
          isoAt(base, hours(6)),
          declineInterviewReschedule({
            actor: world.repAActor,
            reason: "This is the final available schedule.",
            requestId: declinedId,
          })
        )
      );

      assert.equal(roundOf(declined).scheduledAt, alternativeStart);
      assert.equal(
        requestById(roundOf(declined), declinedId).status,
        "declined"
      );
      assert.notEqual(
        await db.orm.public.Notification.where({
          recipientId: world.student1.id,
        })
          .where((x) => x.title.like(`%Interview reschedule declined%`))
          .first(),
        null
      );

      const directChangeStart = isoAt(base, hours(120));

      const changed = await run(
        atTime(
          isoAt(base, hours(7)),
          changeInterview({
            actor: world.repAActor,
            interviewId: roundIdOf(declined),
            reason: "Recruiter panel availability changed.",
            scheduledAt: directChangeStart,
          })
        )
      );

      assert.equal(roundOf(changed).scheduledAt, directChangeStart);
      assert.equal(roundOf(changed).originalStartsAt, firstStart);
      assert.equal(roundOf(changed).scheduleVersion, 4);

      const cancelled = await run(
        atTime(
          isoAt(base, hours(8)),
          cancelInterview({
            actor: world.repAActor,
            interviewId: roundIdOf(changed),
            reason: "Role intake is on hold.",
          })
        )
      );

      assert.equal(roundOf(cancelled).cancelled, true);
      assert.equal(roundOf(cancelled).cancelKind, "representative");
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${world.appA1.slug}:%`)
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
    });
  });

  it("records attendance separately from RSVP and allows completion or recovery after a missed interview", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "onsite",
            scheduledAt: isoAt(base, hours(1)),
          })
        )
      );

      const initial = await run(
        atTime(
          isoAt(base, 0),
          getApplication({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
          })
        )
      );

      const round = initial.interview;
      assert.ok(round);
      assert.equal(round.confirmed, false);
      assert.equal(round.attendanceOutcome, null);

      const completed = await run(
        atTime(
          isoAt(base, hours(2)),
          recordInterviewAttendance({
            actor: world.repAActor,
            interviewId: round.id ?? "",
            note: "Attended the full session.",
            outcome: "completed",
          })
        )
      );

      assert.equal(roundOf(completed).attendanceOutcome, "completed");
      assert.equal(roundOf(completed).confirmed, false);
      assert.equal(completed.status, "submitted");
      assert.equal(
        await db.orm.public.Application.where({ id: world.appA1.id })
          .firstOrThrow()
          .then((row) => row.status),
        "submitted"
      );

      const second = await run(
        outcomeOf(
          atTime(
            isoAt(base, hours(2)),
            recordInterviewAttendance({
              actor: world.repAActor,
              interviewId: round.id ?? "",
              outcome: "absent",
            })
          )
        )
      );

      assert.equal(second.code, "CONFLICT");

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(1)),
          })
        )
      );

      const missedInitial = await run(
        atTime(
          isoAt(base, 0),
          getApplication({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
          })
        )
      );

      const missedRound = missedInitial.interview;
      assert.ok(missedRound);

      const absent = await run(
        atTime(
          isoAt(base, hours(3)),
          recordInterviewAttendance({
            actor: world.repAActor,
            interviewId: missedRound.id ?? "",
            outcome: "absent",
          })
        )
      );

      assert.equal(roundOf(absent).attendanceOutcome, "absent");
      assert.equal(absent.status, "submitted");

      const recovered = await run(
        atTime(
          isoAt(base, hours(3)),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(24)),
          })
        )
      );

      assert.equal(recovered.interviews?.length, 2);
      assert.equal(recovered.interviews?.[0]?.attendanceOutcome, "absent");
      assert.equal(recovered.interviews?.[1]?.cancelled, false);
    });
  });

  it("cancels future interviews, open requests and reminders on withdrawal and rejection while preserving past attendance", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(1)),
          })
        )
      );
      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "phone",
            scheduledAt: isoAt(base, hours(48)),
          })
        )
      );

      const before = await run(
        atTime(
          isoAt(base, 0),
          getApplication({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
          })
        )
      );

      const pastRound = before.interviews?.[0];
      const futureRound = before.interviews?.[1];
      assert.ok(pastRound);
      assert.ok(futureRound);

      await run(
        atTime(
          isoAt(base, 0),
          requestInterviewReschedule({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
            interviewId: futureRound.id,
            reason: "Need to move the second round.",
          })
        )
      );
      await run(
        atTime(
          isoAt(base, hours(2)),
          recordInterviewAttendance({
            actor: world.repAActor,
            interviewId: pastRound.id ?? "",
            outcome: "completed",
          })
        )
      );

      await run(
        atTime(
          isoAt(base, hours(3)),
          withdrawApplication({
            actor: world.student1Actor,
            applicationId: world.appA1.slug,
            reason: "Accepted another opportunity.",
          })
        )
      );

      const rounds = await db.orm.public.InterviewRound.where({
        applicationId: world.appA1.id,
      })
        .orderBy((x) => x.roundNumber.asc())
        .all();

      assert.equal(rounds.length, 2);
      assert.equal(rounds[0]?.cancelledAt, null);
      assert.equal(rounds[0]?.attendanceOutcome, "completed");
      assert.notEqual(rounds[1]?.cancelledAt, null);
      assert.equal(rounds[1]?.cancelKind, "withdrawal");
      assert.equal(
        await db.orm.public.InterviewRescheduleRequest.where({
          interviewId: BigInt(futureRound.id ?? "0"),
          status: "cancelled",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${world.appA1.slug}:%`)
        )
          .where((x) => x.status.in(["pending", "retry"]))
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      const studentCancellationNotices = await db.orm.public.Notification.where(
        { recipientId: world.student1.id }
      ).all();

      assert.ok(
        studentCancellationNotices.some((notice) =>
          /cancelled/iu.test(notice.title)
        )
      );

      const representativeCancellationNotices =
        await db.orm.public.Notification.where({
          recipientId: world.repA.id,
        }).all();

      assert.ok(
        representativeCancellationNotices.some((notice) =>
          /cancelled/iu.test(notice.title)
        )
      );

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(48)),
          })
        )
      );

      const appA2Detail = await run(
        atTime(
          isoAt(base, 0),
          getApplication({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
          })
        )
      );

      assert.ok(appA2Detail.interview);
      await run(
        atTime(
          isoAt(base, 1),
          requestInterviewReschedule({
            actor: world.student2Actor,
            applicationId: world.appA2.slug,
            reason: "Need another time for the round.",
          })
        )
      );
      await run(
        atTime(
          isoAt(base, hours(4)),
          reviewApplication({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            note: "Role requirements changed.",
            status: "rejected",
          })
        )
      );

      const rejectedRound = await db.orm.public.InterviewRound.where({
        applicationId: world.appA2.id,
      }).firstOrThrow();

      assert.notEqual(rejectedRound.cancelledAt, null);
      assert.equal(rejectedRound.cancelKind, "rejection");
      assert.equal(
        await db.orm.public.InterviewRescheduleRequest.where({
          interviewId: rejectedRound.id,
          status: "cancelled",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${world.appA2.slug}:%`)
        )
          .where((x) => x.status.in(["pending", "retry"]))
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
    });
  });

  it("closes competing interviews on offer acceptance with generic notices and preserves ordinary closure", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(48)),
          })
        )
      );
      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repBActor,
            applicationId: world.appB1.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(48)),
          })
        )
      );

      const offer = await run(
        atTime(
          isoAt(base, 0),
          sendOffer({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            responseDeadline: isoAt(base, hours(24 * 7)),
          })
        )
      );

      assert.notEqual(offer.offer, null);

      const accepted = await run(
        atTime(
          isoAt(base, hours(1)),
          respondToOffer({
            acknowledged: true,
            actor: world.student1Actor,
            offerId: offer.offer.id,
            response: "accept",
          })
        )
      );

      assert.equal(
        accepted.confirmation?.counts.competingApplicationsClosed,
        1
      );

      const closedApp = await db.orm.public.Application.where({
        id: world.appB1.id,
      }).firstOrThrow();

      assert.equal(closedApp.status, "closed");

      const cancelledB = await db.orm.public.InterviewRound.where({
        applicationId: world.appB1.id,
      }).firstOrThrow();

      assert.equal(cancelledB.cancelKind, "competing_closure");
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`interview-reminder:${world.appB1.slug}:%`)
        )
          .where((x) => x.status.in(["pending", "retry"]))
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );

      const closingNotices = await db.orm.public.Notification.where({
        recipientId: world.student1.id,
        subjectSlug: world.appB1.slug,
      }).all();

      const studentNotice = closingNotices.find((notice) =>
        /cancelled/iu.test(notice.title)
      );

      assert.notEqual(studentNotice, undefined);
      assert.equal((studentNotice?.body ?? "").includes("Alpha Labs"), false);
      assert.equal(
        (studentNotice?.body ?? "").includes("offer accepted"),
        false
      );

      const repBNotices = await db.orm.public.Notification.where({
        recipientId: world.repB.id,
      }).all();

      assert.ok(repBNotices.some((notice) => /cancelled/iu.test(notice.title)));

      await run(
        atTime(
          isoAt(base, hours(2)),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA3.slug,
            mode: "video",
            scheduledAt: isoAt(base, hours(72)),
          })
        )
      );
      await run(
        atTime(
          isoAt(base, hours(2)),
          closePosting({
            actor: world.repAActor,
            postingId: world.postingA.slug,
            reason: "Intake complete for this term.",
          })
        )
      );

      const a3Round = await db.orm.public.InterviewRound.where({
        applicationId: world.appA3.id,
      }).firstOrThrow();

      assert.equal(a3Round.cancelledAt, null);

      const a3Jobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`interview-reminder:${world.appA3.slug}:%`)
      )
        .where({ status: "pending" })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.ok(a3Jobs > 0);
    });
  });

  it("lists student applications with batched overlap warnings, reapply availability and attempt numbers", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const base = world.now;
      const start = "2027-06-03T09:00:00+08:00";

      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA1.slug,
            mode: "video",
            scheduledAt: start,
          })
        )
      );
      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repAActor,
            applicationId: world.appA2.slug,
            mode: "video",
            scheduledAt: start,
          })
        )
      );
      await run(
        atTime(
          isoAt(base, 0),
          scheduleInterview({
            actor: world.repBActor,
            applicationId: world.appB1.slug,
            mode: "video",
            scheduledAt: start,
          })
        )
      );

      const b1Rounds = await db.orm.public.InterviewRound.where({
        applicationId: world.appB1.id,
      }).all();

      assert.equal(b1Rounds.length, 1);
      const [b1Active] = b1Rounds;
      assert.ok(b1Active);

      await db.orm.public.InterviewRound.create({
        applicationId: world.appB1.id,
        cancelledAt: new Date(base.getTime() - hours(1)),
        durationMinutes: 30,
        mode: "video",
        originalDurationMinutes: 30,
        originalStartsAt: new Date(start),
        roundNumber: 2,
        scheduleVersion: 1,
        slug: "interview-b1-cancelled",
        startsAt: new Date(start),
      });

      await db.orm.public.Posting.where({ id: world.postingA.id }).updateFirst({
        allowReapply: true,
      });

      const enrollment = await db.orm.public.Enrollment.where({
        studentId: world.student1.id,
      }).firstOrThrow();

      await db.orm.public.Application.where({ id: world.appA1.id }).updateFirst(
        {
          appliedAt: new Date("2027-05-01T00:00:00.000Z"),
          status: "withdrawn",
        }
      );

      const secondAttempt = await db.orm.public.Application.create({
        appliedAt: new Date("2027-05-02T00:00:00.000Z"),
        enrollmentId: enrollment.id,
        postingId: world.postingA.id,
        slug: "interview-app-a1b",
        status: "submitted",
        studentId: world.student1.id,
      });

      const items = await run(
        listStudentApplications({ actor: world.student1Actor })
      );

      const a1 = items.find((item) => item.applicationId === world.appA1.slug);

      const a1b = items.find(
        (item) => item.applicationId === secondAttempt.slug
      );

      const b1 = items.find((item) => item.applicationId === world.appB1.slug);
      assert.ok(a1);
      assert.ok(a1b);
      assert.ok(b1);

      assert.equal(a1.attemptNumber, 1);
      assert.equal(a1b.attemptNumber, 2);
      assert.deepEqual(
        a1b.previousAttempts.map((row) => row.applicationId),
        [world.appA1.slug]
      );
      assert.equal(b1.attemptNumber, 1);

      assert.deepEqual(a1.reapply, {
        allowed: false,
        href: null,
        label: "reapply",
        reason: "application_already_open",
      });
      assert.deepEqual(a1b.reapply, {
        allowed: false,
        href: null,
        label: "reapply",
        reason: "",
      });

      assert.deepEqual(a1.interview?.overlapWarnings, {
        representativeConflict: true,
        studentConflict: true,
      });
      assert.deepEqual(b1.interview?.overlapWarnings, {
        representativeConflict: false,
        studentConflict: true,
      });

      const b1Detail = await run(
        getStudentApplicationDetail({
          actor: world.student1Actor,
          applicationId: world.appB1.slug,
        })
      );

      const cancelledRound = b1Detail.interviews?.find(
        (round) => round.cancelled === true
      );

      assert.ok(cancelledRound);
      assert.deepEqual(cancelledRound.overlapWarnings, {
        representativeConflict: false,
        studentConflict: false,
      });

      const activeRound = b1Detail.interviews?.find(
        (round) => round.cancelled !== true
      );

      assert.ok(activeRound);
      assert.deepEqual(activeRound.overlapWarnings, {
        representativeConflict: false,
        studentConflict: true,
      });

      const detail = await run(
        getStudentApplicationDetail({
          actor: world.student1Actor,
          applicationId: world.appA1.slug,
        })
      );

      assert.deepEqual(detail.interview?.overlapWarnings, {
        representativeConflict: true,
        studentConflict: true,
      });
    });
  });
});
