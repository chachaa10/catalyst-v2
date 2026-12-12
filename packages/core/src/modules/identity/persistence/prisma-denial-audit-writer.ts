import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { DenialAuditWriter } from "@core/modules/identity/application/ports/denial-audit-writer";
import { databaseError } from "@core/shared/errors";
import { Effect } from "effect";

export const createPrismaDenialAuditWriter = (db: Pick<Database, "auditLog">) =>
  ({
    append: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not write the denial row."),
        try: async () => {
          await appendAuditRow(db, input);
        },
      }),
  }) satisfies DenialAuditWriter["Service"];
