import type { Database } from "@db/index";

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
import { COMPANIES } from "./seed.fixture";
import type { Academics, CompanyView, ProgramView, SeedPeople } from "./types";
import { addDays, getOrThrow, newId } from "./utils";

const pdf = {
  declaredType: "application/pdf",
  detectedType: "application/pdf",
  ownerType: "company",
  scanResult: "No threats found.",
  scanStatus: ScanStatus.ready,
  sizeBytes: 148_000,
};

type CompanyFixture = (typeof COMPANIES)[number];

interface OrganizationState {
  accreditationRows: Prisma.AccreditationCreateManyInput[];
  caseDocumentRows: Prisma.VerificationCaseDocumentCreateManyInput[];
  caseRows: Prisma.VerificationCaseCreateManyInput[];
  companyDocumentRows: Prisma.CompanyDocumentCreateManyInput[];
  documentIds: Map<string, string>;
  documentRows: Prisma.DocumentCreateManyInput[];
  moaByCompany: Map<string, string>;
  moaDocumentByCompany: Map<string, string>;
  moaRows: Prisma.MOACreateManyInput[];
}

const addCompanyDocuments = (
  state: OrganizationState,
  fixture: CompanyFixture,
  company: CompanyView,
  people: SeedPeople,
  now: Date
) => {
  const approved = fixture.status === CompanyStatus.approved;
  const licenseId = newId();

  state.documentIds.set(`${fixture.key}:business_license`, licenseId);
  state.documentRows.push({
    ...pdf,
    fileName: `${fixture.key}-business-license.pdf`,
    id: licenseId,
    ownerId: people.admin.id,
    storageKey: `seed/companies/${fixture.key}/business-license.pdf`,
    type: DocumentType.business_license,
    uploadedById: people.admin.id,
  });
  state.companyDocumentRows.push({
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
    return;
  }

  const registrationId = newId();

  state.documentIds.set(`${fixture.key}:registration`, registrationId);
  state.documentRows.push({
    ...pdf,
    fileName: `${fixture.key}-registration.pdf`,
    id: registrationId,
    ownerId: people.admin.id,
    storageKey: `seed/companies/${fixture.key}/registration.pdf`,
    type: DocumentType.registration,
    uploadedById: people.admin.id,
  });
  state.companyDocumentRows.push({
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

  state.documentIds.set(`${fixture.key}:moa`, moaDocumentId);
  state.documentRows.push({
    ...pdf,
    fileName: `${fixture.key}-moa.pdf`,
    id: moaDocumentId,
    ownerId: people.admin.id,
    storageKey: `seed/companies/${fixture.key}/moa.pdf`,
    type: DocumentType.moa,
    uploadedById: people.admin.id,
  });
  state.moaRows.push({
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
  state.moaByCompany.set(fixture.key, moaId);
  state.moaDocumentByCompany.set(fixture.key, moaDocumentId);
};

const addProgramCase = (input: {
  academics: Academics;
  approved: boolean;
  auditor: SeedPeople["auditors"][number];
  company: CompanyView;
  fixture: CompanyFixture;
  now: Date;
  program: ProgramView;
  state: OrganizationState;
}) => {
  const {
    academics,
    approved,
    auditor,
    company,
    fixture,
    now,
    program,
    state,
  } = input;

  const id = newId();

  state.caseRows.push({
    auditorId: auditor.user.id,
    companyId: company.id,
    decidedAt: approved ? addDays(now, -103) : null,
    decisionReason: approved ? "All documents verified." : null,
    id,
    moaId: approved ? (state.moaByCompany.get(fixture.key) ?? null) : null,
    programId: program.id,
    status: approved
      ? VerificationStatus.approved
      : VerificationStatus.submitted,
    submittedAt: approved ? addDays(now, -105) : addDays(now, -5),
    termId: academics.term.id,
  });

  const attachments = [
    getOrThrow(state.documentIds, `${fixture.key}:business_license`),
  ];

  if (approved) {
    attachments.push(
      getOrThrow(state.documentIds, `${fixture.key}:registration`),
      getOrThrow(state.moaDocumentByCompany, fixture.key)
    );
    state.accreditationRows.push({
      caseId: id,
      endsAt: addDays(now, 275),
      id: newId(),
      startsAt: addDays(now, -90),
      status: AccreditationStatus.active,
    });
  }

  for (const documentId of attachments) {
    state.caseDocumentRows.push({ caseId: id, documentId });
  }
};

const addVerificationCases = (
  state: OrganizationState,
  fixture: CompanyFixture,
  company: CompanyView,
  people: SeedPeople,
  academics: Academics,
  now: Date
) => {
  const approved = fixture.status === CompanyStatus.approved;

  for (const [index, programCode] of fixture.programCodes.entries()) {
    const program = getOrThrow(academics.programs, programCode);
    const auditor = people.auditors[index % people.auditors.length];

    if (!auditor) {
      throw new Error("Seed needs at least one auditor");
    }

    addProgramCase({
      academics,
      approved,
      auditor,
      company,
      fixture,
      now,
      program,
      state,
    });
  }
};

export const seedOrganizations = async (
  db: Database,
  people: SeedPeople,
  academics: Academics,
  companies: Map<string, CompanyView>,
  now: Date
) => {
  const state: OrganizationState = {
    accreditationRows: [],
    caseDocumentRows: [],
    caseRows: [],
    companyDocumentRows: [],
    documentIds: new Map<string, string>(),
    documentRows: [],
    moaByCompany: new Map<string, string>(),
    moaDocumentByCompany: new Map<string, string>(),
    moaRows: [],
  };

  for (const fixture of COMPANIES) {
    const company = getOrThrow(companies, fixture.key);

    addCompanyDocuments(state, fixture, company, people, now);
  }

  await db.document.createMany({ data: state.documentRows });
  await db.companyDocument.createMany({ data: state.companyDocumentRows });
  await db.mOA.createMany({ data: state.moaRows });

  for (const fixture of COMPANIES) {
    const company = getOrThrow(companies, fixture.key);

    addVerificationCases(state, fixture, company, people, academics, now);
  }

  await db.verificationCase.createMany({ data: state.caseRows });
  await db.verificationCaseDocument.createMany({
    data: state.caseDocumentRows,
  });
  await db.accreditation.createMany({ data: state.accreditationRows });
};
