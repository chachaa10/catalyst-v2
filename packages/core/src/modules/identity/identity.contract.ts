import { roles, scopeTypes } from "@core/shared/roles";
import { z } from "zod";

import { permissionActions, permissionResources } from "./domain/permissions";
import { reasonMaxLength, reasonMinLength, staffRoles } from "./domain/staff";

export const roleSchema = z.enum(roles);
export const scopeTypeSchema = z.enum(scopeTypes);
export const staffRoleSchema = z.enum(staffRoles);

export const assignRoleSchema = z.object({
  role: roleSchema,
  scopeId: z.string().min(1).nullable(),
  scopeType: scopeTypeSchema,
  userId: z.string().min(1),
});

export const actorSchema = z.object({
  assignmentId: z.string().min(1),
  role: roleSchema,
  scopeId: z.string().min(1).nullable(),
  scopeType: scopeTypeSchema,
  userId: z.string().min(1),
});

export type AssignRolePayload = z.infer<typeof assignRoleSchema>;

export const permissionGrantSchema = z.object({
  action: z.enum(permissionActions),
  allowed: z.boolean(),
  resource: z.enum(permissionResources),
  role: z.enum(roles),
});

export const savePermissionMatrixSchema = z.object({
  rows: z.array(permissionGrantSchema).min(1, "Provide at least one cell."),
});

export type SavePermissionMatrixPayload = z.infer<
  typeof savePermissionMatrixSchema
>;

export const inviteStaffSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.")),
  name: z.string().trim().min(2, "Enter the name."),
  role: staffRoleSchema,
});

export const deactivateAccountSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(reasonMinLength, "The reason is needed.")
    .max(reasonMaxLength, "Keep the reason short."),
  userId: z.string().min(1),
});

export type InviteStaffPayload = z.infer<typeof inviteStaffSchema>;

export type DeactivateAccountPayload = z.infer<typeof deactivateAccountSchema>;
