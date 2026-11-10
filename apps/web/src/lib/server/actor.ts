import type { Actor, Role } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

export const requireActor = (actor: Actor | null): Actor => {
  if (!actor) {
    error(401, "Unauthorized");
  }

  return actor;
};

export const requireRole = (actor: Actor | null, ...roles: Role[]): Actor => {
  const resolved = requireActor(actor);

  if (!roles.includes(resolved.role)) {
    error(403, "Forbidden");
  }

  return resolved;
};
