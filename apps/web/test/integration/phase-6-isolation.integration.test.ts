import {
  authorizeStoredFileDownload,
  checkStoredFileAccess,
  openPrivateFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import { getActor } from "@catalyst-v2/core/identity";
import {
  confirmMoaCoverage,
  createPlacementHold,
  listMoaCoverages,
  listSharedMoaCoverages,
  readAdviserWorkSummaries,
  readPlacementWorkSummary,
  readRepresentativeInternSummaries,
  saveJournalNote,
  saveStudentLedger,
  saveStudentWarDraft,
  saveTimeRecord,
  submitTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import {
  getCompany,
  listCompanies,
  listCompanyPlacements,
} from "@catalyst-v2/core/organizations";
import { getPlacement, listPlacements } from "@catalyst-v2/core/placements";
import {
  exportReport,
  listReportSummaries,
  readReport,
} from "@catalyst-v2/core/reporting";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

interface BaseSeed {
  readonly admin: Actor;
  readonly adviser: Actor;
  readonly adviserId: bigint;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly programId: bigint;
  readonly sectionId: bigint;
  readonly termId: bigint;
}

const seedBase = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);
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
      abbreviation: "BSIS",
      institutionId: institution,
      name: "BS Information Systems",
      ojtStartYear: 4,
      requiredHoursDefault: 486,
      slug: "bsis",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIS 4-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsis-4a",
      termId: term.id,
      yearLevel: 4,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@isolation.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Isolation Host",
      slug: "isolation-host",
      source: "employer_registered",
      status: "verified",
    },
  });

  const adviserUser = await db.user.create({
    data: {
      email: "adviser-isolation@test.local",
      givenName: "Ada",
      institutionId: institution,
      name: "Ada Adviser",
      role: "adviser",
      slug: "adviser-isolation",
      status: "active",
      surname: "Adviser",
    },
  });

  await db.adviserAssignment.create({
    data: {
      adviserId: adviserUser.id,
      assignedById: BigInt(admin.userId),
      programId: program.id,
      sectionId: section.id,
      slug: "assignment-isolation",
      termId: term.id,
    },
  });

  return {
    admin,
    adviser: {
      assignmentId: adviserUser.slug,
      role: "adviser",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(adviserUser.id),
    } satisfies Actor,
    adviserId: adviserUser.id,
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

const makeUser = async (
  db: Database,
  base: BaseSeed,
  input: {
    email: string;
    name: string;
    role: "adviser" | "company_representative" | "student";
    slug: string;
  }
) =>
  await db.user.create({
    data: {
      email: input.email,
      givenName: input.name.split(" ")[0] ?? input.name,
      institutionId: base.institutionId,
      name: input.name,
      role: input.role,
      slug: input.slug,
      status: "active",
      surname: input.name.split(" ").at(-1) ?? input.name,
    },
  });

const makeStudent = async (
  db: Database,
  base: BaseSeed,
  input: { name: string; n: number; studentCode: string }
) => {
  const user = await makeUser(db, base, {
    email: `student-${input.n}@isolation.test`,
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
      slug: `enrollment-isolation-${input.n}`,
      studentId: user.id,
      termId: base.termId,
      yearLevel: 4,
    },
  });

  return {
    actor: {
      assignmentId: user.slug,
      role: "student",
      scopeId: base.institutionSlugId,
      scopeType: "institution",
      userId: String(user.id),
    } satisfies Actor,
    enrollmentId: enrollment.id,
    id: user.id,
    name: input.name,
  };
};

const makeFile = async (
  db: Database,
  input: {
    fileName: string;
    slug: string;
    storageKey?: string;
    uploaderId: bigint;
  }
) =>
  await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: input.fileName,
      scanStatus: "clean",
      sizeBytes: 2048n,
      slug: input.slug,
      storageKey: input.storageKey ?? `files/2026/12/${input.slug}`,
      uploadedById: input.uploaderId,
    },
  });

const actorOf = async (run: TestSuite["run"], userId: string) => {
  const actor = await run(getActor({ userId }));

  if (actor === null) {
    throw new TypeError(`Expected an active actor for ${userId}.`);
  }

  return actor;
};

const setCompanyOwner = async (
  db: Database,
  input: {
    companyId: bigint;
    previousUserId?: bigint;
    userId: bigint;
  }
) => {
  await db.company.update({
    data: { employerUserId: input.userId },
    where: { id: input.companyId },
  });

  if (input.previousUserId !== undefined) {
    await db.companyRepresentative.updateMany({
      data: { status: "replaced" },
      where: {
        companyId: input.companyId,
        userId: input.previousUserId,
      },
    });

    await db.employerClaim.updateMany({
      data: { status: "cancelled" },
      where: {
        claimantId: input.previousUserId,
        companyId: input.companyId,
        status: "approved",
      },
    });
  }

  await db.companyRepresentative.create({
    data: {
      companyId: input.companyId,
      email: `rep-${String(input.userId)}@isolation.test`,
      fullName: `Representative ${String(input.userId)}`,
      isAuthorizedRepresentative: true,
      slug: `rep-row-${String(input.userId)}`,
      status: "active",
      userId: input.userId,
    },
  });
};

const makeCoverage = async (
  run: TestSuite["run"],
  db: Database,
  input: {
    actor: Actor;
    agreementReference: string;
    coveredFrom: string;
    coveredUntil: string | null;
    placementId: string;
    documentSlug: string;
  }
) => {
  const file = await makeFile(db, {
    fileName: `${input.documentSlug}.pdf`,
    slug: input.documentSlug,
    uploaderId: BigInt(input.actor.userId),
  });

  return await run(
    confirmMoaCoverage({
      actor: input.actor,
      agreementReference: input.agreementReference,
      coveredFrom: input.coveredFrom,
      coveredUntil: input.coveredUntil,
      documentId: file.slug,
      notarized: true,
      placementId: input.placementId,
    })
  );
};

