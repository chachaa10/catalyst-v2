import type { Role, ScopeType } from "./roles";

export interface Actor {
  assignmentId: string;
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string | null;
}
