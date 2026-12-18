import { roles, scopeTypes } from "@core/shared/roles";
import { Schema } from "effect";

import {
  permissionActions,
  permissionResources,
} from "./domain/permissions.js";
import {
  reasonMaxLength,
  reasonMinLength,
  staffRoles,
} from "./domain/staff.js";

export const roleSchema = Schema.Literals(roles);
export const scopeTypeSchema = Schema.Literals(scopeTypes);
export const staffRoleSchema = Schema.Literals(staffRoles);

export const assignRoleSchema = Schema.Struct({
  role: roleSchema,
  scopeId: Schema.NullOr(
    Schema.String.pipe(Schema.check(Schema.isMinLength(1)))
  ),
  scopeType: scopeTypeSchema,
  userId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const actorSchema = Schema.Struct({
  assignmentId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  role: roleSchema,
  scopeId: Schema.NullOr(
    Schema.String.pipe(Schema.check(Schema.isMinLength(1)))
  ),
  scopeType: scopeTypeSchema,
  userId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export type AssignRolePayload = Schema.Schema.Type<typeof assignRoleSchema>;

export const permissionGrantSchema = Schema.Struct({
  action: Schema.Literals(permissionActions),
  allowed: Schema.Boolean,
  resource: Schema.Literals(permissionResources),
  role: Schema.Literals(roles),
});

export const savePermissionMatrixSchema = Schema.Struct({
  rows: Schema.Array(permissionGrantSchema).pipe(
    Schema.check(Schema.isMinLength(1))
  ),
});

export type SavePermissionMatrixPayload = Schema.Schema.Type<
  typeof savePermissionMatrixSchema
>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const emailSchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isPattern(emailPattern))
);

export const inviteStaffSchema = Schema.Struct({
  email: emailSchema,
  name: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(2))
  ),
  role: staffRoleSchema,
});

export const deactivateAccountSchema = Schema.Struct({
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
  userId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export type InviteStaffPayload = Schema.Schema.Type<typeof inviteStaffSchema>;

export type DeactivateAccountPayload = Schema.Schema.Type<
  typeof deactivateAccountSchema
>;
