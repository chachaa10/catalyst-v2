import { roles, scopeTypes } from "@core/shared/roles";
import { Schema } from "effect";

import {
  permissionActions,
  permissionResources,
} from "./domain/permissions.js";
import {
  invitationRoles,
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
  role: Schema.Literals(invitationRoles),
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

export const acknowledgeTermsSchema = Schema.Struct({
  actor: actorSchema,
  requestId: Schema.NullOr(Schema.String),
  token: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export type AcknowledgeTermsPayload = Schema.Schema.Type<
  typeof acknowledgeTermsSchema
>;

const termsSectionSchema = Schema.Struct({
  bullets: Schema.optional(Schema.Array(Schema.String)),
  id: Schema.String,
  note: Schema.optional(Schema.String),
  noteLabel: Schema.optional(Schema.String),
  paragraphs: Schema.optional(Schema.Array(Schema.String)),
  title: Schema.String,
});

const approvedCopySchema = Schema.Struct({
  body: Schema.NullOr(Schema.String),
  sections: Schema.Array(termsSectionSchema),
  summary: Schema.String,
  title: Schema.String,
  updated: Schema.String,
  version: Schema.String,
});

const termsHoldSchema = Schema.Struct({
  token: Schema.String,
  version: Schema.String,
});

export const termsAcknowledgementSchema = Schema.Struct({
  copy: approvedCopySchema,
  hold: Schema.NullOr(termsHoldSchema),
  passes: Schema.Boolean,
});

export type TermsAcknowledgementPayload = Schema.Schema.Type<
  typeof termsAcknowledgementSchema
>;
