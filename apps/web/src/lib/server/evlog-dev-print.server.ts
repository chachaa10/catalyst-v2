import { Predicate } from "effect";
import type { DrainContext, WideEvent } from "evlog";
import { createFsDrain } from "evlog/fs";
import { composeDrains } from "evlog/toolkit";

import type { CapturedMessage } from "./evlog-capture.server";

type PrintableValue = WideEvent[string];

const HIDDEN_KEYS = new Set([
  "duration",
  "durationMs",
  "environment",
  "level",
  "method",
  "path",
  "service",
  "status",
  "timestamp",
  "version",
]);

const PAYLOAD_KEYS = ["request", "response"] as const;

const INLINE_BODY_LIMIT = 80;

const PRINT_LIMIT_CHARS = 1200;

const OMIT_REASON = {
  "content-type": "content type not readable",
  download: "download",
  empty: "empty",
  stream: "streamed",
  unreadable: "unreadable",
} as const;

const isCapturedMessage = (value: PrintableValue): value is CapturedMessage => {
  if (!Predicate.isObject(value)) {
    return false;
  }

  if (
    !Predicate.hasProperty(value, "contentType") ||
    !Predicate.hasProperty(value, "sizeBytes")
  ) {
    return false;
  }

  const { contentType, sizeBytes } = value;

  return (
    (contentType === null || Predicate.isString(contentType)) &&
    (sizeBytes === null || Predicate.isNumber(sizeBytes))
  );
};

const useColor = process.stdout.isTTY && process.env["NO_COLOR"] === undefined;

const paint = (code: string, text: string) =>
  useColor ? `\u001B[${code}m${text}\u001B[0m` : text;

const LEVEL_COLOR = {
  debug: "2",
  error: "31",
  fatal: "35",
  info: "32",
  trace: "2",
  warn: "33",
} as const;

const levelColor = (level: string) => {
  const key = level.toLowerCase();

  return isLevelKey(key) ? LEVEL_COLOR[key] : "0";
};

const isLevelKey = (value: string): value is keyof typeof LEVEL_COLOR =>
  Object.hasOwn(LEVEL_COLOR, value);

const isOmitReason = (value: string): value is keyof typeof OMIT_REASON =>
  Object.hasOwn(OMIT_REASON, value);

const scalarText = (value: PrintableValue) => {
  if (
    Predicate.isString(value) ||
    Predicate.isNumber(value) ||
    Predicate.isBoolean(value) ||
    Predicate.isBigInt(value) ||
    Predicate.isSymbol(value)
  ) {
    return String(value);
  }

  return JSON.stringify(value) ?? "";
};

interface Block {
  readonly head: string;
  readonly label: string;
  readonly lines: readonly string[];
}

const formatBytes = (bytes: number | null) => {
  if (bytes === null) {
    return "size unknown";
  }

  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
};

const formatValue = (value: PrintableValue) => {
  if (value === null || value === undefined) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }

  if (
    Predicate.isString(value) ||
    Predicate.isNumber(value) ||
    Predicate.isBoolean(value) ||
    Predicate.isBigInt(value) ||
    Predicate.isSymbol(value)
  ) {
    return String(value);
  }

  if (!Predicate.isObject(value)) {
    return scalarText(value);
  }

  const pairs: string[] = [];

  for (const [key, item] of Object.entries(value)) {
    if (item === undefined || item === null) {
      continue;
    }

    pairs.push(
      `${key}=${
        Predicate.isObject(item) ? JSON.stringify(item) : scalarText(item)
      }`
    );
  }

  return pairs.join(" ");
};

const headerLine = (event: WideEvent) => {
  const timestamp = Predicate.isString(event.timestamp)
    ? event.timestamp.slice(11, 23)
    : "";

  const level = (event.level ?? "info").toUpperCase();

  const parts = [
    paint("2", timestamp),
    paint(levelColor(level), level),
    paint("36", `[${event.service ?? ""}]`),
  ];

  const { method, path } = event;

  if (Predicate.isString(method) && Predicate.isString(path)) {
    parts.push(`${method} ${path}`);
  }

  const status = Predicate.isNumber(event["status"]) ? event["status"] : null;

  if (status !== null) {
    parts.push(paint(status >= 400 ? "31" : "32", String(status)));
  }

  if (Predicate.isString(event.duration)) {
    parts.push(paint("2", `in ${event.duration}`));
  }

  return parts.join(" ");
};

