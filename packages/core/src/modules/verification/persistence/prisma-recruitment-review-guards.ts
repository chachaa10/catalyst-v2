import type { Database } from "@catalyst-v2/db";

import { conflictError } from "../../../shared/errors";

type ReviewClient = Pick<Database, "recruitmentReviewRequest">;

export const attachAuditor = async (
  db: ReviewClient,
  input: { auditorId: string; requestId: string }
): Promise<void> => {
  const assignedAt = new Date();
  const result = await db.recruitmentReviewRequest.updateMany({
    data: { assignedAt, auditorId: input.auditorId },
    where: {
      auditorId: null,
      closedAt: null,
      conflicts: { none: { auditorId: input.auditorId } },
      id: input.requestId,
    },
  });
  if (result.count !== 1) {
    throw conflictError("The auditor cannot claim this request.");
  }
};

/** Hold the request row until the review transaction ends. */
export const holdReview = async (
  db: ReviewClient,
  input: {
    auditorId: string;
    message: string;
    requestId: string;
    unclaimed: boolean;
  }
): Promise<void> => {
  const result = await db.recruitmentReviewRequest.updateMany({
    data: { updatedAt: new Date() },
    where: {
      closedAt: null,
      conflicts: { none: { auditorId: input.auditorId } },
      id: input.requestId,
      OR: input.unclaimed
        ? [{ auditorId: input.auditorId }, { auditorId: null }]
        : [{ auditorId: input.auditorId }],
    },
  });
  if (result.count !== 1) {
    throw conflictError(input.message);
  }
};
