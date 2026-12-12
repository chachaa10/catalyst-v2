import { validationError } from "@core/shared/errors";
import type { Role, ScopeType } from "@core/shared/roles";

const scopesByRole: Record<Role, readonly ScopeType[]> = {
  admin: ["global"],
  adviser: ["institution"],
  company_manager: ["institution", "program"],
  employer: ["company"],
  student: ["program"],
};

export const validateRoleScope = (
  role: Role,
  scopeType: ScopeType,
  scopeId: string | null
) => {
  if (!scopesByRole[role].includes(scopeType)) {
    return validationError(`${role} cannot use ${scopeType} scope.`);
  }

  if (scopeType === "global") {
    if (scopeId !== null) {
      return validationError("Global scope does not take a scope id.");
    }

    return null;
  }

  if (scopeId === null || scopeId === "") {
    return validationError("This scope needs a scope id.");
  }

  return null;
};
