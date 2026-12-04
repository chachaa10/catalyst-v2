import type { Actor } from "@catalyst-v2/core/identity";
import { z } from "zod";

import { countReviewKinds, mergeReviewQueue } from "#lib/ojt/review-queue.js";
import type { ReviewItem } from "#lib/ojt/review-queue.js";
import type {
  AdviserClearanceRow,
  AdviserNarrativeRow,
  WarWeekRow,
} from "#lib/ojt/views.js";
import { readAdviserReviewQueue } from "#lib/server/ojt/gateway.server.js";

const fileRefSchema = z.object({
  fileName: z.string(),
  href: z.string(),
  sizeBytes: z.number(),
});

const clearanceRowSchema = z.object({
  companyName: z.string(),
  id: z.string(),
  returnReason: z.string().nullable(),
  revision: z.number(),
  route: z.enum(["outside", "portal"]),
  state: z.enum(["cleared", "needs_review", "none", "returned"]),
  studentName: z.string().nullable(),
  submittedAt: z.string(),
}) satisfies z.ZodType<AdviserClearanceRow>;

const narrativeRowSchema = z.object({
  companyName: z.string(),
  decidedAt: z.string().nullable(),
  file: fileRefSchema,
  id: z.string(),
  placementId: z.string(),
  recordedMinutes: z.number().nullable(),
  returnReason: z.string().nullable(),
  revision: z.number(),
  status: z.enum(["accepted", "in_review", "none", "returned"]),
  studentName: z.string(),
  submittedAt: z.string(),
  targetMinutes: z.number().nullable(),
}) satisfies z.ZodType<AdviserNarrativeRow>;

const warRowSchema = z.object({
  decidedAt: z.string().nullable(),
  id: z.string(),
  returnReason: z.string().nullable(),
  revision: z.number(),
  signedFile: fileRefSchema.nullable(),
  status: z.enum(["draft", "hours_recorded", "in_review", "none", "returned"]),
  studentName: z.string(),
  submittedAt: z.string().nullable(),
  totalMinutes: z.number().nullable(),
  weekEnd: z.string(),
  weekNumber: z.number(),
  weekStart: z.string(),
}) satisfies z.ZodType<WarWeekRow>;

const failureSchema = z.object({ message: z.string() });

const reviewItemSchema = z.object({
  companyName: z.string().nullable(),
  detail: z.string(),
  focusId: z.string(),
  href: z.string(),
  id: z.string(),
  kind: z.enum(["folders", "war", "narratives"]),
  stateLabel: z.string(),
  studentName: z.string(),
  submittedAt: z.string().nullable(),
  tone: z.enum([
    "success",
    "warning",
    "danger",
    "active",
    "neutral",
    "attention",
  ]),
}) satisfies z.ZodType<ReviewItem>;

const isOkResult = <T>(result: {
  readonly ok: boolean;
  readonly value?: T;
}): result is { ok: true; value: T } =>
  result.ok && "value" in result && result.value !== undefined;

export const loadReviewQueue = async (actor: Actor) => {
  const sources = await readAdviserReviewQueue({ actor });
  const failures: string[] = [];

  const rowsOf = <T>(
    source: {
      readonly failure?: unknown;
      readonly ok: boolean;
      readonly value?: unknown;
    },
    schema: z.ZodType<T>
  ) => {
    if (!source.ok) {
      const failure = failureSchema.safeParse(source.failure);

      failures.push(
        failure.success
          ? failure.data.message
          : "The review queue is not available."
      );

      return [];
    }

    if (!isOkResult(source)) {
      return [];
    }

    const parsed = z.array(schema).safeParse(source.value);

    return parsed.success ? parsed.data : [];
  };

  const merged = mergeReviewQueue({
    folders: rowsOf(sources.folders, clearanceRowSchema),
    narratives: rowsOf(sources.narratives, narrativeRowSchema),
    war: rowsOf(sources.war, warRowSchema),
  });

  const items = z.array(reviewItemSchema).parse(merged);

  const counts = countReviewKinds(items);

  const status = () => {
    if (failures.length > 0) {
      return "failed";
    }

    return items.length === 0 ? "empty" : "ready";
  };

  return {
    counts,
    failures,
    items,
    status: status(),
    total: items.length,
  };
};
