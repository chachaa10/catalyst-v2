import { settle } from "../settle";

/**
 * Payload capture for evlog wide events.
 *
 * evlog records the method, path, status, duration, and safe headers of each
 * request. It never records a payload. These helpers add two fields to the wide
 * event:
 *
 * - `request` and `response` metadata on every route: media type and byte size.
 * - `request.body` and `response.body` on the API routes, redacted and clipped.
 *
 * A payload stays bounded. A body larger than {@link READ_LIMIT_BYTES} keeps
 * metadata only. A body that streams keeps metadata only, because reading it
 * would delay the client. Credential routes keep no payload at all.
 *
 * Redaction has three layers. evlog masks PII patterns on every string when the
 * hook enables `redact`. {@link PRIVATE_KEYS} blanks whole JSON keys here.
 * JSON is stored as an object rather than a string so evlog can reach the leaf
 * values. A body that is not JSON is stored clipped and masked by evlog alone.
 */

/** Payload size that reaches the log, after redaction. */
export const PAYLOAD_LIMIT_BYTES = 4096;

/** Highest body size worth reading. A larger body keeps metadata only. */
const READ_LIMIT_BYTES = 512 * 1024;

/** Routes that carry a payload worth reading. */
const PAYLOAD_PATH = /^\/(?:api|rpc)(?:\/|$)/u;

/**
 * Routes that never keep a payload, with the reason stored on the event.
 *
 * `/api/ai` is captured on purpose. It holds free-form student text, so add it
 * here when that text must stay out of the log.
 */
const SKIPPED_PATHS: readonly {
  readonly path: RegExp;
  readonly reason: string;
}[] = [
  { path: /^\/api\/auth(?:\/|$)/u, reason: "auth-route" },
  { path: /^\/api\/login$/u, reason: "credentials" },
  { path: /^\/api\/signup(?:\/|$)/u, reason: "credentials" },
  { path: /^\/api\/resend-verification$/u, reason: "identity" },
];

/**
 * JSON keys whose value never reaches the log, lowercased.
 *
 * `docs/architecture.md` keeps names, emails, and document contents out of the
 * log. The key names below cover the document family. evlog masks the emails.
 */
const PRIVATE_KEYS = new Set([
  "accesstoken",
  "address",
  "api_key",
  "apikey",
  "authorization",
  "base64",
  "birthdate",
  "blob",
  "content",
  "contents",
  "cookie",
  "dataurl",
  "document",
  "documentcontent",
  "documents",
  "file",
  "filecontent",
  "files",
  "password",
  "passwordconfirmation",
  "passwd",
  "secret",
  "secretkey",
  "ssn",
  "tin",
  "token",
]);

/** Keys a parsed object must never carry, to keep the merge off the prototype. */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export interface CapturedMessage {
  readonly body?: unknown;
  readonly contentType: string | null;
  /** Why the event holds no body. Absent when `body` is present. */
  readonly omitted?: string;
  readonly sizeBytes: number | null;
  readonly truncated?: boolean;
}

interface BodyPolicy {
  readonly capture: boolean;
  readonly reason: string;
}

interface ReadResult {
  readonly bytes: number;
  readonly text: string;
  readonly truncated: boolean;
}

const bodyPolicyFor = (path: string): BodyPolicy => {
  if (!PAYLOAD_PATH.test(path)) {
    return { capture: false, reason: "not-an-api-route" };
  }

  for (const rule of SKIPPED_PATHS) {
    if (rule.path.test(path)) {
      return { capture: false, reason: rule.reason };
    }
  }

  return { capture: true, reason: "" };
};

const isJsonType = (mediaType: string | null): boolean =>
  mediaType !== null &&
  (mediaType === "application/json" || mediaType.endsWith("+json"));

const isStreamType = (mediaType: string | null): boolean =>
  mediaType === "text/event-stream" || mediaType === "application/x-ndjson";

const isReadableType = (mediaType: string | null): boolean =>
  mediaType !== null &&
  !isStreamType(mediaType) &&
  (isJsonType(mediaType) ||
    mediaType === "application/x-www-form-urlencoded" ||
    mediaType.startsWith("text/"));

const mediaTypeOf = (headers: Headers): string | null => {
  const declared = headers.get("content-type");
  if (declared === null) {
    return null;
  }

  const [mediaType] = declared.split(";");
  const normalized = mediaType?.trim().toLowerCase() ?? "";
  return normalized === "" ? null : normalized;
};

const declaredSizeOf = (headers: Headers): number | null => {
  const declared = headers.get("content-length");
  if (declared === null) {
    return null;
  }

  const size = Number(declared);
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
};

const byteLengthOf = (value: string): number =>
  new TextEncoder().encode(value).byteLength;

const clip = (
  text: string
): { readonly text: string; readonly truncated: boolean } => {
  const encoded = new TextEncoder().encode(text);
  if (encoded.byteLength <= PAYLOAD_LIMIT_BYTES) {
    return { text, truncated: false };
  }

  return {
    text: new TextDecoder("utf-8").decode(
      encoded.subarray(0, PAYLOAD_LIMIT_BYTES)
    ),
    truncated: true,
  };
};

const scrub = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => scrub(item));
  }

  if (value === null || typeof value !== "object") {
    return value;
  }

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }

    out[key] = PRIVATE_KEYS.has(key.toLowerCase()) ? "[REDACTED]" : scrub(item);
  }

  return out;
};

