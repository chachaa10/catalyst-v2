import type { AuditError } from "@core/modules/audit/application/audit-errors";
import type { AdminAuditVisibility } from "@core/modules/audit/domain/admin-audit";
import type {
  AuditFilter,
  AuditInput,
  AuditPage,
  AuditRow,
} from "@core/modules/audit/domain/audit";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AuditRepositoryContract {
  readonly append: (input: AuditInput) => Effect.Effect<AuditRow, AuditError>;
  readonly appendMany: (
    inputs: readonly AuditInput[]
  ) => Effect.Effect<AuditRow[], AuditError>;
  readonly list: (
    filter: AuditFilter & {
      adminVisibility?: AdminAuditVisibility;
      limit: number;
      page: number;
      allRows?: boolean;
    }
  ) => Effect.Effect<AuditPage, AuditError>;
  readonly forTarget: (input: {
    targetId: string;
    targetType: string;
  }) => Effect.Effect<AuditRow[], AuditError>;
  readonly archiveBefore: (cutoff: Date) => Effect.Effect<number, AuditError>;
}

export class AuditRepository extends Context.Service<
  AuditRepository,
  AuditRepositoryContract
>()("catalyst-v2/audit/AuditRepository") {}
