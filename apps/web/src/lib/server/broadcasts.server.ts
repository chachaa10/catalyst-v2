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

  const time = form.get("publishAt");
  form.delete("publishAt");

  if (
    time !== null &&
    time !== "" &&
    !Schema.is(
      Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u))
    )(time)
  ) {
    return fail(400, { problem: "Enter a valid date and time in Manila." });
  }

  const publishAt =
    time !== null && time !== "" ? new Date(`${time}:00+08:00`) : undefined;

  if (
    publishAt !== undefined &&
    (!Number.isFinite(publishAt.getTime()) || publishAt.getTime() <= Date.now())
  ) {
    return fail(400, { problem: "Choose a future date and time in Manila." });
  }

  const decoded = Schema.decodeUnknownResult(broadcastSchema)({
    ...Object.fromEntries(form),
    publishAt,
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

  if (publishAt !== undefined) {
    return {
      message: `Scheduled “${
        result.value.title
      }” for ${publishAt.toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
      })} Manila time.`,
    };
  }

  return {
    message:
      decoded.success.slug === undefined
        ? `Published “${result.value.title}”.`
        : `Updated “${result.value.title}”. Readers will see Edited.`,
  };
};
