import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  AuditFilter,
  AuditInput,
  AuditPage,
  AuditRow,
} from "../../domain/audit";

export interface AuditRepositoryShape {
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
  AuditRepositoryShape
>()("catalyst-v2/audit/AuditRepository") {}
