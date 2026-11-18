import type { Database } from "../../src/index";
import type { Prisma } from "../generated/client";
import {
  AccreditationStatus,
  CompanyDocumentStatus,
  CompanyStatus,
  DocumentType,
  MOAStatus,
  ScanStatus,
  VerificationStatus,
} from "../generated/client";
import { COMPANIES } from "./fixtures";
import type { Academics, CompanyView, SeedPeople } from "./types";
import { addDays, getOrThrow, newId } from "./utils";

const pdf = {
  declaredType: "application/pdf",
  detectedType: "application/pdf",
  ownerType: "company",
  scanResult: "No threats found.",
  scanStatus: ScanStatus.ready,
  sizeBytes: 148_000,
};

export const seedOrganizations = async (
  db: Database,
  people: SeedPeople,
  academics: Academics,
  companies: Map<string, CompanyView>,
  now: Date
): Promise<void> => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const companyDocumentRows: Prisma.CompanyDocumentCreateManyInput[] = [];
  const moaRows: Prisma.MOACreateManyInput[] = [];
  const caseRows: Prisma.VerificationCaseCreateManyInput[] = [];
  const caseDocumentRows: Prisma.VerificationCaseDocumentCreateManyInput[] = [];
  const accreditationRows: Prisma.AccreditationCreateManyInput[] = [];
  const documentIds = new Map<string, string>();
  const moaByCompany = new Map<string, string>();
  const moaDocumentByCompany = new Map<string, string>();

  for (const fixture of COMPANIES) {
    const company = getOrThrow(companies, fixture.key);
    const approved = fixture.status === CompanyStatus.approved;
    const licenseId = newId();

    documentIds.set(`${fixture.key}:business_license`, licenseId);
    documentRows.push({
      ...pdf,
      fileName: `${fixture.key}-business-license.pdf`,
      id: licenseId,
      ownerId: people.admin.id,
      storageKey: `seed/companies/${fixture.key}/business-license.pdf`,
      type: DocumentType.business_license,
      uploadedById: people.admin.id,
    });
    companyDocumentRows.push({
      companyId: company.id,
      documentId: licenseId,
      id: newId(),
      reviewedAt: approved ? addDays(now, -101) : null,
      reviewedById: approved ? people.admin.id : null,
      status: approved
        ? CompanyDocumentStatus.approved
        : CompanyDocumentStatus.pending,
      type: "business_license",
    });

    if (!approved) {
      continue;
    }

    const registrationId = newId();

    documentIds.set(`${fixture.key}:registration`, registrationId);
    documentRows.push({
      ...pdf,
      fileName: `${fixture.key}-registration.pdf`,
      id: registrationId,
      ownerId: people.admin.id,
      storageKey: `seed/companies/${fixture.key}/registration.pdf`,
      type: DocumentType.registration,
      uploadedById: people.admin.id,
    });
    companyDocumentRows.push({
      companyId: company.id,
      documentId: registrationId,
      id: newId(),
      reviewedAt: addDays(now, -101),
      reviewedById: people.admin.id,
      status: CompanyDocumentStatus.approved,
      type: "registration",
    });

    const moaDocumentId = newId();
    const moaId = newId();

    documentIds.set(`${fixture.key}:moa`, moaDocumentId);
    documentRows.push({
      ...pdf,
      fileName: `${fixture.key}-moa.pdf`,
      id: moaDocumentId,
      ownerId: people.admin.id,
      storageKey: `seed/companies/${fixture.key}/moa.pdf`,
      type: DocumentType.moa,
      uploadedById: people.admin.id,
    });
    moaRows.push({
      approvedAt: addDays(now, -102),
      approvedById: people.admin.id,
      companyId: company.id,
      documentId: moaDocumentId,
      endsAt: addDays(now, 265),
      id: moaId,
      rejectionReason: null,
      startsAt: addDays(now, -100),
      status: MOAStatus.active,
    });
    moaByCompany.set(fixture.key, moaId);
    moaDocumentByCompany.set(fixture.key, moaDocumentId);
  }

  await db.document.createMany({ data: documentRows });
  await db.companyDocument.createMany({ data: companyDocumentRows });
  await db.mOA.createMany({ data: moaRows });

  for (const fixture of COMPANIES) {
    const company = getOrThrow(companies, fixture.key);
    const approved = fixture.status === CompanyStatus.approved;

    for (const [index, programCode] of fixture.programCodes.entries()) {
      const program = getOrThrow(academics.programs, programCode);
      const auditor = people.auditors[index % people.auditors.length];

      if (!auditor) {
        throw new Error("Seed needs at least one auditor");
      }

      const id = newId();

      caseRows.push({
        auditorId: auditor.user.id,
        companyId: company.id,
        decidedAt: approved ? addDays(now, -103) : null,
        decisionReason: approved ? "All documents verified." : null,
        id,
        moaId: approved ? (moaByCompany.get(fixture.key) ?? null) : null,
        programId: program.id,
        status: approved
          ? VerificationStatus.approved
          : VerificationStatus.submitted,
        submittedAt: approved ? addDays(now, -105) : addDays(now, -5),
        termId: academics.term.id,
      });

      const attachments = [
        getOrThrow(documentIds, `${fixture.key}:business_license`),
      ];

      if (approved) {
        attachments.push(
          getOrThrow(documentIds, `${fixture.key}:registration`),
          getOrThrow(moaDocumentByCompany, fixture.key)
        );
        accreditationRows.push({
          caseId: id,
          endsAt: addDays(now, 275),
          id: newId(),
          startsAt: addDays(now, -90),
          status: AccreditationStatus.active,
        });
      }

      for (const documentId of attachments) {
        caseDocumentRows.push({ caseId: id, documentId });
      }
    }
  }

  await db.verificationCase.createMany({ data: caseRows });
  await db.verificationCaseDocument.createMany({ data: caseDocumentRows });
  await db.accreditation.createMany({ data: accreditationRows });
};
