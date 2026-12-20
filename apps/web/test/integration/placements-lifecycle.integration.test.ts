import type { Actor } from "@catalyst-v2/core/identity";
import {
  PlacementConflictError,
  PlacementValidationError,
  decideClearance,
  endPlacement,
  getPlacement,
  listClearances,
  listPlacements,
  reassignPlacementAdviser,
  requestClearance,
} from "@catalyst-v2/core/placements";
import {
  deleteFolderDraft,
  readFolderDraft,
  saveFolderDraft,
} from "@catalyst-v2/core/requirements";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const forbidden = {
  code: "FORBIDDEN",
  message: "You do not have permission for this action.",
};

interface BaseSeed {
  readonly actor: Actor;
  readonly adminId: bigint;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly programId: bigint;
  readonly sectionId: bigint;
  readonly termId: bigint;
}

const seedBase = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: institution,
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
      institutionId: institution,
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

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@acme.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Acme Placement Co",
      slug: "acme",
      source: "employer_registered",
      status: "verified",
    },
  });

  return {
    actor,
    adminId: BigInt(actor.userId),
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

const splitName = (name: string) => ({
  givenName: name.split(" ")[0] ?? name,
  surname: name.split(" ").at(-1) ?? name,
});

const makeUser = async (
  db: Database,
  base: BaseSeed,
  input: {
    email: string;
    name: string;
    role: "adviser" | "student";
    slug: string;
  }
) =>
  await db.user.create({
    data: {
      email: input.email,
      institutionId: base.institutionId,
      name: input.name,
      role: input.role,
      slug: input.slug,
      status: "active",
      ...splitName(input.name),
    },
  });

const actorFor = (
  base: BaseSeed,
  user: { id: bigint; slug: string },
  role: Actor["role"]
) => ({
  assignmentId: user.slug,
  role,
  scopeId: base.institutionSlugId,
  scopeType: "institution" as const,
  userId: String(user.id),
});

interface SeededAdviser {
  readonly actor: Actor;
  readonly id: bigint;
  readonly name: string;
}

const makeAdviser = async (
  db: Database,
  base: BaseSeed,
  input: {
    assigned?: boolean;
    email: string;
    name: string;
    slug: string;
  }
) => {
  const user = await makeUser(db, base, {
    email: input.email,
    name: input.name,
    role: "adviser",
    slug: input.slug,
  });

  if (input.assigned ?? true) {
    await db.adviserAssignment.create({
      data: {
        adviserId: user.id,
        assignedById: base.adminId,
        programId: base.programId,
        sectionId: base.sectionId,
        slug: `assignment-${input.slug}`,
        termId: base.termId,
      },
    });
  }

  return {
    actor: actorFor(base, user, "adviser"),
    id: user.id,
    name: input.name,
  } satisfies SeededAdviser;
};

interface SeededStudent {
  readonly actor: Actor;
  readonly enrollmentId: bigint;
  readonly id: bigint;
}

const makeStudent = async (
  db: Database,
  base: BaseSeed,
  input: {
    name: string;
    n: number;
    studentCode: string;
  }
) => {
  const user = await makeUser(db, base, {
    email: `student-${input.n}@test.local`,
    name: input.name,
    role: "student",
    slug: `student-${input.n}`,
  });

  await db.studentProfile.create({
    data: { studentId: input.studentCode, userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: base.programId,
      sectionId: base.sectionId,
      slug: `enrollment-${input.n}`,
      studentId: user.id,
      termId: base.termId,
      yearLevel: 3,
    },
  });

  return {
    actor: actorFor(base, user, "student"),
    enrollmentId: enrollment.id,
    id: user.id,
  } satisfies SeededStudent;
};

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  input: {
    adviserId?: bigint | null;
    slug: string;
    source?: "external" | "internal";
    status: "active" | "completed" | "pending_requirements" | "terminated";
    student: SeededStudent;
  }
) =>
  await db.placement.create({
    data: {
      adviserId: input.adviserId ?? null,
      companyId: base.companyId,
      confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
      enrollmentId: input.student.enrollmentId,
      officialStartDate: new Date("2026-08-17"),
      positionTitle: "OJT Intern",
      programId: base.programId,
      requiredHoursSnapshot: 300,
      sectionId: base.sectionId,
      slug: input.slug,
      source: input.source ?? "internal",
      status: input.status,
      studentId: input.student.id,
    },
  });

