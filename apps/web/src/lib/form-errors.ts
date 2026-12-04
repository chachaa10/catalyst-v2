import { z } from "zod";

export interface FieldErrorMessage {
  message: string;
}

const messageSchema = z.object({ message: z.string() });

export const fieldErrors = (error: z.ZodError) => {
  const parsed = z
    .array(messageSchema)
    .safeParse(error.issues.map((issue) => ({ message: issue.message })));

  return parsed.success ? parsed.data.map(({ message }) => ({ message })) : [];
};
