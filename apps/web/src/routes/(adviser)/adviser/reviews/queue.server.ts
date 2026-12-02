import type { Actor } from "@catalyst-v2/core/identity";

import { countReviewKinds, mergeReviewQueue } from "#lib/ojt/review-queue.js";
import { readAdviserReviewQueue } from "#lib/server/ojt/gateway.server.js";
import type { OjtResult } from "#lib/server/ojt/gateway.server.js";

import type { ReviewQueuePayload } from "./queue.js";

/** One batched read for the three lists. Each list keeps its own failure. */
export const loadReviewQueue = async (
  actor: Actor
): Promise<ReviewQueuePayload> => {
  const sources = await readAdviserReviewQueue({ actor });
  const failures: string[] = [];
  const rowsOf = <T>(source: OjtResult<T[]>): T[] => {
    if (source.ok) {
      return source.value;
    }
    failures.push(source.failure.message);
    return [];
  };

  const items = mergeReviewQueue({
    folders: rowsOf(sources.folders),
    narratives: rowsOf(sources.narratives),
    war: rowsOf(sources.war),
  });
  const counts = countReviewKinds(items);
  const status = (): ReviewQueuePayload["status"] => {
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
