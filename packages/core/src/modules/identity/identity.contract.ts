import { z } from "zod";

import { roles, scopeTypes } from "../../shared/roles";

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
