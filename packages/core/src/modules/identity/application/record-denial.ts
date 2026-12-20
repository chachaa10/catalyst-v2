import {
  AuditRepository,
  recordAuditEvent,
} from "@core/modules/audit/audit.public";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { Effect, Option } from "effect";

import { identityDatabaseError } from "./identity-errors";

export const createDenialAuditWriter = () => ({
  append: (input: AuditInput) =>
    Effect.gen(function* appendDenialEffect() {
      const current = yield* Effect.serviceOption(AuditRepository);

      if (Option.isNone(current)) {
        return yield* Effect.die("AuditRepository unavailable");
      }

      return yield* recordAuditEvent(input).pipe(
        Effect.provideService(AuditRepository, current.value),
        Effect.mapError((cause) =>
          identityDatabaseError("could_not_write_the_denial_row", cause)
        ),
        Effect.asVoid
      );
    }),
});
