import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";
import { authorizeVerification } from "./transaction";
import {
  verificationForbiddenError,
  verificationNotFoundError,
} from "./verification-errors";

export const getCase = Effect.fn("verification.getCase")(
  function* getCase(input: { actor: Actor; caseId: string }) {
    yield* authorizeVerification({
      action: "read",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });

    if (
      input.actor.role !== "auditor" &&
      input.actor.role !== "company_representative"
    ) {
      return yield* verificationForbiddenError("action_not_allowed");
    }

    const repository = yield* VerificationRepository;

    const company_managerId =
      input.actor.role === "auditor" ? input.actor.userId : undefined;

    const query: Parameters<typeof repository.getCase>[0] = {};

    if (company_managerId !== undefined) {
      query.company_managerId = company_managerId;
    }

    const row = yield* repository.getCase(query, input.caseId);

    if (row === null) {
      const failure = verificationNotFoundError("case_not_found");

      return yield* failure;
    }

    return row;
  }
);
