import { settle } from "@/lib/settle";

const PRIVATE_KEYS = new Set([
  "accesstoken",
  "address",
  "api_key",
  "apikey",
  "authorization",
  "backupcode",
  "backupcodes",
  "base64",
  "birthdate",
  "blob",
  "code",
  "confirmpassword",
  "content",
  "contents",
  "cookie",
  "currentpassword",
  "dataurl",
  "document",
  "documentcontent",
  "documents",
  "file",
  "filecontent",
  "files",
  "newpassword",
  "otp",
  "password",
  "passwordconfirmation",
  "passwd",
  "recoverycode",
  "secret",
  "secretkey",
  "sessiontoken",
  "set-cookie",
  "ssn",
  "temporarypassword",
  "tin",
  "token",
  "verificationcode",
]);

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "proxy-authorization",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-csrf-token",
  "x-xsrf-token",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPrivateKey = (key: string) => {
  const normalized = key.toLowerCase().replaceAll(/[^a-z0-9]/gu, "");

  return (
    PRIVATE_KEYS.has(normalized) ||
    normalized.includes("password") ||
    normalized.endsWith("secret") ||
    normalized.endsWith("token")
  );
};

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
  readonly headers: Record<string, string>;

  readonly omitted?: string;
  readonly sizeBytes: number | null;
}

interface ReadResult {
  readonly bytes: number;
  readonly text: string;
}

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
    mediaType === "application/javascript" ||
    mediaType === "application/xml" ||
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

const redactHeaders = (headers: Headers) => {
  const out: Record<string, string> = {};

  for (const [key, value] of headers) {
    out[key] = SENSITIVE_HEADER_KEYS.has(key.toLowerCase())
      ? "[REDACTED]"
      : value;
  }

  return out;
};

export const redactStringRecord = (
  input: Readonly<Record<string, string | undefined>>
) => {
  const out: Record<string, string> = {};

  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || FORBIDDEN_KEYS.has(key)) {
      continue;
    }

    out[key] = isPrivateKey(key) ? "[REDACTED]" : value;
  }

  return out;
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

    out[key] = isPrivateKey(key) ? "[REDACTED]" : scrub(item);
  }

  return out;
};

type ReadState = ReadResult;

const readChunks: (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  state: ReadState
) => Promise<ReadState | null> = async (reader, decoder, state) => {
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
    return {
      bytes: state.bytes,
      text: state.text + decoder.decode(),
    };
  }

  if (value === undefined) {
    return {
      bytes: state.bytes,
      text: state.text + decoder.decode(),
    };
  }

  return await readChunks(reader, decoder, {
    bytes: state.bytes + value.byteLength,
    text: state.text + decoder.decode(value, { stream: true }),
  });
};

const readStream: (
  stream: ReadableStream<Uint8Array> | null
) => Promise<ReadResult | null> = async (stream) => {
  if (stream === null) {
    return { bytes: 0, text: "" };
  }

  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  const state = await readChunks(reader, decoder, { bytes: 0, text: "" });

  if (state === null) {
    return null;
  }

  return state;
};

interface Payload {
  readonly body: unknown;
}

const isFormType = (mediaType: string | null) =>
  mediaType === "application/x-www-form-urlencoded";

const formBodyOf = (text: string) => {
  const grouped = new Map<string, string[]>();

  for (const [key, value] of new URLSearchParams(text)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }

    const values = grouped.get(key) ?? [];

    values.push(isPrivateKey(key) ? "[REDACTED]" : value);
    grouped.set(key, values);
  }

  const out: MutableJsonRecord = {};

  for (const [key, values] of grouped) {
    const [single] = values;

    out[key] = values.length === 1 && single !== undefined ? single : values;
  }

  return out;
};

const toPayload: (
  read: ReadResult,
  mediaType: string | null
) => Promise<Payload> = async (read, mediaType) => {
  if (read.text.trim() === "") {
    return { body: null };
  }

  if (isFormType(mediaType)) {
    return { body: formBodyOf(read.text) };
  }

  if (!isJsonType(mediaType)) {
    return { body: read.text };
  }

  const parsed = await settle(async () => {
    const value: unknown = JSON.parse(read.text);

    return await Promise.resolve(value);
  });

  if (!parsed.ok) {
    return { body: read.text };
  }

  return {
    body: isCapturedJson(parsed.value) ? scrub(parsed.value) : read.text,
  };
};

export const describeRequest: (
  request: Request,
  includeBody?: boolean
) => Promise<CapturedMessage> = async (request, includeBody = true) => {
  const contentType = mediaTypeOf(request.headers);
  const sizeBytes = declaredSizeOf(request.headers);
  const headers = redactHeaders(request.headers);
  const metadata = { contentType, headers, sizeBytes };

  if (!includeBody) {
    return { ...metadata, omitted: "disabled" };
  }

  if (request.body === null || request.bodyUsed) {
    return { ...metadata, omitted: "empty" };
  }

  if (!isReadableType(contentType)) {
    return { ...metadata, omitted: "content-type" };
  }

  const read = await readStream(request.clone().body);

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
  includeBody?: boolean
) => Promise<CapturedMessage> = async (response, includeBody = true) => {
  const contentType = mediaTypeOf(response.headers);
  const sizeBytes = declaredSizeOf(response.headers);
  const headers = redactHeaders(response.headers);
  const metadata = { contentType, headers, sizeBytes };

  if (!includeBody) {
    return { ...metadata, omitted: "disabled" };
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

  if (response.body === null || response.bodyUsed) {
    return { ...metadata, omitted: "empty" };
  }

  if (!isReadableType(contentType)) {
    return { ...metadata, omitted: "content-type" };
  }

  const read = await readStream(response.clone().body);

  if (read === null) {
    return { ...metadata, omitted: "unreadable" };
  }

  if (read.bytes === 0) {
    return { ...metadata, omitted: "empty" };
  }

  const payload = await toPayload(read, contentType);

  return { ...metadata, sizeBytes: sizeBytes ?? read.bytes, ...payload };
};
