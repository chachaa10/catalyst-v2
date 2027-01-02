import { resolve } from "$app/paths";
import { Option, Schema } from "effect";

import { toAppPath } from "#lib/navigation/app-path.js";

export type TermsAcknowledgementResult =
  | { readonly ok: true; readonly redirect: string }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "INTERNAL";
      readonly message: string;
    };

const acknowledgementResultSchema = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), redirect: Schema.String }),
  Schema.Struct({
    code: Schema.Literals(["CONFLICT", "INTERNAL"]),
    message: Schema.String,
    ok: Schema.Literal(false),
  }),
]);

const fallbackMessage =
  "Could not record your Terms acknowledgement. Try again.";

export const acknowledgeTerms: (input: {
  readonly token: string;
}) => Promise<TermsAcknowledgementResult> = async (input) => {
  const response = await fetch(
    resolve(toAppPath("/terms-and-conditions/acknowledge")),
    {
      body: JSON.stringify(input),
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      method: "POST",
    }
  );

  const payload: unknown = await response.json().catch(() => null);

  const decoded = Schema.decodeUnknownOption(acknowledgementResultSchema)(
    payload
  );

  if (Option.isSome(decoded)) {
    return decoded.value;
  }

  return { code: "INTERNAL", message: fallbackMessage, ok: false };
};
