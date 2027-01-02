import assert from "node:assert/strict";

import {
  applyToPosting,
  bulkReviewApplications,
  compareApplications,
  getApplication,
  getCompanyApplicationDocument,
  getStudentApplicationDetail,
  getStudentApplicationDocument,
  listApplications,
  respondToOffer,
  reviewApplication,
  sendOffer,
  withdrawApplication,
} from "@catalyst-v2/core/applications";
import { checkStoredFileAccess } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  archivePosting,
  closePosting,
  publishPosting,
  savePublicationDraft,
} from "@catalyst-v2/core/internships";
import type { Database } from "@catalyst-v2/db";
import { Effect, Predicate, Schema } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

import { or } from "../orm-client";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

const dateOf = (date: Date) => date.toISOString().slice(0, 10);

const itemAt = <T>(items: readonly T[], index: number) => {
  const value = items[index];

  if (value === undefined) {
    throw new Error(`Missing test fixture item ${index}`);
  }

  return value;
};

const jsonStringField = (value: Schema.Json, key: string) => {
  if (!Schema.is(Schema.JsonObject)(value)) {
    return null;
  }

  const field = value[key];

  return Predicate.isString(field) ? field : null;
};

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
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();

  const makeUser = async (slug: string, role: Actor["role"]) =>
    await db.orm.public.User.create({
      email: `${slug}@review.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const representative = await makeUser(
    "review-representative",
    "company_representative"
  );

  const otherRepresentative = await makeUser(
    "review-other-representative",
    "company_representative"
  );

  const studentUsers = await Promise.all(
    [
      "review-student-one",
      "review-student-two",
      "review-student-three",
      "review-student-four",
    ].map(async (slug) => await makeUser(slug, "student"))
  );

  await db.orm.public.StudentProfile.createAll(
    studentUsers.map((user, index) => ({
      studentId: `2026150${index}`,
      userId: user.id,
    }))
  );

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "02-8123-4567",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Review Test Company",
    slug: "review-test-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Recruiter",
    slug: "review-representative-member",
    status: "active",
    userId: representative.id,
  });

  const otherCompany = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: otherRepresentative.email,
    contactPhone: "02-8123-9999",
    employerUserId: otherRepresentative.id,
    industry: "Finance",
    institutionId: institution,
    registeredName: "Other Review Company",
    slug: "other-review-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: otherCompany.id,
    email: otherRepresentative.email,
    fullName: otherRepresentative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Recruiter",
    slug: "review-other-representative-member",
    status: "active",
    userId: otherRepresentative.id,
  });

  const branches = await db.orm.public.CompanyBranch.createAll([
    { address: "Manila", companyId: company.id },
    { address: "Cebu City", companyId: company.id },
    { address: "Cebu City", companyId: otherCompany.id },
  ]);

  const manilaBranch = branches.find((branch) => branch.address === "Manila");

  const cebuBranch = branches.find(
    (branch) =>
      branch.address === "Cebu City" && branch.companyId === company.id
  );

  if (manilaBranch === undefined || cebuBranch === undefined) {
    throw new Error("Missing seeded company branches");
  }

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-review",
    endDate: dateOf(addDays(now, 180)),
    institutionId: institution,
    name: "2026-2027 Review Term",
    semester: "first",
    slug: "2026-1-review",
    startDate: dateOf(addDays(now, -30)),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "review-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "review-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollments = new Map<string, bigint>();

  const createdEnrollments = await Promise.all(
    studentUsers.map(async (user, index) => ({
      enrollment: await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: `review-enrollment-${index}`,
        status: "enrolled",
        studentId: user.id,
        termId: term.id,
        yearLevel: 3,
      }),
      userId: user.id,
    }))
  );

  for (const created of createdEnrollments) {
    enrollments.set(String(created.userId), created.enrollment.id);
  }

  const skills = await db.orm.public.Skill.createAll([
    { name: "React", slug: "review-react" },
    { name: "Node", slug: "review-node" },
    { name: "Python", slug: "review-python" },
  ]);

  const reactSkill = skills.find((skill) => skill.slug === "review-react");
  const nodeSkill = skills.find((skill) => skill.slug === "review-node");

  if (reactSkill === undefined || nodeSkill === undefined) {
    throw new Error("Missing seeded skills");
  }

  await db.orm.public.StudentSkill.createAll([
    { skillId: reactSkill.id, studentId: itemAt(studentUsers, 0).id },
    { skillId: nodeSkill.id, studentId: itemAt(studentUsers, 0).id },
    { skillId: reactSkill.id, studentId: itemAt(studentUsers, 1).id },
  ]);

  const addFile = async (
    user: { id: bigint },
    slug: string,
    fileName: string,
    type: "endorsement_letter" | "other" | "resume"
  ) => {
    const file = await db.orm.public.File.create({
      mimeType: "application/pdf",
      originalFilename: fileName,
      scanStatus: "clean",
      sizeBytes: 1024n,
      slug,
      storageKey: `files/2026/12/${slug}`,
      uploadedById: user.id,
    });

    await db.orm.public.AuditLog.create({
      action: "document.upload",
      actorId: user.id,
      actorRole: "student",
      entityId: file.id,
      entitySlug: file.slug,
      entityType: "file",
      newValues: { type },
    });

    return file;
  };

  const studentFiles = await Promise.all(
    studentUsers.map(async (user, index) => ({
      endorsement: await addFile(
        user,
        `review-endorsement-${index}`,
        `endorsement-${index}.pdf`,
        "endorsement_letter"
      ),
      other: await addFile(
        user,
        `review-portfolio-${index}`,
        `portfolio-${index}.pdf`,
        "other"
      ),
      resume: await addFile(
        user,
        `review-resume-${index}`,
        `resume-${index}.pdf`,
        "resume"
      ),
    }))
  );

  return {
    adminActor,
    branches,
    cebuBranch,
    company,
    enrollments,
    institutionId,
    manilaBranch,
    now,
    otherCompany,
    otherRepresentativeActor: actorOf(
      otherRepresentative,
      "company_representative",
      otherCompany.slug,
      "company"
    ),
    program,
    reactSkill,
    nodeSkill,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    studentActors: studentUsers.map((user) =>
      actorOf(user, "student", institutionId, "institution")
    ),
    studentFiles,
    studentUsers,
    term,
  };
};

type ReviewWorld = Awaited<ReturnType<typeof seedWorld>>;

const createPublishedPosting = async (
  run: TestSuite["run"],
  world: ReviewWorld,
  input: {
    allowReapply?: boolean;
    slugSuffix?: string;
    skills?: readonly { slug: string; type: "preferred" | "required" }[];
    title?: string;
  } = {}
) => {
  const draft = {
    allowanceCategory: "with_allowance",
    allowReapply: input.allowReapply ?? true,
    applicationRequirements: [],
    branches: world.branches
      .filter((branch) => branch.companyId === world.company.id)
      .map((branch) => ({
        locationId: String(branch.id),
        target: 4,
      })),
    deadline: dateOf(addDays(world.now, 30)),
    department: "Engineering",
    description: "Build and test software applications with the team.",
    eligibleAllPrograms: true,
    expectedStart: "",
    programIds: [],
    qualifications: "Junior or senior standing.",
    responsibilities: "Write code and review changes with a mentor.",
    skills: input.skills ?? [],
    title: input.title ?? `Review Developer ${input.slugSuffix ?? ""}`.trim(),
  } satisfies Parameters<typeof savePublicationDraft>[0]["draft"];

  const posting = await run(
    savePublicationDraft({ actor: world.representativeActor, draft })
  );

  return await run(
    publishPosting({ actor: world.representativeActor, postingId: posting.id })
  );
};

const branchIdOf = (
  posting: {
    publication?:
      | {
          branches: readonly { address: string; id: string }[];
        }
      | undefined;
  },
  address: string
) => {
  const branch = posting.publication?.branches.find(
    (item) => item.address === address
  );

  if (branch === undefined) {
    throw new Error(`Missing posting branch ${address}`);
  }

  return branch.id;
};

const applyAs = async (
  run: TestSuite["run"],
  world: ReviewWorld,
  input: {
    actor: Actor;
    branchId: string;
    postingId: string;
    studentIndex: number;
    resumeSlug?: string;
  }
) => {
  const files = world.studentFiles[input.studentIndex];

  if (files === undefined) {
    throw new Error("Missing student files");
  }

  return await run(
    applyToPosting({
      actor: input.actor,
      branchId: input.branchId,
      consent: true,
      coverNote: `I want to join as candidate ${input.studentIndex + 1}.`,
      endorsementDocumentId: files.endorsement.slug,
      postingId: input.postingId,
      resumeDocumentId: input.resumeSlug ?? files.resume.slug,
      sharingAcknowledged: true,
    })
  );
};

const applyAllAs = async (
  run: TestSuite["run"],
  world: ReviewWorld,
  input: { branchId: string; postingId: string }
) =>
  await run(
    Effect.forEach(
      world.studentActors,
      (actor, index) =>
        applyToPosting({
          actor,
          branchId: input.branchId,
          consent: true,
          coverNote: `I want to join as candidate ${index + 1}.`,
          endorsementDocumentId: itemAt(world.studentFiles, index).endorsement
            .slug,
          postingId: input.postingId,
          resumeDocumentId: itemAt(world.studentFiles, index).resume.slug,
          sharingAcknowledged: true,
        }),
      { concurrency: 1 }
    )
  );

describe("application review, resolution and scoped history", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("separates read state from review, records direct decisions and keeps distinct outcomes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        slugSuffix: "read-state",
      });

      const branchId = branchIdOf(posting, "Manila");

      const first = await applyAs(run, world, {
        actor: itemAt(world.studentActors, 0),
        branchId,
        postingId: posting.id,
        studentIndex: 0,
      });

      const second = await applyAs(run, world, {
        actor: itemAt(world.studentActors, 1),
        branchId,
        postingId: posting.id,
        studentIndex: 1,
      });

      const initial = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          search: "",
        })
      );

      assert.equal(initial.length, 2);
      assert.equal(
        initial.every(
          (item) => item.outcome === "submitted" && item.readAt === null
        ),
        true
      );

      const opened = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: first.applicationId,
        })
      );

      assert.equal(opened.outcome, "submitted");
      assert.notEqual(opened.readAt, null);
      assert.equal(opened.accessRevoked, false);
      assert.equal("studentId" in opened.applicant, false);
      assert.equal(JSON.stringify(opened.applicant).includes("2026150"), false);

      const firstRow = await db.orm.public.Application.where({
        slug: first.applicationId,
      }).firstOrThrow();

      assert.equal(firstRow.status, "submitted");
      assert.notEqual(firstRow.readAt, null);

      const afterOpen = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          search: "",
        })
      );

      assert.equal(
        afterOpen.find((item) => item.applicationId === first.applicationId)
          ?.readAt !== null,
        true
      );
      assert.equal(
        afterOpen.find((item) => item.applicationId === second.applicationId)
          ?.readAt,
        null
      );

      const unread = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          read: "unread",
          search: "",
        })
      );

      assert.deepEqual(
        unread.map((item) => item.applicationId),
        [second.applicationId]
      );

      const missingReason = await run(
        outcomeOf(
          reviewApplication({
            actor: world.representativeActor,
            applicationId: second.applicationId,
            status: "rejected",
          })
        )
      );

      assert.equal(missingReason.code, "VALIDATION");

      const shortlisted = await run(
        reviewApplication({
          actor: world.representativeActor,
          applicationId: first.applicationId,
          status: "shortlisted",
        })
      );

      assert.equal(shortlisted.outcome, "shortlisted");
      assert.equal(shortlisted.status, "shortlisted");

      const reviewAudit = await db.orm.public.AuditLog.where({
        action: "application.review",
        entitySlug: first.applicationId,
        entityType: "application",
      })
        .orderBy((x) => x.id.desc())
        .firstOrThrow();

      assert.equal(jsonStringField(reviewAudit.newValues, "from"), "submitted");
      assert.equal(jsonStringField(reviewAudit.newValues, "to"), "shortlisted");

      const offer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: first.applicationId,
          responseDeadline: addDays(world.now, 5).toISOString(),
        })
      );

      await run(
        respondToOffer({
          actor: itemAt(world.studentActors, 0),
          offerId: offer.offer.id,
          reason: "I chose another opportunity.",
          response: "decline",
        })
      );

      const declined = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: first.applicationId,
        })
      );

      assert.equal(declined.outcome, "offer_declined");
      assert.notEqual(declined.outcome, "shortlisted");

      const rejectionReason =
        "We selected candidates with stronger React project experience.";

      const rejected = await run(
        reviewApplication({
          actor: world.representativeActor,
          applicationId: second.applicationId,
          note: rejectionReason,
          status: "rejected",
        })
      );

      assert.equal(rejected.outcome, "rejected");
      assert.equal(rejected.rejectionReason, rejectionReason);

      const studentDetail = await run(
        getStudentApplicationDetail({
          actor: itemAt(world.studentActors, 1),
          applicationId: second.applicationId,
        })
      );

      assert.equal(studentDetail.status, "rejected");
      assert.equal(studentDetail.rejectionReason, rejectionReason);
      assert.equal(
        studentDetail.timeline.some((event) => event.kind === "review"),
        true
      );
    });
  });

  it("provides factual comparison for up to three candidates for one posting", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        skills: [
          { slug: world.reactSkill.slug, type: "required" },
          { slug: world.nodeSkill.slug, type: "preferred" },
        ],
        slugSuffix: "compare",
      });

      const branchId = branchIdOf(posting, "Manila");

      const applications = await applyAllAs(run, world, {
        branchId,
        postingId: posting.id,
      });

      const compared = await run(
        compareApplications({
          actor: world.representativeActor,
          applicationIds: applications
            .slice(0, 3)
            .map((item) => item.applicationId),
          postingId: posting.id,
        })
      );

      assert.equal(compared.length, 3);
      assert.equal(compared[0]?.applicant.requiredHours, 300);
      assert.equal(compared[0]?.branchName, "Manila");
      assert.deepEqual(compared[0]?.applicant.skills, ["Node", "React"]);
      assert.deepEqual(compared[0]?.applicant.matchedRequiredSkills, ["React"]);
      assert.deepEqual(compared[0]?.applicant.matchedPreferredSkills, ["Node"]);
      assert.deepEqual(compared[1]?.applicant.matchedRequiredSkills, ["React"]);
      assert.deepEqual(compared[1]?.applicant.matchedPreferredSkills, []);
      assert.deepEqual(compared[2]?.applicant.skills, []);
      assert.equal(
        compared.some((item) => "studentId" in item.applicant),
        false
      );
      assert.equal(compared[0]?.documents.length, 2);
      assert.equal(
        compared.every((item) => item.readAt === null),
        true
      );

      const listed = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          search: "",
        })
      );

      assert.equal(
        listed.every((item) => item.readAt === null),
        true
      );

      const limit = await run(
        outcomeOf(
          compareApplications({
            actor: world.representativeActor,
            applicationIds: applications.map((item) => item.applicationId),
            postingId: posting.id,
          })
        )
      );

      assert.equal(limit.code, "VALIDATION");

      const otherPosting = await createPublishedPosting(run, world, {
        slugSuffix: "compare-other",
      });

      const otherApplication = await applyAs(run, world, {
        actor: itemAt(world.studentActors, 0),
        branchId: branchIdOf(otherPosting, "Manila"),
        postingId: otherPosting.id,
        studentIndex: 0,
      });

      const mismatch = await run(
        outcomeOf(
          compareApplications({
            actor: world.representativeActor,
            applicationIds: [
              itemAt(applications, 0).applicationId,
              otherApplication.applicationId,
            ],
            postingId: posting.id,
          })
        )
      );

      assert.equal(mismatch.code, "CONFLICT");

      const wrongCompany = await run(
        outcomeOf(
          compareApplications({
            actor: world.otherRepresentativeActor,
            applicationIds: applications
              .slice(0, 2)
              .map((item) => item.applicationId),
            postingId: posting.id,
          })
        )
      );

      assert.equal(wrongCompany.code, "VALIDATION");
    });
  });

  it("runs scoped bulk review during open intake with per-record results and skips changed records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        slugSuffix: "bulk",
      });

      const branchId = branchIdOf(posting, "Manila");

      const applications = await applyAllAs(run, world, {
        branchId,
        postingId: posting.id,
      });

      const initialRows = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          search: "",
        })
      );

      const initialById = new Map(
        initialRows.map((item) => [item.applicationId, item] as const)
      );

      const initialItems = applications.map((item) => {
        const row = initialById.get(item.applicationId);

        assert.ok(row);
        assert.equal(row.outcome, "submitted");

        return {
          applicationId: item.applicationId,
          expectedOutcome: row.outcome,
          expectedRecordVersion: row.recordVersion,
        };
      });

      const started = await run(
        bulkReviewApplications({
          actor: world.representativeActor,
          applications: initialItems,
          postingId: posting.id,
          status: "under_review",
        })
      );

      assert.equal(started.results.length, 4);
      assert.equal(
        started.results.every(
          (item) => item.result === "updated" && item.outcome === "under_review"
        ),
        true
      );

      const startedAudits = await db.orm.public.AuditLog.where({
        action: "application.review",
        entityType: "application",
      })
        .where((x) =>
          x.entitySlug.in(applications.map((item) => item.applicationId))
        )
        .all();

      assert.equal(
        startedAudits.filter(
          (row) => jsonStringField(row.newValues, "batchId") === started.batchId
        ).length,
        4
      );

      const afterStart = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: posting.id,
          search: "",
        })
      );

      const afterStartById = new Map(
        afterStart.map((item) => [item.applicationId, item] as const)
      );

      const changedApp = itemAt(applications, 2);

      await run(
        reviewApplication({
          actor: world.representativeActor,
          applicationId: changedApp.applicationId,
          status: "shortlisted",
        })
      );

      const staleItems = applications.map((item) => {
        const row = afterStartById.get(item.applicationId);
        assert.ok(row);

        return {
          applicationId: item.applicationId,
          expectedOutcome: row.outcome,
          expectedRecordVersion: row.recordVersion,
        };
      });

      const shortlist = await run(
        bulkReviewApplications({
          actor: world.representativeActor,
          applications: staleItems,
          postingId: posting.id,
          status: "shortlisted",
        })
      );

      const skipped = shortlist.results.find(
        (item) => item.applicationId === changedApp.applicationId
      );

      assert.equal(skipped?.result, "skipped");
      assert.equal(skipped?.reason, "changed");
      assert.equal(
        shortlist.results
          .filter((item) => item.applicationId !== changedApp.applicationId)
          .every(
            (item) =>
              item.result === "updated" && item.outcome === "shortlisted"
          ),
        true
      );

      const skippedAudit = await db.orm.public.AuditLog.where({
        action: "application.review_skipped",
        entitySlug: changedApp.applicationId,
        entityType: "application",
      }).firstOrThrow();

      assert.equal(
        jsonStringField(skippedAudit.newValues, "batchId"),
        shortlist.batchId
      );

      const missingReason = await run(
        outcomeOf(
          bulkReviewApplications({
            actor: world.representativeActor,
            applicationIds: [itemAt(applications, 0).applicationId],
            postingId: posting.id,
            status: "rejected",
          })
        )
      );

      assert.equal(missingReason.code, "VALIDATION");

      const rejectedReason =
        "We moved forward with other applicants for this role.";

      const rejected = await run(
        bulkReviewApplications({
          actor: world.representativeActor,
          applications: applications.slice(0, 2).map((item) => ({
            applicationId: item.applicationId,
          })),
          postingId: posting.id,
          reason: rejectedReason,
          status: "rejected",
        })
      );

      assert.equal(
        rejected.results.every(
          (item) => item.result === "updated" && item.outcome === "rejected"
        ),
        true
      );

      const rejectedRoles = await db.orm.public.Application.where((x) =>
        x.slug.in(applications.slice(0, 2).map((item) => item.applicationId))
      ).all();

      assert.equal(
        rejectedRoles.every((row) => row.rejectionReason === rejectedReason),
        true
      );

      const wrongCompany = await run(
        outcomeOf(
          bulkReviewApplications({
            actor: world.otherRepresentativeActor,
            applicationIds: [itemAt(applications, 3).applicationId],
            postingId: posting.id,
            status: "shortlisted",
          })
        )
      );

      assert.equal(wrongCompany.code, "NOT_FOUND");

      await run(
        closePosting({
          actor: world.representativeActor,
          postingId: posting.id,
          reason: "Intake is closed for this cycle.",
        })
      );

      const closedBulk = await run(
        outcomeOf(
          bulkReviewApplications({
            actor: world.representativeActor,
            applicationIds: [itemAt(applications, 3).applicationId],
            postingId: posting.id,
            status: "shortlisted",
          })
        )
      );

      assert.equal(closedBulk.code, "CONFLICT");
    });
  });

  it("withdraws pending offers, revokes representative contact and file access, and keeps reapplication private", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        slugSuffix: "withdraw",
      });

      const branchId = branchIdOf(posting, "Manila");
      const student = itemAt(world.studentActors, 0);
      const files = itemAt(world.studentFiles, 0);

      const application = await applyAs(run, world, {
        actor: student,
        branchId,
        postingId: posting.id,
        studentIndex: 0,
      });

      const offer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: application.applicationId,
          responseDeadline: addDays(world.now, 5).toISOString(),
        })
      );

      const withdrawn = await run(
        withdrawApplication({
          actor: student,
          applicationId: application.applicationId,
          reason: "I accepted another opportunity.",
        })
      );

      assert.equal(withdrawn.status, "withdrawn");
      assert.equal(
        withdrawn.withdrawalReason,
        "I accepted another opportunity."
      );

      const storedOffer = await db.orm.public.Offer.where({
        slug: offer.offer.id,
      }).firstOrThrow();

      assert.equal(storedOffer.status, "withdrawn");

      const summary = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: application.applicationId,
        })
      );

      assert.equal(summary.accessRevoked, true);
      assert.equal(summary.outcome, "withdrawn");
      assert.equal(summary.applicant.email, null);
      assert.equal(summary.applicant.phone, null);
      assert.equal("studentId" in summary.applicant, false);
      assert.deepEqual(summary.applicant.skills, []);
      assert.equal(summary.coverNote, null);
      assert.deepEqual(summary.documents, []);
      assert.deepEqual(summary.submittedDocuments, []);
      assert.equal(summary.withdrawalReason, "I accepted another opportunity.");

      const documentDenied = await run(
        outcomeOf(
          getCompanyApplicationDocument({
            actor: world.representativeActor,
            applicationId: application.applicationId,
            documentId: files.resume.slug,
          })
        )
      );

      assert.equal(documentDenied.code, "FORBIDDEN");
      assert.equal(
        await run(
          checkStoredFileAccess({
            actor: world.representativeActor,
            storageKey: files.resume.storageKey,
          })
        ),
        false
      );

      const studentDetail = await run(
        getStudentApplicationDetail({
          actor: student,
          applicationId: application.applicationId,
        })
      );

      assert.equal(
        studentDetail.withdrawalReason,
        "I accepted another opportunity."
      );
      assert.equal(
        studentDetail.timeline.some((event) => event.kind === "withdraw"),
        true
      );
      assert.equal(studentDetail.submittedDocuments.length > 0, true);

      const ownDocument = await run(
        getStudentApplicationDocument({
          actor: student,
          applicationId: application.applicationId,
          documentId: files.resume.slug,
        })
      );

      assert.equal(ownDocument.fileName, files.resume.originalFilename);

      const newResume = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "resume-new-version.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: "review-resume-new-version",
        storageKey: "files/2026/12/review-resume-new-version",
        uploadedById: itemAt(world.studentUsers, 0).id,
      });

      await db.orm.public.AuditLog.create({
        action: "document.upload",
        actorId: itemAt(world.studentUsers, 0).id,
        actorRole: "student",
        entityId: newResume.id,
        entitySlug: newResume.slug,
        entityType: "file",
        newValues: { type: "resume" },
      });

      const reapplied = await applyAs(run, world, {
        actor: student,
        branchId,
        postingId: posting.id,
        resumeSlug: newResume.slug,
        studentIndex: 0,
      });

      assert.notEqual(reapplied.applicationId, application.applicationId);
      assert.equal(reapplied.attemptNumber, 2);

      const newDetail = await run(
        getStudentApplicationDetail({
          actor: student,
          applicationId: reapplied.applicationId,
        })
      );

      assert.equal(newDetail.attemptNumber, 2);
      assert.equal(newDetail.previousAttempts.length, 1);
      assert.equal(newDetail.previousAttempts[0]?.outcome, "withdrawn");
      assert.equal(
        newDetail.previousAttempts[0]?.withdrawalReason,
        "I accepted another opportunity."
      );

      const oldSummary = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: application.applicationId,
        })
      );

      assert.equal(oldSummary.accessRevoked, true);
      assert.deepEqual(oldSummary.documents, []);

      const newSummary = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: reapplied.applicationId,
        })
      );

      assert.equal(newSummary.accessRevoked, false);
      assert.equal(
        newSummary.applicant.email,
        itemAt(world.studentUsers, 0).email
      );
      assert.equal(newSummary.previousAttempts.length, 1);
      assert.equal(
        newSummary.documents.some((document) => document.id === newResume.slug),
        true
      );
      assert.equal(
        newSummary.documents.some(
          (document) => document.id === files.resume.slug
        ),
        false
      );

      const oldStillDenied = await run(
        outcomeOf(
          getCompanyApplicationDocument({
            actor: world.representativeActor,
            applicationId: application.applicationId,
            documentId: files.resume.slug,
          })
        )
      );

      assert.equal(oldStillDenied.code, "FORBIDDEN");
      assert.equal(
        await run(
          checkStoredFileAccess({
            actor: world.representativeActor,
            storageKey: files.resume.storageKey,
          })
        ),
        false
      );
      assert.equal(
        await run(
          checkStoredFileAccess({
            actor: world.representativeActor,
            storageKey: newResume.storageKey,
          })
        ),
        true
      );

      const newDocument = await run(
        getCompanyApplicationDocument({
          actor: world.representativeActor,
          applicationId: reapplied.applicationId,
          documentId: newResume.slug,
        })
      );

      assert.equal(newDocument.fileName, newResume.originalFilename);
    });
  });

  it("revokes access immediately after rejection and respects the posting reapplication setting", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        allowReapply: false,
        slugSuffix: "reject",
      });

      const branchId = branchIdOf(posting, "Manila");
      const student = itemAt(world.studentActors, 1);
      const files = itemAt(world.studentFiles, 1);

      const application = await applyAs(run, world, {
        actor: student,
        branchId,
        postingId: posting.id,
        studentIndex: 1,
      });

      const reason = "The role needs more hands-on React experience.";
      await run(
        reviewApplication({
          actor: world.representativeActor,
          applicationId: application.applicationId,
          note: reason,
          status: "rejected",
        })
      );

      const summary = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: application.applicationId,
        })
      );

      assert.equal(summary.accessRevoked, true);
      assert.equal(summary.outcome, "rejected");
      assert.equal(summary.applicant.email, null);
      assert.equal(summary.coverNote, null);
      assert.deepEqual(summary.documents, []);
      assert.equal(summary.rejectionReason, reason);

      const documentDenied = await run(
        outcomeOf(
          getCompanyApplicationDocument({
            actor: world.representativeActor,
            applicationId: application.applicationId,
            documentId: files.resume.slug,
          })
        )
      );

      assert.equal(documentDenied.code, "FORBIDDEN");
      assert.equal(
        await run(
          checkStoredFileAccess({
            actor: world.representativeActor,
            storageKey: files.resume.storageKey,
          })
        ),
        false
      );

      const reapplyBlocked = await run(
        outcomeOf(
          applyToPosting({
            actor: student,
            branchId,
            consent: true,
            endorsementDocumentId: files.endorsement.slug,
            postingId: posting.id,
            resumeDocumentId: files.resume.slug,
            sharingAcknowledged: true,
          })
        )
      );

      assert.equal(reapplyBlocked.code, "CONFLICT");
      assert.match(reapplyBlocked.message, /reapplication|new applications/iu);
    });
  });

  it("archives a closed posting only after individual resolution and keeps placements and audit history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        slugSuffix: "archive",
      });

      const branchId = branchIdOf(posting, "Manila");

      const resolvedApplication = await applyAs(run, world, {
        actor: itemAt(world.studentActors, 0),
        branchId,
        postingId: posting.id,
        studentIndex: 0,
      });

      const remainingApplication = await applyAs(run, world, {
        actor: itemAt(world.studentActors, 1),
        branchId,
        postingId: posting.id,
        studentIndex: 1,
      });

      const publishedArchive = await run(
        outcomeOf(
          archivePosting({
            actor: world.representativeActor,
            postingId: posting.id,
          })
        )
      );

      assert.equal(publishedArchive.code, "CONFLICT");

      const acceptedApp = await db.orm.public.Application.where({
        slug: resolvedApplication.applicationId,
      }).firstOrThrow();

      await db.orm.public.Application.where({ id: acceptedApp.id }).updateFirst(
        { status: "offer_accepted" }
      );

      const postingRow = await db.orm.public.Posting.where({ slug: posting.id })
        .select("id")
        .firstOrThrow();

      const placement = await db.orm.public.Placement.create({
        applicationId: acceptedApp.id,
        companyId: world.company.id,
        enrollmentId:
          world.enrollments.get(String(itemAt(world.studentUsers, 0).id)) ??
          null,
        positionTitle: posting.title,
        programId: world.program.id,
        requiredHoursSnapshot: 300,
        slug: "review-archive-placement",
        source: "internal",
        studentId: itemAt(world.studentUsers, 0).id,
        postingId: postingRow.id,
      });

      await run(
        closePosting({
          actor: world.representativeActor,
          postingId: posting.id,
          reason: "Intake closed for archival.",
        })
      );

      const unresolved = await run(
        outcomeOf(
          archivePosting({
            actor: world.representativeActor,
            postingId: posting.id,
          })
        )
      );

      assert.equal(unresolved.code, "CONFLICT");

      const stillOpenPosting = await db.orm.public.Posting.where({
        slug: posting.id,
      }).firstOrThrow();

      assert.equal(stillOpenPosting.archivedAt, null);

      await run(
        reviewApplication({
          actor: world.representativeActor,
          applicationId: remainingApplication.applicationId,
          note: "We selected another applicant for this posting.",
          status: "rejected",
        })
      );

      const auditCountBefore = await db.orm.public.AuditLog.where((x) =>
        or(
          x.entitySlug.eq(posting.id),
          x.entitySlug.in([
            resolvedApplication.applicationId,
            remainingApplication.applicationId,
          ])
        )
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const archived = await run(
        archivePosting({
          actor: world.representativeActor,
          postingId: posting.id,
          reason: "Recruitment cycle completed.",
        })
      );

      assert.equal(archived.status, "closed");
      assert.notEqual(archived.archivedAt, null);
      assert.equal(archived.archiveReason, "Recruitment cycle completed.");

      const storedPosting = await db.orm.public.Posting.where({
        slug: posting.id,
      }).firstOrThrow();

      assert.equal(storedPosting.status, "archived");
      assert.notEqual(storedPosting.archivedAt, null);
      assert.equal(storedPosting.archiveReason, "Recruitment cycle completed.");

      const placementAfter = await db.orm.public.Placement.where({
        slug: placement.slug,
      }).firstOrThrow();

      assert.equal(placementAfter.status, placement.status);
      assert.equal(placementAfter.applicationId, acceptedApp.id);

      const auditCountAfter = await db.orm.public.AuditLog.where((x) =>
        or(
          x.entitySlug.eq(posting.id),
          x.entitySlug.in([
            resolvedApplication.applicationId,
            remainingApplication.applicationId,
          ])
        )
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.ok(auditCountAfter > auditCountBefore);
      assert.equal(
        await db.orm.public.AuditLog.where({
          action: "posting.archive",
          entitySlug: posting.id,
          entityType: "posting",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        1
      );
    });
  });

  it("numbers application attempts across students and postings in one employer list", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      assert.deepEqual(
        await run(
          listApplications({
            actor: world.otherRepresentativeActor,
            search: "",
          })
        ),
        []
      );

      const postingA = await createPublishedPosting(run, world, {
        slugSuffix: "attempts-a",
      });

      const postingB = await createPublishedPosting(run, world, {
        slugSuffix: "attempts-b",
      });

      const branchA = branchIdOf(postingA, "Manila");
      const branchB = branchIdOf(postingB, "Manila");
      const student = itemAt(world.studentActors, 0);
      const otherStudent = itemAt(world.studentActors, 1);

      const first = await applyAs(run, world, {
        actor: student,
        branchId: branchA,
        postingId: postingA.id,
        studentIndex: 0,
      });

      await run(
        withdrawApplication({
          actor: student,
          applicationId: first.applicationId,
          reason: "First attempt withdrawn.",
        })
      );

      const second = await applyAs(run, world, {
        actor: student,
        branchId: branchA,
        postingId: postingA.id,
        studentIndex: 0,
      });

      await run(
        withdrawApplication({
          actor: student,
          applicationId: second.applicationId,
          reason: "Second attempt withdrawn.",
        })
      );

      const third = await applyAs(run, world, {
        actor: student,
        branchId: branchA,
        postingId: postingA.id,
        studentIndex: 0,
      });

      const otherFirst = await applyAs(run, world, {
        actor: otherStudent,
        branchId: branchA,
        postingId: postingA.id,
        studentIndex: 1,
      });

      const otherPosting = await applyAs(run, world, {
        actor: student,
        branchId: branchB,
        postingId: postingB.id,
        studentIndex: 0,
      });

      const listed = await run(
        listApplications({
          actor: world.representativeActor,
          search: "",
        })
      );

      const byId = new Map(
        listed.map((item) => [item.applicationId, item] as const)
      );

      assert.equal(listed.length, 5);
      assert.equal(byId.get(first.applicationId)?.attemptNumber, 1);
      assert.equal(byId.get(second.applicationId)?.attemptNumber, 2);
      assert.equal(byId.get(third.applicationId)?.attemptNumber, 3);
      assert.equal(byId.get(otherFirst.applicationId)?.attemptNumber, 1);
      assert.equal(byId.get(otherPosting.applicationId)?.attemptNumber, 1);

      const details = await Promise.all(
        listed.map(async (item) => ({
          detail: await run(
            getApplication({
              actor: world.representativeActor,
              applicationId: item.applicationId,
            })
          ),
          item,
        }))
      );

      for (const { detail, item } of details) {
        assert.equal(item.attemptNumber, detail.attemptNumber);
      }

      const thirdDetail = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: third.applicationId,
        })
      );

      assert.equal(thirdDetail.attemptNumber, 3);
      assert.deepEqual(
        thirdDetail.previousAttempts.map((item) => item.applicationId),
        [first.applicationId, second.applicationId]
      );
      assert.deepEqual(
        thirdDetail.previousAttempts.map((item) => item.attemptNumber),
        [1, 2]
      );
      assert.deepEqual(
        thirdDetail.previousAttempts.map((item) => item.outcome),
        ["withdrawn", "withdrawn"]
      );
      assert.deepEqual(
        thirdDetail.previousAttempts.map((item) => item.withdrawalReason),
        ["First attempt withdrawn.", "Second attempt withdrawn."]
      );

      const submittedOnly = await run(
        listApplications({
          actor: world.representativeActor,
          postingId: postingA.id,
          search: "",
          status: "submitted",
        })
      );

      const submittedById = new Map(
        submittedOnly.map((item) => [item.applicationId, item] as const)
      );

      assert.equal(submittedOnly.length, 2);
      assert.equal(submittedById.get(third.applicationId)?.attemptNumber, 3);
      assert.equal(
        submittedById.get(otherFirst.applicationId)?.attemptNumber,
        1
      );
    });
  });
});
