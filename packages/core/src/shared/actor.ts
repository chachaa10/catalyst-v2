import type { Role, ScopeType } from "./roles";

export interface Actor {
  assignmentId: string;
  /**
   * The grant keys for the role, for example `term:read`.
   * The screen reads this set to hide a control. It is not the boundary.
   */
  grants?: readonly string[];
  role: Role;
  scopeId: string | null;
  scopeType: ScopeType;
  userId: string;
}
