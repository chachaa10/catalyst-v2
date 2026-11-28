import {
  mergeReviewQueue,
  parseReviewFilter,
  reviewQueueView,
} from "#lib/ojt/review-queue.js";
import { readAdviserReviewQueue } from "#lib/server/ojt/gateway.server.js";
import type { OjtResult } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

/** ADV-WF-001. One queue for the three kinds of work that wait. */
export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const filter = parseReviewFilter(url.searchParams);
  const sources = await readAdviserReviewQueue({ actor });

  // A failed list names itself. The lists that answered keep their rows.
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

  return { filter, queue: reviewQueueView({ failures, filter, items }) };
}) satisfies PageServerLoad;
