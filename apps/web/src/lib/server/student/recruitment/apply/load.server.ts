import {
  getStudentApplyContext,
  getStudentPublicKey,
} from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import {
  applyContextWithCopy,
  consentText,
  sharingAcknowledgmentText,
} from "#lib/features/student/recruitment/shared/application-copy.ts";
import type { ApplyContextView } from "#lib/features/student/recruitment/shared/application-copy.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

export type ApplyStep = 1 | 2 | 3;

export type ApplyPageData =
  | {
      kind: "error";
      message: string;
      postingSlug: string;
    }
  | {
      copy: {
        consentText: string;
        sharingAcknowledgmentText: string;
      };
      context: ApplyContextView;
      kind: "ready";
      ownerKey: string;
      postingSlug: string;
      step: ApplyStep;
    };

const applyStepSchema = Schema.Literals(["2", "3"]);

const parseStep = (value: string | null) => {
  const decoded = Schema.decodeUnknownOption(applyStepSchema)(value ?? "");

  if (Option.isNone(decoded)) {
    return 1;
  }

  return decoded.value === "2" ? 2 : 3;
};

export const loadApplyPageData = async (
  locals: App.Locals,
  params: { posting: string },
  url: URL
) => {
  const actor = await requireStudent(locals);
  const postingSlug = params.posting;

  const result = await runServerEffect(
    getStudentApplyContext({ actor, postingId: postingSlug })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "Posting not found.");
    }

    return {
      kind: "error",
      message: failure.message,
      postingSlug,
    } satisfies ApplyPageData;
  }

  const ownerKeyResult = await runServerEffect(getStudentPublicKey({ actor }));

  if (!ownerKeyResult.ok) {
    return {
      kind: "error",
      message: diagnose(ownerKeyResult.error).message,
      postingSlug,
    } satisfies ApplyPageData;
  }

  return {
    copy: { consentText, sharingAcknowledgmentText },
    context: applyContextWithCopy(result.value),
    kind: "ready",
    ownerKey: ownerKeyResult.value,
    postingSlug,
    step: parseStep(url.searchParams.get("step")),
  } satisfies ApplyPageData;
};
