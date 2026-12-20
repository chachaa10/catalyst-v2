import type { VerificationError } from "@core/modules/verification/application/verification-errors";
import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

export interface VerificationCaseRow {
  ageDays: number;
  company_managerId: string | null;
  company_managerName: string | null;
  companyId: string;
  companyName: string;
  decisionDate: string | null;
  id: string;
  programCode: string;
  status: VerificationStatus;
  submittedAt: string | null;
  termCode: string;
}

export interface CompanyManagerOption {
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
    company_managerId: string;
    caseId: string;
  }) => Effect.Effect<
    VerificationCaseDetail,
    VerificationError,
    TransactionService
  >;

  readonly closeCasesForTerm: (
    termId: string
  ) => Effect.Effect<number, VerificationError, TransactionService>;
  readonly getCase: (
    input: { company_managerId?: string },
    id: string
  ) => Effect.Effect<
    VerificationCaseDetail | null,
    VerificationError,
    TransactionService
  >;

  readonly listCompanyManagers: Effect.Effect<
    CompanyManagerOption[],
    VerificationError,
    TransactionService
  >;
  readonly listCases: (query: {
    company_managerId?: string;
    search: string;
    status?: VerificationStatus;
  }) => Effect.Effect<
    VerificationCaseRow[],
    VerificationError,
    TransactionService
  >;
  readonly reassignCase: (input: {
    actorId: string;
    actorRole: string;
    company_managerId: string;
    caseId: string;
    reason: string;
  }) => Effect.Effect<
    VerificationCaseDetail,
    VerificationError,
    TransactionService
  >;
  readonly reopenCase: (input: {
    actorId: string;
    actorRole: string;
    caseId: string;
    reason: string;
  }) => Effect.Effect<
    VerificationCaseDetail,
    VerificationError,
    TransactionService
  >;
}

export class VerificationRepository extends Context.Service<
  VerificationRepository,
  VerificationRepositoryContract
>()("catalyst-v2/verification/VerificationRepository") {}
