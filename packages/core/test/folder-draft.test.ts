/**
 * Issue #33: the initial folder draft.
 * A draft is private work on the own account. It is not a submission, and it
 * never restores while the adviser holds the folder.
 */
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  decideClearance,
  deleteFolderDraft,
  readFolderDraft,
  requestClearance,
  saveFolderDraft,
} from "../src/modules/placements/placements.public";
import type { Actor } from "../src/shared/actor";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import { seedDocument, seedWorkflow } from "./harness/workflow-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

/** One ready document on the own student profile. */
const draftFile = (
  suite: TestSuite,
  seed: { profileId: string; student: Actor },
  input: {
    fileName: string;
    type: "company_acceptance" | "moa" | "statement_of_co_responsibility";
  }
) =>
  seedDocument(suite.db, {
    fileName: input.fileName,
    ownerId: seed.profileId,
    ownerType: "student_profile",
    type: input.type,
    uploadedById: seed.student.userId,
  });

describe("the initial folder draft", () => {
  it("keeps partial work on the own account and reads it back", () =>
    withTestDatabase(async (suite) => {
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

      expect(saved.route).toBe("outside");
      expect(saved.outsideCompanyName).toBe("Mabini Trading");
      expect(saved.files.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
      ]);

      const read = await suite.run(readFolderDraft({ actor: seed.student }));
      expect(read.open).toBe(true);
      expect(read.restore).toBe(true);
      expect(read.draft?.outsideCompanyName).toBe("Mabini Trading");
      expect(read.draft?.files.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
      ]);
      expect(read.draft?.savedAt).toBe(saved.savedAt);
    }));

  it("keeps a saved file when the next save sends only fields", () =>
    withTestDatabase(async (suite) => {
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

      expect(second.files.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
        "moa.pdf",
      ]);
      const rows = await suite.db.folderDraft.count();
      expect(rows).toBe(1);
    }));

  it("refuses a file that belongs to another record", () =>
    withTestDatabase(async (suite) => {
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
    }));

  it("reads no draft for another student", () =>
    withTestDatabase(async (suite) => {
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
      expect(read.draft).toBeNull();
      expect(read.open).toBe(true);
      expect(read.restore).toBe(false);
      const own = await suite.run(readFolderDraft({ actor: seed.student }));
      expect(own.draft?.files.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
      ]);
    }));

  it("does not restore a draft while the adviser holds the folder", () =>
    withTestDatabase(async (suite) => {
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
      expect(held.open).toBe(false);
      expect(held.restore).toBe(false);
      expect(held.heldReason).toBe("in_review");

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
      expect(returned.open).toBe(true);
      expect(returned.restore).toBe(true);
      expect(returned.heldReason).toBeNull();
      expect(returned.draft?.files.map((row) => row.fileName)).toEqual([
        "acceptance.pdf",
        "moa.pdf",
        "scr.pdf",
      ]);
    }));

  it("removes the draft when the student clears it", () =>
    withTestDatabase(async (suite) => {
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
      expect(read.draft).toBeNull();
      expect(read.open).toBe(true);
      expect(read.restore).toBe(false);
    }));
});
