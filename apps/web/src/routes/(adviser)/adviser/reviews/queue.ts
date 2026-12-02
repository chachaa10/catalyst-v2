import { reviewQueueView } from "#lib/ojt/review-queue.js";
import type { ReviewFilter, ReviewQueueView } from "#lib/ojt/review-queue.js";

import type { ReviewScope } from "./review-query.js";

/** The queue payload served by load and the private refresh endpoint. */
export interface ReviewQueuePayload {
  counts: ReviewQueueView["counts"];
  failures: string[];
  items: ReviewQueueView["items"];
  status: ReviewQueueView["status"];
  total: number;
}

export interface ReviewQueueData {
  filter: ReviewFilter;
  queue: ReviewQueuePayload;
  scope: ReviewScope;
}

export const emptyQueuePayload: ReviewQueuePayload = {
  counts: { all: 0, folders: 0, narratives: 0, war: 0 },
  failures: [],
  items: [],
  status: "empty",
  total: 0,
};

/** Rebuild the visible view from the scoped queue and the URL filter. */
export const queueViewOf = (
  payload: ReviewQueuePayload,
  filter: ReviewFilter
): ReviewQueueView =>
  reviewQueueView({
    failures: payload.failures,
    filter,
    items: payload.items,
  });
