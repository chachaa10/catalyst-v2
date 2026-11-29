import type { DrainContext, DrainFn, WideEvent } from "evlog";
import { createFsDrain } from "evlog/fs";
import { composeDrains } from "evlog/toolkit";

import type { CapturedMessage } from "./evlog-capture.server";

/**
 * The dev terminal view of a wide event.
 *
 * evlog prints every field on one line, so a captured body arrives as one
 * screen-wide row. This prints the payload as an indented block instead and
 * leaves the JSONL file as the machine-readable source.
 *
 * Only wire this drain in dev.
 */

/** Keys the header line and the payload blocks already cover. */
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

/** Characters of a body to print. The log file keeps the whole 4 KB. */
const PRINT_LIMIT_CHARS = 1200;

/** Human wording for the machine reason stored on the event. */
const OMIT_REASON: Record<string, string> = {
  "auth-route": "auth route",
  "content-type": "content type not readable",
  credentials: "credential route",
  download: "download",
  empty: "empty",
  identity: "identity route",
  "not-an-api-route": "route keeps no payload",
  stream: "streamed",
  "too-large": "too large",
  unreadable: "unreadable",
};

const useColor =
  process.stdout.isTTY === true && process.env.NO_COLOR === undefined;

const paint = (code: string, text: string): string =>
  useColor ? `\u001B[${code}m${text}\u001B[0m` : text;

const LEVEL_COLOR: Record<string, string> = {
  debug: "2",
  error: "31",
  fatal: "35",
  info: "32",
  trace: "2",
  warn: "33",
};

interface Block {
  readonly head: string;
  readonly label: string;
  readonly lines: readonly string[];
}

const formatBytes = (bytes: number | null): string => {
  if (bytes === null) {
    return "size unknown";
  }

  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
};

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }

  if (typeof value !== "object") {
    return String(value);
  }

  const pairs: string[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined || item === null) {
      continue;
    }

    pairs.push(
      `${key}=${typeof item === "object" ? JSON.stringify(item) : String(item)}`
    );
  }

  return pairs.join(" ");
};

const headerLine = (event: WideEvent): string => {
  const timestamp =
    typeof event.timestamp === "string" ? event.timestamp.slice(11, 23) : "";
  const level = String(event.level ?? "info").toUpperCase();
  const parts = [
    paint("2", timestamp),
    paint(LEVEL_COLOR[level.toLowerCase()] ?? "0", level),
    paint("36", `[${String(event.service ?? "")}]`),
  ];

  const { method, path } = event;
  if (typeof method === "string" && typeof path === "string") {
    parts.push(`${method} ${path}`);
  }

  const status = typeof event.status === "number" ? event.status : null;
  if (status !== null) {
    parts.push(paint(status >= 400 ? "31" : "32", String(status)));
  }

  if (typeof event.duration === "string") {
    parts.push(paint("2", `in ${event.duration}`));
  }

  return parts.join(" ");
};

const describePayload = (payload: CapturedMessage): string => {
  const details: string[] = [];

  if (payload.contentType !== null) {
    details.push(payload.contentType);
  }

  if (payload.sizeBytes !== null) {
    details.push(formatBytes(payload.sizeBytes));
  }

  if (payload.body !== undefined && payload.truncated === true) {
    details.push("clipped");
  }

  const summary = details.join(", ");

  if (payload.body !== undefined) {
    return summary;
  }

  const reason = payload.omitted ?? "";
  const note = OMIT_REASON[reason] ?? reason;

  return summary === "" ? `(${note})` : `${summary} (${note})`;
};

/** A body renders inline when it is one short line, as a block otherwise. */
const payloadBlock = (label: string, payload: CapturedMessage): Block => {
  const summary = describePayload(payload);
  const { body } = payload;

  if (body === undefined) {
    return { head: summary, label, lines: [] };
  }

  const text =
    typeof body === "string" ? body : (JSON.stringify(body, null, 2) ?? "null");
  const shown =
    text.length > PRINT_LIMIT_CHARS ? text.slice(0, PRINT_LIMIT_CHARS) : text;

  if (!shown.includes("\n") && shown.length <= INLINE_BODY_LIMIT) {
    return { head: `${summary} — ${JSON.stringify(shown)}`, label, lines: [] };
  }

  const lines = shown.split("\n");

  if (shown.length < text.length) {
    lines.push(
      `… ${formatBytes(payload.sizeBytes)} in .evlog/logs for the rest`
    );
  }

  return { head: summary, label, lines };
};

const errorBlock = (error: unknown): Block => {
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    const message = typeof record.message === "string" ? record.message : "";
    const stack = typeof record.stack === "string" ? record.stack : "";

    return {
      head: message === "" ? formatValue(error) : message,
      label: "error",
      lines: stack === "" ? [] : stack.split("\n"),
    };
  }

  return { head: formatValue(error), label: "error", lines: [] };
};

const collectBlocks = (event: WideEvent): Block[] => {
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
    if (
      typeof payload === "object" &&
      payload !== null &&
      "contentType" in payload
    ) {
      blocks.push(payloadBlock(key, payload as CapturedMessage));
    }
  }

  return blocks;
};

const render = (event: WideEvent): string => {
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

const terminalDrain = (ctx: DrainContext): void => {
  process.stdout.write(`${render(ctx.event)}\n`);
};

/** Write the JSONL file and print the readable block beside it. */
export const createDevDrain = (): DrainFn =>
  composeDrains([createFsDrain(), terminalDrain], { name: "dev-terminal" });
