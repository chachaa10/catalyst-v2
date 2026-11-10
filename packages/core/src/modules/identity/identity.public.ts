export type { Actor } from "../../shared/actor";
export type { Role, ScopeType } from "../../shared/roles";
export { roles, scopeTypes } from "../../shared/roles";

export type { AssignRoleInput } from "./application/assign-role";
export { assignRole } from "./application/assign-role";
export { getActor } from "./application/get-actor";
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
