import { appendAuditRow } from "@core/modules/audit/audit.public";
import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type { DenialAuditWriter } from "@core/modules/identity/application/ports/denial-audit-writer";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

const createDenialAuditWriterFor = (db: DatabaseClient) => ({
  append: (input: Parameters<DenialAuditWriter["Service"]["append"]>[0]) =>
    Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_write_the_denial_row"),
      try: async () => {
        await appendAuditRow(db, input);
      },
    }),
});

export const createPrismaDenialAuditWriter = () => ({
  append: (input: Parameters<DenialAuditWriter["Service"]["append"]>[0]) =>
    withActiveDatabase((db) => createDenialAuditWriterFor(db).append(input)),
});
