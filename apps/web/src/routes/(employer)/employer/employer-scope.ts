import type { Actor } from "@catalyst-v2/core/identity";

export interface EmployerScope {
  assignmentId: string;
  companyId: string;
  role: string;
  userId: string;
}

export const employerScopeOf = (actor: Actor) =>
  ({
    assignmentId: actor.assignmentId,
    companyId: actor.scopeType === "company" ? (actor.scopeId ?? "") : "",
    role: actor.role,
    userId: actor.userId,
  }) satisfies EmployerScope;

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

export const scopeFields = (scope: EmployerScope) => ({
  assignment: scope.assignmentId,
  company: scope.companyId,
});