const makeFile = async (
  db: Database,
  input: {
    fileName: string;
    scanStatus?: "clean" | "pending";
    slug: string;
    uploaderId: bigint;
  }
) =>
  await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: input.fileName,
      scanStatus: input.scanStatus ?? "clean",
      sizeBytes: 2048n,
      slug: input.slug,
      storageKey: `test/${input.slug}.pdf`,
      uploadedById: input.uploaderId,
    },
  });

const seedFolderFiles = async (
  db: Database,
  studentId: bigint,
  prefix: string
) => {
  const acceptance = await makeFile(db, {
    fileName: "acceptance.pdf",
    slug: `${prefix}-acceptance`,
    uploaderId: studentId,
  });

  const memorandum = await makeFile(db, {
    fileName: "moa.pdf",
    slug: `${prefix}-moa`,
    uploaderId: studentId,
  });

  const statement = await makeFile(db, {
    fileName: "scr.pdf",
    slug: `${prefix}-scr`,
    uploaderId: studentId,
  });

  const evidence: [
    { documentId: string; kind: "company_acceptance" },
    { documentId: string; kind: "memorandum_of_agreement" },
    { documentId: string; kind: "statement_of_co_responsibility" },
  ] = [
    {
      documentId: acceptance.slug,
      kind: "company_acceptance",
    },
    {
      documentId: memorandum.slug,
      kind: "memorandum_of_agreement",
    },
    {
      documentId: statement.slug,
      kind: "statement_of_co_responsibility",
    },
  ];

  return {
    acceptance,
    evidence,
    memorandum,
    slots: {
      companyAcceptance: acceptance.slug,
      memorandum: memorandum.slug,
      statementOfCoResponsibility: statement.slug,
    },
    statement,
  };
};

const outsideHost = {
  address: "9 Mabini Street, Cebu City",
  name: "Mabini Trading",
};

const fileNames = (files: readonly { fileName: string }[]) =>
  files.map((file) => file.fileName);

