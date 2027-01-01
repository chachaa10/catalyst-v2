import type { StoredFileDownloadAccess } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";

import type { FileDownloadGrant } from "./file-download-token.server.ts";

export interface DownloadSession {
  readonly user: {
    readonly emailVerified: boolean;
    readonly id: string;
  };
}

export type DownloadActorLoad =
  | { readonly ok: true; readonly value: Actor | null }
  | { readonly ok: false; readonly error: unknown };

export type DownloadAccess = StoredFileDownloadAccess;

export const authorizeFileDownload = async (input: {
  readonly grant: FileDownloadGrant;
  readonly loadActor: (userId: string) => Promise<DownloadActorLoad>;
  readonly session: DownloadSession | null;
}) => {
  const { grant, session } = input;

  if (grant.userId === undefined) {
    return "allow";
  }

  if (
    session === null ||
    !session.user.emailVerified ||
    session.user.id !== grant.userId
  ) {
    return "not_found";
  }

  const loaded = await input.loadActor(session.user.id);

  if (!loaded.ok) {
    return "unavailable";
  }

  if (loaded.value === null || loaded.value.role !== grant.role) {
    return "not_found";
  }

  return "allow";
};
