import type {
  PermissionAction,
  PermissionResource,
} from "@core/modules/identity/domain/permissions";
import {
  defaultGrantsFor,
  grantKey,
} from "@core/modules/identity/domain/permissions";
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
  (resource === "account" && action === "update");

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

  const allowed = defaultGrantsFor(input.actor.role).includes(grant);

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
