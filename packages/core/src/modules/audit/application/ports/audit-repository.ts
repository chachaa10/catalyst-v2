import type {
  AuditFilter,
  AuditInput,
  AuditPage,
  AuditRow,
} from "@core/modules/audit/domain/audit";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AuditRepositoryContract {
  readonly append: (input: AuditInput) => Effect.Effect<AuditRow, AppError>;
  readonly list: (
    filter: AuditFilter & { limit: number; page: number }
  ) => Effect.Effect<AuditPage, AppError>;
  readonly forTarget: (input: {
    targetId: string;
    targetType: string;
  }) => Effect.Effect<AuditRow[], AppError>;
  readonly archiveBefore: (cutoff: Date) => Effect.Effect<number, AppError>;
}

export class AuditRepository extends Context.Service<
  AuditRepository,
  AuditRepositoryContract
>()("catalyst-v2/audit/AuditRepository") {}
