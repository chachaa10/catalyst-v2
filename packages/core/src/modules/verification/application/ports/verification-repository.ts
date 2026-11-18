import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { VerificationStatus } from "../../domain/case-policy";

export interface VerificationCaseRow {
  /** The whole days since the employer submitted the case. */
  ageDays: number;
  auditorId: string | null;
  auditorName: string | null;
  companyId: string;
  companyName: string;
  decisionDate: string | null;
  id: string;
  programCode: string;
  status: VerificationStatus;
  submittedAt: string | null;
  termCode: string;
}

/** One account that holds the auditor role. */
export interface AuditorOption {
  id: string;
  name: string;
}

export interface VerificationCaseDetail extends VerificationCaseRow {
  decisionReason: string | null;
  programId: string;
  reopenedAt: string | null;
  reopenedById: string | null;
  termId: string;
}

export interface VerificationRepositoryShape {
  readonly assignCase: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    caseId: string;
  }) => Effect.Effect<VerificationCaseDetail, AppError>;
  /** The term end closes each undecided case and returns the count. */
  readonly closeCasesForTerm: (
    termId: string
  ) => Effect.Effect<number, AppError>;
  readonly getCase: (
    input: { auditorId?: string },
    id: string
  ) => Effect.Effect<VerificationCaseDetail | null, AppError>;
  /** The accounts that the admin picks from at an assign. */
  readonly listAuditors: () => Effect.Effect<AuditorOption[], AppError>;
  readonly listCases: (query: {
    auditorId?: string;
    search: string;
    status?: VerificationStatus;
  }) => Effect.Effect<VerificationCaseRow[], AppError>;
  readonly reassignCase: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    caseId: string;
    reason: string;
  }) => Effect.Effect<VerificationCaseDetail, AppError>;
  readonly reopenCase: (input: {
    actorId: string;
    actorRole: string;
    caseId: string;
    reason: string;
  }) => Effect.Effect<VerificationCaseDetail, AppError>;
}

export class VerificationRepository extends Context.Service<
  VerificationRepository,
  VerificationRepositoryShape
>()("catalyst-v2/verification/VerificationRepository") {}
