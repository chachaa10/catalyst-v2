import { Effect, Schedule } from "effect";
import { createTransport } from "nodemailer";
import type { Transporter } from "nodemailer";

import { ENV } from "../env.server";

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

export class MailError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(options: {
    cause?: unknown;
    code: string;
    message: string;
    retryable: boolean;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "MailError";
    this.code = options.code;
    this.retryable = options.retryable;
  }
}

const toMailError = (error: unknown): MailError => {
  if (error instanceof MailError) {
    return error;
  }

  const record =
    typeof error === "object" && error !== null
      ? (error as {
          code?: unknown;
          message?: unknown;
          responseCode?: unknown;
        })
      : {};

  const code = typeof record.code === "string" ? record.code : "EUNKNOWN";
  const responseCode =
    typeof record.responseCode === "number" ? record.responseCode : undefined;

  // SMTP 4xx replies are temporary. SMTP 5xx replies and auth errors are final.
  const retryable =
    responseCode === undefined
      ? TRANSIENT_CODES.has(code)
      : responseCode >= 400 && responseCode < 500;

  const message =
    typeof record.message === "string"
      ? record.message
      : "The email could not be sent.";

  return new MailError({ cause: error, code, message, retryable });
};

const assertMessage = ({ subject, text, to }: MailMessage): void => {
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

const retrySchedule = Schedule.exponential("500 millis").pipe(
  Schedule.jittered,
  Schedule.upTo({ times: 2 }),
  Schedule.setInputType<MailError>(),
  Schedule.while(({ input }) => input.retryable)
);

let transport: Transporter | null = null;
let verified = false;

const getTransport = (): Transporter => {
  const user = ENV.SMTP_USER;
  const password = ENV.SMTP_PASSWORD;

  if (!(user && password)) {
    throw new MailError({
      code: "ECONFIG",
      message: "SMTP_USER and SMTP_PASSWORD are not set.",
      retryable: false,
    });
  }

  const port = ENV.SMTP_PORT ? Number(ENV.SMTP_PORT) : 587;
  const secure = port === 465;

  transport ??= createTransport({
    auth: { pass: password, user },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    host: ENV.SMTP_HOST ?? "smtp.gmail.com",
    port,
    requireTLS: !secure,
    secure,
    socketTimeout: 20_000,
    tls: { minVersion: "TLSv1.2" },
  });

  return transport;
};

const fromAddress = (): string => {
  const user = ENV.SMTP_USER;
  const from =
    ENV.MAIL_FROM?.trim() || (user ? `Catalyst OJT <${user}>` : undefined);

  if (!from?.includes("@")) {
    throw new MailError({
      code: "ECONFIG",
      message: "MAIL_FROM or SMTP_USER must contain a valid sender address.",
      retryable: false,
    });
  }

  return from;
};

const ensureTransport = async (): Promise<Transporter> => {
  const mailer = getTransport();

  if (verified) {
    return mailer;
  }

  await mailer.verify();
  verified = true;
  return mailer;
};

/**
 * Send one email with bounded retries for temporary SMTP failures.
 *
 * A retry can duplicate a message when the network drops the SMTP response.
 * The account and password emails tolerate a duplicate better than a lost email.
 */
export const sendMail = async ({
  html,
  subject,
  text,
  to,
}: MailMessage): Promise<string | undefined> => {
  assertMessage({ html, subject, text, to });

  const info = await Effect.runPromise(
    Effect.gen(function* sendMailEffect() {
      const mailer = yield* Effect.tryPromise({
        catch: toMailError,
        try: ensureTransport,
      });

      return yield* Effect.tryPromise({
        catch: toMailError,
        try: () =>
          mailer.sendMail({
            from: fromAddress(),
            html,
            subject,
            text,
            to,
          }),
      });
    }).pipe(Effect.retry(retrySchedule))
  );

  return info.messageId;
};
