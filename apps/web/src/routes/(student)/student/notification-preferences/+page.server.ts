import { readNotificationPreferences } from "#lib/server/student/account/notification-preferences.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  await requireStudent(locals);

  return { policy: readNotificationPreferences() };
}) satisfies PageServerLoad;
