import type { AppServices } from "@catalyst-v2/core/layers";
import { errorCodes } from "@catalyst-v2/core/shared/errors";
import type { HttpError, Redirect } from "@sveltejs/kit";
import { isHttpError, isRedirect } from "@sveltejs/kit";
import { Predicate, Result, Schema } from "effect";
import type { Effect, SchemaIssue } from "effect";

import { runServerEffect } from "./effect-result.server.js";
import { mapModuleFailure } from "./module-error-mapping.server.js";
import type { FailureCode } from "./module-error-mapping/shared.server.js";
import { validationSentenceFor } from "./validation-copy.server.js";

export const failureStatus: Record<FailureCode, number> = {
  CONFLICT: 409,
  DATABASE: 500,
  FORBIDDEN: 403,
  INTERNAL: 500,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
};

export type FailureCase = "fail" | "error" | "redirect" | "empty";

export interface Failure {
  readonly case?: FailureCase;
  readonly code: FailureCode;
  readonly fieldErrors?: Record<string, string>;
  readonly message: string;
  readonly status?: number;
}

export type Outcome<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly failure: Failure };

export interface OutcomeCases {
  readonly byCode?: Partial<Record<FailureCode, FailureCase>>;
  readonly labels?: Record<string, string>;
}

const appErrorCode = Schema.Literals(errorCodes);

const recognizedCodes = new Set([
  "VALIDATION",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "DATABASE",
  "UNAVAILABLE",
  "INTERNAL",
]);

