import { authorizeStoredFileDownload } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const makeUser = async (
  db: Database,
  institutionId: string,
  slug: string,
  role: "auditor" | "company_representative" | "student"
) =>
  await db.user.create({
    data: {
      email: `${slug}@file-access.test`,
      givenName: "File",
      institutionId: BigInt(institutionId),
      name: slug,
      role,
      slug,
      status: "active",
      surname: "Access",
    },
  });

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string | null,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const createFile = async (
  db: Database,
  uploadedById: bigint,
  storageKey: string
) =>
  await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: "document.pdf",
      scanStatus: "clean",
      sizeBytes: 1024n,
      slug: storageKey.replaceAll("/", "-"),
      storageKey,
      uploadedById,
    },
  });

describe("stored file download access", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("allows an owner student upload and denies another student", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const owner = await makeUser(db, institutionId, "file-owner", "student");
      const other = await makeUser(db, institutionId, "file-other", "student");

      await createFile(db, owner.id, "files/2026/12/student-upload");

      const ownerAccess = await run(
        authorizeStoredFileDownload({
          actor: actorOf(owner, "student", institutionId, "institution"),
          grantRole: "student",
          grantUserId: String(owner.id),
          storageKey: "files/2026/12/student-upload",
        })
      );

      const otherAccess = await run(
        authorizeStoredFileDownload({
          actor: actorOf(other, "student", institutionId, "institution"),
          grantRole: "student",
          grantUserId: String(other.id),
          storageKey: "files/2026/12/student-upload",
        })
      );

      expect({ otherAccess, ownerAccess }).toStrictEqual({
        otherAccess: "not_found",
        ownerAccess: "allow",
      });
    });
  });

  it("allows the company representative for company evidence and denies anonymous or auditor grants", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const representative = await makeUser(
        db,
        institutionId,
        "file-representative",
        "company_representative"
      );

      const auditor = await makeUser(
        db,
        institutionId,
        "file-auditor",
        "auditor"
      );

      const company = await db.company.create({
        data: {
          address: "Manila",
          contactEmail: representative.email,
          contactPhone: "12345",
          employerUserId: representative.id,
          industry: "Technology",
          institutionId: BigInt(institutionId),
          registeredName: "File Access Company",
          slug: "file-access-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      const file = await createFile(
        db,
        representative.id,
        "files/2026/12/company-evidence"
      );

      await db.companyDocument.create({
        data: {
          companyId: company.id,
          documentType: "registration",
          fileId: file.id,
          slug: "file-access-company-registration",
          status: "submitted",
          versionNo: 1,
        },
      });

      const representativeAccess = await run(
        authorizeStoredFileDownload({
          actor: actorOf(
            representative,
            "company_representative",
            company.slug,
            "company"
          ),
          grantRole: "company_representative",
          grantUserId: String(representative.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      const anonymousAccess = await run(
        authorizeStoredFileDownload({
          actor: null,
          grantRole: undefined,
          grantUserId: undefined,
          storageKey: "files/2026/12/company-evidence",
        })
      );

      const auditorAccess = await run(
        authorizeStoredFileDownload({
          actor: actorOf(auditor, "auditor", institutionId, "institution"),
          grantRole: "auditor",
          grantUserId: String(auditor.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      const actorlessAccess = await run(
        authorizeStoredFileDownload({
          actor: null,
          grantRole: "company_representative",
          grantUserId: String(representative.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      expect({
        actorlessAccess,
        anonymousAccess,
        auditorAccess,
        representativeAccess,
      }).toStrictEqual({
        actorlessAccess: "not_found",
        anonymousAccess: "not_found",
        auditorAccess: "not_found",
        representativeAccess: "allow",
      });
    });
  });

  it("allows anonymous access to a non-evidence stored file", async () => {
    await withTestDatabase(async ({ run }) => {
      const access = await run(
        authorizeStoredFileDownload({
          actor: null,
          grantRole: undefined,
          grantUserId: undefined,
          storageKey: "files/2026/12/public-file",
        })
      );

      expect(access).toBe("allow");
    });
  });
});
