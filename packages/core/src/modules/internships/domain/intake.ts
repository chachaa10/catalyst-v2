import {
  companyEvidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/verification.public";
import type { EvidenceObligationFacts } from "@core/modules/verification/verification.public";

import { isPostingTakedownActive } from "./posting-policy";

const dayMs = 86_400_000;
const manilaOffsetMs = 8 * 3_600_000;

export const postingDeadlineCutoff = (deadline: Date) =>
  new Date(deadline.getTime() + 8 * dayMs - manilaOffsetMs);

export const postingIntakeLastDay = (deadline: Date) =>
  new Date(deadline.getTime() + 7 * dayMs).toISOString().slice(0, 10);

interface IntakeBranchFacts {
  readonly targetReachedAt?: Date | null;
  readonly keptOpenAt?: Date | null;
  readonly id: bigint;
  readonly closedAt: Date | null;
  readonly closeReason?: string | null;
}

export const targetCutoff = (branch: IntakeBranchFacts) =>
  branch.targetReachedAt && !branch.keptOpenAt
    ? postingDeadlineCutoff(
        new Date(
          Math.floor(
            (branch.targetReachedAt.getTime() + manilaOffsetMs) / dayMs
          ) * dayMs
        )
      )
    : null;

export const branchCutoff = (deadline: Date, branch: IntakeBranchFacts) => {
  const target = targetCutoff(branch);
  const shared = postingDeadlineCutoff(deadline);

  return target && target < shared ? target : shared;
};

export interface PostingIntakeFacts {
  readonly archivedAt: Date | null;
  readonly branches?: readonly IntakeBranchFacts[];
  readonly company: {
    readonly archivedAt: Date | null;
    readonly evidenceObligations?: readonly EvidenceObligationFacts[];
    readonly status: string;
    readonly suspendedAt: Date | null;
    readonly vacantAt?: Date | null;
  };
  readonly deadline: Date;
  readonly status: string;
  readonly reviewReason?: string | null;
  readonly takedownStatus?: string | null;
}

export const postingRestrictionForIntake = (
  posting: PostingIntakeFacts,
  now: Date
) => {
  const { company } = posting;

  if (isPostingTakedownActive(posting.takedownStatus)) {
    return "posting_taken_down";
  }

  if (company.archivedAt !== null) {
    return "company_unavailable";
  }

  if (company.suspendedAt !== null || company.status === "suspended") {
    return "company_suspended";
  }

  if (company.vacantAt !== null && company.vacantAt !== undefined) {
    return "company_vacant";
  }

  if (company.status !== "verified") {
    return "company_unverified";
  }

  if (
    companyEvidenceRestrictedAt(
      company.evidenceObligations ?? [],
      evidenceToday(now)
    )
  ) {
    return "evidence_restricted";
  }

  return null;
};

export const postingIntakeProblem = (
  posting: PostingIntakeFacts,
  now: Date,
  branchId?: string
) => {
  const restriction = postingRestrictionForIntake(posting, now);

  if (restriction !== null) {
    return restriction;
  }

  if (posting.archivedAt !== null) {
    return "posting_not_open";
  }

  const expired = now >= postingDeadlineCutoff(posting.deadline);

  if (posting.status === "closed" && posting.reviewReason === null && expired) {
    return "application_deadline_passed";
  }

  if (posting.status !== "published") {
    return "posting_not_open";
  }

  const branches = posting.branches ?? [];

  const selected =
    branchId === undefined
      ? branches
      : branches.filter((branch) => String(branch.id) === branchId);

  if (branchId !== undefined && selected.length === 0) {
    return "posting_not_open";
  }

  if (
    selected.length > 0 &&
    selected.every(
      (branch) =>
        branch.closedAt !== null &&
        branch.closeReason !== null &&
        branch.closeReason !== undefined
    )
  ) {
    return "posting_not_open";
  }

  if (expired) {
    return "application_deadline_passed";
  }

  if (
    selected.length > 0 &&
    selected.every(
      (branch) =>
        branch.closedAt !== null ||
        now >= branchCutoff(posting.deadline, branch)
    )
  ) {
    return "posting_not_open";
  }

  return null;
};
