import { z } from "zod";

/**
 * The submitted group and the checked cells in that group.
 * A cell reads `role:resource:action`. The group guard runs on the server.
 */
export const matrixFormSchema = z.object({
  cells: z.array(z.string()),
  group: z.string().min(1, "Choose a role or resource group."),
});

export type MatrixFormPayload = z.infer<typeof matrixFormSchema>;
