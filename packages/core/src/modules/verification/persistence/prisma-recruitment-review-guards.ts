import type { Database } from "@catalyst-v2/db";
import type { CompanyDocumentType } from "@catalyst-v2/db/generated";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result } from "effect";
import type { Schema } from "effect";

import {
  companyDocumentRowSchema,
  companyFactsSchema,
  latestReviewerIdRowSchema,
  nameRowSchema,
  representativeFactsSchema,
  slugRowSchema,
} from "./verification-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

export type ReviewClient = Pick<
  Database,
  | "auditLog"
  | "company"
  | "companyDocument"
  | "companyRepresentative"
  | "companyVerificationReview"
  | "employerClaim"
  | "file"
  | "user"
>;

export interface CompanyFacts {
  archivedAt: Date | null;
  assignedManagerId: bigint | null;
  createdAt: Date;
  employerUserId: bigint | null;
  id: bigint;
  registrationNumber: string | null;
  registeredName: string;
  slug: string;
  status: string;
  statusReason: string | null;
  submittedById: bigint | null;
  suspendedAt: Date | null;
  vacantAt: Date | null;
  updatedAt: Date;
  verifiedAt: Date | null;
  verifiedById: bigint | null;
}

export interface RepresentativeFacts {
  companyId: bigint;
  createdAt: Date;
  email: string;
  fullName: string;
  id: bigint;
  isAuthorizedRepresentative: boolean;
  slug: string;
  status: string;
  updatedAt: Date;
  userId: bigint | null;
}

export const companyFactsSelect = {
  archivedAt: true,
  assignedManagerId: true,
  createdAt: true,
  employerUserId: true,
  id: true,
  registrationNumber: true,
  registeredName: true,
  slug: true,
  status: true,
  statusReason: true,
  submittedById: true,
  suspendedAt: true,
  vacantAt: true,
  updatedAt: true,
  verifiedAt: true,
  verifiedById: true,
} as const;

export const representativeFactsSelect = {
  companyId: true,
  createdAt: true,
  email: true,
  fullName: true,
  id: true,
  isAuthorizedRepresentative: true,
  slug: true,
  status: true,
  updatedAt: true,
  userId: true,
} as const;

export const companySubmissionStatus = (
  company: Pick<CompanyFacts, "status" | "verifiedAt">
) => {
  if (company.status === "verified") {
    return "approved";
  }

  if (company.status === "rejected") {
    return "rejected";
  }

  if (company.status === "needs_revision") {
    return "returned";
  }

  if (company.status === "pending_verification") {
    return "in_review";
  }

  if (company.status === "suspended") {
    return company.verifiedAt === null ? "rejected" : "approved";
  }

  return null;
};

export const companyClosed = (
  company: Pick<CompanyFacts, "status" | "verifiedAt">
) => {
  const status = companySubmissionStatus(company);

  return status === "approved" || status === "rejected";
};

export const documentSubmissionStatus = (status: string) => {
  if (status === "accepted") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "superseded") {
    return "returned";
  }

  return "in_review";
};

export const representativeSubmissionStatus = (
  representative: Pick<
    RepresentativeFacts,
    "isAuthorizedRepresentative" | "status"
  >,
  proofStatus: string | null
) => {
  if (representative.status !== "active") {
    return "rejected";
  }

  if (proofStatus === "accepted") {
    return "approved";
  }

  if (proofStatus === "rejected") {
    return "rejected";
  }

  if (representative.isAuthorizedRepresentative) {
    return "approved";
  }

  if (proofStatus === "superseded") {
    return "returned";
  }

  if (proofStatus === "submitted") {
    return "in_review";
  }

  return null;
};

export type RecruitmentSubject =
  | {
      company: CompanyFacts;
      kind: "company_registration";
      representative: null;
    }
  | {
      company: CompanyFacts;
      kind: "representative_authority";
      representative: RepresentativeFacts;
    };

export const findCompanyBySlug = async (client: ReviewClient, slug: string) => {
  const row = await client.company.findFirst({
    select: companyFactsSelect,
    where: { slug },
  });

  return row === null ? null : decode(companyFactsSchema, row);
};

