import { z } from "zod";

export const matrixFormSchema = z.object({
  cells: z.array(z.string()),
  group: z.string().min(1, "Choose a role or resource group."),
});

export type MatrixFormPayload = z.infer<typeof matrixFormSchema>;
