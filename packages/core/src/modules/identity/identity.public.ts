export type { Actor } from "@core/shared/actor";

export type { Role, ScopeType } from "@core/shared/roles";

export { roles, scopeTypes } from "@core/shared/roles";

export type { AuthorizeInput, Can, RecordScope } from "./application/authorize";

export {
  authorize,
  getActorGrants,
  grantsForActor,
} from "./application/authorize";

export type { AssignRoleInput } from "./application/assign-role";

export { assignRole } from "./application/assign-role";

export { getActor } from "./application/get-actor";

export { acceptTerms, getTermsStatus } from "./application/terms";

export {
  listPermissionMatrix,
  savePermissionGroup,
  savePermissionMatrix,
} from "./application/permission-matrix";

export type {
  PermissionAction,
  PermissionGrant,
  PermissionGrantRow,
  PermissionResource,
} from "./domain/permissions";

export {
  allGrantKeys,
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  grantKeysForResource,
  isPermissionAction,
  isPermissionResource,
  lockoutCriticalGrants,
  permissionActions,
  permissionResources,
} from "./domain/permissions";

export type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "./domain/role-assignment";

export {
  deactivateAccount,
  inviteStaff,
  listStaffAccounts,
  reactivateAccount,
} from "./application/staff-accounts";

export type {
  AccountTargetInput,
  InviteStaffInput,
  ListStaffAccountsInput,
} from "./application/staff-accounts";

export type {
  NewInvitation,
  StaffAccount,
  StaffAccountDetail,
  StaffAccountState,
  StaffInvitation,
  StaffRole,
} from "./domain/staff";

export {
  activeAdminCap,
  invitationTtlHours,
  isStaffRole,
  reasonMaxLength,
  reasonMinLength,
  staffRoles,
} from "./domain/staff";

export {
  actorSchema,
  assignRoleSchema,
  deactivateAccountSchema,
  inviteStaffSchema,
  permissionGrantSchema,
  roleSchema,
  savePermissionMatrixSchema,
  scopeTypeSchema,
  staffRoleSchema,
} from "./identity.contract";

export type {
  AssignRolePayload,
  DeactivateAccountPayload,
  InviteStaffPayload,
  SavePermissionMatrixPayload,
} from "./identity.contract";

export { validateRoleScope } from "./domain/role-policy";