interface ReadState {
  readonly bytes: number;
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * Pull one chunk and continue. Async recursion keeps the read sequential, which
 * a stream needs, without an `await` inside a loop.
 */
const readChunks = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  limit: number,
  state: ReadState
): Promise<ReadState | null> => {
  const chunk = await settle(() => reader.read());

  if (!chunk.ok) {
    await settle(() => reader.cancel());
    return null;
  }

  if (chunk.value.done === true) {
    return state;
  }

  const { value } = chunk.value;
  if (value === undefined) {
    return state;
  }

  const bytes = state.bytes + value.byteLength;

  if (bytes > limit) {
    const text =
      state.text +
      decoder.decode(value.subarray(0, limit - state.bytes), { stream: true });
    await settle(() => reader.cancel());
    return { bytes, text, truncated: true };
  }

  const next = await readChunks(reader, decoder, limit, {
    bytes,
    text: state.text + decoder.decode(value, { stream: true }),
    truncated: false,
  });

  return next;
};

/**
 * Read a stream up to `limit` bytes, then release the reader.
 *
 * Returns `null` when the stream fails. The caller then keeps metadata only.
 */
const readStream = async (
  stream: ReadableStream<Uint8Array> | null,
  limit: number
): Promise<ReadResult | null> => {
  if (stream === null) {
    return { bytes: 0, text: "", truncated: false };
  }

  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  const state = await readChunks(reader, decoder, limit, {
    bytes: 0,
    text: "",
    truncated: false,
  });

  if (state === null) {
    return null;
  }

  return {
    bytes: state.bytes,
    text: state.text + decoder.decode(),
    truncated: state.truncated,
  };
};

/**
 * Turn raw body text into a value the event can hold.
 *
 * JSON becomes an object, so evlog reaches the leaf values. Everything else
 * becomes clipped text.
 */
const toPayload = async (
  read: ReadResult,
  mediaType: string | null
): Promise<{ readonly body: unknown; readonly truncated: boolean }> => {
  if (read.text.trim() === "") {
    return { body: null, truncated: read.truncated };
  }

  if (!(isJsonType(mediaType) && !read.truncated)) {
    const clipped = clip(read.text);
    return { body: clipped.text, truncated: clipped.truncated };
  }

  const parsed = await settle(() => Promise.resolve(JSON.parse(read.text)));
  if (!parsed.ok) {
    const clipped = clip(read.text);
    return { body: clipped.text, truncated: clipped.truncated };
  }

  const scrubbed = scrub(parsed.value);
  const serialized = JSON.stringify(scrubbed) ?? "null";

  if (byteLengthOf(serialized) <= PAYLOAD_LIMIT_BYTES) {
    return { body: scrubbed, truncated: false };
  }

  return { body: clip(serialized).text, truncated: true };
};

/** Describe an incoming request. Start this before `resolve`, await it after. */
export const describeRequest = async (
  request: Request,
  path: string
): Promise<CapturedMessage> => {
  const policy = bodyPolicyFor(path);
  const contentType = mediaTypeOf(request.headers);
  const sizeBytes = declaredSizeOf(request.headers);
  const metadata = { contentType, sizeBytes };

  if (!policy.capture) {
    return { ...metadata, omitted: policy.reason };
  }

  if (!isReadableType(contentType)) {
    return { ...metadata, omitted: "content-type" };
  }

  if (sizeBytes !== null && sizeBytes > READ_LIMIT_BYTES) {
    return { ...metadata, omitted: "too-large" };
  }

  if (request.body === null || request.bodyUsed) {
    return { ...metadata, omitted: "empty" };
  }

  const read = await readStream(request.clone().body, READ_LIMIT_BYTES);
  if (read === null) {
    return { ...metadata, omitted: "unreadable" };
  }

  if (read.bytes === 0) {
    return { ...metadata, omitted: "empty" };
  }

  const payload = await toPayload(read, contentType);
  return { ...metadata, sizeBytes: sizeBytes ?? read.bytes, ...payload };
};

/** Describe a response. Call this right after `resolve` returns. */
export const describeResponse = async (
  response: Response,
  path: string
): Promise<CapturedMessage> => {
  const policy = bodyPolicyFor(path);
  const contentType = mediaTypeOf(response.headers);
  const sizeBytes = declaredSizeOf(response.headers);
  const metadata = { contentType, sizeBytes };

  if (!policy.capture) {
    return { ...metadata, omitted: policy.reason };
  }

  if (
    isStreamType(contentType) ||
    response.headers.has("x-vercel-ai-ui-message-stream")
  ) {
    return { ...metadata, omitted: "stream" };
  }

  if (response.headers.has("content-disposition")) {
    return { ...metadata, omitted: "download" };
  }

  if (!isReadableType(contentType)) {
    return { ...metadata, omitted: "content-type" };
  }

  if (sizeBytes !== null && sizeBytes > READ_LIMIT_BYTES) {
    return { ...metadata, omitted: "too-large" };
  }

  if (response.body === null || response.bodyUsed) {
    return { ...metadata, omitted: "empty" };
  }

  const read = await readStream(response.clone().body, READ_LIMIT_BYTES);
  if (read === null) {
    return { ...metadata, omitted: "unreadable" };
  }

  if (read.bytes === 0) {
    return { ...metadata, omitted: "empty" };
  }

  const payload = await toPayload(read, contentType);
  return { ...metadata, sizeBytes: sizeBytes ?? read.bytes, ...payload };
};
