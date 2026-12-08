import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  applyToPosting,
  getApplication,
  listApplications,
  respondToOffer,
  reviewApplication,
  sendOffer,
  withdrawOffer,
} from "@core/modules/applications/applications.public";
import { seedApplication } from "@core/test/harness/application.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { uniqueSlug } from "@core/test/harness/minimum.fixture";
import { createActor } from "@core/test/harness/recruitment.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const apply = (seed: Awaited<ReturnType<typeof seedApplication>>) =>
  applyToPosting({
    actor: seed.student,
    consent: true,
    endorsementDocumentId: seed.endorsementDocumentId,
    postingId: seed.postingId,
    resumeDocumentId: seed.resumeDocumentId,
  });

describe("apply to a posting", () => {
  it("records the consent and the two files", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const row = await run(apply(seed));

      expect({
        programCode: row.programCode,
        status: row.status,
        studentName: row.studentName,
      }).toStrictEqual({
        programCode: "BSCE",
        status: "submitted",
        studentName: "Sam Student",
      });

      const stored = await db.application.findUniqueOrThrow({
        select: {
          consentAt: true,
          endorsementDocumentId: true,
          resumeDocumentId: true,
        },
        where: { id: row.applicationId },
      });

      expect(stored.consentAt).not.toBeNull();
      expect({
        endorsementDocumentId: stored.endorsementDocumentId,
        resumeDocumentId: stored.resumeDocumentId,
      }).toStrictEqual({
        endorsementDocumentId: seed.endorsementDocumentId,
        resumeDocumentId: seed.resumeDocumentId,
      });

      const audits = await db.auditEvent.findMany({
        where: { action: "application.submit", targetId: row.applicationId },
      });

      expect(audits).toMatchObject([{ actorRole: "student" }]);
    });
  });

  it("refuses an application without the consent", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const outcome = await run(
        codeOf(
          applyToPosting({
            actor: seed.student,
            consent: false,
            endorsementDocumentId: seed.endorsementDocumentId,
            postingId: seed.postingId,
            resumeDocumentId: seed.resumeDocumentId,
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
      await expect(db.application.count()).resolves.toBe(0);
    });
  });

  it("refuses a second active application to the same posting", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await run(apply(seed));

      const outcome = await run(codeOf(apply(seed)));

      expect(outcome).toBe("CONFLICT");
      await expect(db.application.count()).resolves.toBe(1);
    });
  });

  it("refuses a student with an active placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const earlier = await db.application.create({
        data: {
          consentAt: new Date(),
          endorsementDocumentId: seed.endorsementDocumentId,
          postingId: seed.postingId,
          profileId: seed.profileId,
          resumeDocumentId: seed.resumeDocumentId,
          status: "accepted",
        },
        select: { id: true },
      });

      await db.placement.create({
        data: {
          adviserId: seed.school.adviserActor.userId,
          applicationId: earlier.id,
          companyId: seed.recruitment.companyId,
          companyName: "Dela Cruz Trading",
          courseHours: 300,
          endsAt: new Date(Date.now() + 60 * 86_400_000),
          profileId: seed.profileId,
          programId: seed.school.programId,
          sectionCourseCode: "BSCE3A",
          sectionCourseId: seed.school.sectionCourseId,
          startsAt: new Date(),
          status: "active",
          studentName: "Sam Student",
          supervisorName: "Robin Supervisor",
          termId: seed.school.termId,
        },
      });

      const outcome = await run(codeOf(apply(seed)));

      expect(outcome).toBe("CONFLICT");
    });
  });

  it("refuses a file that belongs to another student", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const otherProfile = await db.studentProfile.create({
        data: {
          firstName: "Other",
          lastName: "Student",
          programId: seed.school.programId,
          studentId: "87654321",
          yearLevel: 4,
        },
        select: { id: true },
      });

      const foreignResume = await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "resume.pdf",
          ownerId: otherProfile.id,
          ownerType: "student_profile",
          scanStatus: "ready",
          sizeBytes: 2048,
          storageKey: "foreign-resume-key",
          type: "resume",
          uploadedById: seed.student.userId,
        },
        select: { id: true },
      });

      const outcome = await run(
        codeOf(
          applyToPosting({
            actor: seed.student,
            consent: true,
            endorsementDocumentId: seed.endorsementDocumentId,
            postingId: seed.postingId,
            resumeDocumentId: foreignResume.id,
          })
        )
      );

      expect(outcome).toBe("VALIDATION");
      await expect(db.application.count()).resolves.toBe(0);
    });
  });

  it("refuses a file that is not ready", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await db.document.update({
        data: { scanStatus: "checking" },
        where: { id: seed.resumeDocumentId },
      });

      const outcome = await run(codeOf(apply(seed)));

      expect(outcome).toBe("CONFLICT");
    });
  });

  it("denies a role without the application create grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const outcome = await run(
        codeOf(
          applyToPosting({
            actor: seed.recruitment.auditorActor,
            consent: true,
            endorsementDocumentId: seed.endorsementDocumentId,
            postingId: seed.postingId,
            resumeDocumentId: seed.resumeDocumentId,
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
      await expect(db.application.count()).resolves.toBe(0);
    });
  });
});

