import { z } from "zod";

/** The checked cells. One value reads `role:resource:action`. */
export const matrixFormSchema = z.object({
  cells: z.array(z.string()).default([]),
});

export type MatrixFormPayload = z.infer<typeof matrixFormSchema>;
