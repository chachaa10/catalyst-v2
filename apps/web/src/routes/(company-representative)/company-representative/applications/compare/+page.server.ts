import {
  compareApplications,
  listApplications,
} from "@catalyst-v2/core/applications";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const postingId = url.searchParams.get("postingId") ?? "";

  const ids = [
    ...url.searchParams.getAll("applicationId"),
    ...(url.searchParams.get("applications") ?? "").split(","),
  ].flatMap((value) => {
    const trimmed = value.trim();

    return trimmed.length === 0 ? [] : [trimmed];
  });

  const uniqueIds = [...new Set(ids)];

  const deferred = (async () => {
    const candidatesResult =
      postingId.length === 0
        ? null
        : await runServerEffect(
            listApplications({ actor, postingId, search: "" })
          );

    const candidates =
      candidatesResult?.ok === true ? candidatesResult.value : [];

    if (postingId.length === 0 || uniqueIds.length === 0) {
      return {
        applications: [],
        candidates,
        error:
          "Choose up to 3 candidates from one posting to compare their shared facts.",
        postingId,
        selectedIds: uniqueIds,
      };
    }

    const result = await runServerEffect(
      compareApplications({
        actor,
        applicationIds: uniqueIds,
        postingId,
      })
    );

    if (!result.ok) {
      return {
        applications: [],
        candidates,
        error: diagnose(result.error).message,
        postingId,
        selectedIds: uniqueIds,
      };
    }

    return {
      applications: result.value,
      candidates,
      error: null,
      postingId,
      selectedIds: uniqueIds,
    };
  })();

  return { account, deferred };
}) satisfies PageServerLoad;
