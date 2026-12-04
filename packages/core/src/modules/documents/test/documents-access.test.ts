import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  authorizePrivateUpload,
  openPrivateFile,
  recordCheckedUpload,
  recordUpload,
} from "@core/modules/documents/documents.public";
import { withTestDatabase } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import { studentId } from "@core/test/harness/students.fixture";
import {
  seedLivePlacement,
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

const pdfBytes = (size = 40) => {
  const bytes = new Uint8Array(size);
  bytes.set([0x25, 0x50, 0x44, 0x46, 0x2d]);

  return bytes;
};

const key = () => `files/2026/11/${crypto.randomUUID().toLowerCase()}`;

const upload = (input: {
  ownerId: string;
  ownerType: string;
  type: "resume" | "weekly_report";
  declaredType?: string;
  fileName?: string;
  sizeBytes?: number;
}) => {
  const sizeBytes = input.sizeBytes ?? 40;

  return {
    bytes: pdfBytes(sizeBytes),
    declaredType: input.declaredType ?? "application/pdf",
    fileName: input.fileName ?? "signed.pdf",
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    sizeBytes,
    storageKey: key(),
    type: input.type,
  };
};

const seedOtherStudent = async (db: Database, programId: string) => {
  const actor = await createActor(db, {
    name: "Other Student",
    role: UserRole.STUDENT,
    scopeId: null,
    scopeType: RoleScope.INSTITUTION,
  });

  const profile = await db.studentProfile.create({
    data: {
      firstName: "Other",
      id: `profile-${crypto.randomUUID()}`,
      lastName: "Student",
      programId,
      studentId: studentId(),
      userId: actor.userId,
      yearLevel: 3,
    },
    select: { id: true },
  });

  return { actor, profileId: profile.id };
};

describe("the private upload gate", () => {
  it("records a checked PDF and marks it ready", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
        })
      );

      expect(file.scanStatus).toBe("ready");

      const row = await db.document.findUnique({ where: { id: file.id } });
      expect(row?.declaredType).toBe("application/pdf");
      expect(row?.fileName).toBe("signed.pdf");
      expect(row?.detectedType).toBe("application/pdf");
      expect(row?.uploadedById).toBe(seed.student.userId);
    });
  });

  it("refuses bytes that do not match the declared type", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const before = await db.document.count({
        where: { ownerId: seed.profileId },
      });

      const outcome = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
          bytes: new Uint8Array(40),
        }).pipe(codeOf)
      );

      expect(outcome).toBe("VALIDATION");
      await expect(
        db.document.count({ where: { ownerId: seed.profileId } })
      ).resolves.toBe(before);
    });
  });

  it("refuses a size that differs from the stored bytes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const outcome = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            sizeBytes: 4000,
            type: "resume",
          }),
          bytes: pdfBytes(40),
        }).pipe(codeOf)
      );

      expect(outcome).toBe("VALIDATION");
    });
  });

  it("refuses a stored key outside the files folder", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const input = upload({
        ownerId: seed.profileId,
        ownerType: "student_profile",
        type: "resume",
      });

      const outcome = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...input,
          storageKey: "elsewhere/2026/11/file",
        }).pipe(codeOf)
      );

      expect(outcome).toBe("VALIDATION");
    });
  });

  it("refuses an upload for another student's profile", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      const other = await seedOtherStudent(db, seed.programId);

      const outcome = await run(
        authorizePrivateUpload({
          actor: other.actor,
          ownerId: seed.profileId,
          ownerType: "student_profile",
          type: "resume",
        }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });

  it("lets the owning student read the own ready file", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
        })
      );

      const grant = await run(
        openPrivateFile({ actor: seed.student, documentId: file.id })
      );

      expect(grant).toMatchObject({
        declaredType: "application/pdf",
        documentId: file.id,
        expiresIn: 300,
        fileName: "signed.pdf",
      });
      const stored = await db.document.findUnique({ where: { id: file.id } });
      expect(grant.storageKey).toBe(stored?.storageKey);

      const reads = await db.auditEvent.findMany({
        where: { targetId: file.id },
      });

      expect(reads.map((entry) => entry.action)).toContain("resume.read");
      expect(
        reads.find((entry) => entry.action === "resume.read")?.outcome
      ).toBe("done");
    });
  });

  it("refuses a file that is not ready", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const file = await run(
        recordUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
        })
      );

      expect(file.scanStatus).toBe("uploaded");

      const outcome = await run(
        openPrivateFile({ actor: seed.student, documentId: file.id }).pipe(
          codeOf
        )
      );

      expect(outcome).toBe("CONFLICT");
    });
  });

  it("refuses a file on another student and writes one denial row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      const other = await seedOtherStudent(db, seed.programId);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
        })
      );

      const outcome = await run(
        openPrivateFile({ actor: other.actor, documentId: file.id }).pipe(
          codeOf
        )
      );

      expect(outcome).toBe("FORBIDDEN");

      const denials = await db.auditEvent.findMany({
        where: {
          action: "document.download",
          outcome: "denied",
          targetId: file.id,
        },
      });

      expect(denials).toHaveLength(1);
      expect(denials[0]?.reason).toBe("out of scope");
    });
  });

  it("answers not found for a document that holds no row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const outcome = await run(
        openPrivateFile({
          actor: seed.student,
          documentId: crypto.randomUUID(),
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    });
  });

  it("refuses an admitting adviser on a student profile file", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.profileId,
            ownerType: "student_profile",
            type: "resume",
          }),
        })
      );

      const outcome = await run(
        openPrivateFile({ actor: seed.adviserActor, documentId: file.id }).pipe(
          codeOf
        )
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });

  it("records a signed weekly report on a live placement and lets the adviser read it", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.placementId,
            ownerType: "placement",
            type: "weekly_report",
          }),
        })
      );

      const row = await db.document.findUnique({ where: { id: file.id } });
      expect(row?.ownerId).toBe(seed.placementId);
      expect(row?.type).toBe("weekly_report");

      const grant = await run(
        openPrivateFile({ actor: seed.adviserActor, documentId: file.id })
      );

      expect(grant.documentId).toBe(file.id);
    });
  });

  it("refuses a placement file from an adviser who does not hold the placement", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const file = await run(
        recordCheckedUpload({
          actor: seed.student,
          ...upload({
            ownerId: seed.placementId,
            ownerType: "placement",
            type: "weekly_report",
          }),
        })
      );

      const other = await createActor(db, {
        name: "Other Adviser",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const outcome = await run(
        openPrivateFile({ actor: other, documentId: file.id }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });
});
