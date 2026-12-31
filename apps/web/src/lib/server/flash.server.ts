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
const STUDENT_FLASH_COOKIE = "student_flash";
const STUDENT_FLASH_PATH = "/student";
const ADVISER_FLASH_COOKIE = "adviser_flash";
const ADVISER_FLASH_PATH = "/adviser";
const AUDITOR_FLASH_COOKIE = "auditor_flash";
const AUDITOR_FLASH_PATH = "/auditor";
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

export interface ConsequenceField {
  readonly label: string;
  readonly before: string | number | null | undefined;
  readonly after: string | number | null | undefined;
}

export const field: (
  label: string,
  before: string | number | null | undefined,
  after: string | number | null | undefined
) => ConsequenceField = (label, before, after) => ({ label, before, after });

const diffOf = (
  label: string,
  before: string | number | null | undefined,
  after: string | number | null | undefined
) =>
  displayOf(before) === displayOf(after)
    ? null
    : `${label}: ${displayOf(before)} → ${displayOf(after)}`;

export interface ConsequenceInput<
  Before,
  After,
  ReadError,
  WriteError,
  R1,
  R2,
> {
  readonly cookies: Cookies;
  readonly before: Effect.Effect<Option.Option<Before>, ReadError, R1>;
  readonly write: Effect.Effect<After, WriteError, R2>;
  readonly changes: (
    before: Before,
    after: After
  ) => readonly ConsequenceField[];
  readonly text: (after: After) => string;
  readonly noChangesText: (after: After) => string;
  readonly title: string;
  readonly tone?: ActionTone;
  readonly surface?: "alert" | "toast";
}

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

const writeFeedback = (
  cookies: Cookies,
  cookie: string,
  path: string,
  feedback: FlashFeedback
) => {
  cookies.set(cookie, encode(feedback), {
    httpOnly: true,
    maxAge: FLASH_MAX_AGE,
    path,
    sameSite: "lax",
  });
};

export const setFlashFeedback = (cookies: Cookies, feedback: FlashFeedback) => {
  writeFeedback(cookies, FLASH_COOKIE, FLASH_PATH, feedback);
};

export const setStudentFlashFeedback = (
  cookies: Cookies,
  feedback: FlashFeedback
) => {
  writeFeedback(cookies, STUDENT_FLASH_COOKIE, STUDENT_FLASH_PATH, feedback);
};

type Decide = <Before, After, ReadError, WriteError, R1, R2>(
  input: ConsequenceInput<Before, After, ReadError, WriteError, R1, R2>
) => Effect.Effect<After, ReadError | WriteError, R1 | R2>;

export const decide: Decide = (input) =>
  Effect.gen(function* decideConsequence() {
    const image = yield* input.before;
    const after = yield* input.write;

    const lines = Option.isNone(image)
      ? []
      : input.changes(image.value, after).flatMap((item) => {
          const line = diffOf(item.label, item.before, item.after);

          return line === null ? [] : [line];
        });

    const feedback: FlashFeedback = {
      text: lines.length > 0 ? input.text(after) : input.noChangesText(after),
      title: input.title,
      tone: input.tone ?? "success",
      surface: input.surface ?? (lines.length >= 3 ? "alert" : "toast"),
    };

    if (lines.length > 0) {
      feedback.changes = lines;
    }

    return yield* Effect.sync(() => {
      setFlashFeedback(input.cookies, feedback);

      return after;
    });
  });

const feedbackFor = (text: string, options?: FlashOptions) => {
  const feedback: FlashFeedback = {
    text,
    tone: options?.tone ?? "success",
  };

  const changes = options?.changes;

  if (changes !== undefined) {
    feedback.changes = changes;
  }

  if (options?.link !== undefined) {
    feedback.link = options.link;
  }

  if (options?.surface !== undefined) {
    feedback.surface = options.surface;
  } else if (changes !== undefined && changes.length >= 3) {
    feedback.surface = "alert";
  }

  if (options?.title !== undefined) {
    feedback.title = options.title;
  }

  return feedback;
};

export const setFlash = (
  cookies: Cookies,
  text: string,
  options?: FlashOptions
) => {
  setFlashFeedback(cookies, feedbackFor(text, options));
};

export const setStudentFlash = (
  cookies: Cookies,
  text: string,
  options?: FlashOptions
) => {
  setStudentFlashFeedback(cookies, feedbackFor(text, options));
};

const readFlash = (cookies: Cookies, cookie: string, path: string) => {
  const raw = cookies.get(cookie) ?? null;

  if (raw !== null) {
    cookies.delete(cookie, { path });
  }

  return raw === null ? null : parse(raw);
};

export const takeFlash = (cookies: Cookies) =>
  readFlash(cookies, FLASH_COOKIE, FLASH_PATH);

export const takeStudentFlash = (cookies: Cookies) =>
  readFlash(cookies, STUDENT_FLASH_COOKIE, STUDENT_FLASH_PATH);

export const setAdviserFlash = (
  cookies: Cookies,
  text: string,
  options?: FlashOptions
) => {
  writeFeedback(
    cookies,
    ADVISER_FLASH_COOKIE,
    ADVISER_FLASH_PATH,
    feedbackFor(text, options)
  );
};

export const takeAdviserFlash = (cookies: Cookies) =>
  readFlash(cookies, ADVISER_FLASH_COOKIE, ADVISER_FLASH_PATH);

export const setAuditorFlash = (
  cookies: Cookies,
  text: string,
  options?: FlashOptions
) => {
  writeFeedback(
    cookies,
    AUDITOR_FLASH_COOKIE,
    AUDITOR_FLASH_PATH,
    feedbackFor(text, options)
  );
};

export const takeAuditorFlash = (cookies: Cookies) =>
  readFlash(cookies, AUDITOR_FLASH_COOKIE, AUDITOR_FLASH_PATH);

const POSTING_FLASH_COOKIE = "posting_flash";
const POSTING_FLASH_PATH = "/company-representative/postings";

export const setPostingFlash = (
  cookies: Cookies,
  text: string,
  title: string
) => {
  writeFeedback(
    cookies,
    POSTING_FLASH_COOKIE,
    POSTING_FLASH_PATH,
    feedbackFor(text, { surface: "toast", title })
  );
};

export const takePostingFlash = (cookies: Cookies) =>
  readFlash(cookies, POSTING_FLASH_COOKIE, POSTING_FLASH_PATH);
