import { command } from "$app/server";
import { acknowledgeTermsSchema } from "@catalyst-v2/core/identity/contract";
import { Schema } from "effect";

import { acknowledgeTermsRequest } from "#lib/server/terms-acknowledgement.server.ts";

export type { TermsAcknowledgementResult } from "#lib/server/terms-acknowledgement.server.ts";

export const acknowledgeTermsForSession = command(
  Schema.toStandardSchemaV1(
    Schema.Struct({ token: acknowledgeTermsSchema.fields.token })
  ),
  async ({ token }) => await acknowledgeTermsRequest(token)
);
