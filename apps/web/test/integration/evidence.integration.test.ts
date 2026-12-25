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
import { publishPosting } from "@catalyst-v2/core/internships";
import {
  checkRecruitmentGate,
  decideEvidence,
  decideRegistration,
  defineEvidenceRule,
  evidenceDateKey,
  evidenceDesk,
  evidencePreview,
  evidenceReview,
  evidenceToday,
  readRecruitmentClearance,
  registrationDesk,
  requestEvidenceCompliance,
  saveRegistration,
  submitEvidence,
  sweepVerification,
  updateVerification,
  verificationQueue,
} from "@catalyst-v2/core/verification";
import type { EvidenceRuleInput } from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const pngImage =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4AWPcAgQMQMDEAAUAK84C1D4gczgAAAAASUVORK5CYII=";

const jpegImage = () =>
  readFileSync(new URL("../registration-1.jpg", import.meta.url)).toString(
    "base64"
  );

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

const currentDay = () => evidenceToday(new Date());

const futureKey = (days: number) =>
  evidenceDateKey(addDays(currentDay(), days));

const ruleInput = (overrides: Partial<EvidenceRuleInput> = {}) => ({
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
  ...overrides,
});

const seedWorld = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const makeUser = async (
    slug: string,
    role: "auditor" | "company_representative" | "student"
  ) =>
    await db.user.create({
      data: {
        email: `${slug}@evidence.test`,
        givenName: "Test",
        institutionId: institution,
        name: slug,
        role,
        slug,
        status: "active",
        surname: "User",
      },
    });

  const auditor = await makeUser("evidence-auditor", "auditor");
  const rep = await makeUser("evidence-rep", "company_representative");

  const company = await db.company.create({
    data: {
      address: "Manila",
      contactEmail: rep.email,
      contactPhone: "123",
      employerUserId: rep.id,
      industry: "Technology",
      institutionId: institution,
      registeredName: "Cedar Works",
      slug: "cedar-works",
      source: "employer_registered",
      status: "verified",
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: company.id,
      email: rep.email,
      fullName: rep.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: "evidence-rep-member",
      status: "active",
      userId: rep.id,
    },
  });

  const auditorActor: Actor = {
    assignmentId: auditor.slug,
    role: "auditor",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(auditor.id),
  };

  const repActor: Actor = {
    assignmentId: rep.slug,
    role: "company_representative",
    scopeId: company.slug,
    scopeType: "company",
    userId: String(rep.id),
  };

  return { auditorActor, company, institution, rep, repActor };
};

const seedAcademics = async (db: Database, institution: bigint) => {
  const now = new Date();

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "EVID-2026",
      endDate: addDays(now, 180),
      institutionId: institution,
      name: "Evidence Term",
      semester: "first",
      slug: "evidence-term",
      startDate: addDays(now, -30),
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
      slug: "evidence-bsit",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "evidence-bsit-3a",
      termId: term.id,
      yearLevel: 3,
    },
  });

  return { program, section, term };
};

const seedStudent = async (
  db: Database,
  input: {
    institution: bigint;
    number: number;
    programId: bigint;
    sectionId: bigint;
    termId: bigint;
  }
) => {
  const slug = `evidence-student-${input.number}`;

  const user = await db.user.create({
    data: {
      email: `${slug}@evidence.test`,
      givenName: "Test",
      institutionId: input.institution,
      name: slug,
      role: "student",
      slug,
      status: "active",
      surname: "Student",
    },
  });

  await db.studentProfile.create({
    data: { studentId: `2026990${input.number}`, userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: input.programId,
      sectionId: input.sectionId,
      slug: `evidence-enrollment-${input.number}`,
      studentId: user.id,
      termId: input.termId,
      yearLevel: 3,
    },
  });

  const actor: Actor = {
    assignmentId: user.slug,
    role: "student",
    scopeId: String(input.institution),
    scopeType: "institution",
    userId: String(user.id),
  };

  return { actor, enrollment, user };
};

const defineRule = async (
  run: Parameters<Parameters<typeof withTestDatabase>[0]>[0]["run"],
  actor: Actor,
  input: EvidenceRuleInput
) => {
  const result = await run(defineEvidenceRule(actor, input));

  assert.ok(result);

  return result;
};

const requestRule = async (
  run: Parameters<Parameters<typeof withTestDatabase>[0]>[0]["run"],
  actor: Actor,
  companyId: bigint,
  ruleId: string
) => {
  const result = await run(
    requestEvidenceCompliance(actor, {
      companyId: String(companyId),
      ruleId,
    })
  );

  assert.ok(result);

  return result;
};

