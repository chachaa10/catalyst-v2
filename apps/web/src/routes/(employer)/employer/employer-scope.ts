import type { Actor } from "@catalyst-v2/core/identity";

/**
 * The cache scope of one employer screen.
 *
 * The company id leads the key. Two employers of two companies never share a
 * query entry, even when they ask for the same view with the same filters.
 * The actor assignment still takes part so a role change cannot reuse a row.
 */
export interface EmployerScope {
  assignmentId: string;
  companyId: string;
  role: string;
  userId: string;
}

export const employerScopeOf = (actor: Actor): EmployerScope => ({
  assignmentId: actor.assignmentId,
  companyId: actor.scopeType === "company" ? (actor.scopeId ?? "") : "",
  role: actor.role,
  userId: actor.userId,
});

export const employerKey = (
  scope: EmployerScope,
  ...parts: readonly (string | number)[]
) =>
  [
    "employer",
    scope.companyId || scope.userId,
    scope.userId,
    scope.role,
    scope.assignmentId,
    ...parts,
  ] as const;

/** The hidden fields every employer form sends back with its values. */
export const scopeFields = (scope: EmployerScope) => ({
  assignment: scope.assignmentId,
  company: scope.companyId,
});
