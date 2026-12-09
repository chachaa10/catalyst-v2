import { authorize } from "@core/modules/identity/identity.public";
import type { MoaStatus } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

export const listMoas = Effect.fn("organizations.listMoas")(
  function* listMoas(input: {
    actor: Actor;
    search: string;
    status?: MoaStatus;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetType: "moa",
    });
    const repository = yield* OrganizationsRepository;

    const query: Parameters<typeof repository.listMoas>[0] = {
      search: input.search,
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listMoas(query);
  }
);
