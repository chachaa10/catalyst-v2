import { z } from "zod";

import { isValidIsoDate } from "./week.js";

export const journalEntrySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write the note.")
    .max(4000, "Keep the note under 4000 characters."),
  entryDate: z.string().trim().refine(isValidIsoDate, "Pick the day."),
});

export type JournalEntryForm = z.infer<typeof journalEntrySchema>;