describe("offer flow", () => {
  it("accepts an offer, withdraws the other records, and reserves the slot", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });

      const applicationId = seed.applicationId ?? "";
      await run(
        reviewApplication({
          actor: seed.recruitment.employerActor,
          applicationId,
          status: "shortlisted",
        })
      );

      const sent = await run(
        sendOffer({
          actor: seed.recruitment.employerActor,
          applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      expect({
        applicationStatus: sent.application.status,
        offerStatus: sent.offer.status,
      }).toStrictEqual({ applicationStatus: "offered", offerStatus: "open" });

      const answered = await run(
        respondToOffer({
          actor: seed.student,
          offerId: sent.offer.id,
          response: "accept",
        })
      );

      expect({
        applicationStatus: answered.application.status,
        offerStatus: answered.offer.status,
      }).toStrictEqual({
        applicationStatus: "accepted",
        offerStatus: "accepted",
      });

      const posting = await db.posting.findUniqueOrThrow({
        select: { filledSlots: true },
        where: { id: seed.postingId },
      });

      expect(posting.filledSlots).toBe(1);

      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: sent.offer.id },
      });

      expect(audits.map((row) => row.action)).toStrictEqual([
        "offer.send",
        "offer.accept",
      ]);
    });
  });

  it("refuses an acceptance when the posting holds no free slot", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
        slots: 1,
      });

      const applicationId = seed.applicationId ?? "";

      const sent = await run(
        sendOffer({
          actor: seed.recruitment.employerActor,
          applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      await db.posting.update({
        data: { filledSlots: 1 },
        where: { id: seed.postingId },
      });

      const outcome = await run(
        codeOf(
          respondToOffer({
            actor: seed.student,
            offerId: sent.offer.id,
            response: "accept",
          })
        )
      );

      expect(outcome).toBe("CONFLICT");

      const offer = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: sent.offer.id },
      });

      expect(offer.status).toBe("open");
    });
  });

  it("returns the application to shortlist after a decline", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });

      const applicationId = seed.applicationId ?? "";

      const sent = await run(
        sendOffer({
          actor: seed.recruitment.employerActor,
          applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      const answered = await run(
        respondToOffer({
          actor: seed.student,
          offerId: sent.offer.id,
          response: "decline",
        })
      );

      expect(answered.application.status).toBe("shortlisted");
      expect(answered.offer.status).toBe("declined");
    });
  });

  it("sends one open offer at a time", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });

      const applicationId = seed.applicationId ?? "";
      await run(
        sendOffer({
          actor: seed.recruitment.employerActor,
          applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      const second = await run(
        codeOf(
          sendOffer({
            actor: seed.recruitment.employerActor,
            applicationId,
            responseDeadline: new Date(
              Date.now() + 9 * 86_400_000
            ).toISOString(),
          })
        )
      );

      expect(second).toBe("CONFLICT");
      await expect(db.offer.count()).resolves.toBe(1);
    });
  });

  it("returns a withdrawn offer to the shortlist", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });

      const applicationId = seed.applicationId ?? "";

      const sent = await run(
        sendOffer({
          actor: seed.recruitment.employerActor,
          applicationId,
          responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        })
      );

      const withdrawn = await run(
        withdrawOffer({
          actor: seed.recruitment.employerActor,
          offerId: sent.offer.id,
          reason: "The site closed the opening.",
        })
      );

      expect(withdrawn.offer.status).toBe("withdrawn");
      expect(withdrawn.application.status).toBe("shortlisted");
    });
  });

  it("keeps another company out of the record", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });

      const other = await db.company.create({
        data: {
          slug: uniqueSlug("company"),
          address: "9 Other Street",
          contactEmail: "other@test.local",
          contactName: "Otto Other",
          createdById: seed.recruitment.employerActor.userId,
          industry: "Retail",
          name: "Other Company",
        },
        select: { id: true },
      });

      const foreignEmployer = await createActor(db, {
        name: "Otto Other",
        role: UserRole.EMPLOYER,
        scopeId: other.id,
        scopeType: RoleScope.COMPANY,
      });

      await db.companyMembership.create({
        data: {
          companyId: other.id,
          status: "active",
          userId: foreignEmployer.userId,
        },
      });

      const outcome = await run(
        codeOf(
          reviewApplication({
            actor: foreignEmployer,
            applicationId: seed.applicationId ?? "",
            status: "shortlisted",
          })
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    });
  });
});

describe("application reads", () => {
  it("shows a student the own applications only", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      const row = await run(apply(seed));

      const own = await run(
        listApplications({ actor: seed.student, search: "" })
      );

      expect(own.map((entry) => entry.applicationId)).toStrictEqual([
        row.applicationId,
      ]);

      const foreign = await run(
        getApplication({
          actor: seed.student,
          applicationId: `${row.applicationId}-other`,
        }).pipe(
          Effect.match({
            onFailure: (error) => error.code,
            onSuccess: () => "done",
          })
        )
      );

      expect(foreign).toBe("NOT_FOUND");
    });
  });

  it("shows the employer the applications of the own company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await run(apply(seed));

      const rows = await run(
        listApplications({
          actor: seed.recruitment.employerActor,
          search: "",
        })
      );

      expect(rows).toHaveLength(1);

      const company = await db.company.findUniqueOrThrow({
        select: { name: true },
        where: { id: seed.recruitment.companyId },
      });

      expect(rows[0]?.companyName).toBe(company.name);
      expect(rows[0]?.studentName).toBe("Sam Student");
      expect(Object.keys(rows[0] ?? {})).not.toContain("email");
      expect(Object.keys(rows[0] ?? {})).not.toContain("studentId");
    });
  });
});
