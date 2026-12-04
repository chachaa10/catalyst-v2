import { settle } from "@/lib/settle";

export const PAYLOAD_LIMIT_BYTES = 4096;

const READ_LIMIT_BYTES = 512 * 1024;

const PAYLOAD_PATH = /^\/api(?:\/|$)/u;

const SKIPPED_PATHS: readonly {
  readonly path: RegExp;
  readonly reason: string;
}[] = [
  { path: /^\/api\/auth(?:\/|$)/u, reason: "auth-route" },
  { path: /^\/api\/login$/u, reason: "credentials" },
  { path: /^\/api\/signup(?:\/|$)/u, reason: "credentials" },
  { path: /^\/api\/resend-verification$/u, reason: "identity" },
];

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

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

interface CapturedJsonRecord {
  readonly [key: string]: CapturedJsonValue;
}

interface MutableJsonRecord {
  [key: string]: CapturedJsonValue;
}

export type CapturedJsonValue =
  | boolean
  | CapturedJsonRecord
  | null
  | number
  | readonly CapturedJsonValue[]
  | string;

interface ClippedText {
  readonly text: string;
  readonly truncated: boolean;
}

const isCapturedJson = (value: unknown): value is CapturedJsonValue => {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every((item) => isCapturedJson(item));
  }

  if (typeof value !== "object") {
    return false;
  }

  for (const item of Object.values(value)) {
    if (!isCapturedJson(item)) {
      return false;
    }
  }

  return true;
};

const isJsonArray = (
  value: CapturedJsonValue
): value is readonly CapturedJsonValue[] => Array.isArray(value);

const isJsonRecord = (value: CapturedJsonValue): value is CapturedJsonRecord =>
  !isJsonArray(value) && value !== null && typeof value === "object";

interface StreamChunk {
  readonly done: boolean;
  readonly value?: Uint8Array;
}

const isStreamChunk = (value: unknown): value is StreamChunk =>
  value !== null &&
  typeof value === "object" &&
  "done" in value &&
  typeof value.done === "boolean" &&
  (!("value" in value) ||
    value.value === undefined ||
    value.value instanceof Uint8Array);

export interface CapturedMessage {
  readonly body?: unknown;
  readonly contentType: string | null;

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

const bodyPolicyFor = (path: string) => {
  if (!PAYLOAD_PATH.test(path)) {
    return { capture: false, reason: "not-an-api-route" } satisfies BodyPolicy;
  }

  for (const rule of SKIPPED_PATHS) {
    if (rule.path.test(path)) {
      return { capture: false, reason: rule.reason } satisfies BodyPolicy;
    }
  }

  return { capture: true, reason: "" } satisfies BodyPolicy;
};

const isJsonType = (mediaType: string | null) =>
  mediaType !== null &&
  (mediaType === "application/json" || mediaType.endsWith("+json"));

const isStreamType = (mediaType: string | null) =>
  mediaType === "text/event-stream" || mediaType === "application/x-ndjson";

const isReadableType = (mediaType: string | null) =>
  mediaType !== null &&
  !isStreamType(mediaType) &&
  (isJsonType(mediaType) ||
    mediaType === "application/x-www-form-urlencoded" ||
    mediaType.startsWith("text/"));

const mediaTypeOf = (headers: Headers) => {
  const declared = headers.get("content-type");

  if (declared === null) {
    return null;
  }

  const [mediaType] = declared.split(";");
  const normalized = mediaType?.trim().toLowerCase() ?? "";

  return normalized === "" ? null : normalized;
};

const declaredSizeOf = (headers: Headers) => {
  const declared = headers.get("content-length");

  if (declared === null) {
    return null;
  }

  const size = Number(declared);

  return Number.isSafeInteger(size) && size >= 0 ? size : null;
};

const byteLengthOf = (value: string) =>
  new TextEncoder().encode(value).byteLength;

const clip = (text: string) => {
  const encoded = new TextEncoder().encode(text);

  if (encoded.byteLength <= PAYLOAD_LIMIT_BYTES) {
    return { text, truncated: false } satisfies ClippedText;
  }

  return {
    text: new TextDecoder("utf-8").decode(
      encoded.subarray(0, PAYLOAD_LIMIT_BYTES)
    ),
    truncated: true,
  } satisfies ClippedText;
};

const scrub: (value: CapturedJsonValue) => CapturedJsonValue = (value) => {
  if (isJsonArray(value)) {
    return value.map((item) => scrub(item));
  }

  if (!isJsonRecord(value)) {
    return value;
  }

  const out: MutableJsonRecord = {};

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

const readChunks: (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  limit: number,
  state: ReadState
) => Promise<ReadState | null> = async (reader, decoder, limit, state) => {
  const chunk = await settle(async () => {
    const raw: unknown = await reader.read();

    return isStreamChunk(raw) ? raw : null;
  });

  const parsedChunk: StreamChunk | null = chunk.ok ? chunk.value : null;

  if (parsedChunk === null) {
    await settle(async () => {
      await reader.cancel();
    });

    return null;
  }

  const { done, value } = parsedChunk;

  if (done) {
    return state;
  }

  if (value === undefined) {
    return state;
  }

  const chunkBytes: Uint8Array = value ?? new Uint8Array();
  const bytes = state.bytes + chunkBytes.byteLength;

  if (bytes > limit) {
    const text =
      state.text +
      decoder.decode(chunkBytes.subarray(0, limit - state.bytes), {
        stream: true,
      });

    await settle(async () => {
      await reader.cancel();
    });

    return { bytes, text, truncated: true };
  }

  const next = await readChunks(reader, decoder, limit, {
    bytes,
    text: state.text + decoder.decode(chunkBytes, { stream: true }),
    truncated: false,
  });

  return next;
};

const readStream: (
  stream: ReadableStream<Uint8Array> | null,
  limit: number
) => Promise<ReadResult | null> = async (stream, limit) => {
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

interface Payload {
  readonly body: unknown;
  readonly truncated: boolean;
}

const toPayload: (
  read: ReadResult,
  mediaType: string | null
) => Promise<Payload> = async (read, mediaType) => {
  if (read.text.trim() === "") {
    return { body: null, truncated: read.truncated };
  }

  if (!(isJsonType(mediaType) && !read.truncated)) {
    const clipped = clip(read.text);

    return { body: clipped.text, truncated: clipped.truncated };
  }

  const parsed = await settle(async () => {
    const value: unknown = JSON.parse(read.text);

    return await Promise.resolve(value);
  });

  if (!parsed.ok) {
    const clipped = clip(read.text);

    return { body: clipped.text, truncated: clipped.truncated };
  }

  const scrubbed = isCapturedJson(parsed.value)
    ? scrub(parsed.value)
    : clip(read.text).text;

  const serialized = JSON.stringify(scrubbed) ?? "null";

  if (byteLengthOf(serialized) <= PAYLOAD_LIMIT_BYTES) {
    return { body: scrubbed, truncated: false };
  }

  return { body: clip(serialized).text, truncated: true };
};

export const describeRequest: (
  request: Request,
  path: string
) => Promise<CapturedMessage> = async (request, path) => {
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

export const describeResponse: (
  response: Response,
  path: string
) => Promise<CapturedMessage> = async (response, path) => {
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
