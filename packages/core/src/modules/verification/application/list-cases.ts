import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";
import { authorizeVerification } from "./transaction";
import { verificationForbiddenError } from "./verification-errors";

export const listCases = Effect.fn("verification.listCases")(
  function* listCases(input: {
    actor: Actor;
    search: string;
    status?: VerificationStatus;
  }) {
    yield* authorizeVerification({
      action: "read",
      actor: input.actor,
      resource: "case",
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

    const query: Parameters<typeof repository.listCases>[0] = {
      search: input.search,
    };

    if (company_managerId !== undefined) {
      query.company_managerId = company_managerId;
    }

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listCases(query);
  }
);
