import type { AuditInput } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import type { IdentityDatabaseReason } from "./identity-errors";
import { identityDatabaseError } from "./identity-errors";
import { DenialAuditWriter } from "./ports/denial-audit-writer";

export const recordIdentityAudits = (
  events: readonly AuditInput[],
  reason: IdentityDatabaseReason
) =>
  Effect.gen(function* recordIdentityAuditsEffect() {
    const writer = yield* DenialAuditWriter;

    yield* Effect.forEach(
      events,
      (event) =>
        writer
          .append(event)
          .pipe(
            Effect.mapError((cause) => identityDatabaseError(reason, cause))
          ),
      { discard: true }
    );
  });
