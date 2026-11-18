import { listCases } from "@catalyst-v2/core/verification";
import type { VerificationStatus } from "@catalyst-v2/core/verification";

import { runtime } from "#lib/server/runtime.server.js";

import type { PageServerLoad } from "./$types";

const statuses = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
] as const;

const toStatus = (value: string): VerificationStatus | undefined =>
  statuses.find((status) => status === value);

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");
  const cases = await runtime.runPromise(listCases({ actor, search, status }));
  return { cases, search, status: status ?? "" };
}) satisfies PageServerLoad;
