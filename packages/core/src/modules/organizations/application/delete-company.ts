import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { organizationsForbiddenError } from "./organizations-errors";

export const deleteCompany = Effect.fn("organizations.deleteCompany")(
  function* deleteCompany(input: { actor: Actor; companyId: string }) {
    if (input.actor.userId.trim().length === 0) {
      return yield* organizationsForbiddenError("company_deletion_not_allowed");
    }

    if (input.companyId.trim().length === 0) {
      return yield* organizationsForbiddenError("company_deletion_not_allowed");
    }

    return yield* organizationsForbiddenError("company_deletion_not_allowed");
  }
);
