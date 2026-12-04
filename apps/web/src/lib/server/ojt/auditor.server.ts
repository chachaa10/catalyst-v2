import type { Actor } from "@catalyst-v2/core/identity";
import {
  claimReviewRequest as claimRequest,
  decideReviewRequest as decideRequest,
  declareReviewConflict,
  listReviewRequests,
  readAuditorReviewDetail,
  readAuditorReviewEvidence,
  recruitmentReviewKindLabels,
} from "@catalyst-v2/core/verification";
import type {
  AuditorReviewDetail,
  RecruitmentDecision,
  RecruitmentReviewRow,
  RecruitmentSubmissionStatus,
} from "@catalyst-v2/core/verification";
import { Effect } from "effect";

import type { CompanyEvidenceRow } from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";

interface ReviewInput {
  actor: Actor;
  caseId: string;
}

const toQueueRow = (row: RecruitmentReviewRow, actor: Actor) => ({
  auditorName: row.auditorName,
  claimedByMe: row.auditorId === actor.userId,
  companyName: row.companyName,
  id: row.id,
  kind: row.kind === "company_registration" ? "company" : "representative",
  kindLabel: recruitmentReviewKindLabels[row.kind],
  latestRevision: row.latestRevision,
  status: row.latestStatus ?? "draft",
  submittedAt: row.submittedAt ?? row.createdAt,
});

const evidenceStatus: Record<
  RecruitmentSubmissionStatus,
  CompanyEvidenceRow["status"]
> = {
  approved: "verified",
  in_review: "pending",
  rejected: "rejected",
  returned: "returned",
};

const decision: Record<
  "approved" | "rejected" | "returned",
  RecruitmentDecision
> = {
  approved: "approve",
  rejected: "reject",
  returned: "return",
};

const toDetail = (detail: AuditorReviewDetail, actor: Actor) => {
  const { row } = detail;

  return {
    ...toQueueRow(row, actor),
    canClaim: row.auditorId === null && row.closedAt === null,
    canDecide:
      row.auditorId === actor.userId &&
      row.closedAt === null &&
      row.latestStatus === "in_review",
    canDeclareConflict: row.closedAt === null,
    evidence: detail.evidence.map((evidence) => ({
      file: {
        fileName: evidence.fileName,
        href: `/auditor/queue/${encodeURIComponent(row.id)}/evidence/${encodeURIComponent(evidence.id)}`,
        sizeBytes: evidence.sizeBytes,
      },
      label: `Revision ${evidence.revision}`,
      returnReason: null,
      status: evidenceStatus[evidence.status],
    })),
    history: detail.history.map((event) => ({
      ...event,
      actorName: event.actorName ?? "Account not available",
    })),
    legalName: detail.legalName,
    registrationNumber: row.registrationNumber,
    representativeEmail: detail.representativeEmail,
    representativeName: detail.representativeName ?? "Not stated",
  };
};

export const listAuditorQueue = async ({
  actor,
  search,
}: {
  actor: Actor;
  search: string;
}) => {
  const filter = search.toLocaleLowerCase("en-PH");

  return await runOjt(
    listReviewRequests({ actor, openOnly: true }).pipe(
      Effect.map((rows) =>
        rows
          .filter(({ companyName }) =>
            companyName.toLocaleLowerCase("en-PH").includes(filter)
          )
          .map((row) => toQueueRow(row, actor))
      )
    )
  );
};

export const getReviewRequest = async ({ actor, caseId }: ReviewInput) =>
  await runOjt(
    readAuditorReviewDetail({ actor, requestId: caseId }).pipe(
      Effect.map((detail: AuditorReviewDetail) => toDetail(detail, actor))
    )
  );

export const claimReviewRequest = async ({ actor, caseId }: ReviewInput) =>
  await runOjt(
    claimRequest({ actor, requestId: caseId }).pipe(Effect.as(null))
  );

export const decideReviewRequest = async (
  input: ReviewInput & {
    decision: keyof typeof decision;
    expectedRevision: number;
    reason: string;
  }
) =>
  await runOjt(
    decideRequest({
      actor: input.actor,
      decision: decision[input.decision],
      expectedRevision: input.expectedRevision,
      reason: input.reason,
      requestId: input.caseId,
    }).pipe(Effect.as(null))
  );

export const declareConflict = async ({ actor, caseId }: ReviewInput) =>
  await runOjt(
    declareReviewConflict({ actor, requestId: caseId }).pipe(Effect.as(null))
  );

export const readEvidenceFile = async ({
  actor,
  caseId,
  documentId,
}: ReviewInput & { documentId: string }) =>
  await runOjt(
    readAuditorReviewEvidence({ actor, documentId, requestId: caseId })
  );
