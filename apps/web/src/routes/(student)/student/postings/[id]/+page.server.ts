import {
  getOpenPosting,
  listOwnApplications,
  requireOjt,
} from "#lib/server/ojt/marketplace.server.js";

import type { PageServerLoad } from "./$types";

/**
 * The posting and the student record of an earlier application to it.
 * The core holds no applicant file route yet, so the screen offers no upload.
 */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const posting = requireOjt(
    await getOpenPosting({ actor, postingId: params.id })
  );
  const applications = await listOwnApplications({ actor, search: "" });

  const mine = applications.ok
    ? applications.value.find((row) => row.postingId === posting.id)
    : undefined;

  return {
    myApplicationId: mine?.applicationId ?? null,
    posting,
  };
}) satisfies PageServerLoad;
