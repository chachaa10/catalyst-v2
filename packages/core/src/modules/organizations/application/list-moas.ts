import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { MoaStatus } from "../domain/company-policy";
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
    return yield* repository.listMoas({
      search: input.search,
      status: input.status,
    });
  }
);
