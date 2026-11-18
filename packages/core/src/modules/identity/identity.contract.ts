import { z } from "zod";

import { roles, scopeTypes } from "../../shared/roles";
import { permissionActions, permissionResources } from "./domain/permissions";

export const roleSchema = z.enum(roles);
export const scopeTypeSchema = z.enum(scopeTypes);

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
