import { createHash } from "node:crypto";

import { Effect, Predicate } from "effect";
import { createTransport } from "nodemailer";
import type { Transporter } from "nodemailer";

import { ENV } from "@/env.server";

import { renderNoticeEmail } from "./email-templates.server";

export interface MailMessage {
  html?: string;
  subject: string;
  text: string;
  to: string;
}

const TRANSIENT_CODES = new Set([
  "EAI_AGAIN",
  "ECONNECTION",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "ESOCKET",
  "ETIMEDOUT",
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const QUOTA_PATTERN =
  /quota|daily.?limit|rate.?limit|sending.?limit|too many (?:messages|emails)/iu;

const AUTH_PATTERN =
  /auth(?:entication)?|credential|username and password|\b(?:530|535)\b/iu;

export type MailDeliveryClass =
  | "transient"
  | "quota"
  | "auth"
  | "uncertain"
  | "failed";

export const classifyMailError = (error: MailError) => {
  let classified: MailDeliveryClass = error.retryable ? "transient" : "failed";

  if (error.code === "EAUTH" || AUTH_PATTERN.test(error.message)) {
    classified = "auth";
  }

  if (QUOTA_PATTERN.test(error.message)) {
    classified = "uncertain";
  }

  if (
    error.responseCode !== undefined &&
    error.responseCode >= 400 &&
    error.responseCode < 600 &&
    error.response !== undefined &&
    QUOTA_PATTERN.test(error.response)
  ) {
    classified = "quota";
  }

  if (["ETIMEDOUT", "ECONNRESET", "EPIPE", "ESOCKET"].includes(error.code)) {
    classified = "uncertain";
  }

  return classified;
};

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value !== "";

export class MailError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly responseCode: number | undefined;
  readonly response: string | undefined;

  constructor(options: {
    cause?: unknown;
    code: string;
    message: string;
    retryable: boolean;
    responseCode?: number | undefined;
    response?: string | undefined;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "MailError";
    this.code = options.code;
    this.retryable = options.retryable;
    this.responseCode = options.responseCode;
    this.response = options.response;
  }
}

export const toMailError = ({ cause: error }: { cause?: unknown }) => {
  if (error instanceof MailError) {
    return error;
  }

  const fields = Predicate.isObject(error)
    ? error
    : { code: null, message: null, responseCode: null };

  const code =
    Predicate.hasProperty(fields, "code") && Predicate.isString(fields.code)
      ? fields.code
      : "EUNKNOWN";

  const responseCode =
    Predicate.hasProperty(fields, "responseCode") &&
    Predicate.isNumber(fields.responseCode)
      ? fields.responseCode
      : undefined;

  const retryable =
    responseCode === undefined
      ? TRANSIENT_CODES.has(code)
      : responseCode >= 400 && responseCode < 500;

  const message =
    Predicate.hasProperty(fields, "message") &&
    Predicate.isString(fields.message)
      ? fields.message
      : "The email could not be sent.";

  const response =
    Predicate.hasProperty(fields, "response") &&
    Predicate.isString(fields.response)
      ? fields.response
      : undefined;

  return new MailError({
    cause: error,
    code,
    message,
    response,
    responseCode,
    retryable,
  });
};

const assertMessage = ({
  subject,
  text,
  to,
}: Pick<MailMessage, "subject" | "text" | "to">) => {
  if (!EMAIL_PATTERN.test(to)) {
    throw new MailError({
      code: "EINVALID",
      message: "The recipient email address is not valid.",
      retryable: false,
    });
  }

  if (subject.trim() === "" || /[\r\n]/u.test(subject)) {
    throw new MailError({
      code: "EINVALID",
      message: "The email subject is not valid.",
      retryable: false,
    });
  }

  if (text.trim() === "") {
    throw new MailError({
      code: "EINVALID",
      message: "The email text body is empty.",
      retryable: false,
    });
  }
};

let transport: Transporter | null = null;
let verified = false;

const getTransport = () => {
  const host = ENV.SMTP_HOST;
  const portValue = ENV.SMTP_PORT;
  const user = ENV.SMTP_USER;
  const password = ENV.SMTP_PASSWORD;

  if (
    !hasText(host) ||
    !hasText(portValue) ||
    !hasText(user) ||
    !hasText(password)
  ) {
    throw new MailError({
      code: "ECONFIG",
      message: "SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD are not set.",
      retryable: false,
    });
  }

  const port = Number(portValue);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new MailError({
      code: "ECONFIG",
      message: "SMTP_PORT is not a valid port number.",
      retryable: false,
    });
  }

  const secure = port === 465;

  transport ??= createTransport({
    auth: { pass: password, user },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    host,
    port,
    requireTLS:
      !secure && ENV.APP_ENV !== "development" && ENV.APP_ENV !== "test",
    secure,
    socketTimeout: 20_000,
    tls: { minVersion: "TLSv1.2" },
  });

  return transport;
};

const fromAddress = () => {
  const user = ENV.SMTP_USER;
  let from = ENV.MAIL_FROM?.trim();

  if (!hasText(from)) {
    from = hasText(user) ? `Catalyst OJT <${user}>` : undefined;
  }

  if (from === undefined || !from.includes("@")) {
    throw new MailError({
      code: "ECONFIG",
      message: "MAIL_FROM or SMTP_USER must contain a valid sender address.",
      retryable: false,
    });
  }

  return from;
};

const ensureTransport = async () => {
  const mailer = getTransport();

  if (verified) {
    return mailer;
  }

  await mailer.verify();
  verified = true;

  return mailer;
};

const messageIdFor = (idempotencyKey: string) =>
  `<${createHash("sha256").update(idempotencyKey).digest("hex")}@catalyst.local>`;

export const sendMail = async (
  { html, subject, text, to }: MailMessage,
  options?: { readonly idempotencyKey?: string }
) => {
  assertMessage({ subject, text, to });

  const renderedHtml = html ?? renderNoticeEmail({ subject, text }).html;

  const idempotencyKey = options?.idempotencyKey;

  const messageId =
    idempotencyKey === undefined || idempotencyKey.length === 0
      ? undefined
      : messageIdFor(idempotencyKey);

  const info = await Effect.runPromise(
    Effect.gen(function* sendMailEffect() {
      const mailer = yield* Effect.tryPromise({
        catch: (cause) => toMailError({ cause }),
        try: ensureTransport,
      });

      return yield* Effect.tryPromise({
        catch: (cause) => toMailError({ cause }),
        try: async () =>
          await mailer.sendMail({
            from: fromAddress(),
            headers:
              idempotencyKey === undefined || idempotencyKey.length === 0
                ? undefined
                : { "X-Catalyst-Idempotency-Key": idempotencyKey },
            html: renderedHtml,
            messageId,
            subject,
            text,
            to,
          }),
      });
    })
  );

  return info.messageId;
};
