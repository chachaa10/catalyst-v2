import { flashDiffs } from "#lib/server/flash.server.ts";

export const profileEditChanges = (
  previousName: string | null | undefined,
  nextName: string | null | undefined
) => flashDiffs([["Display name", previousName, nextName]]);