const itemFor = async (
  run: Parameters<Parameters<typeof withTestDatabase>[0]>[0]["run"],
  actor: Actor,
  name: string
) => {
  const desk = await run(evidenceDesk(actor));

  assert.ok(desk);

  const item = desk.items.find((entry) => entry.name === name);

  assert.ok(item);

  return item;
};

describe("company evidence renewals", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("versions justified requirements, records checklist versions and enforces formats", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      assert.equal(
        await run(
          defineEvidenceRule(
            world.auditorActor,
            ruleInput({ justification: "" })
          )
        ),
        null
      );

      const first = await defineRule(run, world.auditorActor, {
        ...ruleInput({ formats: "PNG", justification: "Initial checklist" }),
        name: "Permit",
      });

      const second = await defineRule(run, world.auditorActor, {
        ...ruleInput({
          formats: "PNG",
          justification: "Raised clarity after review",
          instructions: "Upload the renewed permit.",
        }),
        name: "Permit",
      });

      assert.equal(first.version, 1);
      assert.equal(second.version, 2);

      const desk = await run(evidenceDesk(world.auditorActor));

      assert.ok(desk);
      assert.deepEqual(
        desk.rules.map((rule) => ({
          justification: rule.justification,
          version: rule.version,
        })),
        [
          { justification: "Raised clarity after review", version: 2 },
          { justification: "Initial checklist", version: 1 },
        ]
      );
      assert.equal(desk.items.length, 0);

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        second.id
      );

      assert.equal(requested.ruleVersion, 2);

      const item = await itemFor(run, world.repActor, "Permit");

      assert.equal(item.rule.version, 2);
      assert.equal(item.rule.formats, "PNG");
      assert.equal(
        await run(
          submitEvidence(world.repActor, {
            expiry: futureKey(30),
            id: item.id,
            image: jpegImage(),
            version: String(item.version),
          })
        ),
        null
      );

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: item.id,
          image: pngImage,
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      assert.equal(submitted.ruleVersion, 2);

      const stored = await db.evidenceVersion.findFirstOrThrow({
        where: { reference: submitted.reference },
      });

      assert.equal(stored.ruleId, BigInt(second.id));
      assert.equal(stored.ruleVersion, 2);

      const third = await defineRule(run, world.auditorActor, {
        ...ruleInput({
          formats: "JPEG",
          justification: "Future applications only",
          instructions: "New instructions for future companies.",
        }),
        name: "Permit",
      });

      assert.equal(third.version, 3);

      const unchanged = await itemFor(run, world.repActor, "Permit");

      assert.equal(unchanged.rule.version, 2);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const review = await run(
        evidenceReview(world.auditorActor, submitted.reference)
      );

      assert.ok(review);
      assert.equal(review.checklistVersion, 2);

      const preview = await run(
        evidencePreview(world.auditorActor, submitted.reference, 1)
      );

      if (preview === null) {
        assert.fail("Missing preview rendition");
      }

      assert.notEqual(preview, pngImage);
      assert.equal(
        await run(evidencePreview(world.repActor, submitted.reference, 1)),
        null
      );

      const current = await itemFor(run, world.repActor, "Permit");

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: item.id,
          submissionRevision: 1,
          version: String(current.version),
        })
      );

      assert.ok(approved);
      assert.equal(approved.action, "approved");
      assert.equal(approved.ruleVersion, 2);
      assert.equal(approved.expiry, futureKey(30));

      const moved = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        third.id
      );

      assert.equal(moved.ruleVersion, 3);
      const movedItem = await itemFor(run, world.repActor, "Permit");
      assert.equal(movedItem.rule.version, 3);
    });
  });

  it("attaches new requirements only to new company applications", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      await defineRule(run, world.auditorActor, {
        ...ruleInput({
          applicability: "new_application",
          name: "New applicant permit",
          organizationTypes: "Corporation",
        }),
      });
      await defineRule(run, world.auditorActor, {
        ...ruleInput({
          applicability: "existing_company",
          name: "Existing company permit",
        }),
      });

      const beforeDesk = await run(evidenceDesk(world.auditorActor));
      assert.equal(beforeDesk?.items.length, 0);

      const repUser = await db.user.create({
        data: {
          email: "new-cedar-rep@evidence.test",
          givenName: "New",
          institutionId: world.institution,
          name: "New Rep",
          role: "company_representative",
          slug: "new-cedar-rep",
          status: "active",
          surname: "Rep",
        },
      });

      const repActor: Actor = {
        assignmentId: repUser.slug,
        role: "company_representative",
        scopeId: String(world.institution),
        scopeType: "institution",
        userId: String(repUser.id),
      };

      await run(registrationDesk(repActor, "Cedar"));

      const reference = await run(
        saveRegistration(repActor, {
          declared: true,
          fields: {
            address: "Manila",
            authority: jpegImage(),
            branches: "Manila",
            business: jpegImage(),
            city: "Manila",
            companyName: "Cedar New Company",
            contactEmail: "new-cedar-rep@evidence.test",
            contactPhone: "1",
            fullName: "New Rep",
            industry: "Technology",
            jobTitle: "Director",
            organizationType: "Corporation",
            province: "Metro Manila",
            registrationNumber: "NEW-1",
          },
          search: "Cedar",
        })
      );

      if (reference === null) {
        assert.fail("Missing registration reference");
      }

      assert.match(reference, /^REG-/u);
      await run(
        updateVerification(world.auditorActor, { action: "claim", reference })
      );
      assert.equal(
        await run(
          decideRegistration(world.auditorActor, {
            action: "approve",
            confirmed: true,
            feedback: {},
            reference,
            revision: 1,
          })
        ),
        true
      );

      const newCompany = await db.company.findFirstOrThrow({
        select: { id: true },
        where: { employerUserId: repUser.id },
      });

      const obligations = await db.evidenceObligation.findMany({
        select: { name: true },
        where: { companyId: newCompany.id },
      });

      assert.deepEqual(
        obligations.map((item) => item.name),
        ["New applicant permit"]
      );
      assert.equal(
        await db.evidenceObligation.count({
          where: { companyId: world.company.id },
        }),
        0
      );
    });
  });

  it("reminds at 30, 14 and 7 days and recomputes after approved renewal", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const entries = [
        { days: 30, name: "Permit 30" },
        { days: 14, name: "Permit 14" },
        { days: 7, name: "Permit 7" },
      ];

      const seedReminder = async (entry: { days: number; name: string }) => {
        const rule = await defineRule(run, world.auditorActor, {
          ...ruleInput({ name: entry.name }),
        });

        const requested = await requestRule(
          run,
          world.auditorActor,
          world.company.id,
          rule.id
        );

        await db.evidenceObligation.update({
          data: { expiry: addDays(currentDay(), entry.days) },
          where: { id: BigInt(requested.obligationId) },
        });
      };

      await seedReminder({
        days: entries[0]?.days ?? 30,
        name: entries[0]?.name ?? "Permit 30",
      });
      await seedReminder({
        days: entries[1]?.days ?? 14,
        name: entries[1]?.name ?? "Permit 14",
      });
      await seedReminder({
        days: entries[2]?.days ?? 7,
        name: entries[2]?.name ?? "Permit 7",
      });

      await run(sweepVerification());

      const reminderWhere = {
        recipientId: world.rep.id,
        subjectType: "evidence_obligation",
        title: { startsWith: "Company evidence expires in" },
      };

      const first = await db.notification.findMany({
        orderBy: { title: "asc" },
        where: reminderWhere,
      });

      assert.deepEqual(
        first.map((notice) => notice.title),
        [
          "Company evidence expires in 14 days",
          "Company evidence expires in 30 days",
          "Company evidence expires in 7 days",
        ]
      );
      await run(sweepVerification());
      assert.equal(await db.notification.count({ where: reminderWhere }), 3);

      const item = await itemFor(run, world.repActor, "Permit 30");

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(14),
          id: item.id,
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );
      const current = await itemFor(run, world.repActor, "Permit 30");

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: item.id,
          submissionRevision: 1,
          version: String(current.version),
        })
      );

      assert.ok(approved);
      assert.equal(approved.expiry, futureKey(14));
      await run(sweepVerification());
      const after = await db.notification.findMany({ where: reminderWhere });

      assert.equal(after.length, 4);
      assert.equal(
        after.filter((notice) => (notice.body ?? "").includes(futureKey(14)))
          .length,
        2
      );
    });
  });

  it("keeps grace through day 30 and blocks recruitment on day 31", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      const expire = async (
        expiry: Date,
        submitted: Date | null,
        pending: boolean
      ) => {
        await db.evidenceObligation.update({
          data: { expiry, pending, submitted },
          where: { id: obligationId },
        });
      };

      const gate = async () =>
        await run(
          outcomeOf(
            checkRecruitmentGate({
              companyId: world.company.slug,
              userId: String(world.rep.id),
            })
          )
        );

      await expire(addDays(currentDay(), -30), null, false);
      assert.deepEqual(await gate(), { code: "ok", message: "" });

      await expire(addDays(currentDay(), -31), null, false);
      assert.deepEqual(await gate(), {
        code: "FORBIDDEN",
        message:
          "The company needs to renew expired evidence before recruiting.",
      });

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: "0",
        })
      );

      assert.ok(submitted);
      assert.match(submitted.reference, /^REN-/u);
      const day31Item = await itemFor(run, world.repActor, "Business permit");
      assert.equal(day31Item.restricted, true);

      await expire(addDays(currentDay(), -31), addDays(currentDay(), -2), true);
      assert.deepEqual(await gate(), { code: "ok", message: "" });

      const timelyDeskItem = await itemFor(
        run,
        world.repActor,
        "Business permit"
      );

      assert.equal(timelyDeskItem.status, "under_review");
    });
  });

  it("grants one seven-day correction window and no new window on a second return", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), -35), pending: false },
        where: { id: obligationId },
      });
      const item = await itemFor(run, world.repActor, "Business permit");

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await db.evidenceObligation.update({
        data: {
          expiry: addDays(currentDay(), -35),
          pending: true,
          submitted: addDays(currentDay(), -20),
        },
        where: { id: obligationId },
      });
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const gate = async () =>
        await run(
          outcomeOf(
            checkRecruitmentGate({
              companyId: world.company.slug,
              userId: String(world.rep.id),
            })
          )
        );

      assert.deepEqual(await gate(), { code: "ok", message: "" });

      const firstReturn = await run(
        decideEvidence(world.auditorActor, {
          action: "revision",
          feedback: "Read the permit number clearly.",
          id: String(obligationId),
          submissionRevision: 1,
          version: "1",
        })
      );

      assert.ok(firstReturn);
      assert.equal(firstReturn.action, "returned");
      assert.equal(firstReturn.correctionDeadline, futureKey(7));
      assert.deepEqual(await gate(), { code: "ok", message: "" });

      const corrected = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: "2",
        })
      );

      assert.ok(corrected);
      assert.equal(corrected.reference, submitted.reference);
      assert.equal(corrected.revision, 2);

      const correctionDeskItem = await itemFor(
        run,
        world.repActor,
        "Business permit"
      );

      assert.equal(correctionDeskItem.status, "correction_review");
      assert.deepEqual(await gate(), { code: "ok", message: "" });

      const secondReturn = await run(
        decideEvidence(world.auditorActor, {
          action: "revision",
          feedback: "Still unreadable.",
          id: String(obligationId),
          submissionRevision: 2,
          version: "3",
        })
      );

      assert.ok(secondReturn);
      assert.equal(secondReturn.action, "returned");
      assert.equal(secondReturn.correctionDeadline, "");
      const secondGate = await gate();
      assert.equal(secondGate.code, "FORBIDDEN");

      const restrictedItem = await itemFor(
        run,
        world.repActor,
        "Business permit"
      );

      assert.equal(restrictedItem.restricted, true);
    });
  });

  it("blocks day 31 writes while preserving review, interviews, placements and renewal submission", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const academics = await seedAcademics(db, world.institution);

      const student = await seedStudent(db, {
        institution: world.institution,
        number: 1,
        programId: academics.program.id,
        sectionId: academics.section.id,
        termId: academics.term.id,
      });

      const studentTwo = await seedStudent(db, {
        institution: world.institution,
        number: 2,
        programId: academics.program.id,
        sectionId: academics.section.id,
        termId: academics.term.id,
      });

      const studentThree = await seedStudent(db, {
        institution: world.institution,
        number: 3,
        programId: academics.program.id,
        sectionId: academics.section.id,
        termId: academics.term.id,
      });

      const now = new Date();
      const future = addDays(now, 20);

      const postingData = {
        availableSlots: 5,
        companyId: world.company.id,
        createdById: world.rep.id,
        deadline: future,
        description: "Build and test software applications with the team.",
        eligibleAllPrograms: true,
        location: "Manila",
        positionTitle: "OJT Developer",
        workArrangement: "onsite" as const,
      };

      const posting = await db.posting.create({
        data: { ...postingData, slug: "evidence-posting", status: "published" },
      });

      const draft = await db.posting.create({
        data: { ...postingData, slug: "evidence-draft", status: "draft" },
      });

      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), -31), pending: false },
        where: { id: obligationId },
      });

      const gate = async () =>
        await run(
          outcomeOf(
            checkRecruitmentGate({
              companyId: world.company.slug,
              userId: String(world.rep.id),
            })
          )
        );

      const restricted = {
        code: "FORBIDDEN",
        message:
          "The company needs to renew expired evidence before recruiting.",
      };

      assert.deepEqual(await gate(), restricted);
      assert.deepEqual(
        await run(
          outcomeOf(
            publishPosting({ actor: world.repActor, postingId: draft.slug })
          )
        ),
        restricted
      );

      const applied = await run(
        outcomeOf(
          applyToPosting({
            actor: student.actor,
            consent: true,
            endorsementDocumentId: "endorsement",
            postingId: posting.slug,
            resumeDocumentId: "resume",
            sharingAcknowledged: true,
          })
        )
      );

      assert.deepEqual(applied, {
        code: "CONFLICT",
        message: restricted.message,
      });

      const application = await db.application.create({
        data: {
          enrollmentId: student.enrollment.id,
          postingId: posting.id,
          slug: "evidence-application",
          status: "submitted",
          studentId: student.user.id,
        },
      });

      assert.deepEqual(
        await run(
          outcomeOf(
            reviewApplication({
              actor: world.repActor,
              applicationId: application.slug,
              status: "shortlisted",
            })
          )
        ),
        { code: "ok", message: "" }
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            scheduleInterview({
              actor: world.repActor,
              applicationId: application.slug,
              mode: "video",
              scheduledAt: addDays(now, 2).toISOString(),
            })
          )
        ),
        { code: "ok", message: "" }
      );

      const offerApplication = await db.application.create({
        data: {
          enrollmentId: studentTwo.enrollment.id,
          postingId: posting.id,
          slug: "evidence-offer-application",
          status: "submitted",
          studentId: studentTwo.user.id,
        },
      });

      assert.deepEqual(
        await run(
          outcomeOf(
            sendOffer({
              actor: world.repActor,
              applicationId: offerApplication.slug,
              responseDeadline: addDays(now, 7).toISOString(),
            })
          )
        ),
        { code: "CONFLICT", message: restricted.message }
      );

      const pendingApplication = await db.application.create({
        data: {
          enrollmentId: studentThree.enrollment.id,
          postingId: posting.id,
          slug: "evidence-pending-offer-application",
          status: "offered",
          studentId: studentThree.user.id,
        },
      });

      const offer = await db.offer.create({
        data: {
          applicationId: pendingApplication.id,
          expiresAt: addDays(now, 7),
          offeredById: world.rep.id,
          slug: "evidence-offer",
          status: "pending",
        },
      });

      assert.deepEqual(
        await run(
          outcomeOf(
            respondToOffer({
              acknowledged: true,
              actor: studentThree.actor,
              offerId: offer.slug,
              response: "accept",
            })
          )
        ),
        { code: "CONFLICT", message: restricted.message }
      );

      const placement = await db.placement.create({
        data: {
          companyId: world.company.id,
          confirmedAt: addDays(now, -10),
          creditCeilingHoursSnapshot: 480,
          deployedAt: addDays(now, -5),
          enrollmentId: studentThree.enrollment.id,
          officialStartDate: addDays(currentDay(), -5),
          positionTitle: "OJT Developer",
          programId: academics.program.id,
          requiredHoursSnapshot: 300,
          sectionId: academics.section.id,
          slug: "evidence-placement",
          source: "internal",
          status: "active",
          studentId: studentThree.user.id,
        },
      });

      const item = await itemFor(run, world.repActor, "Business permit");

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );
      const current = await itemFor(run, world.repActor, "Business permit");

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: String(obligationId),
          submissionRevision: 1,
          version: String(current.version),
        })
      );

      assert.ok(approved);
      assert.deepEqual(await gate(), { code: "ok", message: "" });

      await db.company.update({
        data: { status: "suspended" },
        where: { id: world.company.id },
      });

      const clearance = await run(
        readRecruitmentClearance({
          companyId: world.company.slug,
          userId: String(world.rep.id),
        })
      );

      assert.equal(clearance.evidenceRestricted, false);
      assert.equal(clearance.companySuspended, true);
      const secondGate = await gate();
      assert.equal(secondGate.code, "FORBIDDEN");

      const kept = await db.placement.findUniqueOrThrow({
        where: { id: placement.id },
      });

      assert.equal(kept.status, "active");
      assert.deepEqual(kept.deployedAt, addDays(now, -5));
      assert.equal(kept.creditCeilingHoursSnapshot, 480);
      assert.deepEqual(kept.officialStartDate, addDays(currentDay(), -5));
    });
  });

  it("keeps approval from clearing other restrictions in force", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), -31), pending: false },
        where: { id: obligationId },
      });
      await db.company.update({
        data: { status: "suspended" },
        where: { id: world.company.id },
      });

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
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
      const before = await run(evidenceDesk(world.auditorActor));

      assert.ok(before);
      assert.equal(before.items[0]?.restricted, true);

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: String(obligationId),
          submissionRevision: 1,
          version: "1",
        })
      );

      assert.ok(approved);
      assert.equal(approved.action, "approved");

      const clearance = await run(
        readRecruitmentClearance({
          companyId: world.company.slug,
          userId: String(world.rep.id),
        })
      );

      assert.equal(clearance.evidenceRestricted, false);
      assert.equal(clearance.companySuspended, true);
      assert.deepEqual(
        await run(
          outcomeOf(
            checkRecruitmentGate({
              companyId: world.company.slug,
              userId: String(world.rep.id),
            })
          )
        ),
        {
          code: "FORBIDDEN",
          message: "The school suspended recruitment for this company.",
        }
      );

      const company = await db.company.findUniqueOrThrow({
        select: { status: true },
        where: { id: world.company.id },
      });

      assert.equal(company.status, "suspended");
    });
  });

  it("records evidence decision audit, history values and notice jobs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), 10) },
        where: { id: obligationId },
      });

      const item = await itemFor(run, world.repActor, rule.name);

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);

      const ruleAudit = await db.auditLog.findFirst({
        where: { action: "verification.evidence_rule.define" },
      });

      assert.ok(ruleAudit);
      assert.deepEqual(ruleAudit.previousValues, {});
      assert.equal(ruleAudit.reason, "Annual policy review");

      const requestAudit = await db.auditLog.findFirst({
        where: {
          action: "verification.evidence.request",
          entityId: world.company.id,
        },
      });

      assert.ok(requestAudit);
      assert.deepEqual(requestAudit.previousValues, {});
      assert.deepEqual(requestAudit.newValues, {
        companyId: String(world.company.id),
        obligationId: String(obligationId),
        outcome: "done",
        ruleId: rule.id,
        ruleName: rule.name,
        ruleVersion: 1,
      });

      const submitAudit = await db.auditLog.findFirst({
        where: {
          action: "verification.evidence.submit",
          entityId: world.company.id,
        },
      });

      assert.ok(submitAudit);
      assert.deepEqual(submitAudit.previousValues, {
        obligationVersion: item.version,
        pending: false,
        reference: null,
        submitted: null,
      });

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const returned = await run(
        decideEvidence(world.auditorActor, {
          action: "revision",
          feedback: "Replace the cropped copy.",
          id: String(obligationId),
          submissionRevision: 1,
          version: String(item.version + 1),
        })
      );

      assert.ok(returned);
      assert.equal(returned.action, "returned");

      const decisionAudit = await db.auditLog.findFirst({
        orderBy: { id: "desc" },
        where: {
          action: "verification.evidence.revision",
          entityId: world.company.id,
        },
      });

      assert.ok(decisionAudit);
      assert.deepEqual(decisionAudit.previousValues, {
        corrections: 0,
        obligationVersion: item.version + 1,
        pending: true,
        status: "submitted",
      });
      assert.deepEqual(decisionAudit.newValues, {
        category: null,
        companyId: String(world.company.id),
        decision: "revision",
        expiry: futureKey(30),
        obligationId: String(obligationId),
        outcome: "done",
        reference: submitted.reference,
        ruleName: rule.name,
        ruleVersion: 1,
        submissionRevision: 1,
      });
      assert.equal(decisionAudit.reason, "Replace the cropped copy.");

      const event = await db.verificationEvent.findFirst({
        orderBy: { id: "desc" },
        where: {
          action: "revision",
          reference: submitted.reference,
        },
      });

      assert.ok(event);
      assert.deepEqual(event.previousValues, {
        category: null,
        ownerId: world.auditorActor.userId,
        status: "reviewing",
      });
      assert.deepEqual(event.newValues, {
        category: null,
        ownerId: world.auditorActor.userId,
        status: "revision",
      });
      assert.equal(event.reason, "Replace the cropped copy.");

      const notice = await db.notification.findFirst({
        where: {
          recipientId: world.rep.id,
          subjectSlug: submitted.reference,
          title: "Evidence returned for correction: Business permit",
        },
      });

      assert.ok(notice);
      assert.ok((notice.body ?? "").includes("Replace the cropped copy."));

      const job = await db.job.findFirst({
        where: { subjectId: notice.id, subjectType: "notification" },
      });

      assert.ok(job);
      assert.equal(job.jobType, "email_notification");
      assert.equal(job.status, "pending");
    });
  });

  it("rejects a returned renewal with a reason category and explanation", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), 10) },
        where: { id: obligationId },
      });

      const item = await itemFor(run, world.repActor, rule.name);

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      assert.equal(
        await run(
          decideEvidence(world.auditorActor, {
            action: "reject",
            category: "",
            feedback: "",
            id: String(obligationId),
            submissionRevision: 1,
            version: String(item.version + 1),
          })
        ),
        null
      );

      const rejected = await run(
        decideEvidence(world.auditorActor, {
          action: "reject",
          category: "Suspected fraud",
          feedback: "The permit is forged.",
          id: String(obligationId),
          submissionRevision: 1,
          version: String(item.version + 1),
        })
      );

      assert.ok(rejected);
      assert.equal(rejected.action, "rejected");
      assert.equal(rejected.correctionDeadline, "");

      const versionRow = await db.evidenceVersion.findFirstOrThrow({
        where: { reference: submitted.reference, revision: 1 },
      });

      assert.equal(versionRow.status, "rejected");

      const requestRow = await db.verificationRequest.findUniqueOrThrow({
        where: { reference: submitted.reference },
      });

      assert.equal(requestRow.status, "rejected");

      const obligation = await db.evidenceObligation.findUniqueOrThrow({
        where: { id: obligationId },
      });

      assert.equal(obligation.pending, false);
      assert.equal(obligation.reference, null);

      const desk = await db.registrationDesk.findUnique({
        where: { applicantId: world.rep.id },
      });

      assert.equal(desk?.blocked, true);

      const audit = await db.auditLog.findFirst({
        where: {
          action: "verification.evidence.reject",
          entityId: world.company.id,
        },
      });

      assert.ok(audit);
      assert.deepEqual(audit.newValues, {
        category: "Suspected fraud",
        companyId: String(world.company.id),
        decision: "reject",
        expiry: futureKey(30),
        obligationId: String(obligationId),
        outcome: "done",
        reference: submitted.reference,
        ruleName: rule.name,
        ruleVersion: 1,
        submissionRevision: 1,
      });

      const event = await db.verificationEvent.findFirst({
        orderBy: { id: "desc" },
        where: { action: "reject", reference: submitted.reference },
      });

      assert.ok(event);
      assert.deepEqual(event.newValues, {
        category: "Suspected fraud",
        ownerId: world.auditorActor.userId,
        status: "rejected",
      });

      const notice = await db.notification.findFirst({
        where: {
          recipientId: world.rep.id,
          subjectSlug: submitted.reference,
          title: "Evidence rejected: Business permit",
        },
      });

      assert.ok(notice);
      assert.ok((notice.body ?? "").includes("Category: Suspected fraud"));
    });
  });

  it("lets an eligible successor resubmit a returned renewal after replacement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), 10) },
        where: { id: obligationId },
      });

      const item = await itemFor(run, world.repActor, rule.name);

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const returned = await run(
        decideEvidence(world.auditorActor, {
          action: "revision",
          feedback: "Replace the cropped copy.",
          id: String(obligationId),
          submissionRevision: 1,
          version: String(item.version + 1),
        })
      );

      assert.ok(returned);

      const successor = await db.user.create({
        data: {
          email: "successor@evidence.test",
          givenName: "Successor",
          institutionId: world.institution,
          name: "Successor Rep",
          role: "company_representative",
          slug: "evidence-successor",
          status: "active",
          surname: "Rep",
        },
      });

      await db.companyRepresentative.updateMany({
        data: {
          isAuthorizedRepresentative: false,
          status: "replaced",
          validTo: new Date(),
        },
        where: { companyId: world.company.id, status: "active" },
      });
      await db.companyRepresentative.create({
        data: {
          companyId: world.company.id,
          email: successor.email,
          fullName: successor.name,
          isAuthorizedRepresentative: true,
          slug: "evidence-successor-member",
          status: "active",
          userId: successor.id,
        },
      });
      await db.company.update({
        data: { employerUserId: successor.id },
        where: { id: world.company.id },
      });

      const successorActor: Actor = {
        assignmentId: successor.slug,
        role: "company_representative",
        scopeId: world.company.slug,
        scopeType: "company",
        userId: String(successor.id),
      };

      const current = await itemFor(run, successorActor, rule.name);

      const resubmitted = await run(
        submitEvidence(successorActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(current.version),
        })
      );

      assert.ok(resubmitted);
      assert.equal(resubmitted.reference, submitted.reference);
      assert.equal(resubmitted.revision, 2);

      const storedRequest = await db.verificationRequest.findUniqueOrThrow({
        where: { reference: submitted.reference },
      });

      assert.equal(storedRequest.status, "resubmitted");
      assert.equal(storedRequest.applicantId, world.rep.id);

      const notice = await db.notification.findFirst({
        where: {
          recipientId: BigInt(world.auditorActor.userId),
          subjectSlug: submitted.reference,
          title: "Verification request: resubmit",
        },
      });

      assert.ok(notice);

      const job = await db.job.findFirst({
        where: { subjectId: notice.id, subjectType: "notification" },
      });

      assert.ok(job);
      assert.equal(job.jobType, "email_notification");
    });
  });

  it("fills renewal queue rows from the company record", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      await db.company.update({
        data: { address: "Manila, Metro Manila", industry: "Technology" },
        where: { id: world.company.id },
      });
      await db.verificationRequest.create({
        data: {
          applicantId: world.rep.id,
          city: "Manila",
          companyName: "Cedar Works",
          completedAt: new Date(),
          duplicates: [],
          industry: "Technology",
          institutionId: world.institution,
          kind: "registration",
          missing: [],
          organizationType: "Corporation",
          province: "Metro Manila",
          reference: "REG-EVIDENCE-FIELDS",
          status: "approved",
        },
      });
      await db.registrationVersion.create({
        data: {
          companyId: world.company.id,
          payload: JSON.stringify({
            city: "Manila",
            organizationType: "Corporation",
            province: "Metro Manila",
          }),
          reference: "REG-EVIDENCE-FIELDS",
          revision: 1,
        },
      });

      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      const obligationId = BigInt(requested.obligationId);
      const item = await itemFor(run, world.repActor, rule.name);

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: futureKey(30),
          id: String(obligationId),
          image: jpegImage(),
          version: String(item.version),
        })
      );

      assert.ok(submitted);

      const queue = await run(verificationQueue(world.auditorActor, {}));

      const row = queue.rows.find(
        (entry) => entry.reference === submitted.reference
      );

      assert.ok(row);
      assert.equal(row.city, "Manila");
      assert.equal(row.province, "Metro Manila");
      assert.equal(row.organizationType, "Corporation");
      assert.equal(row.industry, "Technology");
      assert.equal(row.companyName, "Cedar Works");
    });
  });

  it("queues evidence reminders through the outbox with jobs and audits once", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const rule = await defineRule(run, world.auditorActor, ruleInput());

      const requested = await requestRule(
        run,
        world.auditorActor,
        world.company.id,
        rule.id
      );

      await db.evidenceObligation.update({
        data: { expiry: addDays(currentDay(), 7) },
        where: { id: BigInt(requested.obligationId) },
      });

      await run(sweepVerification());

      const notice = await db.notification.findFirstOrThrow({
        where: {
          recipientId: world.rep.id,
          subjectType: "evidence_obligation",
          title: "Company evidence expires in 7 days",
        },
      });

      assert.ok(notice.slug.startsWith("evidence-reminder-"));

      const job = await db.job.findFirst({
        where: { subjectId: notice.id, subjectType: "notification" },
      });

      assert.ok(job);
      assert.equal(job.jobType, "email_notification");
      assert.equal(job.status, "pending");

      const auditWhere = {
        action: "verification.evidence.reminder",
        entityId: world.company.id,
      };

      const audit = await db.auditLog.findFirst({ where: auditWhere });

      assert.ok(audit);
      assert.equal(audit.actorRole, "system");
      assert.deepEqual(audit.newValues, {
        companyId: String(world.company.id),
        days: 7,
        expiry: futureKey(7),
        obligationId: requested.obligationId,
        outcome: "done",
        recipientId: String(world.rep.id),
        ruleName: rule.name,
        ruleVersion: 1,
      });

      await run(sweepVerification());

      assert.equal(
        await db.notification.count({
          where: {
            recipientId: world.rep.id,
            subjectType: "evidence_obligation",
            title: "Company evidence expires in 7 days",
          },
        }),
        1
      );
      assert.equal(await db.auditLog.count({ where: auditWhere }), 1);
    });
  });
});