export const findRepresentativeBySlug = async (
  client: ReviewClient,
  slug: string
) => {
  const row = await client.companyRepresentative.findFirst({
    select: representativeFactsSelect,
    where: { slug },
  });

  return row === null ? null : decode(representativeFactsSchema, row);
};

export const resolveRecruitmentSubject = async (
  client: ReviewClient,
  requestId: string
) => {
  const representative = await findRepresentativeBySlug(client, requestId);

  if (representative !== null) {
    const companyRow = await client.company.findUnique({
      select: companyFactsSelect,
      where: { id: representative.companyId },
    });

    if (companyRow !== null) {
      const company = decode(companyFactsSchema, companyRow);

      return {
        company,
        kind: "representative_authority",
        representative,
      } satisfies RecruitmentSubject;
    }
  }

  const company = await findCompanyBySlug(client, requestId);

  if (company === null) {
    return null;
  }

  return {
    company,
    kind: "company_registration",
    representative: null,
  } satisfies RecruitmentSubject;
};

export const latestCompanyDocument = async (
  client: ReviewClient,
  companyId: bigint,
  documentType: CompanyDocumentType
) => {
  const row = await client.companyDocument.findFirst({
    orderBy: { versionNo: "desc" },
    select: {
      fileId: true,
      id: true,
      reviewFeedback: true,
      slug: true,
      status: true,
      updatedAt: true,
      versionNo: true,
    },
    where: { companyId, documentType },
  });

  return row === null ? null : decode(companyDocumentRowSchema, row);
};

export const latestProofStatus = async (
  client: ReviewClient,
  companyId: bigint
) => {
  const proof = await latestCompanyDocument(
    client,
    companyId,
    "proof_of_authority"
  );

  return proof?.status ?? null;
};

export const maxVersionNo = async (
  client: ReviewClient,
  companyId: bigint,
  documentType: CompanyDocumentType
) => {
  const latest = await latestCompanyDocument(client, companyId, documentType);

  return latest?.versionNo ?? 0;
};

export interface MembershipFacts {
  active: boolean;
  claimSlug: string | null;
  representative: RepresentativeFacts | null;
}

export const membershipFor = async (
  client: ReviewClient,
  company: CompanyFacts,
  userId: string | null
) => {
  const uid = toBigIntId(userId);

  if (uid === null) {
    return { active: false, claimSlug: null, representative: null };
  }

  if (company.employerUserId === uid) {
    const representativeRow = await client.companyRepresentative.findFirst({
      orderBy: { createdAt: "asc" },
      select: representativeFactsSelect,
      where: { companyId: company.id, status: "active", userId: uid },
    });

    return {
      active: true,
      claimSlug: null,
      representative:
        representativeRow === null
          ? null
          : decode(representativeFactsSchema, representativeRow),
    };
  }

  const representativeRow = await client.companyRepresentative.findFirst({
    orderBy: { createdAt: "asc" },
    select: representativeFactsSelect,
    where: { companyId: company.id, status: "active", userId: uid },
  });

  if (representativeRow !== null) {
    return {
      active: true,
      claimSlug: null,
      representative: decode(representativeFactsSchema, representativeRow),
    };
  }

  const claim = await client.employerClaim.findFirst({
    orderBy: { createdAt: "desc" },
    select: { slug: true },
    where: { claimantId: uid, companyId: company.id, status: "approved" },
  });

  return {
    active: claim !== null,
    claimSlug: claim === null ? null : decode(slugRowSchema, claim).slug,
    representative: null,
  };
};

export const reviewerNameFor = async (
  client: ReviewClient,
  reviewerId: bigint | null
) => {
  if (reviewerId === null) {
    return null;
  }

  const reviewer = await client.user.findUnique({
    select: { name: true },
    where: { id: reviewerId },
  });

  return reviewer === null ? null : decode(nameRowSchema, reviewer).name;
};

export const latestReviewerId = async (
  client: ReviewClient,
  companyId: bigint
) => {
  const review = await client.companyVerificationReview.findFirst({
    orderBy: { createdAt: "desc" },
    select: { reviewerId: true },
    where: { companyId },
  });

  return review === null
    ? null
    : decode(latestReviewerIdRowSchema, review).reviewerId;
};
