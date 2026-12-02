import type { Actor } from "@catalyst-v2/core/identity";
/** The request-scoped read behind the interactive data request list. */
import {
  isDataRequestStatus,
  listDataRequests,
} from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { requirePermission } from "#lib/server/permission.js";

export const readDataRequests = async (actor: Actor, statusParam: string) => {
  await requirePermission({
    action: "read",
    actor,
    resource: "data_request",
    targetType: "data_request",
  });
  const status = isDataRequestStatus(statusParam) ? statusParam : "";
  const listed = await runServerEffect(
    listDataRequests({ actor, now: new Date(), status: status || null })
  );
  if (!listed.ok) {
    error(appErrorStatus(listed.error), appErrorMessage(listed.error));
  }
  return listed.value;
};
