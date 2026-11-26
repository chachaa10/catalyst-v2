import { z } from "zod";

const typeValues = ["access", "correction", "deletion"] as const;

export const dataRequestSchema = z.object({
  details: z
    .string()
    .trim()
    .min(10, "Add at least 10 characters of detail.")
    .max(2000, "Keep the detail to 2000 characters."),
  type: z.enum(typeValues, "Choose a request type."),
});

export type DataRequestForm = typeof dataRequestSchema;

export const dataRequestOptions = [
  { label: "Read the record I hold", value: "access" },
  { label: "Correct a record", value: "correction" },
  { label: "Delete a record", value: "deletion" },
] as const;
