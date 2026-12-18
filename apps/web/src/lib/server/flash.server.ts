import type { Cookies } from "@sveltejs/kit";
import { Effect, Option, Schema } from "effect";

import type {
  ActionFeedback,
  ActionTone,
} from "#lib/feedback/action-toast-message.ts";

export type FlashFeedback = ActionFeedback;

export type FlashOptions = Omit<ActionFeedback, "text" | "tone"> & {
  tone?: ActionTone;
};

const FLASH_COOKIE = "admin_flash";
const FLASH_MAX_AGE = 30;
const FLASH_PATH = "/admin";
const MAX_CHANGES = 8;
const MAX_VALUE = 120;

const tones = new Set<ActionTone>(["error", "info", "success", "warning"]);

const flashLinkSchema = Schema.Struct({
  href: Schema.String,
  label: Schema.String,
});

const flashSchema = Schema.Struct({
  changes: Schema.optional(Schema.Array(Schema.String)),
  link: Schema.optional(flashLinkSchema),
  surface: Schema.optional(Schema.Literals(["alert", "toast"])),
  text: Schema.String,
  title: Schema.optional(Schema.String),
  tone: Schema.optional(
    Schema.Literals(["error", "info", "success", "warning"])
  ),
  v: Schema.optional(Schema.Literal(1)),
});

const displayOf = (value: string | number | null | undefined) => {
  const text =
    value === null || value === undefined ? "" : String(value).trim();

  return text.length === 0 ? "—" : text;
};

export const flashValue = displayOf;

export const flashChange = (
  label: string,
  before: string | number | null | undefined,
  after: string | number | null | undefined
) => `${label}: ${displayOf(before)} → ${displayOf(after)}`;

const diffOf = (
  label: string,
  before: string | number | null | undefined,
  after: string | number | null | undefined
) =>
  displayOf(before) === displayOf(after)
    ? null
    : flashChange(label, before, after);

export const flashDiffs = (
  pairs: readonly (readonly [
    string,
    string | number | null | undefined,
    string | number | null | undefined,
  ])[]
) =>
  pairs.flatMap(([label, before, after]) => {
    const line = diffOf(label, before, after);

    return line === null ? [] : [line];
  });

const clip = (text: string) =>
  text.length <= MAX_VALUE ? text : `${text.slice(0, MAX_VALUE - 1)}…`;

const sanitize = (feedback: FlashFeedback) => {
  const tone = tones.has(feedback.tone) ? feedback.tone : "success";

  const changes = (feedback.changes ?? [])
    .filter((line) => line.trim().length > 0)
    .map((line) => clip(line.trim()))
    .slice(0, MAX_CHANGES);

  const link =
    feedback.link !== undefined &&
    feedback.link.href.startsWith("/") &&
    !feedback.link.href.startsWith("//")
      ? { href: clip(feedback.link.href), label: clip(feedback.link.label) }
      : undefined;

  const sanitized: FlashFeedback = {
    text: clip(feedback.text.trim()) || "Done.",
    tone,
  };

  if (changes.length > 0) {
    sanitized.changes = changes;
  }

  if (link !== undefined) {
    sanitized.link = link;
  }

  if (feedback.surface !== undefined) {
    sanitized.surface = feedback.surface;
  }

  if (feedback.title !== undefined && feedback.title.trim().length > 0) {
    sanitized.title = clip(feedback.title.trim());
  }

  return sanitized;
};

const encode = (feedback: FlashFeedback) => {
  const sanitized = sanitize(feedback);

  let encoded = encodeURIComponent(JSON.stringify({ v: 1, ...sanitized }));

  while (encoded.length > 3500 && (sanitized.changes?.length ?? 0) > 0) {
    sanitized.changes = (sanitized.changes ?? []).slice(0, -1);

    encoded = encodeURIComponent(JSON.stringify({ v: 1, ...sanitized }));
  }

  return encoded;
};

const jsonOf = (candidate: string) =>
  Option.getOrNull(
    Effect.runSync(
      Effect.option(
        Effect.try({
          catch: () => null,
          try: () => {
            const parsed: unknown = JSON.parse(candidate);

            return parsed;
          },
        })
      )
    )
  );

const decodedOf = (raw: string) =>
  Option.getOrElse(
    Effect.runSync(
      Effect.option(
        Effect.try({
          catch: () => raw,
          try: () => decodeURIComponent(raw),
        })
      )
    ),
    () => raw
  );

const feedbackOf = (candidate: string) => {
  const decoded = Schema.decodeUnknownOption(flashSchema)(jsonOf(candidate));

  if (Option.isNone(decoded)) {
    return null;
  }

  const { value } = decoded;

  const link =
    value.link !== undefined &&
    value.link.href.startsWith("/") &&
    !value.link.href.startsWith("//")
      ? { href: value.link.href, label: value.link.label }
      : undefined;

  const feedback: FlashFeedback = {
    text: value.text,
    tone: value.tone ?? "success",
  };

  if (value.changes !== undefined) {
    feedback.changes = value.changes;
  }

  if (link !== undefined) {
    feedback.link = link;
  }

  if (value.surface !== undefined) {
    feedback.surface = value.surface;
  }

  if (value.title !== undefined) {
    feedback.title = value.title;
  }

  return sanitize(feedback);
};

const parse = (raw: string) => {
  for (const candidate of [raw, decodedOf(raw)]) {
    const feedback = feedbackOf(candidate);

    if (feedback !== null) {
      return feedback;
    }
  }

  return sanitize({ text: raw, tone: "success" });
};

export const setFlashFeedback = (cookies: Cookies, feedback: FlashFeedback) => {
  cookies.set(FLASH_COOKIE, encode(feedback), {
    httpOnly: true,
    maxAge: FLASH_MAX_AGE,
    path: FLASH_PATH,
    sameSite: "lax",
  });
};

export const setFlash = (
  cookies: Cookies,
  text: string,
  options?: FlashOptions
) => {
  const feedback: FlashFeedback = {
    text,
    tone: options?.tone ?? "success",
  };

  if (options?.changes !== undefined) {
    feedback.changes = options.changes;
  }

  if (options?.link !== undefined) {
    feedback.link = options.link;
  }

  if (options?.surface !== undefined) {
    feedback.surface = options.surface;
  }

  if (options?.title !== undefined) {
    feedback.title = options.title;
  }

  setFlashFeedback(cookies, feedback);
};

export const takeFlash = (cookies: Cookies) => {
  const raw = cookies.get(FLASH_COOKIE) ?? null;

  if (raw !== null) {
    cookies.delete(FLASH_COOKIE, { path: FLASH_PATH });
  }

  return raw === null ? null : parse(raw);
};
