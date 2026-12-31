import { randomUUID } from "node:crypto";

import { uploadStoredFile } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  archiveBroadcast,
  broadcastOptions,
  broadcastSchema,
  publishBroadcast,
  setBroadcastEmail,
} from "@catalyst-v2/core/placements";
import type {
  BroadcastAttachmentInput,
  BroadcastFiltersInput,
} from "@catalyst-v2/core/placements";
import { error, fail } from "@sveltejs/kit";
import { Result, Schema } from "effect";

import { textOf } from "./admin-load.server";
import { runServerEffect } from "./effect-result.server";
import { diagnose } from "./error-message.server";
import { deleteStoredFiles } from "./storage-cleanup.server";

const maxAttachmentBytes = 10 * 1024 * 1024;
const maxAttachments = 5;

const allowedAttachmentTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "text/plain",
  "image/jpeg",
  "image/png",
]);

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

const uploadAttachment = async (file: File) => {
  if (!allowedAttachmentTypes.has(file.type)) {
    return {
      problem: `The file "${file.name}" is not an allowed attachment type.`,
    };
  }

  if (file.size > maxAttachmentBytes) {
    return {
      problem: `The file "${file.name}" is larger than 10 MB.`,
    };
  }

  const storageKey = `files/${new Date().toISOString().slice(0, 7).replace("-", "/")}/${randomUUID()}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  const stored = await runServerEffect(
    uploadStoredFile({
      bytes,
      contentType: file.type,
      key: storageKey,
    })
  );

  if (!stored.ok) {
    return {
      problem: `The file "${file.name}" could not be uploaded. Try again.`,
    };
  }

  return {
    attachment: {
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      storageKey,
    } satisfies BroadcastAttachmentInput,
  };
};

const uploadAttachments = async (form: FormData) => {
  const files = form
    .getAll("attachments")
    .filter((value): value is File => value instanceof File && value.size > 0);

  if (files.length > maxAttachments) {
    return {
      ok: false as const,
      problem: `Attach up to ${maxAttachments} files at a time.`,
    };
  }

  const results = await Promise.all(files.map(uploadAttachment));

  const attachments = results.flatMap((result) =>
    result.attachment === undefined ? [] : [result.attachment]
  );

  const problem = results.find(
    (result) => result.problem !== undefined
  )?.problem;

  if (problem !== undefined) {
    await runServerEffect(
      deleteStoredFiles(attachments.map((item) => item.storageKey))
    );

    return { ok: false as const, problem };
  }

  return { attachments, ok: true as const };
};

const filtersOf = (form: FormData, audience: string) => {
  const filters: BroadcastFiltersInput = {};

  if (audience !== "students") {
    return filters;
  }

  const termId = textOf(form, "termId");
  const programId = textOf(form, "programId");
  const sectionId = textOf(form, "sectionId");
  const yearLevel = textOf(form, "yearLevel");

  if (termId !== "") {
    filters.termId = termId;
  }

  if (programId !== "") {
    filters.programId = programId;
  }

  if (sectionId !== "") {
    filters.sectionId = sectionId;
  }

  if (yearLevel !== "") {
    filters.yearLevel = Number(yearLevel);
  }

  return filters;
};

const scheduleDateOf = (form: FormData) => {
  const time = textOf(form, "publishAt");

  if (
    time === "" ||
    !Schema.is(
      Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u))
    )(time)
  ) {
    return null;
  }

  const date = new Date(`${time}:00+08:00`);

  return Number.isFinite(date.getTime()) && date.getTime() > Date.now()
    ? date
    : null;
};

interface DraftPayload {
  audience: string;
  body: string;
  draft?: boolean;
  filters?: BroadcastFiltersInput;
  important: boolean;
  publishAt?: Date;
  slug?: string;
  title: string;
}

const successMessageOf = (input: {
  mode: "draft" | "publish" | "schedule";
  publishAt: Date | undefined;
  title: string;
  updated: boolean;
}) => {
  if (input.updated) {
    return `Updated “${input.title}”.`;
  }

  if (input.mode === "draft") {
    return `Saved draft “${input.title}”.`;
  }

  if (input.mode === "schedule" && input.publishAt !== undefined) {
    return `Scheduled “${input.title}” for ${input.publishAt.toLocaleString("en-PH", { timeZone: "Asia/Manila" })} Manila time.`;
  }

  return `Published “${input.title}”.`;
};

export const submitBroadcast = async (
  actor: Actor,
  request: Request,
  mode: "draft" | "publish" | "schedule" = "publish"
) => {
  const form = await request.formData();
  const slug = textOf(form, "slug");
  const audience = textOf(form, "audience");
  const publishAt = mode === "schedule" ? scheduleDateOf(form) : undefined;

  if (mode === "schedule" && publishAt === null) {
    return fail(400, { problem: "Choose a future date and time in Manila." });
  }

  const filters = filtersOf(form, audience);

  const payload: DraftPayload = {
    audience,
    body: textOf(form, "body"),
    filters,
    important: form.get("important") === "on",
    title: textOf(form, "title"),
  };

  if (mode === "draft") {
    payload.draft = true;
  }

  if (publishAt !== undefined && publishAt !== null) {
    payload.publishAt = publishAt;
  }

  if (slug !== "") {
    payload.slug = slug;
  }

  const decoded = Schema.decodeResult(broadcastSchema)(payload);

  if (Result.isFailure(decoded)) {
    return fail(400, {
      problem:
        "Choose an audience, enter a title of 3 to 200 characters and write a message of up to 10,000 characters. Check the student filters and schedule.",
    });
  }

  const uploaded = await uploadAttachments(form);

  if (!uploaded.ok) {
    return fail(400, { problem: uploaded.problem });
  }

  const result = await runServerEffect(
    publishBroadcast({
      actor,
      attachments: uploaded.attachments,
      ...decoded.success,
    })
  );

  if (!result.ok) {
    await runServerEffect(
      deleteStoredFiles(uploaded.attachments.map((item) => item.storageKey))
    );
    const issue = diagnose(result.error);

    return fail(issue.status ?? 500, { problem: issue.message });
  }

  return {
    message: successMessageOf({
      mode,
      publishAt: publishAt ?? undefined,
      title: result.value.title,
      updated: slug !== "",
    }),
  };
};

export const submitArchive = async (actor: Actor, request: Request) => {
  const form = await request.formData();
  const slug = textOf(form, "slug");
  const reason = textOf(form, "reason");

  if (slug === "") {
    return fail(400, { problem: "Choose an announcement to archive." });
  }

  const result = await runServerEffect(
    archiveBroadcast({ actor, reason, slug })
  );

  if (!result.ok) {
    const issue = diagnose(result.error);

    return fail(issue.status ?? 500, { problem: issue.message });
  }

  return { message: "Announcement archived." };
};
