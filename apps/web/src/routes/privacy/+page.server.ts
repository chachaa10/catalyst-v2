import { ENV } from "@/env.server";

import type { PageServerLoad } from "./$types";

const schoolLink = (value: string | undefined) => {
  if (value === undefined || value.length === 0 || !URL.canParse(value)) {
    return null;
  }

  const url = new URL(value);

  return url.protocol === "https:" && !url.username && !url.password
    ? url.href
    : null;
};

export const load: PageServerLoad = () => ({
  notice: schoolLink(ENV.SCHOOL_PRIVACY_NOTICE_URL),
  requests: schoolLink(ENV.SCHOOL_PRIVACY_REQUEST_URL),
});