describe("Phase 6 deployment work isolation and authorization", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("keeps external placements out of representative lists, counts, searches, reports and files after claim and replacement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const forbidden = {
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      };

      const secondCompany = await db.company.create({
        data: {
          address: "Manila",
          contactEmail: "hr@other.test",
          contactPhone: "02-123-4567",
          industry: "Retail",
          institutionId: base.institutionId,
          registeredName: "Other Host",
          slug: "other-host",
          source: "employer_registered",
          status: "verified",
        },
      });

      const externalStudent = await makeStudent(db, base, {
        name: "External Student",
        n: 1,
        studentCode: "20261001",
      });

      const internalStudent = await makeStudent(db, base, {
        name: "Internal Student",
        n: 2,
        studentCode: "20261002",
      });

      const otherStudent = await makeStudent(db, base, {
        name: "Other Company Student",
        n: 3,
        studentCode: "20261003",
      });

      const repOne = await makeUser(db, base, {
        email: "rep-one@isolation.test",
        name: "Rina One",
        role: "company_representative",
        slug: "rep-one",
      });

      const repTwo = await makeUser(db, base, {
        email: "rep-two@isolation.test",
        name: "Rico Two",
        role: "company_representative",
        slug: "rep-two",
      });

      const otherRep = await makeUser(db, base, {
        email: "rep-other@isolation.test",
        name: "Rosa Other",
        role: "company_representative",
        slug: "rep-other",
      });

      const proofFile = await makeFile(db, {
        fileName: "external-proof.pdf",
        slug: "external-proof",
        uploaderId: externalStudent.id,
      });

      const externalRequest = await db.externalPlacementRequest.create({
        data: {
          companyId: base.companyId,
          companyReviewStatus: "approved",
          positionTitle: "External Intern",
          proofOfAcceptanceFileId: proofFile.id,
          slug: "external-isolation-request",
          status: "confirmed",
          studentId: externalStudent.id,
        },
      });

      const externalPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: externalStudent.enrollmentId,
          externalRequestId: externalRequest.id,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "External Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "external-isolation-placement",
          source: "external",
          status: "active",
          studentId: externalStudent.id,
        },
      });

      const internalPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: internalStudent.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Internal Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "internal-isolation-placement",
          source: "internal",
          status: "active",
          studentId: internalStudent.id,
        },
      });

      const otherPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: secondCompany.id,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: otherStudent.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Other Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "other-isolation-placement",
          source: "internal",
          status: "active",
          studentId: otherStudent.id,
        },
      });

      const companyFile = await makeFile(db, {
        fileName: "company-registration.pdf",
        slug: "company-registration",
        uploaderId: repOne.id,
      });

      await db.companyDocument.create({
        data: {
          companyId: base.companyId,
          documentType: "registration",
          fileId: companyFile.id,
          slug: "company-registration-document",
          status: "accepted",
        },
      });

      const claimProof = await makeFile(db, {
        fileName: "claim-proof.pdf",
        slug: "claim-proof",
        uploaderId: repOne.id,
      });

      await setCompanyOwner(db, {
        companyId: base.companyId,
        userId: repOne.id,
      });
      await db.employerClaim.create({
        data: {
          claimantId: repOne.id,
          companyId: base.companyId,
          proofFileId: claimProof.id,
          status: "approved",
          slug: "claim-rep-one",
        },
      });

      const repOneActor = await actorOf(run, String(repOne.id));

      const claimInternal = await run(
        listCompanyPlacements({ actor: repOneActor })
      );

      const claimSearchExternal = await run(
        listCompanyPlacements({
          actor: repOneActor,
          search: "External",
        })
      );

      const claimSearchInternal = await run(
        listCompanyPlacements({
          actor: repOneActor,
          search: "Internal",
        })
      );

      const claimCompany = await run(
        getCompany({ actor: repOneActor, companyId: "isolation-host" })
      );

      const claimCompanies = await run(
        listCompanies({ actor: repOneActor, search: "Isolation" })
      );

      const claimPlacements = await run(
        listPlacements({ actor: repOneActor, search: "" })
      );

      const claimPlacementSearch = await run(
        listPlacements({ actor: repOneActor, search: "External Student" })
      );

      const claimExternalDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repOneActor,
            placementId: externalPlacement.slug,
          })
        )
      );

      const claimInternalDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repOneActor,
            placementId: internalPlacement.slug,
          })
        )
      );

      const claimOtherDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repOneActor,
            placementId: otherPlacement.slug,
          })
        )
      );

      const claimSummaryExternal = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: repOneActor,
            placementId: externalPlacement.slug,
          })
        )
      );

      const claimSummaries = await run(
        readRepresentativeInternSummaries({ actor: repOneActor })
      );

      const claimProgress = await run(
        outcomeOf(
          readReport({
            actor: repOneActor,
            filter: {},
            slug: "student-progress",
          })
        )
      );

      const claimEngagement = await run(
        readReport({
          actor: repOneActor,
          filter: {},
          slug: "company-engagement",
        })
      );

      const claimReportSummaries = await run(
        listReportSummaries({ actor: repOneActor, filter: {} })
      );

      const claimExport = await run(
        outcomeOf(
          exportReport({
            actor: repOneActor,
            filter: {},
            now: new Date(),
            slug: "student-progress",
          })
        )
      );

      const claimProofFile = await run(
        outcomeOf(
          openPrivateFile({
            actor: repOneActor,
            documentId: proofFile.slug,
          })
        )
      );

      const claimProofAccess = await run(
        checkStoredFileAccess({
          actor: repOneActor,
          storageKey: proofFile.storageKey,
        })
      );

      const claimProofGrant = await run(
        authorizeStoredFileDownload({
          actor: repOneActor,
          grantRole: repOneActor.role,
          grantUserId: repOneActor.userId,
          storageKey: proofFile.storageKey,
        })
      );

      const claimCompanyFile = await run(
        outcomeOf(
          openPrivateFile({
            actor: repOneActor,
            documentId: companyFile.slug,
          })
        )
      );

      const replacementProof = await makeFile(db, {
        fileName: "replacement-proof.pdf",
        slug: "replacement-proof",
        uploaderId: repTwo.id,
      });

      await setCompanyOwner(db, {
        companyId: base.companyId,
        previousUserId: repOne.id,
        userId: repTwo.id,
      });
      await db.employerClaim.create({
        data: {
          claimantId: repTwo.id,
          companyId: base.companyId,
          proofFileId: replacementProof.id,
          status: "approved",
          slug: "claim-rep-two",
        },
      });

      const repOneAfter = await actorOf(run, String(repOne.id));
      const repTwoActor = await actorOf(run, String(repTwo.id));
      await db.company.update({
        data: { employerUserId: otherRep.id },
        where: { id: secondCompany.id },
      });
      const otherRepScoped = await actorOf(run, String(otherRep.id));

      const oldList = await run(
        outcomeOf(listCompanyPlacements({ actor: repOneAfter, search: "" }))
      );

      const oldCompanyOutcome = await run(
        outcomeOf(
          getCompany({ actor: repOneAfter, companyId: "isolation-host" })
        )
      );

      const oldCompanies = await run(
        listCompanies({ actor: repOneAfter, search: "" })
      );

      const oldPlacements = await run(
        listPlacements({ actor: repOneAfter, search: "" })
      );

      const oldDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repOneAfter,
            placementId: internalPlacement.slug,
          })
        )
      );

      const oldSummaries = await run(
        readRepresentativeInternSummaries({ actor: repOneAfter })
      );

      const oldFileOutcome = await run(
        outcomeOf(
          openPrivateFile({
            actor: repOneAfter,
            documentId: companyFile.slug,
          })
        )
      );

      const oldFileAccess = await run(
        checkStoredFileAccess({
          actor: repOneAfter,
          storageKey: companyFile.storageKey,
        })
      );

      const newList = await run(
        listCompanyPlacements({ actor: repTwoActor, search: "" })
      );

      const newSearchExternal = await run(
        listCompanyPlacements({
          actor: repTwoActor,
          search: "External",
        })
      );

      const newCompany = await run(
        getCompany({ actor: repTwoActor, companyId: "isolation-host" })
      );

      const newCompanies = await run(
        listCompanies({ actor: repTwoActor, search: "Isolation" })
      );

      const newPlacements = await run(
        listPlacements({ actor: repTwoActor, search: "" })
      );

      const newExternalDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repTwoActor,
            placementId: externalPlacement.slug,
          })
        )
      );

      const newInternalDirect = await run(
        outcomeOf(
          getPlacement({
            actor: repTwoActor,
            placementId: internalPlacement.slug,
          })
        )
      );

      const newSummaryExternal = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: repTwoActor,
            placementId: externalPlacement.slug,
          })
        )
      );

      const newSummaries = await run(
        readRepresentativeInternSummaries({ actor: repTwoActor })
      );

      const newProgress = await run(
        outcomeOf(
          readReport({
            actor: repTwoActor,
            filter: {},
            slug: "student-progress",
          })
        )
      );

      const newEngagement = await run(
        readReport({
          actor: repTwoActor,
          filter: {},
          slug: "company-engagement",
        })
      );

      const newReportSummaries = await run(
        listReportSummaries({ actor: repTwoActor, filter: {} })
      );

      const newExport = await run(
        outcomeOf(
          exportReport({
            actor: repTwoActor,
            filter: {},
            now: new Date(),
            slug: "student-progress",
          })
        )
      );

      const newProofFile = await run(
        outcomeOf(
          openPrivateFile({
            actor: repTwoActor,
            documentId: proofFile.slug,
          })
        )
      );

      const newProofGrant = await run(
        authorizeStoredFileDownload({
          actor: repTwoActor,
          grantRole: repTwoActor.role,
          grantUserId: repTwoActor.userId,
          storageKey: proofFile.storageKey,
        })
      );

      const newCompanyFile = await run(
        outcomeOf(
          openPrivateFile({
            actor: repTwoActor,
            documentId: companyFile.slug,
          })
        )
      );

      const wrongCompanySummary = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: otherRepScoped,
            placementId: internalPlacement.slug,
          })
        )
      );

      const wrongCompanyPlacement = await run(
        outcomeOf(
          getPlacement({
            actor: otherRepScoped,
            placementId: internalPlacement.slug,
          })
        )
      );

      const wrongCompanyList = await run(
        listCompanyPlacements({ actor: otherRepScoped, search: "" })
      );

      const otherRepSummaries = await run(
        readRepresentativeInternSummaries({ actor: otherRepScoped })
      );

      expect({
        claim: {
          companies: claimCompanies.map((row) => ({
            activePlacements: row.activePlacements,
            id: row.id,
          })),
          companyActivePlacements: claimCompany.activePlacements,
          exportCode: claimExport.code,
          internalDirect: claimInternalDirect.code,
          internalList: claimInternal.map((row) => row.id),
          internalPlacements: claimPlacements.map((row) => row.id),
          otherDirect: claimOtherDirect.code,
          placementSearch: claimPlacementSearch.map((row) => row.id),
          searchExternal: claimSearchExternal.map((row) => row.id),
          searchInternal: claimSearchInternal.map((row) => row.id),
          summaryExternalCode: claimSummaryExternal.code,
          summarySlugs: claimSummaries.map((row) => row.slug),
          progress: claimProgress,
          engagementPlacements:
            claimEngagement.kind === "table"
              ? claimEngagement.rows.map((row) =>
                  "placements" in row ? String(row.placements ?? "") : ""
                )
              : null,
          reportSummaries: claimReportSummaries
            .map((row) => row.slug)
            .toSorted(),
          proofAccess: claimProofAccess,
          proofFileCode: claimProofFile.code,
          proofGrant: claimProofGrant,
          companyFileCode: claimCompanyFile.code,
          externalDirect: claimExternalDirect.code,
          externalSummaryHasEmail:
            JSON.stringify(claimSummaries).includes("studentEmail"),
          externalSummaryHasExternal: claimSummaries.some(
            (row) => row.slug === externalPlacement.slug
          ),
        },
        replacement: {
          newList: newList.map((row) => row.id),
          newSearchExternal: newSearchExternal.map((row) => row.id),
          newCompanyActivePlacements: newCompany.activePlacements,
          newCompanies: newCompanies.map((row) => ({
            activePlacements: row.activePlacements,
            id: row.id,
          })),
          newPlacements: newPlacements.map((row) => row.id),
          newExternalDirect: newExternalDirect.code,
          newInternalDirect: newInternalDirect.code,
          newSummaryExternal: newSummaryExternal.code,
          newSummarySlugs: newSummaries.map((row) => row.slug),
          newSummaryFields: newSummaries.map((row) => ({
            adviserName: row.adviserName,
            officialStartDate: row.officialStartDate,
            positionTitle: row.positionTitle,
            programName: row.programName,
            semesterEndDate: row.semesterEndDate,
            status: row.status,
            studentName: row.studentName,
          })),
          newSummaryCredit: newSummaries.map((row) => ({
            officialMinutes: row.credit.officialMinutes,
            remainingMinutes: row.credit.remainingMinutes,
            targetMinutes: row.credit.targetMinutes,
          })),
          newSummaryHasEmail:
            JSON.stringify(newSummaries).includes("studentEmail"),
          newSummaryHasInternalId:
            JSON.stringify(newSummaries).includes("studentId"),
          newProgress,
          newEngagementPlacements:
            newEngagement.kind === "table"
              ? newEngagement.rows.map((row) =>
                  "placements" in row ? String(row.placements ?? "") : ""
                )
              : null,
          newReportSummaries: newReportSummaries
            .map((row) => row.slug)
            .toSorted(),
          newExport: newExport.code,
          newProofFile: newProofFile.code,
          newProofGrant,
          newCompanyFile: newCompanyFile.code,
          oldList: oldList.code,
          oldCompanyOutcome: oldCompanyOutcome.code,
          oldCompanies: oldCompanies.map((row) => row.id),
          oldPlacements: oldPlacements.map((row) => row.id),
          oldDirect: oldDirect.code,
          oldSummaries: oldSummaries.map((row) => row.slug),
          oldFileOutcome: oldFileOutcome.code,
          oldFileAccess,
        },
        wrongCompany: {
          list: wrongCompanyList.map((row) => row.id),
          placement: wrongCompanyPlacement.code,
          summaries: otherRepSummaries.map((row) => row.slug),
          summary: wrongCompanySummary.code,
        },
      }).toStrictEqual({
        claim: {
          companies: [{ activePlacements: 1, id: "isolation-host" }],
          companyActivePlacements: 1,
          exportCode: "FORBIDDEN",
          internalDirect: "ok",
          internalList: ["internal-isolation-placement"],
          internalPlacements: ["internal-isolation-placement"],
          otherDirect: "NOT_FOUND",
          placementSearch: [],
          searchExternal: [],
          searchInternal: ["internal-isolation-placement"],
          summaryExternalCode: "NOT_FOUND",
          summarySlugs: ["internal-isolation-placement"],
          progress: forbidden,
          engagementPlacements: ["1"],
          reportSummaries: ["company-engagement"],
          proofAccess: false,
          proofFileCode: "FORBIDDEN",
          proofGrant: "not_found",
          companyFileCode: "ok",
          externalDirect: "NOT_FOUND",
          externalSummaryHasEmail: false,
          externalSummaryHasExternal: false,
        },
        replacement: {
          newList: ["internal-isolation-placement"],
          newSearchExternal: [],
          newCompanyActivePlacements: 1,
          newCompanies: [{ activePlacements: 1, id: "isolation-host" }],
          newPlacements: ["internal-isolation-placement"],
          newExternalDirect: "NOT_FOUND",
          newInternalDirect: "ok",
          newSummaryExternal: "NOT_FOUND",
          newSummarySlugs: ["internal-isolation-placement"],
          newSummaryFields: [
            {
              adviserName: "Ada Adviser",
              officialStartDate: "2026-11-02",
              positionTitle: "Internal Intern",
              programName: "BS Information Systems",
              semesterEndDate: "2026-12-18",
              status: "active",
              studentName: "Internal Student",
            },
          ],
          newSummaryCredit: [
            {
              officialMinutes: 0,
              remainingMinutes: 29_160,
              targetMinutes: 29_160,
            },
          ],
          newSummaryHasEmail: false,
          newSummaryHasInternalId: false,
          newProgress: forbidden,
          newEngagementPlacements: ["1"],
          newReportSummaries: ["company-engagement"],
          newExport: "FORBIDDEN",
          newProofFile: "FORBIDDEN",
          newProofGrant: "not_found",
          newCompanyFile: "ok",
          oldList: "FORBIDDEN",
          oldCompanyOutcome: "NOT_FOUND",
          oldCompanies: [],
          oldPlacements: [],
          oldDirect: "NOT_FOUND",
          oldSummaries: [],
          oldFileOutcome: "FORBIDDEN",
          oldFileAccess: false,
        },
        wrongCompany: {
          list: ["other-isolation-placement"],
          placement: "NOT_FOUND",
          summaries: ["other-isolation-placement"],
          summary: "FORBIDDEN",
        },
      });
    });
  });

  it("blocks active placements without coverage, expired renewal starts and closed placement writes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "New Starter",
        n: 4,
        studentCode: "20261004",
      });

      const placement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          creditCeilingHoursSnapshot: 500,
          enrollmentId: student.enrollmentId,
          officialStartDate: null,
          pefThresholdHoursSnapshot: 430,
          positionTitle: "OJT Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "active-without-coverage",
          source: "internal",
          status: "active",
          studentId: student.id,
        },
      });

      await db.timeRecord.create({
        data: {
          breakMinutes: 0,
          placementId: placement.id,
          renderedMinutes: 480,
          slug: "coverage-required-time",
          status: "approved",
          studentId: student.id,
          timeIn: new Date("2026-11-02T09:00:00.000Z"),
          timeOut: new Date("2026-11-02T17:00:00.000Z"),
          workDate: new Date("2026-11-02"),
        },
      });

      const beforeCoverage = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const recordBeforeCoverage = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: 0,
            endTime: "11:00",
            entryId: null,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "09:00",
            workDate: "2026-12-21",
          })
        )
      );

      const warBeforeCoverage = await run(
        outcomeOf(
          saveStudentWarDraft({
            actor: student.actor,
            days: [
              {
                accomplishments: "Prepared the weekly work summary.",
                workDate: "2026-12-21",
              },
            ],
            weekStart: "2026-12-20",
          })
        )
      );

      await makeCoverage(run, db, {
        actor: base.adviser,
        agreementReference: "LCC-MOA-EXPIRED",
        coveredFrom: "2026-11-01",
        coveredUntil: "2026-11-15",
        documentSlug: "expired-coverage-file",
        placementId: placement.slug,
      });

      const expiredSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const recordExpired = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: 0,
            endTime: "11:00",
            entryId: null,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "09:00",
            workDate: "2026-12-21",
          })
        )
      );

      await makeCoverage(run, db, {
        actor: base.adviser,
        agreementReference: "LCC-MOA-RENEWAL",
        coveredFrom: "2026-12-20",
        coveredUntil: null,
        documentSlug: "renewal-coverage-file",
        placementId: placement.slug,
      });

      const renewedSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const recordRenewed = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 0,
          endTime: "11:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: "2026-12-21",
        })
      );

      await db.placement.update({
        data: { status: "completed" },
        where: { id: placement.id },
      });

      const closedLedger = await run(
        outcomeOf(
          saveStudentLedger({
            actor: student.actor,
            placementId: placement.slug,
          })
        )
      );

      expect(closedLedger.code).toBe("CONFLICT");

      const closedTime = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: 0,
            endTime: "11:00",
            entryId: null,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "09:00",
            workDate: "2026-12-22",
          })
        )
      );

      const [firstRecord] = recordRenewed.records;

      const closedSubmit = await run(
        outcomeOf(
          submitTimeRecord({
            actor: student.actor,
            slug: firstRecord?.slug ?? "",
          })
        )
      );

      const closedWar = await run(
        outcomeOf(
          saveStudentWarDraft({
            actor: student.actor,
            days: [
              {
                accomplishments: "Prepared the weekly work summary.",
                workDate: "2026-12-21",
              },
            ],
            weekStart: "2026-12-20",
          })
        )
      );

      const closedJournal = await run(
        outcomeOf(
          saveJournalNote({
            actor: student.actor,
            body: "The placement ended.",
            entryDate: "2026-12-20",
          })
        )
      );

      expect({
        beforeCoverage: {
          blockedReason: beforeCoverage.blockedReason,
          canRecord: beforeCoverage.canRecord,
          creditWithheldMinutes: beforeCoverage.credit.creditWithheldMinutes,
          officialMinutes: beforeCoverage.credit.officialMinutes,
        },
        expired: {
          blockedReason: expiredSummary.blockedReason,
          canRecord: expiredSummary.canRecord,
        },
        recordBeforeCoverage: recordBeforeCoverage.code,
        warBeforeCoverage: warBeforeCoverage.code,
        recordExpired: recordExpired.code,
        renewed: {
          blockedReason: renewedSummary.blockedReason,
          canRecord: renewedSummary.canRecord,
        },
        recordRenewed: recordRenewed.records.length,
        closed: {
          journal: closedJournal.code,
          submit: closedSubmit.code,
          time: closedTime.code,
          war: closedWar.code,
        },
      }).toStrictEqual({
        beforeCoverage: {
          blockedReason:
            "Your adviser must confirm valid notarized MOA coverage for this date before you can record work.",
          canRecord: false,
          creditWithheldMinutes: 480,
          officialMinutes: 0,
        },
        expired: {
          blockedReason:
            "Your adviser must confirm valid notarized MOA coverage for this date before you can record work.",
          canRecord: false,
        },
        recordBeforeCoverage: "CONFLICT",
        warBeforeCoverage: "CONFLICT",
        recordExpired: "CONFLICT",
        renewed: {
          blockedReason: null,
          canRecord: true,
        },
        recordRenewed: 1,
        closed: {
          journal: "CONFLICT",
          submit: "CONFLICT",
          time: "CONFLICT",
          war: "CONFLICT",
        },
      });
    });
  });

  it("checks active adviser program and term scope on each work-record read and writes after revocation and reassignment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const otherProgram = await db.program.create({
        data: {
          abbreviation: "BSCS",
          institutionId: base.institutionId,
          name: "BS Computer Science",
          ojtStartYear: 4,
          requiredHoursDefault: 486,
          slug: "bscs",
          totalYearLevels: 4,
        },
      });

      const otherSection = await db.section.create({
        data: {
          generatedName: "BSCS 4-A",
          programId: otherProgram.id,
          sectionIdentifier: "A",
          slug: "bscs-4a",
          termId: base.termId,
          yearLevel: 4,
        },
      });

      const student = await makeStudent(db, base, {
        name: "Scoped Student",
        n: 5,
        studentCode: "20261005",
      });

      const otherProgramStudent = await makeStudent(db, base, {
        name: "Other Program Student",
        n: 6,
        studentCode: "20261006",
      });

      const wrongProgramStudent = await makeStudent(db, base, {
        name: "Wrong Program Student",
        n: 7,
        studentCode: "20261007",
      });

      const placement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: student.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "OJT Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "scoped-placement",
          source: "internal",
          status: "active",
          studentId: student.id,
        },
      });

      const otherProgramPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: otherProgramStudent.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Other Program Intern",
          programId: otherProgram.id,
          requiredHoursSnapshot: 486,
          sectionId: otherSection.id,
          slug: "other-program-placement",
          source: "internal",
          status: "active",
          studentId: otherProgramStudent.id,
        },
      });

      await makeCoverage(run, db, {
        actor: base.adviser,
        agreementReference: "LCC-MOA-SCOPED",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        documentSlug: "scoped-coverage-file",
        placementId: placement.slug,
      });

      const secondAdviser = await makeUser(db, base, {
        email: "second-adviser@isolation.test",
        name: "Bea Second",
        role: "adviser",
        slug: "second-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: secondAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-second-isolation",
          termId: base.termId,
        },
      });

      const otherProgramAdviser = await makeUser(db, base, {
        email: "other-program-adviser@isolation.test",
        name: "Owen Other",
        role: "adviser",
        slug: "other-program-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: otherProgramAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: otherProgram.id,
          sectionId: otherSection.id,
          slug: "assignment-other-program",
          termId: base.termId,
        },
      });

      const otherProgramAdviserActor: Actor = {
        assignmentId: otherProgramAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherProgramAdviser.id),
      };

      await db.placement.update({
        data: { adviserId: otherProgramAdviser.id },
        where: { id: otherProgramPlacement.id },
      });

      const wrongProgramPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: wrongProgramStudent.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Wrong Program Intern",
          programId: otherProgram.id,
          requiredHoursSnapshot: 486,
          sectionId: otherSection.id,
          slug: "wrong-program-placement",
          source: "internal",
          status: "active",
          studentId: wrongProgramStudent.id,
        },
      });

      await makeCoverage(run, db, {
        actor: otherProgramAdviserActor,
        agreementReference: "LCC-MOA-OTHER",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        documentSlug: "other-program-coverage-file",
        placementId: otherProgramPlacement.slug,
      });

      const wrongProgramSummary = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: base.adviser,
            placementId: wrongProgramPlacement.slug,
          })
        )
      );

      const scopedShared = await run(
        listSharedMoaCoverages({ actor: base.adviser })
      );

      const scopedAdviserSummaries = await run(
        readAdviserWorkSummaries({ actor: base.adviser })
      );

      await db.adviserAssignment.update({
        data: { revokedAt: new Date(), status: "revoked" },
        where: { slug: "assignment-isolation" },
      });

      const revokedSummary = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: base.adviser,
            placementId: placement.slug,
          })
        )
      );

      const revokedList = await run(
        outcomeOf(
          listMoaCoverages({ actor: base.adviser, placementId: placement.slug })
        )
      );

      const revokedMoa = await run(
        outcomeOf(
          confirmMoaCoverage({
            actor: base.adviser,
            agreementReference: "LCC-MOA-REVOKED",
            coveredFrom: "2026-12-20",
            documentId: "scoped-coverage-file",
            notarized: true,
            placementId: placement.slug,
          })
        )
      );

      const revokedHold = await run(
        outcomeOf(
          createPlacementHold({
            actor: base.adviser,
            placementId: placement.slug,
            reason: "Revoked adviser cannot create a hold.",
            source: "school",
            startsOn: "2026-12-20",
          })
        )
      );

      const revokedSummaries = await run(
        readAdviserWorkSummaries({ actor: base.adviser })
      );

      const revokedShared = await run(
        listSharedMoaCoverages({ actor: base.adviser })
      );

      await db.placement.update({
        data: { adviserId: secondAdviser.id },
        where: { id: placement.id },
      });

      const secondAdviserActor: Actor = {
        assignmentId: secondAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(secondAdviser.id),
      };

      const reassignedSummary = await run(
        readPlacementWorkSummary({
          actor: secondAdviserActor,
          placementId: placement.slug,
        })
      );

      const oldAdviserAfterReassign = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: base.adviser,
            placementId: placement.slug,
          })
        )
      );

      expect({
        wrongProgram: {
          sharedAgreements: scopedShared
            .map((row) => row.agreementReference)
            .toSorted(),
          adviserPlacements: scopedAdviserSummaries
            .map((row) => row.placement.slug)
            .toSorted(),
          summary: wrongProgramSummary.code,
        },
        revoked: {
          list: revokedList.code,
          moa: revokedMoa.code,
          hold: revokedHold.code,
          summaries: revokedSummaries.map((row) => row.placement.slug),
          shared: revokedShared.map((row) => row.agreementReference),
          summary: revokedSummary.code,
        },
        reassigned: {
          newAdviserOfficialMinutes: reassignedSummary.credit.officialMinutes,
          oldAdviser: oldAdviserAfterReassign.code,
        },
      }).toStrictEqual({
        wrongProgram: {
          sharedAgreements: ["LCC-MOA-SCOPED"],
          adviserPlacements: ["scoped-placement"],
          summary: "NOT_FOUND",
        },
        revoked: {
          list: "NOT_FOUND",
          moa: "NOT_FOUND",
          hold: "NOT_FOUND",
          summaries: [],
          shared: [],
          summary: "NOT_FOUND",
        },
        reassigned: {
          newAdviserOfficialMinutes: 0,
          oldAdviser: "NOT_FOUND",
        },
      });
    });
  });

  it("scopes adviser file access to active assignments matching placement program, term and section", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const otherProgram = await db.program.create({
        data: {
          abbreviation: "BSCS",
          institutionId: base.institutionId,
          name: "BS Computer Science",
          ojtStartYear: 4,
          requiredHoursDefault: 486,
          slug: "file-bscs",
          totalYearLevels: 4,
        },
      });

      const otherSection = await db.section.create({
        data: {
          generatedName: "BSCS 4-A",
          programId: otherProgram.id,
          sectionIdentifier: "A",
          slug: "file-bscs-4a",
          termId: base.termId,
          yearLevel: 4,
        },
      });

      const otherTerm = await db.academicTerm.create({
        data: {
          academicYear: "2026-2027",
          code: "2026-2-file",
          endDate: new Date("2027-06-18"),
          institutionId: base.institutionId,
          name: "2026-2027 Second Semester",
          semester: "second",
          slug: "2026-2-file",
          startDate: new Date("2027-01-16"),
          status: "upcoming",
        },
      });

      const makePlacementWithFile = async (input: {
        adviserId: bigint;
        enrollmentId: bigint;
        n: number;
        programId: bigint;
        sectionId: bigint;
        slug: string;
        student: Awaited<ReturnType<typeof makeStudent>>;
      }) => {
        const placement = await db.placement.create({
          data: {
            adviserId: input.adviserId,
            companyId: base.companyId,
            confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
            enrollmentId: input.enrollmentId,
            officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
            positionTitle: `Intern ${input.n}`,
            programId: input.programId,
            requiredHoursSnapshot: 486,
            sectionId: input.sectionId,
            slug: input.slug,
            source: "internal",
            status: "active",
            studentId: input.student.id,
          },
        });

        const file = await makeFile(db, {
          fileName: `${input.slug}.pdf`,
          slug: `${input.slug}-file`,
          uploaderId: input.student.id,
        });

        await db.timeRecord.create({
          data: {
            breakMinutes: 0,
            placementId: placement.id,
            renderedMinutes: 60,
            slug: `time-${input.slug}`,
            status: "approved",
            studentId: input.student.id,
            supportingEvidenceFileId: file.id,
            timeIn: new Date("2026-11-02T09:00:00.000Z"),
            timeOut: new Date("2026-11-02T10:00:00.000Z"),
            workDate: new Date("2026-11-02"),
          },
        });

        return { file, placement };
      };

      const scopedStudent = await makeStudent(db, base, {
        name: "Scoped File Student",
        n: 8,
        studentCode: "20261008",
      });

      const wrongProgramStudent = await makeStudent(db, base, {
        name: "Wrong Program File Student",
        n: 9,
        studentCode: "20261009",
      });

      const wrongSectionStudent = await makeStudent(db, base, {
        name: "Wrong Section File Student",
        n: 10,
        studentCode: "20261010",
      });

      const wrongTermStudent = await makeStudent(db, base, {
        name: "Wrong Term File Student",
        n: 11,
        studentCode: "20261011",
      });

      const wrongTermEnrollment = await db.enrollment.create({
        data: {
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "file-wrong-term-enrollment",
          studentId: wrongTermStudent.id,
          termId: otherTerm.id,
          yearLevel: 4,
        },
      });

      const scoped = await makePlacementWithFile({
        adviserId: base.adviserId,
        enrollmentId: scopedStudent.enrollmentId,
        n: 8,
        programId: base.programId,
        sectionId: base.sectionId,
        slug: "file-scoped-placement",
        student: scopedStudent,
      });

      const wrongProgram = await makePlacementWithFile({
        adviserId: base.adviserId,
        enrollmentId: wrongProgramStudent.enrollmentId,
        n: 9,
        programId: otherProgram.id,
        sectionId: otherSection.id,
        slug: "file-wrong-program-placement",
        student: wrongProgramStudent,
      });

      const wrongSection = await makePlacementWithFile({
        adviserId: base.adviserId,
        enrollmentId: wrongSectionStudent.enrollmentId,
        n: 10,
        programId: base.programId,
        sectionId: otherSection.id,
        slug: "file-wrong-section-placement",
        student: wrongSectionStudent,
      });

      const wrongTerm = await makePlacementWithFile({
        adviserId: base.adviserId,
        enrollmentId: wrongTermEnrollment.id,
        n: 11,
        programId: base.programId,
        sectionId: base.sectionId,
        slug: "file-wrong-term-placement",
        student: wrongTermStudent,
      });

      const otherProgramAdviser = await makeUser(db, base, {
        email: "file-other-program-adviser@isolation.test",
        name: "Owen File",
        role: "adviser",
        slug: "file-other-program-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: otherProgramAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: otherProgram.id,
          sectionId: otherSection.id,
          slug: "assignment-file-other-program",
          termId: base.termId,
        },
      });

      const otherProgramActor: Actor = {
        assignmentId: otherProgramAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherProgramAdviser.id),
      };

      const secondAdviser = await makeUser(db, base, {
        email: "file-second-adviser@isolation.test",
        name: "Bea File",
        role: "adviser",
        slug: "file-second-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: secondAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-file-second",
          termId: base.termId,
        },
      });

      const secondAdviserActor: Actor = {
        assignmentId: secondAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(secondAdviser.id),
      };

      const accessFor = async (
        actor: Actor,
        file: { slug: string; storageKey: string }
      ) => {
        const openOutcome = await run(
          outcomeOf(openPrivateFile({ actor, documentId: file.slug }))
        );

        return {
          check: await run(
            checkStoredFileAccess({ actor, storageKey: file.storageKey })
          ),
          download: await run(
            authorizeStoredFileDownload({
              actor,
              grantRole: actor.role,
              grantUserId: actor.userId,
              storageKey: file.storageKey,
            })
          ),
          open: openOutcome.code,
        };
      };

      const baseScoped = await accessFor(base.adviser, scoped.file);
      const baseWrongProgram = await accessFor(base.adviser, wrongProgram.file);
      const baseWrongSection = await accessFor(base.adviser, wrongSection.file);
      const baseWrongTerm = await accessFor(base.adviser, wrongTerm.file);

      const otherProgramBefore = await accessFor(
        otherProgramActor,
        wrongProgram.file
      );

      await db.placement.update({
        data: { adviserId: otherProgramAdviser.id },
        where: { id: wrongProgram.placement.id },
      });

      const otherProgramAfter = await accessFor(
        otherProgramActor,
        wrongProgram.file
      );

      await db.adviserAssignment.update({
        data: { revokedAt: new Date(), status: "revoked" },
        where: { slug: "assignment-isolation" },
      });

      const revokedScoped = await accessFor(base.adviser, scoped.file);

      await db.placement.update({
        data: { adviserId: secondAdviser.id },
        where: { id: scoped.placement.id },
      });

      const secondScoped = await accessFor(secondAdviserActor, scoped.file);
      const oldAfterReassign = await accessFor(base.adviser, scoped.file);

      expect({
        baseScoped,
        baseWrongProgram,
        baseWrongSection,
        baseWrongTerm,
        oldAfterReassign,
        otherProgramAfter,
        otherProgramBefore,
        revokedScoped,
        secondScoped,
      }).toStrictEqual({
        baseScoped: { check: true, download: "allow", open: "ok" },
        baseWrongProgram: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        baseWrongSection: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        baseWrongTerm: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        oldAfterReassign: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        otherProgramAfter: { check: true, download: "allow", open: "ok" },
        otherProgramBefore: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        revokedScoped: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        secondScoped: { check: true, download: "allow", open: "ok" },
      });
    });
  });

  it("allows assigned students and advisers to open shared templates and denies other programs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const otherProgram = await db.program.create({
        data: {
          abbreviation: "BSCS",
          institutionId: base.institutionId,
          name: "BS Computer Science",
          ojtStartYear: 4,
          requiredHoursDefault: 486,
          slug: "template-bscs",
          totalYearLevels: 4,
        },
      });

      const otherSection = await db.section.create({
        data: {
          generatedName: "BSCS 4-A",
          programId: otherProgram.id,
          sectionIdentifier: "A",
          slug: "template-bscs-4a",
          termId: base.termId,
          yearLevel: 4,
        },
      });

      const assignedStudent = await makeStudent(db, base, {
        name: "Assigned Template Student",
        n: 12,
        studentCode: "20261012",
      });

      const otherStudent = await makeUser(db, base, {
        email: "template-other-student@isolation.test",
        name: "Other Template Student",
        role: "student",
        slug: "template-other-student",
      });

      await db.enrollment.create({
        data: {
          programId: otherProgram.id,
          sectionId: otherSection.id,
          slug: "template-other-enrollment",
          studentId: otherStudent.id,
          termId: base.termId,
          yearLevel: 4,
        },
      });

      const otherProgramAdviser = await makeUser(db, base, {
        email: "template-other-adviser@isolation.test",
        name: "Owen Template",
        role: "adviser",
        slug: "template-other-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: otherProgramAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: otherProgram.id,
          sectionId: otherSection.id,
          slug: "assignment-template-other-program",
          termId: base.termId,
        },
      });

      const requirement = await db.requirement.create({
        data: {
          createdById: BigInt(base.admin.userId),
          name: "Shared Training Template",
          scopeProgramId: base.programId,
          scopeSectionId: base.sectionId,
          scopeTermId: base.termId,
          scopeYearLevel: 4,
          slug: "shared-training-template",
          stage: "pre_deployment",
        },
      });

      const templateFile = await makeFile(db, {
        fileName: "shared-training-template.pdf",
        slug: "shared-training-template-file",
        uploaderId: BigInt(base.admin.userId),
      });

      await db.requirementTemplate.create({
        data: {
          fileId: templateFile.id,
          requirementId: requirement.id,
          slug: "shared-training-template-v1",
          uploadedById: BigInt(base.admin.userId),
          versionNo: 1,
        },
      });

      const otherProgramActor: Actor = {
        assignmentId: otherProgramAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherProgramAdviser.id),
      };

      const otherStudentActor: Actor = {
        assignmentId: otherStudent.slug,
        role: "student",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherStudent.id),
      };

      const accessFor = async (actor: Actor) => {
        const openOutcome = await run(
          outcomeOf(openPrivateFile({ actor, documentId: templateFile.slug }))
        );

        return {
          check: await run(
            checkStoredFileAccess({
              actor,
              storageKey: templateFile.storageKey,
            })
          ),
          download: await run(
            authorizeStoredFileDownload({
              actor,
              grantRole: actor.role,
              grantUserId: actor.userId,
              storageKey: templateFile.storageKey,
            })
          ),
          open: openOutcome.code,
        };
      };

      const assignedStudentAccess = await accessFor(assignedStudent.actor);
      const otherStudentAccess = await accessFor(otherStudentActor);
      const assignedAdviserAccess = await accessFor(base.adviser);
      const otherAdviserAccess = await accessFor(otherProgramActor);

      expect({
        assignedAdviserAccess,
        assignedStudentAccess,
        otherAdviserAccess,
        otherStudentAccess,
      }).toStrictEqual({
        assignedAdviserAccess: { check: true, download: "allow", open: "ok" },
        assignedStudentAccess: { check: true, download: "allow", open: "ok" },
        otherAdviserAccess: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        otherStudentAccess: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
      });
    });
  });

  it("denies stale non-application thread attachments after placement reassignment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const student = await makeStudent(db, base, {
        name: "Thread Student",
        n: 13,
        studentCode: "20261013",
      });

      const placement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          enrollmentId: student.enrollmentId,
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Thread Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "thread-stale-placement",
          source: "internal",
          status: "active",
          studentId: student.id,
        },
      });

      const nextAdviser = await makeUser(db, base, {
        email: "thread-next-adviser@isolation.test",
        name: "Bea Thread",
        role: "adviser",
        slug: "thread-next-adviser",
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: nextAdviser.id,
          assignedById: BigInt(base.admin.userId),
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-thread-next",
          termId: base.termId,
        },
      });

      const weeklyReport = await db.weeklyReport.create({
        data: {
          placementId: placement.id,
          slug: "thread-weekly-report",
          studentId: student.id,
          summary: "Weekly summary",
          weekEndDate: new Date("2026-11-08"),
          weekStartDate: new Date("2026-11-02"),
        },
      });

      const requirement = await db.requirement.create({
        data: {
          createdById: BigInt(base.admin.userId),
          name: "Thread requirement",
          slug: "thread-requirement",
          stage: "during",
        },
      });

      const submission = await db.documentSubmission.create({
        data: {
          placementId: placement.id,
          requirementId: requirement.id,
          slug: "thread-document-submission",
          studentId: student.id,
        },
      });

      const weeklyFile = await makeFile(db, {
        fileName: "thread-weekly.pdf",
        slug: "thread-weekly-attachment",
        uploaderId: student.id,
      });

      const submissionFile = await makeFile(db, {
        fileName: "thread-submission.pdf",
        slug: "thread-submission-attachment",
        uploaderId: student.id,
      });

      const attachToThread = async (input: {
        fileId: bigint;
        slug: string;
        subjectId: bigint;
        subjectSlug: string;
        subjectType: "document_submission" | "weekly_report";
      }) => {
        const thread = await db.communicationThread.create({
          data: {
            createdById: student.id,
            slug: input.slug,
            subjectId: input.subjectId,
            subjectSlug: input.subjectSlug,
            subjectType: input.subjectType,
            threadParticipants: {
              create: [{ userId: student.id }, { userId: base.adviserId }],
            },
          },
        });

        const message = await db.threadMessage.create({
          data: {
            body: "Attachment message",
            senderId: student.id,
            slug: `${input.slug}-message`,
            threadId: thread.id,
          },
        });

        await db.threadMessageFile.create({
          data: { fileId: input.fileId, messageId: message.id },
        });
      };

      await attachToThread({
        fileId: weeklyFile.id,
        slug: "thread-weekly-stale",
        subjectId: weeklyReport.id,
        subjectSlug: weeklyReport.slug,
        subjectType: "weekly_report",
      });
      await attachToThread({
        fileId: submissionFile.id,
        slug: "thread-submission-stale",
        subjectId: submission.id,
        subjectSlug: submission.slug,
        subjectType: "document_submission",
      });

      const nextAdviserActor: Actor = {
        assignmentId: nextAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(nextAdviser.id),
      };

      const accessFor = async (
        actor: Actor,
        file: { slug: string; storageKey: string }
      ) => {
        const openOutcome = await run(
          outcomeOf(openPrivateFile({ actor, documentId: file.slug }))
        );

        return {
          check: await run(
            checkStoredFileAccess({ actor, storageKey: file.storageKey })
          ),
          download: await run(
            authorizeStoredFileDownload({
              actor,
              grantRole: actor.role,
              grantUserId: actor.userId,
              storageKey: file.storageKey,
            })
          ),
          open: openOutcome.code,
        };
      };

      const studentBefore = await accessFor(student.actor, weeklyFile);
      const adviserABefore = await accessFor(base.adviser, weeklyFile);
      const adviserBBefore = await accessFor(nextAdviserActor, weeklyFile);

      await db.placement.update({
        data: { adviserId: nextAdviser.id },
        where: { id: placement.id },
      });
      await db.adviserAssignment.update({
        data: { revokedAt: new Date(), status: "revoked" },
        where: { slug: "assignment-isolation" },
      });

      const studentWeekly = await accessFor(student.actor, weeklyFile);
      const studentSubmission = await accessFor(student.actor, submissionFile);
      const formerAdviserWeekly = await accessFor(base.adviser, weeklyFile);

      const formerAdviserSubmission = await accessFor(
        base.adviser,
        submissionFile
      );

      const currentAdviserWeekly = await accessFor(
        nextAdviserActor,
        weeklyFile
      );

      const currentAdviserSubmission = await accessFor(
        nextAdviserActor,
        submissionFile
      );

      const formerGrant = await run(
        authorizeStoredFileDownload({
          actor: base.adviser,
          grantRole: base.adviser.role,
          grantUserId: base.adviser.userId,
          storageKey: weeklyFile.storageKey,
        })
      );

      expect({
        adviserABefore,
        adviserBBefore,
        currentAdviserSubmission,
        currentAdviserWeekly,
        formerAdviserSubmission,
        formerAdviserWeekly,
        formerGrant,
        studentBefore,
        studentSubmission,
        studentWeekly,
      }).toStrictEqual({
        adviserABefore: { check: true, download: "allow", open: "ok" },
        adviserBBefore: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        currentAdviserSubmission: {
          check: true,
          download: "allow",
          open: "ok",
        },
        currentAdviserWeekly: { check: true, download: "allow", open: "ok" },
        formerAdviserSubmission: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        formerAdviserWeekly: {
          check: false,
          download: "not_found",
          open: "FORBIDDEN",
        },
        formerGrant: "not_found",
        studentBefore: { check: true, download: "allow", open: "ok" },
        studentSubmission: { check: true, download: "allow", open: "ok" },
        studentWeekly: { check: true, download: "allow", open: "ok" },
      });
    });
  });
});