const leakPattern =
  /Expected|\["|\sat \[|\n\s+at\s+\w|SELECT\s+.+\s+FROM|INSERT INTO|DELETE FROM|UPDATE\s+\w+\s+SET/iu;

const knownFieldLabels = new Map([
  ["email", "email"],
  ["endsAt", "end date"],
  ["extensionName", "extension name"],
  ["firstName", "first name"],
  ["middleName", "middle name"],
  ["programId", "program"],
  ["sectionCourseId", "section course"],
  ["startAt", "start date"],
  ["startsAt", "start date"],
  ["studentId", "student ID"],
  ["surname", "surname"],
  ["yearLevel", "year level"],
]);

interface IssueFacts {
  readonly field: string;
  readonly tag: string;
  readonly expected?: string | undefined;
  readonly custom?: string | undefined;
  readonly literals?: readonly string[] | undefined;
}

interface WalkHints {
  readonly expected?: string | undefined;
  readonly custom?: string | undefined;
}

type LeafIssue =
  | SchemaIssue.MissingKey
  | SchemaIssue.InvalidValue
  | SchemaIssue.Forbidden
  | SchemaIssue.InvalidType
  | SchemaIssue.OneOf
  | SchemaIssue.UnexpectedKey;

const isRecord = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const hasCode = (value: unknown): value is { code?: string } =>
  isRecord(value) &&
  "code" in value &&
  (value.code === undefined || typeof value.code === "string");

const hasMessage = (value: unknown): value is { message?: string } =>
  isRecord(value) &&
  "message" in value &&
  (value.message === undefined || typeof value.message === "string");

export const isControlFlow = (
  cause: unknown
): cause is Error & (HttpError | Redirect) =>
  isHttpError(cause) || isRedirect(cause);

const isAppErrorCode = (code: unknown): code is FailureCode =>
  Result.isSuccess(Schema.decodeUnknownResult(appErrorCode)(code));

const codeOf = (cause: unknown) => {
  const code = hasCode(cause) ? cause.code : undefined;

  return code === undefined || code.trim() === "" ? undefined : code;
};

const messageOf = (cause: unknown) => {
  const message = hasMessage(cause) ? cause.message : undefined;

  return message === undefined || message.trim() === "" ? undefined : message;
};

const isPlainMessage = (message: string) =>
  message.length <= 400 &&
  !message.includes("\n") &&
  !leakPattern.test(message);

const polishMessage = (message: string) =>
  message.replaceAll(/\bsummer\b/giu, "Mid Year");

const prettifyField = (field: string) => {
  const known = knownFieldLabels.get(field);

  if (known !== undefined) {
    return known;
  }

  const spaced = field
    .replaceAll(/(?<head>[a-z0-9])(?<tail>[A-Z])/gu, "$<head> $<tail>")
    .replaceAll(/(?<run>[A-Z]+)(?<word>[A-Z][a-z])/gu, "$<run> $<word>")
    .replaceAll(/[_-]+/gu, " ")
    .toLowerCase()
    .trim();

  return spaced.endsWith(" at") ? `${spaced.slice(0, -3)} date` : spaced;
};

const nounOf = (label: string) => {
  const trimmed = label.trim().replace(/\.$/u, "");
  const lowered = trimmed.toLowerCase();

  const prefixes = [
    "enter a ",
    "enter an ",
    "enter the ",
    "choose a ",
    "choose an ",
    "choose the ",
    "keep the ",
    "keep a ",
    "keep an ",
  ];

  for (const prefix of prefixes) {
    if (lowered.startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim();
    }
  }

  return trimmed;
};

const isFullSentenceLabel = (label: string) =>
  label.trim().endsWith(".") &&
  /^(?<verb>Enter|Choose|Keep|Check|Add|Pick)\b/u.test(label.trim());

const articleFor = (noun: string) => (/^[aeiou]/iu.test(noun) ? "an" : "a");

const isPluralNoun = (noun: string) =>
  /s$/iu.test(noun) && !/(?<ending>ss|us|is)$/iu.test(noun);

const nounPhrase = (noun: string, adjective?: string) => {
  const core = adjective === undefined ? noun : `${adjective} ${noun}`;
  const head = adjective ?? noun;

  return isPluralNoun(noun) ? core : `${articleFor(head)} ${core}`;
};

const ensureSentence = (message: string) => {
  const trimmed = message.trim();

  return trimmed.endsWith(".") || trimmed.endsWith("!") || trimmed.endsWith("?")
    ? trimmed
    : `${trimmed}.`;
};

const literalDisplay = (value: string, semesterField: boolean) => {
  if (semesterField && value === "first") {
    return "First Semester";
  }

  if (semesterField && value === "second") {
    return "Second Semester";
  }

  if (value === "summer") {
    return "Mid Year";
  }

  const pretty = prettifyField(value);

  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
};

const joinList = (items: readonly string[]) => {
  if (items.length <= 1) {
    return items[0] ?? "";
  }

  if (items.length === 2) {
    return `${items[0]} or ${items[1]}`;
  }

  return `${items.slice(0, -1).join(", ")}, or ${items.at(-1)}`;
};

const literalSentence = (
  fact: IssueFacts,
  label: string | undefined,
  noun: string
) => {
  if (label !== undefined && isFullSentenceLabel(label)) {
    return ensureSentence(label);
  }

  const literals = fact.literals ?? [];

  const semesterField =
    fact.field.toLowerCase().includes("semester") ||
    literals.some((value) => value === "first" || value === "summer");

  if (fact.field.toLowerCase().includes("semester")) {
    return "Choose a semester: First Semester, Second Semester, or Mid Year.";
  }

  const display = literals.map((value) => literalDisplay(value, semesterField));

  return `Choose ${nounPhrase(noun)}: ${joinList(display)}.`;
};

const missingSentence = (label: string | undefined, noun: string) =>
  label !== undefined && isFullSentenceLabel(label)
    ? ensureSentence(label)
    : `Enter ${nounPhrase(noun)}.`;

const sentenceFor = (fact: IssueFacts, label: string | undefined) => {
  const noun = label === undefined ? prettifyField(fact.field) : nounOf(label);
  const expected = fact.expected ?? "";

  if (fact.custom !== undefined && isPlainMessage(fact.custom)) {
    return ensureSentence(polishMessage(validationSentenceFor(fact.custom)));
  }

  if (label !== undefined && isFullSentenceLabel(label)) {
    return ensureSentence(label);
  }

  if (fact.tag === "MissingKey" || expected.includes("length of at least 1")) {
    return missingSentence(label, noun);
  }

  if (expected.includes("length of at most")) {
    return `Keep the ${noun} shorter.`;
  }

  if ((fact.literals?.length ?? 0) > 0) {
    return literalSentence(fact, label, noun);
  }

  return `Enter ${nounPhrase(noun, "valid")}.`;
};

const literalValuesOf = (issue: SchemaIssue.AnyOf) => {
  const values: string[] = [];

  for (const member of issue.ast.types) {
    if (member._tag === "Literal" && Predicate.isString(member.literal)) {
      values.push(member.literal);
    }

    if (member._tag === "Union") {
      for (const inner of member.types) {
        if (inner._tag === "Literal" && Predicate.isString(inner.literal)) {
          values.push(inner.literal);
        }
      }
    }
  }

  return values;
};

type Walk = (
  issue: SchemaIssue.Issue,
  path: readonly PropertyKey[],
  hints: WalkHints,
  facts: IssueFacts[]
) => void;

const fieldOf = (path: readonly PropertyKey[]) => String(path.at(-1) ?? "");

const handleAnyOf: Walk = (issue, path, hints, facts) => {
  if (issue._tag !== "AnyOf") {
    return;
  }

  const literals = literalValuesOf(issue);

  for (const child of issue.issues) {
    walkIssue(child, path, hints, facts);
  }

  if (literals.length > 0) {
    facts.push({
      custom: hints.custom,
      expected: hints.expected,
      field: fieldOf(path),
      literals,
      tag: issue._tag,
    });
  }
};

const leafFacts = (
  issue: LeafIssue,
  path: readonly PropertyKey[],
  hints: WalkHints
) => {
  let { custom } = hints;
  let { expected } = hints;

  if (issue._tag === "MissingKey") {
    custom = issue.annotations?.messageMissingKey ?? custom;
  } else if (issue._tag === "InvalidValue" || issue._tag === "Forbidden") {
    custom = issue.annotations?.message ?? custom;
    expected = issue.annotations?.expected ?? expected;
  }

  return {
    custom,
    expected,
    field: fieldOf(path),
    tag: issue._tag,
  };
};

const walkIssue: Walk = (issue, path, hints, facts) => {
  switch (issue._tag) {
    case "Pointer": {
      walkIssue(issue.issue, [...path, ...issue.path], hints, facts);
      break;
    }

    case "Composite": {
      for (const child of issue.issues) {
        walkIssue(child, path, hints, facts);
      }

      break;
    }

    case "Filter": {
      walkIssue(
        issue.issue,
        path,
        {
          custom: issue.filter.annotations?.message ?? hints.custom,
          expected: issue.filter.annotations?.expected ?? hints.expected,
        },
        facts
      );
      break;
    }

    case "Encoding": {
      walkIssue(issue.issue, path, hints, facts);
      break;
    }

    case "AnyOf": {
      handleAnyOf(issue, path, hints, facts);
      break;
    }

    case "MissingKey":
    case "InvalidValue":
    case "Forbidden":
    case "InvalidType":
    case "OneOf":
    case "UnexpectedKey": {
      facts.push(leafFacts(issue, path, hints));
      break;
    }

    default: {
      break;
    }
  }
};

const collectIssues = (error: Schema.SchemaError) => {
  const facts: IssueFacts[] = [];

  walkIssue(error.issue, [], {}, facts);

  return facts;
};

const uniqueSentences = (sentences: readonly string[]) => [
  ...new Set(sentences),
];

export const humanizeFieldErrors = (
  cause: unknown,
  labels: Record<string, string>
) => {
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  const facts = Schema.isSchemaError(cause) ? collectIssues(cause) : [];

  for (const fact of facts) {
    const label = labels[fact.field];

    if (label === undefined || fact.field === "" || seen.has(fact.field)) {
      continue;
    }

    seen.add(fact.field);
    entries.push([fact.field, sentenceFor(fact, label)]);
  }

  return Object.fromEntries(entries);
};

const logUnknown = (cause: unknown) => {
  console.error("[humanize-error]", cause);
};

export const humanizeError = (
  cause: unknown,
  context?: string,
  labels?: Record<string, string>
) => {
  if (Schema.isSchemaError(cause)) {
    const sentences = uniqueSentences(
      collectIssues(cause)
        .filter((fact) => fact.field !== "")
        .map((fact) => sentenceFor(fact, labels?.[fact.field]))
    ).filter((sentence) => sentence !== "");

    return sentences.length > 0
      ? sentences.join(" ")
      : "Check the highlighted fields and try again.";
  }

  const moduleFailure = mapModuleFailure(cause);

  if (moduleFailure !== null) {
    if (moduleFailure.logCause !== undefined) {
      logUnknown(moduleFailure.logCause);
    }

    return moduleFailure.message;
  }

  const code = codeOf(cause);
  const message = messageOf(cause);

  if (
    code !== undefined &&
    recognizedCodes.has(code) &&
    message !== undefined &&
    isPlainMessage(message)
  ) {
    return ensureSentence(polishMessage(message));
  }

  logUnknown(cause);

  const cleanedContext = context?.trim().replace(/\.$/u, "");

  const polishedContext =
    cleanedContext === undefined ? undefined : polishMessage(cleanedContext);

  return polishedContext !== undefined && polishedContext !== ""
    ? `We could not ${polishedContext}. Try again.`
    : "We could not complete that request. Try again.";
};

export const diagnose = (cause: unknown, labels?: Record<string, string>) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  if (Schema.isSchemaError(cause)) {
    const failure: Failure = {
      case: "fail",
      code: "VALIDATION",
      fieldErrors: humanizeFieldErrors(cause, labels ?? {}),
      message: humanizeError(cause, undefined, labels),
      status: failureStatus.VALIDATION,
    };

    return failure;
  }

  const moduleFailure = mapModuleFailure(cause);

  if (moduleFailure !== null) {
    if (moduleFailure.logCause !== undefined) {
      logUnknown(moduleFailure.logCause);
    }

    const failure: Failure = {
      case: "fail",
      code: moduleFailure.code,
      message: moduleFailure.message,
      status: failureStatus[moduleFailure.code],
    };

    if (moduleFailure.fieldErrors === undefined) {
      return failure;
    }

    return { ...failure, fieldErrors: moduleFailure.fieldErrors };
  }

  const code = codeOf(cause);

  if (code !== undefined && isAppErrorCode(code)) {
    const failure: Failure = {
      case: "fail",
      code,
      message: humanizeError(cause),
      status: failureStatus[code],
    };

    return failure;
  }

  const fallback: Failure = {
    case: "fail",
    code: "INTERNAL",
    message: humanizeError(cause),
    status: failureStatus.INTERNAL,
  };

  return fallback;
};

export const resolve = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>,
  cases?: OutcomeCases
) => {
  const result = await runServerEffect(effect);

  if (result.ok) {
    const outcome: Outcome<A> = { ok: true, value: result.value };

    return outcome;
  }

  const failure = diagnose(result.error, cases?.labels);

  const outcome: Outcome<A> = {
    failure: {
      ...failure,
      case: cases?.byCode?.[failure.code] ?? "fail",
    },
    ok: false,
  };

  return outcome;
};