describe("placement lifecycle through the placements facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("requests deployment clearance, returns it for revision, resubmits it, and clears the placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-lifecycle@test.local",
        name: "Liza Adviser",
        slug: "adviser-lifecycle",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 1,
        studentCode: "20260001",
      });

      const files = await seedFolderFiles(db, student.id, "lifecycle");

      const submitted = await run(
        requestClearance({
          actor: student.actor,
          evidence: files.evidence,
          outsideHost,
        })
      );

      const pending = await run(
        listClearances({ actor: student.actor, status: "pending" })
      );

      const shortReturn = await run(
        outcomeOf(
          decideClearance({
            actor: adviser.actor,
            clearanceId: submitted.id,
            decision: "return",
            expectedRevision: 1,
            reason: "abcd",
          })
        )
      );

      const returned = await run(
        decideClearance({
          actor: adviser.actor,
          clearanceId: submitted.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA page 2 is missing the seal.",
        })
      );

      const resubmitted = await run(
        requestClearance({
          actor: student.actor,
          evidence: files.evidence,
          outsideHost,
        })
      );

      const staleClear = await run(
        outcomeOf(
          decideClearance({
            actor: adviser.actor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: "2026-12-01",
            expectedRevision: 1,
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        )
      );

      const badDates = await run(
        outcomeOf(
          decideClearance({
            actor: adviser.actor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: "2026-09-01",
            expectedRevision: 2,
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        )
      );

      const missingSupervisor = await run(
        outcomeOf(
          decideClearance({
            actor: adviser.actor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: "2026-12-01",
            expectedRevision: 2,
            startsAt: "2026-09-01",
            supervisorName: "   ",
          })
        )
      );

      const cleared = await run(
        decideClearance({
          actor: adviser.actor,
          clearanceId: submitted.id,
          decision: "clear",
          endsAt: "2026-12-01",
          expectedRevision: 2,
          startsAt: "2026-09-01",
          supervisorName: "Dana Supervisor",
        })
      );

      const placement = await run(
        getPlacement({
          actor: base.actor,
          placementId: cleared.placementId ?? "",
        })
      );

      const secondClear = await run(
        outcomeOf(
          decideClearance({
            actor: adviser.actor,
            clearanceId: submitted.id,
            decision: "clear",
            endsAt: "2026-12-01",
            expectedRevision: 2,
            startsAt: "2026-09-01",
            supervisorName: "Dana Supervisor",
          })
        )
      );

      const requestAfterClear = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: files.evidence,
            outsideHost,
          })
        )
      );

      expect({
        badDates,
        cleared: {
          latestDecision: cleared.latestDecision,
          latestRevision: cleared.latestRevision,
          status: cleared.status,
        },
        missingSupervisor,
        pending: pending.map((row) => ({
          id: row.id,
          latestDecision: row.latestDecision,
          latestRevision: row.latestRevision,
          status: row.status,
        })),
        placement: {
          endsAt: placement.endsAt,
          startsAt: placement.startsAt,
          status: placement.status,
          supervisorName: placement.supervisorName,
        },
        requestAfterClear,
        resubmitted: {
          latestDecision: resubmitted.latestDecision,
          latestRevision: resubmitted.latestRevision,
          returnReason: resubmitted.returnReason,
          revisions: resubmitted.revisions.map((row) => ({
            decision: row.decision,
            revision: row.revision,
          })),
        },
        returned: {
          latestDecision: returned.latestDecision,
          latestRevision: returned.latestRevision,
          returnReason: returned.returnReason,
          status: returned.status,
        },
        secondClear,
        shortReturn,
        staleClear,
        submitted: {
          companyName: submitted.companyName,
          evidence: submitted.evidence.map((row) => ({
            documentId: row.documentId,
            fileName: row.fileName,
            kind: row.kind,
          })),
          latestDecision: submitted.latestDecision,
          latestRevision: submitted.latestRevision,
          outsideCompanyAddress: submitted.outsideCompanyAddress,
          outsideCompanyName: submitted.outsideCompanyName,
          status: submitted.status,
          studentName: submitted.studentName,
        },
      }).toStrictEqual({
        badDates: {
          code: "VALIDATION",
          message: "The end date must follow the start date.",
        },
        cleared: {
          latestDecision: "cleared",
          latestRevision: 2,
          status: "cleared",
        },
        missingSupervisor: {
          code: "VALIDATION",
          message: "Enter the supervisor name from the acceptance form.",
        },
        pending: [
          {
            id: submitted.id,
            latestDecision: "in_review",
            latestRevision: 1,
            status: "pending",
          },
        ],
        placement: {
          endsAt: "2026-12-01T00:00:00.000Z",
          startsAt: "2026-09-01T00:00:00.000Z",
          status: "active",
          supervisorName: "Dana Supervisor",
        },
        requestAfterClear: {
          code: "CONFLICT",
          message: "The folder already holds a clearance.",
        },
        resubmitted: {
          latestDecision: "in_review",
          latestRevision: 2,
          returnReason: null,
          revisions: [
            { decision: "returned", revision: 1 },
            { decision: "in_review", revision: 2 },
          ],
        },
        returned: {
          latestDecision: "returned",
          latestRevision: 1,
          returnReason: "The MOA page 2 is missing the seal.",
          status: "pending",
        },
        secondClear: {
          code: "CONFLICT",
          message: "The folder holds no copy that waits for a check.",
        },
        shortReturn: {
          code: "VALIDATION",
          message: "Write a reason with 5 characters or more.",
        },
        staleClear: {
          code: "CONFLICT",
          message: "A newer copy arrived. Revision 2 waits for a check.",
        },
        submitted: {
          companyName: "Mabini Trading",
          evidence: [
            {
              documentId: files.acceptance.slug,
              fileName: "acceptance.pdf",
              kind: "company_acceptance",
            },
            {
              documentId: files.memorandum.slug,
              fileName: "moa.pdf",
              kind: "memorandum_of_agreement",
            },
            {
              documentId: files.statement.slug,
              fileName: "scr.pdf",
              kind: "statement_of_co_responsibility",
            },
          ],
          latestDecision: "in_review",
          latestRevision: 1,
          outsideCompanyAddress: outsideHost.address,
          outsideCompanyName: outsideHost.name,
          status: "pending",
          studentName: "Rita Clearance",
        },
      });
    });
  });

  it("rejects invalid clearance requests before creating a placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 2,
        studentCode: "20260002",
      });

      const files = await seedFolderFiles(db, student.id, "invalid-request");

      const otherStudent = await makeStudent(db, base, {
        name: "Owen Other",
        n: 3,
        studentCode: "20260003",
      });

      const foreignFile = await makeFile(db, {
        fileName: "foreign.pdf",
        slug: "foreign-acceptance",
        uploaderId: otherStudent.id,
      });

      const notCleanFile = await makeFile(db, {
        fileName: "pending.pdf",
        scanStatus: "pending",
        slug: "not-clean-acceptance",
        uploaderId: student.id,
      });

      const bothTargets = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            applicationId: "application-1",
            evidence: files.evidence,
            outsideHost,
          })
        )
      );

      const noTarget = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: files.evidence,
          })
        )
      );

      const blankOutside = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: files.evidence,
            outsideHost: { address: "   ", name: "   " },
          })
        )
      );

      const missingEvidence = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: [files.evidence[0], files.evidence[1]],
            outsideHost,
          })
        )
      );

      const foreignEvidence = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: [
              {
                documentId: foreignFile.slug,
                kind: "company_acceptance",
              },
              files.evidence[1],
              files.evidence[2],
            ],
            outsideHost,
          })
        )
      );

      const notCleanEvidence = await run(
        outcomeOf(
          requestClearance({
            actor: student.actor,
            evidence: [
              {
                documentId: notCleanFile.slug,
                kind: "company_acceptance",
              },
              files.evidence[1],
              files.evidence[2],
            ],
            outsideHost,
          })
        )
      );

      const placements = await run(
        listPlacements({ actor: base.actor, search: "" })
      );

      expect({
        blankOutside,
        bothTargets,
        foreignEvidence,
        missingEvidence,
        noTarget,
        notCleanEvidence,
        placements: placements.map((row) => row.id),
      }).toStrictEqual({
        blankOutside: {
          code: "VALIDATION",
          message: "Enter the outside company name and address.",
        },
        bothTargets: {
          code: "VALIDATION",
          message: "Choose a Catalyst offer or an outside company, not both.",
        },
        foreignEvidence: {
          code: "VALIDATION",
          message: "Each file must belong to you.",
        },
        missingEvidence: {
          code: "VALIDATION",
          message: "Attach the statement of co responsibility file.",
        },
        noTarget: {
          code: "VALIDATION",
          message: "Choose the accepted offer or enter the outside company.",
        },
        notCleanEvidence: {
          code: "CONFLICT",
          message: "The file is not ready for review.",
        },
        placements: [],
      });
    });
  });

  it("denies every placement lifecycle action to a role without the grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-denial@test.local",
        name: "Nora Adviser",
        slug: "adviser-denial",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 4,
        studentCode: "20260004",
      });

      const placement = await makePlacement(db, base, {
        adviserId: adviser.id,
        slug: "placement-denial",
        status: "active",
        student,
      });

      expect({
        decide: await run(
          outcomeOf(
            decideClearance({
              actor: student.actor,
              clearanceId: "clearance-missing",
              decision: "return",
              expectedRevision: 1,
              reason: "Not my folder",
            })
          )
        ),
        deleteDraft: await run(
          outcomeOf(deleteFolderDraft({ actor: adviser.actor }))
        ),
        end: await run(
          outcomeOf(
            endPlacement({
              actor: adviser.actor,
              effectiveDate: "2026-12-01",
              placementId: placement.slug,
              reason: "Not my decision",
            })
          )
        ),
        readDraft: await run(outcomeOf(readFolderDraft({ actor: base.actor }))),
        reassign: await run(
          outcomeOf(
            reassignPlacementAdviser({
              actor: adviser.actor,
              adviserId: String(adviser.id),
              placementId: placement.slug,
              reason: "Not my decision",
            })
          )
        ),
        request: await run(
          outcomeOf(
            requestClearance({
              actor: adviser.actor,
              evidence: [],
              outsideHost,
            })
          )
        ),
        saveDraft: await run(
          outcomeOf(
            saveFolderDraft({
              actor: adviser.actor,
              files: {
                companyAcceptance: null,
                memorandum: null,
                statementOfCoResponsibility: null,
              },
              outsideCompanyAddress: null,
              outsideCompanyName: null,
              route: null,
            })
          )
        ),
      }).toStrictEqual({
        decide: forbidden,
        deleteDraft: forbidden,
        end: forbidden,
        readDraft: forbidden,
        reassign: forbidden,
        request: forbidden,
        saveDraft: forbidden,
      });
    });
  });

  it("saves, reads, and deletes a student folder draft", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-draft@test.local",
        name: "Nora Adviser",
        slug: "adviser-draft",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 5,
        studentCode: "20260005",
      });

      await makePlacement(db, base, {
        adviserId: adviser.id,
        slug: "placement-draft",
        source: "external",
        status: "pending_requirements",
        student,
      });
      const files = await seedFolderFiles(db, student.id, "draft");

      const saved = await run(
        saveFolderDraft({
          actor: student.actor,
          files: files.slots,
          outsideCompanyAddress: outsideHost.address,
          outsideCompanyName: outsideHost.name,
          route: "outside",
        })
      );

      const read = await run(readFolderDraft({ actor: student.actor }));

      const deleted = await run(deleteFolderDraft({ actor: student.actor }));

      const afterDelete = await run(readFolderDraft({ actor: student.actor }));

      expect({
        afterDelete: {
          draft: afterDelete.draft,
          heldReason: afterDelete.heldReason,
          open: afterDelete.open,
          restore: afterDelete.restore,
        },
        deleted,
        read: {
          draft: {
            files: fileNames(read.draft?.files ?? []),
            outsideCompanyAddress: read.draft?.outsideCompanyAddress,
            outsideCompanyName: read.draft?.outsideCompanyName,
            route: read.draft?.route,
            savedAtMatches: read.draft?.savedAt === saved.savedAt,
          },
          heldReason: read.heldReason,
          open: read.open,
          restore: read.restore,
        },
        saved: {
          files: saved.files.map((file) => ({
            documentId: file.documentId,
            fileName: file.fileName,
            kind: file.kind,
            sizeBytes: file.sizeBytes,
          })),
          outsideCompanyAddress: saved.outsideCompanyAddress,
          outsideCompanyName: saved.outsideCompanyName,
          route: saved.route,
        },
      }).toStrictEqual({
        afterDelete: {
          draft: null,
          heldReason: null,
          open: true,
          restore: false,
        },
        deleted: { removed: true },
        read: {
          draft: {
            files: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
            outsideCompanyAddress: outsideHost.address,
            outsideCompanyName: outsideHost.name,
            route: "outside",
            savedAtMatches: true,
          },
          heldReason: "in_review",
          open: false,
          restore: false,
        },
        saved: {
          files: [
            {
              documentId: files.acceptance.slug,
              fileName: "acceptance.pdf",
              kind: "company_acceptance",
              sizeBytes: 2048,
            },
            {
              documentId: files.memorandum.slug,
              fileName: "moa.pdf",
              kind: "memorandum_of_agreement",
              sizeBytes: 2048,
            },
            {
              documentId: files.statement.slug,
              fileName: "scr.pdf",
              kind: "statement_of_co_responsibility",
              sizeBytes: 2048,
            },
          ],
          outsideCompanyAddress: outsideHost.address,
          outsideCompanyName: outsideHost.name,
          route: "outside",
        },
      });
    });
  });

  it("scopes folder drafts to the owning student and rejects another student's file", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-owner@test.local",
        name: "Nora Adviser",
        slug: "adviser-owner",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 6,
        studentCode: "20260006",
      });

      const otherStudent = await makeStudent(db, base, {
        name: "Owen Other",
        n: 7,
        studentCode: "20260007",
      });

      await makePlacement(db, base, {
        adviserId: adviser.id,
        slug: "placement-owner-one",
        source: "external",
        status: "pending_requirements",
        student,
      });
      await makePlacement(db, base, {
        adviserId: adviser.id,
        slug: "placement-owner-two",
        source: "external",
        status: "pending_requirements",
        student: otherStudent,
      });
      const files = await seedFolderFiles(db, student.id, "owner");

      await run(
        saveFolderDraft({
          actor: student.actor,
          files: files.slots,
          outsideCompanyAddress: outsideHost.address,
          outsideCompanyName: outsideHost.name,
          route: "outside",
        })
      );

      const otherRead = await run(
        readFolderDraft({ actor: otherStudent.actor })
      );

      const otherDelete = await run(
        deleteFolderDraft({ actor: otherStudent.actor })
      );

      const otherSave = await run(
        outcomeOf(
          saveFolderDraft({
            actor: otherStudent.actor,
            files: {
              companyAcceptance: files.acceptance.slug,
              memorandum: null,
              statementOfCoResponsibility: null,
            },
            outsideCompanyAddress: outsideHost.address,
            outsideCompanyName: outsideHost.name,
            route: "outside",
          })
        )
      );

      const ownRead = await run(readFolderDraft({ actor: student.actor }));

      expect({
        otherDelete,
        otherRead: {
          draft: otherRead.draft,
          heldReason: otherRead.heldReason,
          open: otherRead.open,
          restore: otherRead.restore,
        },
        otherSave,
        ownFiles: fileNames(ownRead.draft?.files ?? []),
      }).toStrictEqual({
        otherDelete: { removed: false },
        otherRead: {
          draft: null,
          heldReason: null,
          open: true,
          restore: false,
        },
        otherSave: {
          code: "VALIDATION",
          message: "Each file must belong to you.",
        },
        ownFiles: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
      });
    });
  });

  it("holds a folder draft while clearance is under review and restores it after a return", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-held@test.local",
        name: "Nora Adviser",
        slug: "adviser-held",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 8,
        studentCode: "20260008",
      });

      await makePlacement(db, base, {
        adviserId: adviser.id,
        slug: "placement-held",
        source: "external",
        status: "pending_requirements",
        student,
      });
      const files = await seedFolderFiles(db, student.id, "held");

      await run(
        saveFolderDraft({
          actor: student.actor,
          files: files.slots,
          outsideCompanyAddress: outsideHost.address,
          outsideCompanyName: outsideHost.name,
          route: "outside",
        })
      );

      const submitted = await run(
        requestClearance({
          actor: student.actor,
          evidence: files.evidence,
          outsideHost,
        })
      );

      const held = await run(readFolderDraft({ actor: student.actor }));

      const blockedDelete = await run(
        deleteFolderDraft({ actor: student.actor })
      );

      const stillHeld = await run(readFolderDraft({ actor: student.actor }));

      await run(
        decideClearance({
          actor: adviser.actor,
          clearanceId: submitted.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA page 2 is missing the seal.",
        })
      );

      const restored = await run(readFolderDraft({ actor: student.actor }));

      expect({
        blockedDelete,
        held: {
          files: fileNames(held.draft?.files ?? []),
          heldReason: held.heldReason,
          open: held.open,
          restore: held.restore,
        },
        restored: {
          files: fileNames(restored.draft?.files ?? []),
          heldReason: restored.heldReason,
          open: restored.open,
          restore: restored.restore,
        },
        stillHeld: {
          files: fileNames(stillHeld.draft?.files ?? []),
          heldReason: stillHeld.heldReason,
          open: stillHeld.open,
          restore: stillHeld.restore,
        },
      }).toStrictEqual({
        blockedDelete: { removed: false },
        held: {
          files: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
          heldReason: "in_review",
          open: false,
          restore: false,
        },
        restored: {
          files: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
          heldReason: null,
          open: true,
          restore: true,
        },
        stillHeld: {
          files: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
          heldReason: "in_review",
          open: false,
          restore: false,
        },
      });
    });
  });

  it("hides a clearance folder from an unassigned adviser", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const adviser = await makeAdviser(db, base, {
        email: "adviser-assigned@test.local",
        name: "Nora Adviser",
        slug: "adviser-assigned",
      });

      const otherAdviser = await makeAdviser(db, base, {
        assigned: false,
        email: "adviser-unassigned@test.local",
        name: "Oscar Unassigned",
        slug: "adviser-unassigned",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Clearance",
        n: 9,
        studentCode: "20260009",
      });

      const files = await seedFolderFiles(db, student.id, "unassigned");

      const submitted = await run(
        requestClearance({
          actor: student.actor,
          evidence: files.evidence,
          outsideHost,
        })
      );

      const assignedList = await run(
        listClearances({ actor: adviser.actor, status: "pending" })
      );

      const unassignedList = await run(
        listClearances({ actor: otherAdviser.actor, status: "pending" })
      );

      const decision = await run(
        outcomeOf(
          decideClearance({
            actor: otherAdviser.actor,
            clearanceId: submitted.id,
            decision: "return",
            expectedRevision: 1,
            reason: "Not my folder",
          })
        )
      );

      expect({
        assignedList: assignedList.map((row) => row.id),
        decision,
        unassignedList: unassignedList.map((row) => row.id),
      }).toStrictEqual({
        assignedList: [submitted.id],
        decision: {
          code: "NOT_FOUND",
          message: "Clearance folder not found.",
        },
        unassignedList: [],
      });
    });
  });

  it("reassigns an active placement adviser and rejects invalid reassignments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const oldAdviser = await makeAdviser(db, base, {
        email: "adviser-old@test.local",
        name: "Olga Oldadviser",
        slug: "adviser-old",
      });

      const newAdviser = await makeAdviser(db, base, {
        email: "adviser-new@test.local",
        name: "Nathan Newadviser",
        slug: "adviser-new",
      });

      const outsideAdviser = await makeAdviser(db, base, {
        assigned: false,
        email: "adviser-outside@test.local",
        name: "Oscar Outsider",
        slug: "adviser-outside",
      });

      const student = await makeStudent(db, base, {
        name: "Rita Reassign",
        n: 10,
        studentCode: "20260010",
      });

      const completedStudent = await makeStudent(db, base, {
        name: "Carl Completed",
        n: 11,
        studentCode: "20260011",
      });

      const placement = await makePlacement(db, base, {
        adviserId: oldAdviser.id,
        slug: "placement-reassign",
        status: "active",
        student,
      });

      const completedPlacement = await makePlacement(db, base, {
        adviserId: oldAdviser.id,
        slug: "placement-reassign-completed",
        status: "completed",
        student: completedStudent,
      });

      const blankAdviser = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: "   ",
            placementId: placement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const shortReason = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: placement.slug,
            reason: "abc",
          })
        )
      );

      const outside = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(outsideAdviser.id),
            placementId: placement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const reassigned = await run(
        reassignPlacementAdviser({
          actor: base.actor,
          adviserId: String(newAdviser.id),
          placementId: placement.slug,
          reason: "Adviser load rebalance",
        })
      );

      const detail = await run(
        getPlacement({ actor: base.actor, placementId: placement.slug })
      );

      const sameAdviser = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: placement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const moveCompleted = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: completedPlacement.slug,
            reason: "Adviser load rebalance",
          })
        )
      );

      const missing = await run(
        outcomeOf(
          reassignPlacementAdviser({
            actor: base.actor,
            adviserId: String(newAdviser.id),
            placementId: "placement-missing",
            reason: "Adviser load rebalance",
          })
        )
      );

      expect({
        blankAdviser,
        detail: {
          adviserId: detail.adviserId,
          adviserName: detail.adviserName,
        },
        missing,
        moveCompleted,
        outside,
        reassigned: {
          adviserId: reassigned.adviserId,
          adviserName: reassigned.adviserName,
          id: reassigned.id,
          status: reassigned.status,
        },
        sameAdviser,
        shortReason,
      }).toStrictEqual({
        blankAdviser: {
          code: "VALIDATION",
          message: "Choose the new adviser.",
        },
        detail: {
          adviserId: String(newAdviser.id),
          adviserName: "Nathan Newadviser",
        },
        missing: {
          code: "NOT_FOUND",
          message: "Placement not found.",
        },
        moveCompleted: {
          code: "CONFLICT",
          message: "Only an active placement moves.",
        },
        outside: {
          code: "VALIDATION",
          message: "Choose an adviser of this school.",
        },
        reassigned: {
          adviserId: String(newAdviser.id),
          adviserName: "Nathan Newadviser",
          id: placement.slug,
          status: "active",
        },
        sameAdviser: {
          code: "CONFLICT",
          message: "The placement already holds this adviser.",
        },
        shortReason: {
          code: "VALIDATION",
          message: "Write a reason with 5 characters or more.",
        },
      });
    });
  });

  it("ends an active placement and rejects invalid end transitions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Ella Endable",
        n: 12,
        studentCode: "20260012",
      });

      const completedStudent = await makeStudent(db, base, {
        name: "Carl Completed",
        n: 13,
        studentCode: "20260013",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-to-end",
        status: "active",
        student,
      });

      const completedPlacement = await makePlacement(db, base, {
        slug: "placement-already-completed",
        status: "completed",
        student: completedStudent,
      });

      const blankReason = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: placement.slug,
            reason: "   ",
          })
        )
      );

      const badDate = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "not-a-date",
            placementId: placement.slug,
            reason: "Student withdrew from OJT",
          })
        )
      );

      const endMissing = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: "placement-missing",
            reason: "Student withdrew from OJT",
          })
        )
      );

      const endCompleted = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-01",
            placementId: completedPlacement.slug,
            reason: "Student withdrew from OJT",
          })
        )
      );

      const ended = await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-01",
          placementId: placement.slug,
          reason: "Student withdrew from OJT",
        })
      );

      const detail = await run(
        getPlacement({ actor: base.actor, placementId: placement.slug })
      );

      const secondEnd = await run(
        outcomeOf(
          endPlacement({
            actor: base.actor,
            effectiveDate: "2026-12-02",
            placementId: placement.slug,
            reason: "Ending again",
          })
        )
      );

      expect({
        badDate,
        blankReason,
        detail: { endsAt: detail.endsAt, status: detail.status },
        endCompleted,
        endMissing,
        ended: {
          endedAt: ended.endedAt,
          endedReason: ended.endedReason,
          id: ended.id,
          status: ended.status,
        },
        secondEnd,
      }).toStrictEqual({
        badDate: {
          code: "VALIDATION",
          message: "An effective date is needed.",
        },
        blankReason: {
          code: "VALIDATION",
          message: "A reason is needed to end a placement.",
        },
        detail: {
          endsAt: "2026-12-01T00:00:00.000Z",
          status: "ended",
        },
        endCompleted: {
          code: "CONFLICT",
          message: "Only an active placement can end.",
        },
        endMissing: {
          code: "NOT_FOUND",
          message: "Placement not found.",
        },
        ended: {
          endedAt: "2026-12-01T00:00:00.000Z",
          endedReason: "Student withdrew from OJT",
          id: placement.slug,
          status: "ended",
        },
        secondEnd: {
          code: "CONFLICT",
          message: "Only an active placement can end.",
        },
      });
    });
  });

  it("returns typed placement errors for invalid and repeated actions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Tess Typed",
        n: 19,
        studentCode: "20260019",
      });

      const placement = await makePlacement(db, base, {
        slug: "placement-typed-errors",
        status: "active",
        student,
      });

      const invalid = await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-01",
          placementId: placement.slug,
          reason: "   ",
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(invalid instanceof PlacementValidationError)) {
        throw new TypeError("Expected a placement validation error.");
      }

      await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-01",
          placementId: placement.slug,
          reason: "Student withdrew from OJT",
        })
      );

      const repeated = await run(
        endPlacement({
          actor: base.actor,
          effectiveDate: "2026-12-02",
          placementId: placement.slug,
          reason: "Ending again",
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(repeated instanceof PlacementConflictError)) {
        throw new TypeError("Expected a placement conflict error.");
      }

      expect({
        invalid: {
          hasMessage: Object.hasOwn(invalid, "message"),
          reason: invalid.reason,
          tag: invalid._tag,
          transient: invalid.transient,
        },
        repeated: {
          hasMessage: Object.hasOwn(repeated, "message"),
          reason: repeated.reason,
          tag: repeated._tag,
          transient: repeated.transient,
        },
      }).toStrictEqual({
        invalid: {
          hasMessage: false,
          reason: "end_reason_required",
          tag: "PlacementValidationError",
          transient: false,
        },
        repeated: {
          hasMessage: false,
          reason: "placement_not_active_end",
          tag: "PlacementConflictError",
          transient: false,
        },
      });
    });
  });
});
