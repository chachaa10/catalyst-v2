import type { Database } from "@catalyst-v2/db";
import type { CompanyDocumentType } from "@catalyst-v2/db/generated";
import type { RecruitmentSubmissionStatus } from "@core/modules/verification/domain/recruitment-review";
import { toBigIntId } from "@core/shared/keys";

export type ReviewClient = Pick<
  Database,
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
): RecruitmentSubmissionStatus | null => {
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

export const documentSubmissionStatus = (
  status: string
): RecruitmentSubmissionStatus => {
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
): RecruitmentSubmissionStatus | null => {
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

export const findCompanyBySlug = async (client: ReviewClient, slug: string) =>
  await client.company.findFirst({
    select: companyFactsSelect,
    where: { slug },
  });

export const findRepresentativeBySlug = async (
  client: ReviewClient,
  slug: string
) =>
  await client.companyRepresentative.findFirst({
    select: representativeFactsSelect,
    where: { slug },
  });

export const resolveRecruitmentSubject = async (
  client: ReviewClient,
  requestId: string
): Promise<RecruitmentSubject | null> => {
  const representative = await findRepresentativeBySlug(client, requestId);

  if (representative !== null) {
    const company = await client.company.findUnique({
      select: companyFactsSelect,
      where: { id: representative.companyId },
    });

    if (company !== null) {
      return { company, kind: "representative_authority", representative };
    }
  }

  const company = await findCompanyBySlug(client, requestId);

  if (company === null) {
    return null;
  }

  return { company, kind: "company_registration", representative: null };
};

export const latestCompanyDocument = async (
  client: ReviewClient,
  companyId: bigint,
  documentType: CompanyDocumentType
) =>
  await client.companyDocument.findFirst({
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
    const representative = await client.companyRepresentative.findFirst({
      orderBy: { createdAt: "asc" },
      select: representativeFactsSelect,
      where: { companyId: company.id, status: "active", userId: uid },
    });

    return { active: true, claimSlug: null, representative };
  }

  const representative = await client.companyRepresentative.findFirst({
    orderBy: { createdAt: "asc" },
    select: representativeFactsSelect,
    where: { companyId: company.id, status: "active", userId: uid },
  });

  if (representative !== null) {
    return { active: true, claimSlug: null, representative };
  }

  const claim = await client.employerClaim.findFirst({
    orderBy: { createdAt: "desc" },
    select: { slug: true },
    where: { claimantId: uid, companyId: company.id, status: "approved" },
  });

  return {
    active: claim !== null,
    claimSlug: claim?.slug ?? null,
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

  return reviewer?.name ?? null;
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

  return review?.reviewerId ?? null;
};
