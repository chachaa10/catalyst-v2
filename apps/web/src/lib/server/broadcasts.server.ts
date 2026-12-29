import type { Actor } from "@catalyst-v2/core/identity";
import {
  broadcastOptions,
  broadcastSchema,
  publishBroadcast,
  setBroadcastEmail,
} from "@catalyst-v2/core/placements";
import { error, fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import { runServerEffect } from "./effect-result.server";
import { diagnose } from "./error-message.server";

export const loadBroadcasts = async (actor: Actor) => {
  const result = await runServerEffect(broadcastOptions(actor));

  if (!result.ok) {
    error(
      diagnose(result.error).status ?? 500,
      "Could not load announcements."
    );
  }

  return result.value;
};

export const changeBroadcastEmail = async (actor: Actor, request: Request) => {
  const form = await request.formData();
  const value = form.get("email");

  if (value !== "on" && value !== "off") {
    return fail(400, { problem: "Choose an email option." });
  }

  const result = await runServerEffect(
    setBroadcastEmail(actor, value === "on")
  );

  if (!result.ok || !result.value) {
    return fail(500, { problem: "Could not update announcement email." });
  }

  return {
    message:
      value === "on"
        ? "Normal announcement email enabled."
        : "Normal announcement email disabled. Important email stays on.",
  };
};

export const submitBroadcast = async (actor: Actor, request: Request) => {
  const form = await request.formData();

  const decoded = Schema.decodeUnknownResult(broadcastSchema)({
    ...Object.fromEntries(form),
    important: form.get("important") === "on",
  });

  if (Result.isFailure(decoded)) {
    return fail(400, {
      problem:
        "Choose an audience, enter a title of 3 to 200 characters and write a message of up to 10,000 characters.",
    });
  }

  const result = await runServerEffect(
    publishBroadcast({ ...decoded.success, actor })
  );

  if (!result.ok) {
    const issue = diagnose(result.error);

    return fail(issue.status ?? 500, { problem: issue.message });
  }

  return {
    message:
      decoded.success.slug === undefined
        ? `Published “${result.value.title}”.`
        : `Updated “${result.value.title}”. Readers will see Edited.`,
  };
};
