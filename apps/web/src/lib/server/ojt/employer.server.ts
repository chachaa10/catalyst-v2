import { openPrivateFile } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  findMatchingCompany,
  getCompany,
  listCompanies,
  listCompanyPlacements as listCompanyPlacementsCore,
  listOwnMemberships,
  requestMembership,
  resubmitCompany,
  signupEmployer,
} from "@catalyst-v2/core/organizations";
import type { CompanyDetail } from "@catalyst-v2/core/organizations";
import {
  listReviewRequests,
  readRecruitmentClearance,
  recruitmentReviewKindLabels,
  submitCompanyRegistrationEvidence,
  submitRepresentativeEvidence,
} from "@catalyst-v2/core/verification";
import type {
  RecruitmentClearance,
  RecruitmentSubmissionStatus,
} from "@catalyst-v2/core/verification";

import type {
  CompanyCheckView,
  CompanyEvidenceRow,
  CompanyStatus,
  CompanyView,
} from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

export const employerFileHref = (documentId: string) =>
  `/employer/files/${documentId}`;

const toCompanyStatus = (input: {
  company: CompanyDetail | null;
  registration: RecruitmentSubmissionStatus | null;
}) => {
  if (input.company?.status === "suspended") {
    return "suspended";
  }

  if (input.registration === "approved") {
    return "verified";
  }

  if (input.registration === "rejected") {
    return "rejected";
  }

  if (input.registration === "returned") {
    return "returned";
  }

  if (input.registration === "in_review") {
    return "pending";
  }

  return "unverified";
};

const toMembershipStatus = (clearance: RecruitmentClearance) => {
  if (clearance.representativeReview === "approved") {
    return "active";
  }

  if (clearance.representativeReview === "rejected") {
    return "revoked";
  }

  if (clearance.membershipActive) {
    return "pending";
  }

  return "none";
};

const toRepresentativeStatus = (clearance: RecruitmentClearance) => {
  if (clearance.representativeReview === "approved") {
    return "verified";
  }

  if (clearance.representativeReview === "rejected") {
    return "rejected";
  }

  return clearance.representativeReview === "returned" ? "returned" : "pending";
};

const blockedReason = (input: {
  company: CompanyDetail | null;
  clearance: RecruitmentClearance;
  companyStatus: CompanyStatus;
  representativeStatus: CompanyView["representativeStatus"];
}) => {
  if (input.companyStatus === "suspended") {
    return "The school suspended recruitment for this company. Live placements continue.";
  }

  if (input.clearance.companyReview !== "approved") {
    return "The Company Auditor has not approved the company registration. You cannot publish a posting yet.";
  }

  if (input.clearance.representativeReview !== "approved") {
    return input.representativeStatus === "rejected"
      ? "The Company Auditor rejected your access to this company. Ask the school which evidence to send."
      : "The Company Auditor has not approved your access to this company. You cannot publish a posting yet.";
  }

  return null;
};

type CheckKind = CompanyCheckView["key"];

const isCheckState = (value: string): value is CompanyCheckView["state"] =>
  value === "missing" ||
  value === "in_review" ||
  value === "returned" ||
  value === "approved" ||
  value === "rejected";

const checkOf = (
  rows: readonly {
    auditorName: string | null;
    createdAt: string;
    decisionReason: string | null;
    kind: string;
    latestStatus: string | null;
    submittedAt: string | null;
  }[],
  kind: CheckKind
) => {
  const rowsOfKind = rows
    .filter((row) => row.kind === kind)
    .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt));

  const [latest] = rowsOfKind.slice(-1);

  return {
    key: kind,
    label: recruitmentReviewKindLabels[kind],
    ownerName: latest?.auditorName ?? null,
    reason: latest?.decisionReason ?? null,
    state:
      latest !== undefined &&
      latest.latestStatus !== null &&
      isCheckState(latest.latestStatus)
        ? latest.latestStatus
        : "missing",
    submittedAt: latest?.submittedAt ?? null,
  };
};

export const getOwnCompany: (
  input: ActorInput
) => Promise<OjtResult<CompanyView>> = async (input) => {
  const companyId =
    input.actor.scopeType === "company" ? input.actor.scopeId : null;

  if (companyId === null || companyId === "") {
    return {
      failure: {
        code: "VALIDATION",
        message:
          "The account holds no company scope yet. Add the company details below.",
      },
      ok: false,
    };
  }

  const company: OjtResult<CompanyDetail | null> = await runOjt(
    getCompany({ actor: input.actor, companyId })
  );

  if (!company.ok) {
    return company;
  }

  if (company.value === null) {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "The company details are not on record.",
      },
      ok: false,
    };
  }

  const [clearance, requests] = await Promise.all([
    runOjt(readRecruitmentClearance({ companyId, userId: input.actor.userId })),
    runOjt(listReviewRequests({ actor: input.actor })),
  ]);

  if (!clearance.ok) {
    return clearance;
  }

  if (!requests.ok) {
    return requests;
  }

  const companyStatus = toCompanyStatus({
    company: company.value,
    registration: clearance.value.companyReview,
  });

  const representativeStatus = toRepresentativeStatus(clearance.value);

  const blocked = blockedReason({
    clearance: clearance.value,
    company: company.value,
    companyStatus,
    representativeStatus,
  });

  const evidence: CompanyEvidenceRow[] = [];

  return {
    ok: true,
    value: {
      address: company.value.address,
      blockedReason: blocked,
      canRecruit: blocked === null,
      checks: [
        checkOf(requests.value, "company_registration"),
        checkOf(requests.value, "representative_authority"),
      ],
      contactEmail: company.value.contactEmail,
      evidence,
      id: company.value.id,
      membershipStatus: toMembershipStatus(clearance.value),
      name: company.value.name,
      representativeStatus,
      status: companyStatus,
    },
  };
};

