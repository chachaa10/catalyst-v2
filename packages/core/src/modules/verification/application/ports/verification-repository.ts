import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { VerificationStatus } from "../../domain/case-policy";

export interface VerificationCaseRow {
  auditorId: string | null;
  companyName: string;
  decisionDate: string | null;
  id: string;
  programCode: string;
  status: VerificationStatus;
  termCode: string;
}

export interface VerificationCaseDetail extends VerificationCaseRow {
  companyId: string;
  decisionReason: string | null;
  programId: string;
  reopenedAt: string | null;
  reopenedById: string | null;
  termId: string;
}

export interface VerificationRepositoryShape {
  readonly getCase: (
    id: string
  ) => Effect.Effect<VerificationCaseDetail | null, AppError>;
  readonly listCases: (query: {
    search: string;
    status?: VerificationStatus;
  }) => Effect.Effect<VerificationCaseRow[], AppError>;
  readonly reopenCase: (input: {
    actorId: string;
    caseId: string;
    reason: string;
  }) => Effect.Effect<VerificationCaseDetail, AppError>;
}

export class VerificationRepository extends Context.Service<
  VerificationRepository,
  VerificationRepositoryShape
>()("catalyst-v2/verification/VerificationRepository") {}