const describePayload = (payload: CapturedMessage) => {
  const details: string[] = [];

  if (payload.contentType !== null) {
    details.push(payload.contentType);
  }

  if (payload.sizeBytes !== null) {
    details.push(formatBytes(payload.sizeBytes));
  }

  const summary = details.join(", ");

  if (payload.body !== undefined) {
    return summary;
  }

  const reason = payload.omitted ?? "";
  const note = isOmitReason(reason) ? OMIT_REASON[reason] : reason;

  return summary === "" ? `(${note})` : `${summary} (${note})`;
};

const payloadBlock = (label: string, payload: CapturedMessage) => {
  const summary = describePayload(payload);
  const headerKeys = Object.keys(payload.headers);

  const headerLines =
    headerKeys.length === 0
      ? []
      : [`headers: ${JSON.stringify(payload.headers)}`];

  const { body } = payload;

  if (body === undefined) {
    return { head: summary, label, lines: headerLines };
  }

  const text = Predicate.isString(body)
    ? body
    : (JSON.stringify(body, null, 2) ?? "null");

  const shown =
    text.length > PRINT_LIMIT_CHARS ? text.slice(0, PRINT_LIMIT_CHARS) : text;

  if (!shown.includes("\n") && shown.length <= INLINE_BODY_LIMIT) {
    return {
      head: `${summary} — ${JSON.stringify(shown)}`,
      label,
      lines: headerLines,
    };
  }

  const lines = [...headerLines, ...shown.split("\n")];

  if (shown.length < text.length) {
    lines.push(
      `… ${formatBytes(payload.sizeBytes)} in .evlog/logs for the rest`
    );
  }

  return { head: summary, label, lines };
};

const errorBlock = (error: PrintableValue) => {
  if (Predicate.isObject(error)) {
    const message =
      Predicate.hasProperty(error, "message") &&
      Predicate.isString(error.message)
        ? error.message
        : "";

    const stack =
      Predicate.hasProperty(error, "stack") && Predicate.isString(error.stack)
        ? error.stack
        : "";

    return {
      head: message === "" ? formatValue(error) : message,
      label: "error",
      lines: stack === "" ? [] : stack.split("\n"),
    };
  }

  return { head: formatValue(error), label: "error", lines: [] };
};

const collectBlocks = (event: WideEvent) => {
  const blocks: Block[] = [];

  for (const [key, value] of Object.entries(event)) {
    if (value === undefined || HIDDEN_KEYS.has(key)) {
      continue;
    }

    if (key === "request" || key === "response") {
      continue;
    }

    blocks.push(
      key === "error"
        ? errorBlock(value)
        : { head: formatValue(value), label: key, lines: [] }
    );
  }

  for (const key of PAYLOAD_KEYS) {
    const payload = event[key];

    if (isCapturedMessage(payload)) {
      blocks.push(payloadBlock(key, payload));
    }
  }

  return blocks;
};

const render = (event: WideEvent) => {
  const out = [headerLine(event)];
  const blocks = collectBlocks(event);

  for (const [index, block] of blocks.entries()) {
    const last = index === blocks.length - 1;
    const glyph = last ? "└─" : "├─";
    const continuation = last ? "     " : "│    ";

    out.push(`  ${glyph} ${paint("2", `${block.label}:`)} ${block.head}`);

    for (const line of block.lines) {
      out.push(`  ${continuation}${line}`);
    }
  }

  return out.join("\n");
};

interface DevDrainOptions {
  readonly dir?: string;
  readonly write?: (text: string) => void;
}

export const createDevDrain = (options: DevDrainOptions = {}) => {
  const write =
    options.write ??
    ((text: string) => {
      process.stdout.write(text);
    });

  const print = (ctx: DrainContext) => {
    write(`${render(ctx.event)}\n`);
  };

  const fsDrain =
    options.dir === undefined
      ? createFsDrain()
      : createFsDrain({ dir: options.dir });

  return composeDrains([fsDrain, print], { name: "dev-terminal" });
};
