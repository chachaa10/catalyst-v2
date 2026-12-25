import type { Role, ScopeType } from "@core/shared/roles";

export const invitationRoles = ["adviser", "auditor"] as const;
export const staffRoles = ["admin", ...invitationRoles] as const;

export type StaffRole = (typeof staffRoles)[number];

export const isStaffRole = (value: string): value is StaffRole =>
  staffRoles.some((role) => role === value);

export const invitationTtlHours = 72;

export const activeAdminCap = 1;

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
  state: StaffAccountState;
}

export interface NewInvitation {
  email: string;
  invitedBy: string;
  name: string;
  role: StaffRole;
  releaseAt: Date | null;
}

export interface StaffInvitation {
  email: string;
  id: string;
  name: string;
  role: Role;
}
