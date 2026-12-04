import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  decideClearance,
  deleteFolderDraft,
  readFolderDraft,
  requestClearance,
  saveFolderDraft,
} from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import {
  seedDocument,
  seedWorkflow,
} from "@core/test/harness/workflow.fixture";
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

const draftFile = async (
  suite: TestSuite,
  seed: { profileId: string; student: Actor },
  input: {
    fileName: string;
    type: "company_acceptance" | "moa" | "statement_of_co_responsibility";
  }
) =>
  await seedDocument(suite.db, {
    fileName: input.fileName,
    ownerId: seed.profileId,
    ownerType: "student_profile",
    type: input.type,
    uploadedById: seed.student.userId,
  });

describe("the initial folder draft", () => {
  it("keeps partial work on the own account and reads it back", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);

      const acceptance = await draftFile(suite, seed, {
        fileName: "acceptance.pdf",
        type: "company_acceptance",
      });

      const saved = await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: acceptance.id,
            memorandum: null,
            statementOfCoResponsibility: null,
          },
          outsideCompanyAddress: "9 Mabini Street, Cebu City",
          outsideCompanyName: "Mabini Trading",
          route: "outside",
        })
      );

      expect({
        files: saved.files.map((row) => row.fileName),
        outsideCompanyName: saved.outsideCompanyName,
        route: saved.route,
      }).toStrictEqual({
        files: ["acceptance.pdf"],
        outsideCompanyName: "Mabini Trading",
        route: "outside",
      });

      const read = await suite.run(readFolderDraft({ actor: seed.student }));

      expect({
        files: read.draft?.files.map((row) => row.fileName),
        open: read.open,
        outsideCompanyName: read.draft?.outsideCompanyName,
        restore: read.restore,
        savedAt: read.draft?.savedAt,
      }).toStrictEqual({
        files: ["acceptance.pdf"],
        open: true,
        outsideCompanyName: "Mabini Trading",
        restore: true,
        savedAt: saved.savedAt,
      });
    });
  });

  it("keeps a saved file when the next save sends only fields", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);

      const acceptance = await draftFile(suite, seed, {
        fileName: "acceptance.pdf",
        type: "company_acceptance",
      });

      const memorandum = await draftFile(suite, seed, {
        fileName: "moa.pdf",
        type: "moa",
      });

      await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: acceptance.id,
            memorandum: null,
            statementOfCoResponsibility: null,
          },
          outsideCompanyAddress: "",
          outsideCompanyName: "",
          route: null,
        })
      );

      const second = await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: acceptance.id,
            memorandum: memorandum.id,
            statementOfCoResponsibility: null,
          },
          outsideCompanyAddress: "12F One Cyber Tower, Quezon City",
          outsideCompanyName: "Northwind Systems Inc.",
          route: "outside",
        })
      );

      expect(second.files.map((row) => row.fileName)).toStrictEqual([
        "acceptance.pdf",
        "moa.pdf",
      ]);
      const rows = await suite.db.folderDraft.count();
      expect(rows).toBe(1);
    });
  });

  it("refuses a file that belongs to another record", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);

      const stranger = await draftFile(
        suite,
        { profileId: "another-profile", student: seed.student },
        { fileName: "other.pdf", type: "company_acceptance" }
      );

      const code = await suite.run(
        codeOf(
          saveFolderDraft({
            actor: seed.student,
            files: {
              companyAcceptance: stranger.id,
              memorandum: null,
              statementOfCoResponsibility: null,
            },
            outsideCompanyAddress: "",
            outsideCompanyName: "",
            route: null,
          })
        )
      );

      expect(code).toBe("VALIDATION");
    });
  });

  it("reads no draft for another student", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);

      const acceptance = await draftFile(suite, seed, {
        fileName: "acceptance.pdf",
        type: "company_acceptance",
      });

      await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: acceptance.id,
            memorandum: null,
            statementOfCoResponsibility: null,
          },
          outsideCompanyAddress: "",
          outsideCompanyName: "",
          route: null,
        })
      );

      const outsider = await createActor(suite.db, {
        name: "Other Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      await suite.db.studentProfile.create({
        data: {
          firstName: "Other",
          lastName: "Student",
          programId: seed.programId,
          studentId: "20269999",
          userId: outsider.userId,
          yearLevel: 4,
        },
      });
      const read = await suite.run(readFolderDraft({ actor: outsider }));
      expect({
        draft: read.draft,
        open: read.open,
        restore: read.restore,
      }).toStrictEqual({ draft: null, open: true, restore: false });

      const own = await suite.run(readFolderDraft({ actor: seed.student }));

      expect(own.draft?.files.map((row) => row.fileName)).toStrictEqual([
        "acceptance.pdf",
      ]);
    });
  });

  it("does not restore a draft while the adviser holds the folder", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);

      const acceptance = await draftFile(suite, seed, {
        fileName: "acceptance.pdf",
        type: "company_acceptance",
      });

      const memorandum = await draftFile(suite, seed, {
        fileName: "moa.pdf",
        type: "moa",
      });

      const statement = await draftFile(suite, seed, {
        fileName: "scr.pdf",
        type: "statement_of_co_responsibility",
      });

      await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: acceptance.id,
            memorandum: memorandum.id,
            statementOfCoResponsibility: statement.id,
          },
          outsideCompanyAddress: "",
          outsideCompanyName: "",
          route: "portal",
        })
      );
      await suite.run(
        requestClearance({
          actor: seed.student,
          applicationId: seed.applicationId,
          evidence: [
            { documentId: acceptance.id, kind: "company_acceptance" },
            { documentId: memorandum.id, kind: "memorandum_of_agreement" },
            {
              documentId: statement.id,
              kind: "statement_of_co_responsibility",
            },
          ],
        })
      );

      const held = await suite.run(readFolderDraft({ actor: seed.student }));
      expect({
        heldReason: held.heldReason,
        open: held.open,
        restore: held.restore,
      }).toStrictEqual({
        heldReason: "in_review",
        open: false,
        restore: false,
      });

      const clearance = await suite.db.placementClearance.findFirstOrThrow({
        select: { id: true },
      });

      await suite.run(
        decideClearance({
          actor: seed.adviserActor,
          clearanceId: clearance.id,
          decision: "return",
          expectedRevision: 1,
          reason: "The MOA page 2 is missing the seal.",
        })
      );

      const returned = await suite.run(
        readFolderDraft({ actor: seed.student })
      );

      expect({
        files: returned.draft?.files.map((row) => row.fileName),
        heldReason: returned.heldReason,
        open: returned.open,
        restore: returned.restore,
      }).toStrictEqual({
        files: ["acceptance.pdf", "moa.pdf", "scr.pdf"],
        heldReason: null,
        open: true,
        restore: true,
      });
    });
  });

  it("removes the draft when the student clears it", async () => {
    await withTestDatabase(async (suite) => {
      const seed = await seedWorkflow(suite.db);
      await suite.run(
        saveFolderDraft({
          actor: seed.student,
          files: {
            companyAcceptance: null,
            memorandum: null,
            statementOfCoResponsibility: null,
          },
          outsideCompanyAddress: "9 Mabini Street, Cebu City",
          outsideCompanyName: "Mabini Trading",
          route: "outside",
        })
      );

      await suite.run(deleteFolderDraft({ actor: seed.student }));

      const read = await suite.run(readFolderDraft({ actor: seed.student }));
      expect({
        draft: read.draft,
        open: read.open,
        restore: read.restore,
      }).toStrictEqual({ draft: null, open: true, restore: false });
    });
  });
});
