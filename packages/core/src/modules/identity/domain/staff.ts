import type { Role, ScopeType } from "@core/shared/roles";

export const staffRoles = ["admin", "adviser", "company_manager"] as const;

export type StaffRole = (typeof staffRoles)[number];

export const isStaffRole = (value: string): value is StaffRole =>
  staffRoles.some((role) => role === value);

export const invitationTtlHours = 48;

export const activeAdminCap = 2;

export const reasonMinLength = 10;
export const reasonMaxLength = 500;

export type StaffAccountState = "active" | "deactivated" | "invited";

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
