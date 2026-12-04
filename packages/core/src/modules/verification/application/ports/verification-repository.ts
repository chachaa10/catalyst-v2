import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface VerificationCaseRow {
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

export interface VerificationRepositoryContract {
  readonly assignCase: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    caseId: string;
  }) => Effect.Effect<VerificationCaseDetail, AppError>;

  readonly closeCasesForTerm: (
    termId: string
  ) => Effect.Effect<number, AppError>;
  readonly getCase: (
    input: { auditorId?: string },
    id: string
  ) => Effect.Effect<VerificationCaseDetail | null, AppError>;

  readonly listAuditors: Effect.Effect<AuditorOption[], AppError>;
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
  VerificationRepositoryContract
>()("catalyst-v2/verification/VerificationRepository") {}
