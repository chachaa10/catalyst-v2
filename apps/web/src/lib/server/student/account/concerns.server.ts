import type { Actor } from "@catalyst-v2/core/identity";
import {
  concernFormSchema,
  createConcern,
  readConcernDetail,
} from "@catalyst-v2/core/requests";
import type { ConcernDetail } from "@catalyst-v2/core/requests";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  formBoolean,
  formText,
  requestFailure,
} from "./requests/form.server.ts";
import type { RequestWriteOutcome } from "./requests/form.server.ts";

export type ConcernDetailReadResult =
  | { kind: "error"; message: string }
  | { kind: "notFound" }
  | { kind: "ready"; value: ConcernDetail };

export interface ConcernCreatedData {
  companyName: string;
  slug: string;
  subject: string;
}

const concernLabels = {
  acknowledgment: "confirmation",
  companyId: "company",
  details: "details",
  subject: "subject",
};

export const readConcernDetailPage = async (input: {
  actor: Actor;
  slug: string;
}) => {
  const result = await runServerEffect(
    readConcernDetail({ actor: input.actor, slug: input.slug })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      return { kind: "notFound" } satisfies ConcernDetailReadResult;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies ConcernDetailReadResult;
  }

  return {
    kind: "ready",
    value: result.value,
  } satisfies ConcernDetailReadResult;
};

export const createConcernFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    acknowledgment: formBoolean(input.formData, "acknowledgment"),
    companyId: formText(input.formData, "companyId"),
    details: formText(input.formData, "details"),
    subject: formText(input.formData, "subject"),
  };

  const values = { ...raw };

  const decoded = await runServerEffect(
    Schema.decodeEffect(concernFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return requestFailure(decoded.error, "concern", concernLabels, values);
  }

  const result = await runServerEffect(
    createConcern({ actor: input.actor, draft: decoded.value })
  );

  if (!result.ok) {
    return requestFailure(result.error, "concern", concernLabels, values);
  }

  return {
    ok: true,
    value: result.value,
  } satisfies RequestWriteOutcome<ConcernCreatedData>;
};
