import type { Role, ScopeType } from "../../../shared/roles";

export interface RoleAssignment {
  id: string;
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string | null;
  grantedBy: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface GrantKey {
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string | null;
}

export interface NewRoleAssignment extends GrantKey {
  grantedBy: string;
}
