import type { Role, ScopeType } from "./roles";

export interface Actor {
  graduated?: boolean;
  assignmentId: string;

  grants?: readonly string[];
  role: Role;
  scopeId: string | null;
  scopeType: ScopeType;
  userId: string;
}
