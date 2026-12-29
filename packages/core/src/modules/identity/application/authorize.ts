import type {
  PermissionAction,
  PermissionGrantRow,
  PermissionResource,
} from "@core/modules/identity/domain/permissions";
import { grantKey } from "@core/modules/identity/domain/permissions";
import type { Actor } from "@core/shared/actor";
import type { ScopeType } from "@core/shared/roles";
import { DateTime, Effect } from "effect";

import { identityForbiddenError } from "./identity-errors";
import { DenialAuditWriter } from "./ports/denial-audit-writer";
import { IdentityRepository } from "./ports/identity-repository";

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

export const graduateGrant = ({
  resource,
  action,
}: Pick<AuthorizeInput, "resource" | "action">) =>
  (action === "read" && resource !== "posting" && resource !== "company") ||
  (resource === "document" && action === "download") ||
  (resource === "account" && action === "update") ||
  (resource === "data_request" && action === "create");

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

      return yield* identityForbiddenError(
        "you_do_not_have_permission_for_this_action"
      );
    });

  if (input.actor.role === "admin" && input.resource === "placement") {
    return yield* deny("no permission");
  }

  if (input.actor.role === "student") {
    const access = yield* repository.graduateAccess(
      input.actor.userId,
      yield* DateTime.nowAsDate
    );

    if (
      access === "expired" ||
      (access === "limited" && !graduateGrant(input))
    ) {
      return yield* deny("graduate access restricted");
    }
  }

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

export const getActorGrants = Effect.fn("identity.getActorGrants")(
  function* getActorGrants(input: { actor: Actor }) {
    const repository = yield* IdentityRepository;

    const rows = yield* repository.grantsForRole(input.actor.role);

    if (input.actor.role !== "student") {
      return rows;
    }

    const access = yield* repository.graduateAccess(
      input.actor.userId,
      yield* DateTime.nowAsDate
    );

    return rows.map((row) => ({
      ...row,
      allowed:
        row.allowed &&
        (access === "regular" || (access === "limited" && graduateGrant(row))),
    }));
  }
);

export const grantsForActor = (
  grants: readonly Pick<PermissionGrantRow, "action" | "allowed" | "resource">[]
) => {
  const set = new Set<string>(
    grants.flatMap((row) =>
      row.allowed ? [grantKey(row.resource, row.action)] : []
    )
  );

  return (resource: PermissionResource, action: PermissionAction) =>
    set.has(grantKey(resource, action));
};

export type Can = ReturnType<typeof grantsForActor>;
