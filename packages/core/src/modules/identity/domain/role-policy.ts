import type { Role, ScopeType } from "@core/shared/roles";

const scopesByRole: Record<Role, readonly ScopeType[]> = {
  admin: ["global"],
  adviser: ["institution"],
  auditor: ["institution", "program"],
  company_representative: ["company"],
  student: ["program"],
};

export type RoleScopeProblem =
  | {
      readonly role: Role;
      readonly scopeType: ScopeType;
      readonly type: "role_scope_invalid";
    }
  | { readonly type: "global_scope_takes_no_id" }
  | { readonly type: "scope_needs_id" };

export const validateRoleScope = (
  role: Role,
  scopeType: ScopeType,
  scopeId: string | null
) => {
  if (!scopesByRole[role].includes(scopeType)) {
    return { role, scopeType, type: "role_scope_invalid" };
  }

  if (scopeType === "global") {
    if (scopeId !== null) {
      return { type: "global_scope_takes_no_id" };
    }

    return null;
  }

  if (scopeId === null || scopeId === "") {
    return { type: "scope_needs_id" };
  }

  return null;
};
