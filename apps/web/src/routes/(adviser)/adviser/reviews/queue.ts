import { reviewQueueView } from "#lib/ojt/review-queue.js";
import type { ReviewFilter, ReviewQueueView } from "#lib/ojt/review-queue.js";

import type { ReviewScope } from "./review-query.js";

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

export const queueViewOf = (
  payload: ReviewQueuePayload,
  filter: ReviewFilter
) =>
  reviewQueueView({
    failures: payload.failures,
    filter,
    items: payload.items,
  });
