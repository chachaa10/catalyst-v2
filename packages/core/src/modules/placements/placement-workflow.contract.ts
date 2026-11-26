import { z } from "zod";

import {
  clearanceDecisions,
  clearanceEvidenceKinds,
  clearanceStatuses,
} from "./domain/lcc-workflow";

export const clearanceEvidenceKindSchema = z.enum(clearanceEvidenceKinds);
export const clearanceStatusSchema = z.enum(clearanceStatuses);
export const clearanceDecisionSchema = z.enum(clearanceDecisions);
export const warDecisionSchema = z.enum(["record", "return"]);
export const narrativeDecisionSchema = z.enum(["accept", "return"]);

export const clearanceEvidenceSchema = z.object({
  documentId: z.string().trim().min(1),
  kind: clearanceEvidenceKindSchema,
});

/** The student chooses the accepted offer or the outside company. */
export const requestClearanceSchema = z.object({
  applicationId: z.string().trim().optional(),
  evidence: z.array(clearanceEvidenceSchema).max(6).default([]),
  outsideCompanyAddress: z.string().trim().max(200).optional(),
  outsideCompanyName: z.string().trim().max(200).optional(),
});

export const decideClearanceSchema = z.object({
  clearanceId: z.string().trim().min(1),
  decision: clearanceDecisionSchema,
  endsAt: z.string().trim().optional(),
  /** The revision that the adviser read on the screen. A decision needs it. */
  expectedRevision: z.coerce.number().int().min(1),
  reason: z.string().trim().max(2000).optional(),
  startsAt: z.string().trim().optional(),
  supervisorName: z.string().trim().max(160).optional(),
});

export const journalEntrySchema = z.object({
  body: z.string().trim().min(1, "Write the note.").max(4000),
  entryDate: z.string().trim().min(1, "Enter the note date."),
  entryId: z.string().trim().optional(),
});

export const warDaySchema = z.object({
  accomplishments: z.string().trim().min(1, "Write the work for the day."),
  netMinutes: z.coerce.number().int().min(0).max(1440),
  ranges: z
    .array(
      z
        .object({
          endMinute: z.coerce.number().int().min(0).max(1440),
          startMinute: z.coerce.number().int().min(0).max(1440),
        })
        .refine((range) => range.endMinute > range.startMinute, {
          message: "Each time range must end after it starts.",
        })
    )
    .max(4)
    .default([]),
  workDate: z.string().trim().min(1, "Enter the day."),
});

export const warDraftSchema = z.object({
  days: z.array(warDaySchema).min(1, "Enter at least one day."),
  department: z.string().trim().max(120).optional(),
  supervisorContact: z.string().trim().max(160).optional(),
  supervisorName: z.string().trim().max(160).optional(),
  weekStart: z.string().trim().min(1, "Enter the week start."),
});

export const submitSignedWarSchema = z.object({
  contentSha256: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{64}$/u, "The file hash is not valid."),
  documentId: z.string().trim().min(1, "Attach the signed report."),
  weekStart: z.string().trim().min(1, "Enter the week start."),
});

export const decideWarSchema = z.object({
  decision: warDecisionSchema,
  reason: z.string().trim().max(2000).optional(),
  recordedMinutes: z.coerce.number().int().min(0).optional(),
  submissionId: z.string().trim().min(1),
});

export const submitNarrativeSchema = z.object({
  documentId: z.string().trim().min(1, "Attach the finished report."),
  placementId: z.string().trim().min(1),
});

export const decideNarrativeSchema = z.object({
  decision: narrativeDecisionSchema,
  reason: z.string().trim().max(2000).optional(),
  submissionId: z.string().trim().min(1),
});

export const placementProgressSchema = z.object({
  placementId: z.string().trim().min(1),
});

export type RequestClearancePayload = z.infer<typeof requestClearanceSchema>;
export type DecideClearancePayload = z.infer<typeof decideClearanceSchema>;
export type JournalEntryPayload = z.infer<typeof journalEntrySchema>;
export type WarDraftPayload = z.infer<typeof warDraftSchema>;
export type SubmitSignedWarPayload = z.infer<typeof submitSignedWarSchema>;
export type DecideWarPayload = z.infer<typeof decideWarSchema>;
export type SubmitNarrativePayload = z.infer<typeof submitNarrativeSchema>;
export type DecideNarrativePayload = z.infer<typeof decideNarrativeSchema>;
