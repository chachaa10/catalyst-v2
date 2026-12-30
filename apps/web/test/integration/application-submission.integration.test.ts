import assert from "node:assert/strict";

import {
  applyToPosting,
  discardStudentApplicationDraft,
  getApplication,
  getStudentApplicationDetail,
  getStudentApplyContext,
  getStudentApplicationDocument,
  listApplications,
  listStudentApplicationDrafts,
  previewStudentApplication,
  saveStudentApplicationDraft,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  closePosting,
  correctPublishedPosting,
  publishPosting,
  savePublicationDraft,
} from "@catalyst-v2/core/internships";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { AppServices } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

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

const dateOf = (date: Date) => date.toISOString().slice(0, 10);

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
      email: `${slug}@submission.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const representative = await makeUser(
    "submission-representative",
    "company_representative"
  );

  const student = await makeUser("submission-student", "student");
  const otherStudent = await makeUser("submission-other-student", "student");

  await db.orm.public.StudentProfile.createAll([
    { studentId: "20261401", userId: student.id },
    { studentId: "20261402", userId: otherStudent.id },
  ]);

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "02-8123-4567",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Submission Test Company",
    slug: "submission-test-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Recruiter",
    slug: "submission-representative-member",
    status: "active",
    userId: representative.id,
  });

  const branches = await db.companyBranch.createManyAndReturn({
    data: [
      { address: "Manila", companyId: company.id },
      { address: "Cebu City", companyId: company.id },
    ],
  });

  const manilaBranch = branches.find((branch) => branch.address === "Manila");
  const cebuBranch = branches.find((branch) => branch.address === "Cebu City");

  if (manilaBranch === undefined || cebuBranch === undefined) {
    throw new Error("Missing seeded company branches");
  }

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-submission",
    endDate: addDays(now, 180),
    institutionId: institution,
    name: "2026-2027 Submission Term",
    semester: "first",
    slug: "2026-1-submission",
    startDate: addDays(now, -30),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "submission-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "submission-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollments = new Map<string, { id: bigint }>();

  const createdEnrollments = await Promise.all(
    [student, otherStudent].map(async (user, index) => ({
      enrollment: await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: `submission-enrollment-${index}`,
        status: "enrolled",
        studentId: user.id,
        termId: term.id,
        yearLevel: 3,
      }),
      userId: user.id,
    }))
  );

  for (const created of createdEnrollments) {
    enrollments.set(String(created.userId), { id: created.enrollment.id });
  }

  const requirement = await db.orm.public.Requirement.create({
    createdById: BigInt(adminActor.userId),
    instructions: "Upload a short portfolio PDF.",
    isCurrent: true,
    isRequired: true,
    name: "Portfolio",
    slug: "portfolio",
    stage: "pre_deployment",
    status: "active",
  });

  const duplicateEndorsement = await db.orm.public.Requirement.create({
    createdById: BigInt(adminActor.userId),
    instructions: "Duplicate label from the school catalog.",
    isCurrent: true,
    isRequired: true,
    name: "Endorsement Letter",
    slug: "endorsement-letter-copy",
    stage: "pre_deployment",
    status: "active",
  });

  const addFile = async (
    user: { id: bigint },
    slug: string,
    fileName: string,
    type: "endorsement_letter" | "other" | "resume"
  ) => {
    const file = await db.orm.public.File.create({
      mimeType: type === "resume" ? "application/pdf" : "application/pdf",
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

  const studentFiles = {
    endorsement: await addFile(
      student,
      "submission-endorsement",
      "endorsement-letter.pdf",
      "endorsement_letter"
    ),
    other: await addFile(
      student,
      "submission-portfolio",
      "portfolio.pdf",
      "other"
    ),
    resume: await addFile(
      student,
      "submission-resume",
      "resume-version-one.pdf",
      "resume"
    ),
  };

  const otherStudentResume = await addFile(
    otherStudent,
    "submission-other-resume",
    "other-resume.pdf",
    "resume"
  );

  return {
    adminActor,
    branches,
    cebuBranch,
    company,
    duplicateEndorsement,
    enrollments,
    institutionId,
    manilaBranch,
    now,
    otherStudent,
    otherStudentActor: actorOf(
      otherStudent,
      "student",
      institutionId,
      "institution"
    ),
    otherStudentResume,
    program,
    requirement,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    section,
    student,
    studentActor: actorOf(student, "student", institutionId, "institution"),
    studentFiles,
    term,
  };
};

type SubmissionWorld = Awaited<ReturnType<typeof seedWorld>>;

const createPublishedPosting = async (
  run: TestSuite["run"],
  world: SubmissionWorld,
  input: {
    requirementKeys?: readonly string[];
    slugSuffix?: string;
    title?: string;
  } = {}
) => {
  const title = input.title ?? "Submission Developer";

  const draft = {
    allowanceCategory: "with_allowance",
    allowReapply: true,
    applicationRequirements: input.requirementKeys ?? [],
    branches: world.branches.map((branch) => ({
      locationId: String(branch.id),
      target: 2,
    })),
    deadline: dateOf(addDays(world.now, 30)),
    department: "Engineering",
    description: "Build and test software applications with the team.",
    eligibleAllPrograms: true,
    expectedStart: "",
    programIds: [],
    qualifications: "Junior or senior standing.",
    responsibilities: "Write code and review changes with a mentor.",
    title,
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

const submissionInput = (
  world: SubmissionWorld,
  postingSlug: string,
  branchId: string,
  overrides: Partial<{
    actor: Actor;
    branchId: string;
    consent: boolean;
    coverNote: string | null;
    endorsementDocumentId: string | null;
    postingId: string;
    requirementFiles: Readonly<Record<string, string>>;
    resumeDocumentId: string;
    sharingAcknowledged: boolean;
  }> = {}
) => ({
  actor: world.studentActor,
  branchId,
  consent: true,
  coverNote: "I would like to contribute to the team.",
  endorsementDocumentId: world.studentFiles.endorsement.slug,
  postingId: postingSlug,
  requirementFiles: { portfolio: world.studentFiles.other.slug },
  resumeDocumentId: world.studentFiles.resume.slug,
  sharingAcknowledged: true,
  ...overrides,
});

describe("private application drafts and branch submission", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("resumes and discards private drafts without representative access or notices", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        requirementKeys: [world.requirement.slug],
      });

      const jobsBefore = await db.orm.public.Job.aggregate((a) => ({
        total: a.count(),
      })).then((r) => r.total);

      const branchId = branchIdOf(posting, "Manila");

      const saved = await run(
        saveStudentApplicationDraft({
          actor: world.studentActor,
          branchId,
          coverNote: "Private draft message",
          postingId: posting.id,
          resumeDocumentId: world.studentFiles.resume.slug,
          step: 2,
        })
      );

      assert.partialDeepStrictEqual(saved, {
        branchId,
        branchName: "Manila",
        coverNote: "Private draft message",
        endorsementDocumentId: null,
        postingSlug: posting.id,
        resumeDocumentId: world.studentFiles.resume.slug,
        step: 2,
      });

      const reloaded = await run(
        getStudentApplyContext({
          actor: world.studentActor,
          postingId: posting.id,
        })
      );

      assert.partialDeepStrictEqual(reloaded.draft, {
        coverNote: "Private draft message",
        postingTitle: "Submission Developer",
        step: 2,
      });

      const otherDrafts = await run(
        listStudentApplicationDrafts({ actor: world.otherStudentActor })
      );

      assert.deepStrictEqual(otherDrafts, []);

      const representativeApps = await run(
        listApplications({
          actor: world.representativeActor,
          search: "",
        })
      );

      assert.deepStrictEqual(representativeApps, []);
      assert.strictEqual(
        await db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        0
      );
      assert.strictEqual(
        await db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        ),
        jobsBefore
      );

      await run(
        discardStudentApplicationDraft({
          actor: world.studentActor,
          postingId: posting.id,
        })
      );

      assert.deepStrictEqual(
        await run(listStudentApplicationDrafts({ actor: world.studentActor })),
        []
      );

      const discarded = await run(
        getStudentApplyContext({
          actor: world.studentActor,
          postingId: posting.id,
        })
      );

      assert.strictEqual(discarded.draft, null);
      assert.strictEqual(
        await db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        0
      );
      assert.strictEqual(
        await db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        ),
        jobsBefore
      );
    });
  });

  it("uses one deduplicated checklist across readiness, preview and validation, and applies the endorsement setting", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        requirementKeys: [
          world.requirement.slug,
          world.duplicateEndorsement.slug,
        ],
      });

      const branchId = branchIdOf(posting, "Manila");

      const context = await run(
        getStudentApplyContext({
          actor: world.studentActor,
          postingId: posting.id,
        })
      );

      assert.deepStrictEqual(
        context.checklist.map((item) => item.key),
        ["resume", "endorsement_letter", "portfolio"]
      );

      const previewInput = {
        branchId,
        coverNote: "Preview message",
        endorsementDocumentId: world.studentFiles.endorsement.slug,
        postingId: posting.id,
        requirementFiles: { portfolio: world.studentFiles.other.slug },
        resumeDocumentId: world.studentFiles.resume.slug,
      };

      const preview = await run(
        previewStudentApplication({
          actor: world.studentActor,
          ...previewInput,
        })
      );

      assert.strictEqual(preview.ready, true);
      assert.deepStrictEqual(
        preview.checklist.map((item) => item.key),
        context.checklist.map((item) => item.key)
      );
      assert.partialDeepStrictEqual(preview.recipient, {
        companyName: "Submission Test Company",
        representativeName: "submission-representative",
      });
      assert.partialDeepStrictEqual(preview.branch, {
        address: "Manila",
        id: branchId,
      });
      assert.deepStrictEqual(
        preview.documents.map((item) => item.document?.fileName),
        ["resume-version-one.pdf", "endorsement-letter.pdf", "portfolio.pdf"]
      );

      const missingEndorsement = await run(
        outcomeOf(
          applyToPosting({
            ...submissionInput(world, posting.id, branchId),
            endorsementDocumentId: null,
          })
        )
      );

      assert.deepStrictEqual(missingEndorsement, {
        code: "VALIDATION",
        message: "Choose an endorsement letter from your library.",
      });

      const missingRequirement = await run(
        outcomeOf(
          applyToPosting({
            ...submissionInput(world, posting.id, branchId),
            requirementFiles: {},
          })
        )
      );

      assert.deepStrictEqual(missingRequirement, {
        code: "VALIDATION",
        message: "Choose every supporting document required by this posting.",
      });

      await db.orm.public.SystemSetting.create({
        settingKey: "applications.endorsement_required",
        settingValue: false,
      });

      const offPosting = await createPublishedPosting(run, world, {
        requirementKeys: [world.requirement.slug],
        title: "Submission Designer",
      });

      const withoutEndorsement = await run(
        getStudentApplyContext({
          actor: world.studentActor,
          postingId: offPosting.id,
        })
      );

      assert.deepStrictEqual(
        withoutEndorsement.checklist.map((item) => item.key),
        ["resume", "portfolio"]
      );

      const previewWithoutEndorsement = await run(
        previewStudentApplication({
          actor: world.studentActor,
          branchId: branchIdOf(offPosting, "Manila"),
          endorsementDocumentId: null,
          postingId: offPosting.id,
          requirementFiles: { portfolio: world.studentFiles.other.slug },
          resumeDocumentId: world.studentFiles.resume.slug,
        })
      );

      assert.strictEqual(previewWithoutEndorsement.ready, true);
      assert.deepStrictEqual(
        previewWithoutEndorsement.checklist.map((item) => item.key),
        ["resume", "portfolio"]
      );
    });
  });

  it("records acknowledgment and preserves submitted versions and terms after later changes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);

      const posting = await createPublishedPosting(run, world, {
        requirementKeys: [world.requirement.slug],
      });

      const branchId = branchIdOf(posting, "Manila");

      const submitted = await run(
        applyToPosting(
          submissionInput(world, posting.id, branchId, {
            coverNote: "Original message",
          })
        )
      );

      assert.strictEqual(submitted.status, "submitted");

      const studentDetail = await run(
        getStudentApplicationDetail({
          actor: world.studentActor,
          applicationId: submitted.applicationId,
        })
      );

      assert.strictEqual(studentDetail.branchName, "Manila");
      assert.notStrictEqual(studentDetail.acknowledgedAt, null);
      assert.ok(
        (studentDetail.acknowledgmentText ?? "").includes("share my resume")
      );
      assert.strictEqual(studentDetail.submittedTerms?.branchName, "Manila");
      assert.strictEqual(
        studentDetail.submittedTerms?.description,
        "Build and test software applications with the team."
      );
      assert.partialDeepStrictEqual(
        studentDetail.submittedTerms?.applicationRequirements,
        [{ key: "portfolio", label: "Portfolio" }]
      );
      assert.deepStrictEqual(
        studentDetail.submittedDocuments.map((document) => document.fileName),
        ["resume-version-one.pdf", "endorsement-letter.pdf", "portfolio.pdf"]
      );
      assert.strictEqual(studentDetail.coverNote, "Original message");

      const representativeDetail = await run(
        getApplication({
          actor: world.representativeActor,
          applicationId: submitted.applicationId,
        })
      );

      assert.strictEqual(representativeDetail?.branchName, "Manila");
      assert.strictEqual(
        representativeDetail?.submittedTerms?.title,
        "Submission Developer"
      );
      assert.deepStrictEqual(
        representativeDetail?.submittedDocuments.map(
          (document) => document.fileName
        ),
        ["resume-version-one.pdf", "endorsement-letter.pdf", "portfolio.pdf"]
      );

      await run(
        correctPublishedPosting({
          actor: world.representativeActor,
          deadline: dateOf(addDays(world.now, 30)),
          description: "Updated description after the student submitted.",
          postingId: posting.id,
        })
      );

      const replacement = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "resume-version-two.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: "submission-resume-replacement",
        storageKey: "files/2026/12/submission-resume-replacement",
        uploadedById: world.student.id,
      });

      await db.orm.public.AuditLog.create({
        action: "document.upload",
        actorId: world.student.id,
        actorRole: "student",
        entityId: replacement.id,
        entitySlug: replacement.slug,
        entityType: "file",
        newValues: { type: "resume" },
      });
      await db.orm.public.StudentProfile.where({
        userId: world.student.id,
      }).updateFirst({ resumeFileId: replacement.id });
      await db.orm.public.Requirement.where({
        id: world.requirement.id,
      }).updateFirst({ name: "Updated Portfolio" });

      const preserved = await run(
        getStudentApplicationDetail({
          actor: world.studentActor,
          applicationId: submitted.applicationId,
        })
      );

      assert.strictEqual(
        preserved.submittedTerms?.description,
        "Build and test software applications with the team."
      );
      assert.partialDeepStrictEqual(
        preserved.submittedTerms?.applicationRequirements,
        [{ key: "portfolio", label: "Portfolio" }]
      );
      assert.deepStrictEqual(
        preserved.submittedDocuments.map((document) => document.fileName),
        ["resume-version-one.pdf", "endorsement-letter.pdf", "portfolio.pdf"]
      );

      const document = await run(
        getStudentApplicationDocument({
          actor: world.studentActor,
          applicationId: submitted.applicationId,
          documentId: world.studentFiles.resume.slug,
        })
      );

      assert.strictEqual(document.fileName, "resume-version-one.pdf");

      const stored = await db.orm.public.Application.where({
        slug: submitted.applicationId,
      })
        .select(
          "acknowledgmentText",
          "acknowledgmentVersion",
          "branchId",
          "termsSnapshot"
        )
        .firstOrThrow();

      assert.strictEqual(stored.branchId, BigInt(branchId));
      assert.strictEqual(stored.acknowledgmentVersion, "1");
      assert.ok((stored.acknowledgmentText ?? "").includes("share my resume"));
      assert.notStrictEqual(stored.termsSnapshot, null);
    });
  });

  it("rechecks accepting branch and current eligibility at final submission", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db);
      const posting = await createPublishedPosting(run, world);
      const closedBranchId = branchIdOf(posting, "Manila");
      const openBranchId = branchIdOf(posting, "Cebu City");

      await run(
        saveStudentApplicationDraft({
          actor: world.studentActor,
          branchId: closedBranchId,
          postingId: posting.id,
          resumeDocumentId: world.studentFiles.resume.slug,
          step: 2,
        })
      );
      await run(
        closePosting({
          actor: world.representativeActor,
          branchId: closedBranchId,
          postingId: posting.id,
          reason: "Target met before submission.",
        })
      );

      const closedBranch = await run(
        outcomeOf(
          applyToPosting(submissionInput(world, posting.id, closedBranchId))
        )
      );

      assert.deepStrictEqual(closedBranch, {
        code: "CONFLICT",
        message: "The posting is not open.",
      });

      await db.orm.public.Enrollment.where({
        studentId: world.student.id,
      }).updateAndCount({ status: "withdrawn" });

      const ineligible = await run(
        outcomeOf(
          applyToPosting(submissionInput(world, posting.id, openBranchId))
        )
      );

      assert.deepStrictEqual(ineligible, {
        code: "CONFLICT",
        message: "You must be enrolled in the active term.",
      });

      assert.strictEqual(
        await db.orm.public.Application.where({ studentId: world.student.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        0
      );
    });
  });

  it("creates one ongoing attempt when two submissions race for different branches", async () => {
    const databaseUrl = testDatabaseUrl();
    const seedClient = createPrismaClient({ DATABASE_URL: databaseUrl });
    const firstClient = createPrismaClient({ DATABASE_URL: databaseUrl });
    const secondClient = createPrismaClient({ DATABASE_URL: databaseUrl });
    const firstRuntime = ManagedRuntime.make(createAppLayer(firstClient));
    const secondRuntime = ManagedRuntime.make(createAppLayer(secondClient));

    try {
      await truncateTestDatabase(seedClient);
      const world = await seedWorld(seedClient);

      const firstRun = async <A, E>(effect: Effect.Effect<A, E, AppServices>) =>
        await firstRuntime.runPromise(effect);

      const secondRun = async <A, E>(
        effect: Effect.Effect<A, E, AppServices>
      ) => await secondRuntime.runPromise(effect);

      const setupRuntime = ManagedRuntime.make(createAppLayer(seedClient));

      const posting = await setupRuntime.runPromise(
        Effect.gen(function* setupPosting() {
          const draft = {
            allowanceCategory: "with_allowance" as const,
            allowReapply: true,
            applicationRequirements: [],
            branches: world.branches.map((branch) => ({
              locationId: String(branch.id),
              target: 2,
            })),
            deadline: dateOf(addDays(world.now, 30)),
            department: "Engineering",
            description: "Build and test software applications with the team.",
            eligibleAllPrograms: true,
            expectedStart: "",
            programIds: [],
            qualifications: "",
            responsibilities: "Write code and review changes.",
            title: "Concurrent Submission Role",
          };

          const saved = yield* savePublicationDraft({
            actor: world.representativeActor,
            draft,
          });

          return yield* publishPosting({
            actor: world.representativeActor,
            postingId: saved.id,
          });
        })
      );

      await setupRuntime.dispose();

      const firstBranchId = branchIdOf(posting, "Manila");
      const secondBranchId = branchIdOf(posting, "Cebu City");

      const [firstOutcome, secondOutcome] = await Promise.all([
        firstRun(
          outcomeOf(
            applyToPosting(submissionInput(world, posting.id, firstBranchId))
          )
        ),
        secondRun(
          outcomeOf(
            applyToPosting(submissionInput(world, posting.id, secondBranchId))
          )
        ),
      ]);

      const outcomes = [firstOutcome, secondOutcome];
      assert.strictEqual(
        outcomes.filter((outcome) => outcome.code === "ok").length,
        1
      );
      assert.deepStrictEqual(
        outcomes.filter((outcome) => outcome.code !== "ok"),
        [
          {
            code: "CONFLICT",
            message:
              "You already have an ongoing application for this posting.",
          },
        ]
      );

      const applications = await seedClient.orm.public.Application.where({
        studentId: world.student.id,
      })
        .where((x) => x.posting.some((r) => r.slug.eq(posting.id)))
        .select("branchId", "status")
        .all();

      assert.strictEqual(applications.length, 1);
      assert.strictEqual(applications[0]?.status, "submitted");
      assert.strictEqual(
        String(applications[0]?.branchId),
        firstOutcome.code === "ok" ? firstBranchId : secondBranchId
      );
    } finally {
      await firstRuntime.dispose();
      await secondRuntime.dispose();
      await Promise.all([
        seedClient.close(),
        firstClient.close(),
        secondClient.close(),
      ]);
    }
  });
});
