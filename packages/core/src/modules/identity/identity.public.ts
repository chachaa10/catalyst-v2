export type { Actor } from "../../shared/actor";
export type { Role, ScopeType } from "../../shared/roles";
export { roles, scopeTypes } from "../../shared/roles";

export type { AuthorizeInput, Can, RecordScope } from "./application/authorize";
export {
  authorize,
  getActorGrants,
  grantsForActor,
} from "./application/authorize";
export type { AssignRoleInput } from "./application/assign-role";
export { assignRole } from "./application/assign-role";
export { getActor } from "./application/get-actor";
export {
  listPermissionMatrix,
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
export {
  permissionGrantSchema,
  savePermissionMatrixSchema,
} from "./identity.contract";
export type { SavePermissionMatrixPayload } from "./identity.contract";
export type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "./domain/role-assignment";
export { validateRoleScope } from "./domain/role-policy";
export {
  actorSchema,
  assignRoleSchema,
  roleSchema,
  scopeTypeSchema,
} from "./identity.contract";
export type { AssignRolePayload } from "./identity.contract";
