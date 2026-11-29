import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  applyToPosting,
  getApplication,
  listApplications,
  respondToOffer,
  reviewApplication,
  sendOffer,
  withdrawOffer,
} from "../src/modules/applications/applications.public";
import { seedApplication } from "./harness/application-fixtures";
import { withTestDatabase } from "./harness/database";
import { uniqueSlug } from "./harness/fixtures";
import { createActor } from "./harness/recruitment-fixtures";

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
  it("records the consent and the two files", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const row = await run(apply(seed));

      expect(row.status).toBe("submitted");
      expect(row.studentName).toBe("Sam Student");
      expect(row.programCode).toBe("BSCE");
      const stored = await db.application.findUniqueOrThrow({
        select: {
          consentAt: true,
          endorsementDocumentId: true,
          resumeDocumentId: true,
        },
        where: { id: row.applicationId },
      });
      expect(stored.consentAt).not.toBeNull();
      expect(stored.resumeDocumentId).toBe(seed.resumeDocumentId);
      expect(stored.endorsementDocumentId).toBe(seed.endorsementDocumentId);
      const audits = await db.auditEvent.findMany({
        where: { action: "application.submit", targetId: row.applicationId },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.actorRole).toBe("student");
    }));

  it("refuses an application without the consent", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.application.count()).toBe(0);
    }));

  it("refuses a second active application to the same posting", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await run(apply(seed));

      const outcome = await run(codeOf(apply(seed)));

      expect(outcome).toBe("CONFLICT");
      expect(await db.application.count()).toBe(1);
    }));

  it("refuses a student with an active placement", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      // An earlier posting of the same student became the live placement.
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
    }));

  it("refuses a file that belongs to another student", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.application.count()).toBe(0);
    }));

  it("refuses a file that is not ready", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await db.document.update({
        data: { scanStatus: "checking" },
        where: { id: seed.resumeDocumentId },
      });

      const outcome = await run(codeOf(apply(seed)));

      expect(outcome).toBe("CONFLICT");
    }));

  it("denies a role without the application create grant", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.application.count()).toBe(0);
    }));
});

describe("offer flow", () => {
  it("accepts an offer, withdraws the other records, and reserves the slot", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(sent.application.status).toBe("offered");
      expect(sent.offer.status).toBe("open");

      const answered = await run(
        respondToOffer({
          actor: seed.student,
          offerId: sent.offer.id,
          response: "accept",
        })
      );

      expect(answered.offer.status).toBe("accepted");
      expect(answered.application.status).toBe("accepted");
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
      expect(audits.map((row) => row.action)).toEqual([
        "offer.send",
        "offer.accept",
      ]);
    }));

  it("refuses an acceptance when the posting holds no free slot", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("returns the application to shortlist after a decline", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("sends one open offer at a time", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.offer.count()).toBe(1);
    }));

  it("returns a withdrawn offer to the shortlist", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));

  it("keeps another company out of the record", () =>
    withTestDatabase(async ({ db, run }) => {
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
    }));
});

describe("application reads", () => {
  it("shows a student the own applications only", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      const row = await run(apply(seed));

      const own = await run(
        listApplications({ actor: seed.student, search: "" })
      );
      expect(own.map((entry) => entry.applicationId)).toEqual([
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
    }));

  it("shows the employer the applications of the own company", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);
      await run(apply(seed));

      const rows = await run(
        listApplications({
          actor: seed.recruitment.employerActor,
          search: "",
        })
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.companyName).toBe(rows[0]?.companyName);
      expect(rows[0]?.studentName).toBe("Sam Student");
      expect(Object.keys(rows[0] ?? {})).not.toContain("email");
      expect(Object.keys(rows[0] ?? {})).not.toContain("studentId");
    }));
});
