import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { ScopeType } from "../../../shared/roles";
import type {
  PermissionAction,
  PermissionGrantRow,
  PermissionResource,
} from "../domain/permissions";
import { grantKey } from "../domain/permissions";
import { DenialAuditWriter } from "./ports/denial-audit-writer";
import { IdentityRepository } from "./ports/identity-repository";

/** The record scope of one target. The admin holds the global scope. */
export interface RecordScope {
  id: string;
  type: ScopeType;
}

export interface AuthorizeInput {
  action: PermissionAction;
  actor: Actor;
  reason?: string | null;
  requestId?: string | null;
  resource: PermissionResource;
  scope?: RecordScope | null;
  targetId?: string | null;
  targetType: string;
}

/**
 * One guard for the role, the permission, and the scope.
 * A denial writes an audit row and returns a forbidden error.
 */
export const authorize = Effect.fn("identity.authorize")(function* authorize(
  input: AuthorizeInput
) {
  const repository = yield* IdentityRepository;
  const writer = yield* DenialAuditWriter;
  const grant = grantKey(input.resource, input.action);

  const deny = (reason: string) =>
    Effect.gen(function* denyEffect() {
      yield* writer.append({
        action: `${input.resource}.${input.action}`,
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        metadata: {
          resource: input.resource,
          action: input.action,
          scopeId: input.scope?.id ?? null,
        },
        outcome: "denied",
        reason,
        requestId: input.requestId ?? null,
        targetId: input.targetId ?? null,
        targetType: input.targetType,
      });
      return yield* forbiddenError(
        "You do not have permission for this action."
      );
    });

  const grants = yield* repository.grantsForRole(input.actor.role);
  const allowed = grants.some(
    (row) => row.allowed && grantKey(row.resource, row.action) === grant
  );
  if (!allowed) {
    return yield* deny("no permission");
  }

  const { scope } = input;
  if (scope && input.actor.scopeType !== "global") {
    const inScope =
      scope.type === input.actor.scopeType && scope.id === input.actor.scopeId;
    if (!inScope) {
      return yield* deny("out of scope");
    }
  }

  return grant;
});

/** The grant set for the actor role. The screen uses it to hide controls. */
export const getActorGrants = Effect.fn("identity.getActorGrants")(
  function* getActorGrants(input: { actor: Actor }) {
    const repository = yield* IdentityRepository;
    return yield* repository.grantsForRole(input.actor.role);
  }
);

/**
 * Read the grant set without a failure. The screen calls this to decide which
 * control to show. The screen is not the security boundary.
 */
export const grantsForActor = (
  grants: readonly Pick<PermissionGrantRow, "action" | "allowed" | "resource">[]
) => {
  const set = new Set<string>(
    grants
      .filter((row) => row.allowed)
      .map((row) => grantKey(row.resource, row.action))
  );
  return (resource: PermissionResource, action: PermissionAction) =>
    set.has(grantKey(resource, action));
};

export type Can = ReturnType<typeof grantsForActor>;
