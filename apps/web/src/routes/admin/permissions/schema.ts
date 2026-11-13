import { z } from "zod";

export const grantsSchema = z.object({
  grants: z.array(z.string()).default([]),
});

export type GrantsInput = z.infer<typeof grantsSchema>;
