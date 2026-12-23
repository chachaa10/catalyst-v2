import { Option, Schema } from "effect";

export const defaultEmailDailyBulkLimit = 400;

export const emailDispatchLeaseMs = 5 * 60_000;

export const emailQuotaPauseMs = 3_600_000;

export const emailMaxAttempts = 5;

export const emailPriority = {
  authentication: 0,
  urgent: 1,
  invitation: 2,
  routine: 3,
} as const;

export type EmailPriority = (typeof emailPriority)[keyof typeof emailPriority];

export const authenticationEmailSubjectTypes = [
  "authentication",
  "auth",
  "otp",
  "recovery",
  "assisted_recovery",
] as const;

export const routineNoticeTemplates = [
  "student_announcement",
  "admin_announcement",
  "announcement",
  "routine_announcement",
] as const;

const authSubjectTypes: readonly string[] = authenticationEmailSubjectTypes;

const routineTemplates: readonly string[] = routineNoticeTemplates;

const emailPayloadSchema = Schema.Struct({
  category: Schema.optional(Schema.Json),
  template: Schema.optional(Schema.Json),
});

type EmailPayload = Schema.Schema.Type<typeof emailPayloadSchema>;

const boundaryInputSchema = Schema.Unknown;

type EmailPayloadInput = Schema.Schema.Type<typeof boundaryInputSchema>;

const emptyEmailPayload: EmailPayload = {};

const emailPayloadOf = (payload: EmailPayloadInput) => {
  const decoded = Schema.decodeUnknownOption(emailPayloadSchema)(payload);

  return Option.isSome(decoded) ? decoded.value : emptyEmailPayload;
};

const textField = (payload: EmailPayload, key: "category" | "template") => {
  const value = Schema.decodeUnknownOption(Schema.String)(payload[key]);

  return Option.isSome(value) ? value.value : null;
};

export const isAuthenticationEmailSubject = (subjectType: string) =>
  authSubjectTypes.includes(subjectType);

export const emailTemplateOf = (payload: EmailPayloadInput) =>
  textField(emailPayloadOf(payload), "template");

export const emailPriorityOf = (job: {
  readonly payload?: unknown;
  readonly subjectType: string;
}) => {
  if (isAuthenticationEmailSubject(job.subjectType)) {
    return emailPriority.authentication;
  }

  const payload = emailPayloadOf(job.payload);
  const category = textField(payload, "category");

  if (category === "authentication" || category === "recovery") {
    return emailPriority.authentication;
  }

  if (job.subjectType === "activation") {
    return emailPriority.invitation;
  }

  const template = textField(payload, "template");

  if (template !== null && routineTemplates.includes(template)) {
    return emailPriority.routine;
  }

  return emailPriority.urgent;
};

export const philippineDayStart = (now: Date) => {
  const offset = 8 * 3_600_000;

  return new Date(
    Math.floor((now.getTime() + offset) / 86_400_000) * 86_400_000 - offset
  );
};

export const dailyBulkLimitFromSetting = (value: EmailPayloadInput) => {
  const parsed = Schema.decodeUnknownOption(
    Schema.Finite.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0)))
  )(value);

  return Option.isSome(parsed)
    ? Math.floor(parsed.value)
    : defaultEmailDailyBulkLimit;
};

export const normalizedEmailDailyBulkLimit = (value: number) =>
  Math.max(0, Math.floor(value));
