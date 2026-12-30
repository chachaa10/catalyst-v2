import {
  FileStorage,
  authorizeStoredFileDownload,
  checkStoredFileAccess,
  openPrivateFile,
  storeCompanyLogo,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const makeUser = async (
  db: Database,
  institutionId: string,
  slug: string,
  role: "adviser" | "auditor" | "company_representative" | "student"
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
  storageKey: string,
  overrides: {
    scanStatus?: "clean" | "infected" | "pending";
    visibility?: "private" | "public";
  } = {}
) =>
  await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: "document.pdf",
      scanStatus: overrides.scanStatus ?? "clean",
      sizeBytes: 1024n,
      slug: storageKey.replaceAll("/", "-"),
      storageKey,
      uploadedById,
      visibility: overrides.visibility ?? "private",
    },
  });

const addRepresentative = async (
  db: Database,
  input: {
    authorized?: boolean;
    companyId: bigint;
    status?: "active" | "replaced";
    slug: string;
    user: { email: string; id: bigint; name: string };
  }
) =>
  await db.companyRepresentative.create({
    data: {
      companyId: input.companyId,
      email: input.user.email,
      fullName: input.user.name,
      isAuthorizedRepresentative: input.authorized ?? true,
      slug: input.slug,
      status: input.status ?? "active",
      userId: input.user.id,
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

      const representativeRow = await addRepresentative(db, {
        companyId: company.id,
        slug: "file-representative-member",
        user: representative,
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

      const representativeActor = actorOf(
        representative,
        "company_representative",
        company.slug,
        "company"
      );

      const representativeAccess = await run(
        authorizeStoredFileDownload({
          actor: representativeActor,
          grantRole: "company_representative",
          grantUserId: String(representative.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      const representativeCheck = await run(
        checkStoredFileAccess({
          actor: representativeActor,
          storageKey: "files/2026/12/company-evidence",
        })
      );

      const representativeOpen = await run(
        outcomeOf(
          openPrivateFile({
            actor: representativeActor,
            documentId: file.slug,
          })
        )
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

      await db.companyRepresentative.update({
        data: { isAuthorizedRepresentative: false },
        where: { id: representativeRow.id },
      });

      const unauthorizedAccess = await run(
        authorizeStoredFileDownload({
          actor: representativeActor,
          grantRole: "company_representative",
          grantUserId: String(representative.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      await db.companyRepresentative.update({
        data: { isAuthorizedRepresentative: true, status: "replaced" },
        where: { id: representativeRow.id },
      });

      const replacedAccess = await run(
        authorizeStoredFileDownload({
          actor: representativeActor,
          grantRole: "company_representative",
          grantUserId: String(representative.id),
          storageKey: "files/2026/12/company-evidence",
        })
      );

      await db.companyRepresentative.update({
        data: { status: "active" },
        where: { id: representativeRow.id },
      });
      await db.company.update({
        data: { employerUserId: null },
        where: { id: company.id },
      });

      const withoutMembershipAccess = await run(
        authorizeStoredFileDownload({
          actor: representativeActor,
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
        representativeCheck,
        representativeOpen: representativeOpen.code,
        replacedAccess,
        unauthorizedAccess,
        withoutMembershipAccess,
      }).toStrictEqual({
        actorlessAccess: "not_found",
        anonymousAccess: "not_found",
        auditorAccess: "not_found",
        representativeAccess: "allow",
        representativeCheck: true,
        representativeOpen: "ok",
        replacedAccess: "not_found",
        unauthorizedAccess: "not_found",
        withoutMembershipAccess: "not_found",
      });
    });
  });

  it("denies unbound grants for private files and allows only public company logos", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const owner = await makeUser(
        db,
        institutionId,
        "file-public-owner",
        "student"
      );

      const privateFile = await createFile(
        db,
        owner.id,
        "files/2026/12/private-file"
      );

      const logoFile = await createFile(
        db,
        owner.id,
        "files/2026/12/public-company-logo",
        { visibility: "public" }
      );

      const orphanPublicFile = await createFile(
        db,
        owner.id,
        "files/2026/12/orphan-public-file",
        { visibility: "public" }
      );

      await db.company.create({
        data: {
          address: "Manila",
          contactEmail: "logo@file-access.test",
          contactPhone: "12345",
          industry: "Technology",
          institutionId: BigInt(institutionId),
          logoFileId: logoFile.id,
          registeredName: "Public Logo Company",
          slug: "public-logo-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      const unbound = async (storageKey: string) =>
        await run(
          authorizeStoredFileDownload({
            actor: null,
            grantRole: undefined,
            grantUserId: undefined,
            storageKey,
          })
        );

      const privateAccess = await unbound(privateFile.storageKey);
      const missingAccess = await unbound("files/2026/12/missing-public-file");
      const logoAccess = await unbound(logoFile.storageKey);
      const orphanAccess = await unbound(orphanPublicFile.storageKey);

      await db.file.update({
        data: { scanStatus: "infected" },
        where: { id: logoFile.id },
      });

      const infectedLogoAccess = await unbound(logoFile.storageKey);

      expect({
        infectedLogoAccess,
        logoAccess,
        missingAccess,
        orphanAccess,
        privateAccess,
      }).toStrictEqual({
        infectedLogoAccess: "not_found",
        logoAccess: "allow",
        missingAccess: "not_found",
        orphanAccess: "not_found",
        privateAccess: "not_found",
      });
    });
  });

  it("fails closed for missing and infected role-bound files", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const owner = await makeUser(
        db,
        institutionId,
        "file-infected-owner",
        "student"
      );

      const infectedFile = await createFile(
        db,
        owner.id,
        "files/2026/12/infected-file",
        { scanStatus: "infected" }
      );

      const actor = actorOf(owner, "student", institutionId, "institution");

      const infectedDownload = await run(
        authorizeStoredFileDownload({
          actor,
          grantRole: "student",
          grantUserId: String(owner.id),
          storageKey: infectedFile.storageKey,
        })
      );

      const infectedAccess = await run(
        checkStoredFileAccess({
          actor,
          storageKey: infectedFile.storageKey,
        })
      );

      const infectedOpen = await run(
        outcomeOf(openPrivateFile({ actor, documentId: infectedFile.slug }))
      );

      const missingDownload = await run(
        authorizeStoredFileDownload({
          actor,
          grantRole: "student",
          grantUserId: String(owner.id),
          storageKey: "files/2026/12/missing-file",
        })
      );

      const missingAccess = await run(
        checkStoredFileAccess({
          actor,
          storageKey: "files/2026/12/missing-file",
        })
      );

      const missingOpen = await run(
        outcomeOf(
          openPrivateFile({ actor, documentId: "files-2026-12-missing-file" })
        )
      );

      expect({
        infectedAccess,
        infectedDownload,
        infectedOpen: infectedOpen.code,
        missingAccess,
        missingDownload,
        missingOpen: missingOpen.code,
      }).toStrictEqual({
        infectedAccess: false,
        infectedDownload: "not_found",
        infectedOpen: "CONFLICT",
        missingAccess: false,
        missingDownload: "not_found",
        missingOpen: "NOT_FOUND",
      });
    });
  });

  it("restricts representative access to current authority evidence and internal records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const representative = await makeUser(
        db,
        institutionId,
        "file-current-representative",
        "company_representative"
      );

      const former = await makeUser(
        db,
        institutionId,
        "file-former-representative",
        "company_representative"
      );

      const student = await makeUser(
        db,
        institutionId,
        "file-external-student",
        "student"
      );

      const company = await db.company.create({
        data: {
          address: "Manila",
          contactEmail: representative.email,
          contactPhone: "12345",
          employerUserId: representative.id,
          industry: "Technology",
          institutionId: BigInt(institutionId),
          registeredName: "Authority Access Company",
          slug: "authority-access-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      await addRepresentative(db, {
        companyId: company.id,
        slug: "file-current-representative-member",
        user: representative,
      });

      const registrationFile = await createFile(
        db,
        representative.id,
        "files/2026/12/authority-registration"
      );

      const oldAuthorityFile = await createFile(
        db,
        former.id,
        "files/2026/12/former-authority"
      );

      const ownAuthorityFile = await createFile(
        db,
        representative.id,
        "files/2026/12/current-authority"
      );

      await db.companyDocument.createMany({
        data: [
          {
            companyId: company.id,
            documentType: "registration",
            fileId: registrationFile.id,
            slug: "authority-registration-document",
            status: "accepted",
          },
          {
            companyId: company.id,
            documentType: "proof_of_authority",
            fileId: oldAuthorityFile.id,
            slug: "former-authority-document",
            status: "superseded",
          },
          {
            companyId: company.id,
            documentType: "proof_of_authority",
            fileId: ownAuthorityFile.id,
            slug: "current-authority-document",
            status: "accepted",
          },
        ],
      });

      const externalProofFile = await createFile(
        db,
        student.id,
        "files/2026/12/external-proof"
      );

      await db.externalPlacementRequest.create({
        data: {
          companyId: company.id,
          positionTitle: "External Intern",
          proofOfAcceptanceFileId: externalProofFile.id,
          slug: "authority-external-request",
          status: "confirmed",
          studentId: student.id,
        },
      });

      const actor = actorOf(
        representative,
        "company_representative",
        company.slug,
        "company"
      );

      const access = async (storageKey: string) =>
        await run(
          authorizeStoredFileDownload({
            actor,
            grantRole: actor.role,
            grantUserId: actor.userId,
            storageKey,
          })
        );

      const registrationAccess = await access(registrationFile.storageKey);
      const ownAuthorityAccess = await access(ownAuthorityFile.storageKey);
      const oldAuthorityAccess = await access(oldAuthorityFile.storageKey);
      const externalAccess = await access(externalProofFile.storageKey);

      const rep = await makeUser(
        db,
        institutionId,
        "file-no-membership-rep",
        "company_representative"
      );

      const noMembershipCompany = await db.company.create({
        data: {
          address: "Cebu",
          contactEmail: rep.email,
          contactPhone: "12345",
          employerUserId: rep.id,
          industry: "Retail",
          institutionId: BigInt(institutionId),
          registeredName: "No Membership Company",
          slug: "no-membership-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      const noMembershipFile = await createFile(
        db,
        rep.id,
        "files/2026/12/no-membership-document"
      );

      await db.companyDocument.create({
        data: {
          companyId: noMembershipCompany.id,
          documentType: "registration",
          fileId: noMembershipFile.id,
          slug: "no-membership-document",
          status: "submitted",
        },
      });

      const noMembershipAccess = await run(
        authorizeStoredFileDownload({
          actor: actorOf(
            rep,
            "company_representative",
            noMembershipCompany.slug,
            "company"
          ),
          grantRole: "company_representative",
          grantUserId: String(rep.id),
          storageKey: noMembershipFile.storageKey,
        })
      );

      expect({
        externalAccess,
        noMembershipAccess,
        oldAuthorityAccess,
        ownAuthorityAccess,
        registrationAccess,
      }).toStrictEqual({
        externalAccess: "not_found",
        noMembershipAccess: "not_found",
        oldAuthorityAccess: "not_found",
        ownAuthorityAccess: "allow",
        registrationAccess: "allow",
      });
    });
  });

  it("restricts representative access to active application documents and current offers", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const representative = await makeUser(
        db,
        institutionId,
        "file-offer-representative",
        "company_representative"
      );

      const student = await makeUser(
        db,
        institutionId,
        "file-offer-student",
        "student"
      );

      const offerStudent = await makeUser(
        db,
        institutionId,
        "file-offer-student-two",
        "student"
      );

      const company = await db.company.create({
        data: {
          address: "Manila",
          contactEmail: representative.email,
          contactPhone: "12345",
          employerUserId: representative.id,
          industry: "Technology",
          institutionId: BigInt(institutionId),
          registeredName: "Offer Access Company",
          slug: "offer-access-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      await addRepresentative(db, {
        companyId: company.id,
        slug: "file-offer-representative-member",
        user: representative,
      });

      const posting = await db.posting.create({
        data: {
          availableSlots: 2,
          companyId: company.id,
          createdById: representative.id,
          deadline: new Date("2027-01-01"),
          description: "Training role",
          location: "Manila",
          positionTitle: "Intern",
          slug: "offer-access-posting",
          status: "published",
          workArrangement: "onsite",
        },
      });

      const resumeFile = await createFile(
        db,
        student.id,
        "files/2026/12/application-resume"
      );

      const application = await db.application.create({
        data: {
          postingId: posting.id,
          resumeFileId: resumeFile.id,
          slug: "offer-access-application",
          status: "submitted",
          studentId: student.id,
        },
      });

      const offerApplication = await db.application.create({
        data: {
          postingId: posting.id,
          slug: "offer-access-offer-application",
          status: "offered",
          studentId: offerStudent.id,
        },
      });

      const replacedPdf = await createFile(
        db,
        representative.id,
        "files/2026/12/replaced-offer-pdf"
      );

      const currentPdf = await createFile(
        db,
        representative.id,
        "files/2026/12/current-offer-pdf"
      );

      const replacedOffer = await db.offer.create({
        data: {
          applicationId: offerApplication.id,
          companyPdfFileId: replacedPdf.id,
          offeredById: representative.id,
          slug: "offer-access-replaced",
          status: "withdrawn",
        },
      });

      await db.offer.create({
        data: {
          applicationId: offerApplication.id,
          companyPdfFileId: currentPdf.id,
          offeredById: representative.id,
          previousOfferId: replacedOffer.id,
          slug: "offer-access-current",
          status: "pending",
        },
      });

      const actor = actorOf(
        representative,
        "company_representative",
        company.slug,
        "company"
      );

      const access = async (storageKey: string) =>
        await run(
          authorizeStoredFileDownload({
            actor,
            grantRole: actor.role,
            grantUserId: actor.userId,
            storageKey,
          })
        );

      const activeDocumentAccess = await access(resumeFile.storageKey);
      const replacedOfferAccess = await access(replacedPdf.storageKey);
      const currentOfferAccess = await access(currentPdf.storageKey);

      await db.application.update({
        data: { status: "rejected" },
        where: { id: application.id },
      });
      const rejectedDocumentAccess = await access(resumeFile.storageKey);

      await db.application.update({
        data: { status: "withdrawn" },
        where: { id: application.id },
      });
      const withdrawnDocumentAccess = await access(resumeFile.storageKey);

      await db.application.update({
        data: { status: "closed" },
        where: { id: application.id },
      });
      const closedDocumentAccess = await access(resumeFile.storageKey);

      await db.application.update({
        data: { status: "rejected" },
        where: { id: offerApplication.id },
      });

      const revokedOfferAccess = await access(currentPdf.storageKey);

      expect({
        activeDocumentAccess,
        closedDocumentAccess,
        currentOfferAccess,
        rejectedDocumentAccess,
        replacedOfferAccess,
        revokedOfferAccess,
        withdrawnDocumentAccess,
      }).toStrictEqual({
        activeDocumentAccess: "allow",
        closedDocumentAccess: "not_found",
        currentOfferAccess: "allow",
        rejectedDocumentAccess: "not_found",
        replacedOfferAccess: "not_found",
        revokedOfferAccess: "not_found",
        withdrawnDocumentAccess: "not_found",
      });
    });
  });

  it("restricts company logo storage to the active authorized representative of that company", async () => {
    const uploads: string[] = [];

    const storage = Layer.succeed(
      FileStorage,
      FileStorage.of({
        delete: () => Effect.void,
        downloadLink: () => Effect.succeed("/files/test"),
        upload: (input) =>
          Effect.sync(() => {
            uploads.push(input.key);
          }),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { institutionId } = await seedAdmin(db);

        const repA = await makeUser(
          db,
          institutionId,
          "logo-rep-a",
          "company_representative"
        );

        const repB = await makeUser(
          db,
          institutionId,
          "logo-rep-b",
          "company_representative"
        );

        const student = await makeUser(
          db,
          institutionId,
          "logo-student",
          "student"
        );

        const adviser = await makeUser(
          db,
          institutionId,
          "logo-adviser",
          "adviser"
        );

        const companyA = await db.company.create({
          data: {
            address: "Manila",
            contactEmail: repA.email,
            contactPhone: "12345",
            employerUserId: repA.id,
            industry: "Technology",
            institutionId: BigInt(institutionId),
            registeredName: "Logo Company A",
            slug: "logo-company-a",
            source: "employer_registered",
            status: "verified",
          },
        });

        const companyB = await db.company.create({
          data: {
            address: "Cebu",
            contactEmail: repB.email,
            contactPhone: "12345",
            employerUserId: repB.id,
            industry: "Retail",
            institutionId: BigInt(institutionId),
            registeredName: "Logo Company B",
            slug: "logo-company-b",
            source: "employer_registered",
            status: "verified",
          },
        });

        const repARow = await addRepresentative(db, {
          companyId: companyA.id,
          slug: "logo-rep-a-member",
          user: repA,
        });

        await addRepresentative(db, {
          companyId: companyB.id,
          slug: "logo-rep-b-member",
          user: repB,
        });

        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

        const logoInput = (actor: Actor, companyId: string) => ({
          actor,
          bytes,
          companyId,
          fileName: "logo.jpg",
          mimeType: "image/jpeg",
          sizeBytes: bytes.byteLength,
        });

        const repAActor = actorOf(
          repA,
          "company_representative",
          companyA.slug,
          "company"
        );

        const repBActor = actorOf(
          repB,
          "company_representative",
          companyB.slug,
          "company"
        );

        const beforeCount = await db.file.count();

        const studentOutcome = await run(
          outcomeOf(
            storeCompanyLogo(
              logoInput(
                actorOf(student, "student", institutionId, "institution"),
                companyA.slug
              )
            )
          )
        );

        const adviserOutcome = await run(
          outcomeOf(
            storeCompanyLogo(
              logoInput(
                actorOf(adviser, "adviser", institutionId, "institution"),
                companyA.slug
              )
            )
          )
        );

        const otherRepOutcome = await run(
          outcomeOf(storeCompanyLogo(logoInput(repBActor, companyA.slug)))
        );

        const wrongScopeOutcome = await run(
          outcomeOf(storeCompanyLogo(logoInput(repAActor, companyB.slug)))
        );

        await db.companyRepresentative.update({
          data: { isAuthorizedRepresentative: false },
          where: { id: repARow.id },
        });

        const unauthorizedOutcome = await run(
          outcomeOf(storeCompanyLogo(logoInput(repAActor, companyA.slug)))
        );

        await db.companyRepresentative.update({
          data: { isAuthorizedRepresentative: true, status: "replaced" },
          where: { id: repARow.id },
        });

        const replacedOutcome = await run(
          outcomeOf(storeCompanyLogo(logoInput(repAActor, companyA.slug)))
        );

        const afterDeniedCount = await db.file.count();
        const deniedUploads = uploads.length;

        await db.companyRepresentative.update({
          data: { status: "active" },
          where: { id: repARow.id },
        });

        const stored = await run(
          storeCompanyLogo(logoInput(repAActor, companyA.slug))
        );

        const companyAfter = await db.company.findUniqueOrThrow({
          where: { id: companyA.id },
        });

        const logoFile = await db.file.findUniqueOrThrow({
          where: { slug: stored.slug },
        });

        expect({
          adviserOutcome: adviserOutcome.code,
          afterDeniedCount,
          companyLogoBound: companyAfter.logoFileId === logoFile.id,
          deniedUploads,
          logoVisibility: logoFile.visibility,
          otherRepOutcome: otherRepOutcome.code,
          replacedOutcome: replacedOutcome.code,
          storedId: stored.id,
          studentOutcome: studentOutcome.code,
          unauthorizedOutcome: unauthorizedOutcome.code,
          uploads: uploads.length,
          wrongScopeOutcome: wrongScopeOutcome.code,
        }).toStrictEqual({
          adviserOutcome: "FORBIDDEN",
          afterDeniedCount: beforeCount,
          companyLogoBound: true,
          deniedUploads: 0,
          logoVisibility: "public",
          otherRepOutcome: "FORBIDDEN",
          replacedOutcome: "FORBIDDEN",
          storedId: String(logoFile.id),
          studentOutcome: "FORBIDDEN",
          unauthorizedOutcome: "FORBIDDEN",
          uploads: 1,
          wrongScopeOutcome: "FORBIDDEN",
        });
      },
      { fileStorage: storage }
    );
  });

  it("denies replaced representatives access to non-application thread attachments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const representative = await makeUser(
        db,
        institutionId,
        "thread-rep",
        "company_representative"
      );

      const student = await makeUser(
        db,
        institutionId,
        "thread-student",
        "student"
      );

      const company = await db.company.create({
        data: {
          address: "Manila",
          contactEmail: representative.email,
          contactPhone: "12345",
          employerUserId: representative.id,
          industry: "Technology",
          institutionId: BigInt(institutionId),
          registeredName: "Thread Company",
          slug: "thread-company",
          source: "employer_registered",
          status: "verified",
        },
      });

      const representativeRow = await addRepresentative(db, {
        companyId: company.id,
        slug: "thread-rep-member",
        user: representative,
      });

      const correction = await db.accountCorrectionRequest.create({
        data: {
          proposedChanges: { name: "Corrected" },
          reason: "Update account details",
          requesterId: representative.id,
          targetUserId: student.id,
          recordVersion: 1,
          slug: "thread-account-correction",
        },
      });

      const thread = await db.communicationThread.create({
        data: {
          createdById: representative.id,
          slug: "thread-account-correction-thread",
          subjectId: correction.id,
          subjectType: "account_correction",
          threadParticipants: {
            create: [{ userId: representative.id }],
          },
        },
      });

      const message = await db.threadMessage.create({
        data: {
          body: "Attached correction evidence",
          senderId: representative.id,
          slug: "thread-account-correction-message",
          threadId: thread.id,
        },
      });

      const attachment = await createFile(
        db,
        representative.id,
        "files/2026/12/thread-account-correction"
      );

      await db.threadMessageFile.create({
        data: { fileId: attachment.id, messageId: message.id },
      });

      const actor = actorOf(
        representative,
        "company_representative",
        company.slug,
        "company"
      );

      const before = await run(
        authorizeStoredFileDownload({
          actor,
          grantRole: actor.role,
          grantUserId: actor.userId,
          storageKey: attachment.storageKey,
        })
      );

      await db.companyRepresentative.update({
        data: { isAuthorizedRepresentative: false, status: "replaced" },
        where: { id: representativeRow.id },
      });

      const after = await run(
        authorizeStoredFileDownload({
          actor,
          grantRole: actor.role,
          grantUserId: actor.userId,
          storageKey: attachment.storageKey,
        })
      );

      const afterAccess = await run(
        checkStoredFileAccess({ actor, storageKey: attachment.storageKey })
      );

      const afterOpen = await run(
        outcomeOf(openPrivateFile({ actor, documentId: attachment.slug }))
      );

      expect({
        after,
        afterAccess,
        afterOpen: afterOpen.code,
        before,
      }).toStrictEqual({
        after: "not_found",
        afterAccess: false,
        afterOpen: "FORBIDDEN",
        before: "allow",
      });
    });
  });
});