export interface OwnCompanySave {
  duplicateCompanyName: string | null;
  result: OjtResult<null>;
}

export const saveOwnCompany = async (input: {
  actor: Actor;
  address: string;
  contactEmail: string;
  name: string;
}) => {
  const companyId =
    input.actor.scopeType === "company" ? input.actor.scopeId : null;

  const profile = {
    address: input.address,
    contactEmail: input.contactEmail,
    contactName: input.name,
    description: null,
    industry: "",
    name: input.name,
    website: null,
  };

  if (companyId === null || companyId === "") {
    const held = await runOjt(
      findMatchingCompany({
        actor: input.actor,
        address: input.address,
        name: input.name,
      })
    );

    if (!held.ok) {
      return { duplicateCompanyName: null, result: held };
    }

    if (held.value) {
      return {
        duplicateCompanyName: held.value.name,
        result: {
          failure: {
            code: "CONFLICT",
            message: `The school already holds ${held.value.name} at that address. Ask to join it instead of adding a second record.`,
          },
          ok: false,
        },
      };
    }
  }

  const result =
    companyId !== null && companyId !== ""
      ? await runOjt(
          resubmitCompany({
            actor: input.actor,
            company: profile,
            companyId,
          })
        )
      : await runOjt(signupEmployer({ actor: input.actor, company: profile }));

  return {
    duplicateCompanyName: null,
    result: result.ok ? { ok: true, value: null } : result,
  };
};

export const requestCompanyMembership = async (input: {
  actor: Actor;
  actorName: string;
  companyName: string;
}) => {
  const name = input.companyName.trim();

  if (name.length < 2) {
    return {
      failure: { code: "VALIDATION", message: "Enter the company name." },
      ok: false,
    };
  }

  const companies = await runOjt(
    listCompanies({ actor: input.actor, search: name })
  );

  if (!companies.ok) {
    return companies;
  }

  const exact = companies.value.find(
    (row) => row.name.trim().toLowerCase() === name.toLowerCase()
  );

  if (!exact) {
    return {
      failure: {
        code: "NOT_FOUND",
        message:
          "No company matches that name. Ask the school for the exact company name.",
      },
      ok: false,
    };
  }

  const result = await runOjt(
    requestMembership({
      actor: input.actor,
      actorName: input.actorName,
      companyId: exact.id,
    })
  );

  return result.ok ? { ok: true, value: null } : result;
};

export const listOwnMembershipRequests = async (input: ActorInput) =>
  await runOjt(listOwnMemberships({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            companyName: row.companyName,
            decidedAt: row.decidedAt,
            id: row.id,
            reason: row.reason,
            requestedAt: row.requestedAt,
            status: row.status,
          })),
        }
      : result
  );

export const uploadRegistrationEvidence = async (input: {
  actor: Actor;
  file: UploadedFile;
}) => {
  const stored = await runOjt<{ documentId: string }, unknown>(
    storePrivateUpload({
      actor: input.actor,
      file: input.file,
      ownerType: "company",
      type: "registration",
    })
  );

  if (!stored.ok) {
    return stored;
  }

  const submitted = await runOjt(
    submitCompanyRegistrationEvidence({
      actor: input.actor,
      documentIds: [stored.value.documentId],
    })
  );

  return submitted.ok ? { ok: true, value: null } : submitted;
};

export const uploadRepresentativeEvidence = async (input: {
  actor: Actor;
  file: UploadedFile;
}) => {
  const stored = await runOjt<{ documentId: string }, unknown>(
    storePrivateUpload({
      actor: input.actor,
      file: input.file,
      ownerType: "company",
      type: "representative_authority",
    })
  );

  if (!stored.ok) {
    return stored;
  }

  const submitted = await runOjt(
    submitRepresentativeEvidence({
      actor: input.actor,
      documentIds: [stored.value.documentId],
    })
  );

  return submitted.ok ? { ok: true, value: null } : submitted;
};

export interface PrivateFileGrantView {
  fileName: string;
  storageKey: string;
}

export const readEmployerFile = async (input: {
  actor: Actor;
  documentId: string;
}) =>
  await runOjt(
    openPrivateFile({ actor: input.actor, documentId: input.documentId })
  ).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            fileName: result.value.fileName,
            storageKey: result.value.storageKey,
          },
        }
      : result
  );

export const readCompanyEvidence = async (input: {
  actor: Actor;
  documentId: string;
}) => await readEmployerFile(input);

export const readApplicantFile = async (input: {
  actor: Actor;
  applicationId: string;
  documentId: string;
}) => await readEmployerFile(input);

export const listCompanyPlacements = async (input: {
  actor: Actor;
  search: string;
}) =>
  await runOjt(
    listCompanyPlacementsCore({ actor: input.actor, search: input.search })
  ).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            companyName: row.companyName,
            endsAt: row.endsAt,
            id: row.id,
            programCode: row.programCode,
            startedAt: row.startedAt,
            status: row.status,
            studentName: row.studentName,
            supervisorName: row.supervisorName,
            yearLevel: row.yearLevel,
          })),
        }
      : result
  );
