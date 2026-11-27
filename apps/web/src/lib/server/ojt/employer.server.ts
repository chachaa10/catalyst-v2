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
  CompanyPlacementView,
  CompanyStatus,
  CompanyView,
  MembershipStatus,
  OwnMembershipView,
} from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

/**
 * The Employer adapter for the company record.
 *
 * Two separate checks decide whether the account may recruit in Catalyst:
 * the company registration, and the authority of the person who acts for it.
 * The core owns both checks. This adapter reads the state and submits the
 * evidence. It never decides a check, and it holds no school decision.
 */

/** The own company file download route. The core grants the read by document. */
export const employerFileHref = (documentId: string) =>
  `/employer/files/${documentId}`;

/** The company identity state from the registration review. */
const toCompanyStatus = (input: {
  company: CompanyDetail | null;
  registration: RecruitmentSubmissionStatus | null;
}): CompanyStatus => {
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

const toMembershipStatus = (
  clearance: RecruitmentClearance
): MembershipStatus => {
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

const toRepresentativeStatus = (
  clearance: RecruitmentClearance
): CompanyView["representativeStatus"] => {
  if (clearance.representativeReview === "approved") {
    return "verified";
  }
  if (clearance.representativeReview === "rejected") {
    return "rejected";
  }
  return clearance.representativeReview === "returned" ? "returned" : "pending";
};

/** The reason that keeps recruitment closed, in the order the core checks it. */
const blockedReason = (input: {
  company: CompanyDetail | null;
  clearance: RecruitmentClearance;
  companyStatus: CompanyStatus;
  representativeStatus: CompanyView["representativeStatus"];
}): string | null => {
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

/**
 * The newest request of one check.
 * The screen reads the reason and the decision owner from it, so the two
 * checks never borrow each other's state.
 */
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
): CompanyCheckView => {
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
      (latest?.latestStatus as CompanyCheckView["state"] | null) ?? "missing",
    submittedAt: latest?.submittedAt ?? null,
  };
};

/**
 * core: organizations.getCompany({ actor, companyId: actor.scopeId })
 * core: verification.readRecruitmentClearance({ companyId, userId })
 * core: verification.listReviewRequests({ actor })
 *
 * The company row and the two review states come together, so the screen
 * never says "approved" from one check alone.
 */
export const getOwnCompany = async (
  input: ActorInput
): Promise<OjtResult<CompanyView>> => {
  const companyId =
    input.actor.scopeType === "company" ? input.actor.scopeId : null;

  if (!companyId) {
    return {
      failure: {
        code: "VALIDATION",
        message:
          "The account holds no company scope yet. Add the company details below.",
      },
      ok: false,
    };
  }

  const company = await runOjt(getCompany({ actor: input.actor, companyId }));

  if (!company.ok) {
    return company;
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

  /**
   * The company read holds no document list, so the screen names the two
   * checks and the reason. It never shows a file row it cannot open.
   */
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
  /** The company that already holds this name and address, if any. */
  duplicateCompanyName: string | null;
  result: OjtResult<null>;
}

/**
 * core: organizations.findMatchingCompany({ actor, name, address }) before a
 * new company. BR-024 blocks a second record for one company, so the screen
 * sends the employer to the existing one.
 * core: organizations.resubmitCompany({ actor, companyId, company }) for an
 * existing company. organizations.signupEmployer({ actor, company }) when the
 * account holds no company yet.
 */
export const saveOwnCompany = async (input: {
  actor: Actor;
  address: string;
  contactEmail: string;
  name: string;
}): Promise<OwnCompanySave> => {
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

  if (!companyId) {
    // The rule lives in the core. The screen needs the existing name to
    // offer the join, so the adapter reads the match first.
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

  const result = companyId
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

/**
 * core: organizations.listCompanies({ actor, search }) to resolve the company
 * id, then organizations.requestMembership({ actor, actorName, companyId }).
 *
 * The request grants nothing. The Admin decides, and a second request for the
 * same company answers with the pending row instead of a second write.
 */
export const requestCompanyMembership = async (input: {
  actor: Actor;
  actorName: string;
  companyName: string;
}): Promise<OjtResult<null>> => {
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

/** core: organizations.listOwnMemberships({ actor }) */
export const listOwnMembershipRequests = (
  input: ActorInput
): Promise<OjtResult<OwnMembershipView[]>> =>
  runOjt(listOwnMemberships({ actor: input.actor })).then((result) =>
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

/**
 * core: documents.authorizePrivateUpload({ ownerType: "company",
 * type: "registration" }), then
 * verification.submitCompanyRegistrationEvidence({ actor, documentIds })
 */
export const uploadRegistrationEvidence = async (input: {
  actor: Actor;
  file: UploadedFile;
}): Promise<OjtResult<null>> => {
  const stored = await runOjt(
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

/**
 * core: documents.authorizePrivateUpload({ ownerType: "company",
 * type: "representative_authority" }), then
 * verification.submitRepresentativeEvidence({ actor, documentIds })
 */
export const uploadRepresentativeEvidence = async (input: {
  actor: Actor;
  file: UploadedFile;
}): Promise<OjtResult<null>> => {
  const stored = await runOjt(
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

/**
 * core: documents.openPrivateFile({ actor, documentId })
 * One route serves the company evidence and the applicant files, because the
 * core scope check decides what this account may open.
 */
export const readEmployerFile = (input: {
  actor: Actor;
  documentId: string;
}): Promise<OjtResult<PrivateFileGrantView>> =>
  runOjt(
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

/** core: documents.openPrivateFile({ actor, documentId }) */
export const readCompanyEvidence = (input: {
  actor: Actor;
  documentId: string;
}): Promise<OjtResult<PrivateFileGrantView>> => readEmployerFile(input);

/**
 * core: documents.openPrivateFile({ actor, documentId }) for the resume or the
 * endorsement. The core allows an applicant file only for the own company with
 * a live consent, and it writes the read audit row.
 */
export const readApplicantFile = (input: {
  actor: Actor;
  applicationId: string;
  documentId: string;
}): Promise<OjtResult<PrivateFileGrantView>> => readEmployerFile(input);

/**
 * core: organizations.listCompanyPlacements({ actor, search })
 * Nine narrow fields. No student email, no student ID, no file, no hours.
 */
export const listCompanyPlacements = (input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<CompanyPlacementView[]>> =>
  runOjt(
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
