import { Effect } from "effect";

import { ENV } from "@/env.server";

import { signFileDownloadGrant } from "./file-download-token.server";
import {
  createR2Client,
  createR2FileStorage,
  createR2ObjectStore,
} from "./r2-file-storage";

const client = createR2Client({
  accessKeyId: ENV.R2_ACCESS_KEY_ID,
  accountId: ENV.R2_ACCOUNT_ID,
  secretAccessKey: ENV.R2_SECRET_ACCESS_KEY,
});

const store = createR2ObjectStore(client, ENV.R2_BUCKET_NAME);

const created = createR2FileStorage({
  downloadLink: (input) =>
    Effect.succeed(
      `/files/${signFileDownloadGrant(
        {
          contentType: input.contentType,
          expiresInSeconds: input.expiresInSeconds,
          fileName: input.fileName,
          inline: input.inline,
          key: input.key,
        },
        ENV.BETTER_AUTH_SECRET
      )}`
    ),
  store,
});

export const R2FilesStorage = created.layer;

export const { readStoredFile } = created;
