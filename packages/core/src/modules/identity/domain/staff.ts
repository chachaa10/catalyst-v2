import type { Role, ScopeType } from "../../../shared/roles";

/** The staff roles share one account list. */
export const staffRoles = ["admin", "adviser", "auditor"] as const;

export type StaffRole = (typeof staffRoles)[number];

export const isStaffRole = (value: string): value is StaffRole =>
  (staffRoles as readonly string[]).includes(value);

/** One invitation link lives for 48 hours and works one time. */
export const invitationTtlHours = 48;

/** The school keeps at most two active admins. */
export const activeAdminCap = 2;

/** A deactivation needs a real reason. */
export const reasonMinLength = 10;
export const reasonMaxLength = 500;

export type StaffAccountState = "active" | "deactivated" | "invited";

/** One row of the staff account list. An invitation waits for its link. */
export interface StaffAccount {
  deactivatedAt: Date | null;
  email: string;
  id: string;
  name: string;
  role: Role;
  scopeId: string | null;
  scopeType: ScopeType | null;
  state: StaffAccountState;
}

/** The account detail that the deactivation checks. */
export interface StaffAccountDetail {
  deactivatedAt: Date | null;
  email: string;
  id: string;
  name: string;
  roles: Role[];
}

export interface NewInvitation {
  email: string;
  expiresAt: Date;
  invitedBy: string;
  name: string;
  role: StaffRole;
  tokenHash: string;
}

export interface StaffInvitation {
  email: string;
  expiresAt: Date;
  id: string;
  name: string;
  role: Role;
}
