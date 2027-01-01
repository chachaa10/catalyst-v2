import { acknowledgeTermsSchema } from "@catalyst-v2/core/identity/contract";
import { Option, Schema } from "effect";

import {
  acknowledgeTermsRequest,
  termsAcknowledgementInternalMessage,
} from "#lib/server/terms-acknowledgement.server.ts";

import type { RequestHandler } from "./$types";

const inputSchema = Schema.Struct({
  token: acknowledgeTermsSchema.fields.token,
});

export const POST: RequestHandler = async ({ request }) => {
  const body: unknown = await request.json().catch(() => null);
  const decoded = Schema.decodeUnknownOption(inputSchema)(body);

  if (Option.isNone(decoded)) {
    return Response.json(
      {
        code: "INTERNAL",
        message: termsAcknowledgementInternalMessage,
        ok: false,
      },
      { status: 400 }
    );
  }

  const result = await acknowledgeTermsRequest(decoded.value.token);

  if (!result.ok) {
    return Response.json(result, {
      status: result.code === "CONFLICT" ? 409 : 500,
    });
  }

  return Response.json(result);
};
