import {
  applicationDatabaseError,
  applicationValidationError,
  applySchema,
  confirmInterviewSchema,
  uploadApplyDocumentSchema,
} from "@catalyst-v2/core/applications";
import { fileStorageError } from "@catalyst-v2/core/documents";
import { identityValidationError } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  inboxSendSchema,
  notificationUnavailableError,
  notificationValidationError,
} from "@catalyst-v2/core/notifications";
import {
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
} from "@catalyst-v2/core/ojt-records";
import { placementValidationError } from "@catalyst-v2/core/placements";
import { isHttpError, redirect } from "@sveltejs/kit";
import { Data, Effect, Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import type { ServerEffectResult } from "@/lib/server/effect-result.server";
import type { Failure, Outcome } from "@/lib/server/error-message.server";

vi.mock(import("@/lib/server/admin-actor"), () => ({
  loadAdminActor: () => {
    throw new Error("loadAdminActor is stubbed in unit tests.");
  },
}));

type RunnerResult =
  | { readonly error: unknown; readonly ok: false }
  | { readonly ok: true; readonly value: unknown };

interface Runner {
  result: RunnerResult;
}

const runner: Runner = {
  result: { ok: true, value: undefined },
};

const isRunnerResult = <A>(
  value: RunnerResult,
  effect: Effect.Effect<A, unknown, AppServices> | undefined
): value is ServerEffectResult<A> => "ok" in value && effect !== undefined;

vi.doMock(import("@/lib/server/effect-result.server"), () => ({
  runServerEffect: async <A>(
    effect?: Effect.Effect<A, unknown, AppServices>
  ) => {
    const { result } = runner;

    if (!isRunnerResult<A>(result, effect)) {
      throw new Error("Expected a runner result.");
    }

    const resolved = await Promise.resolve(result);

    return resolved;
  },
}));

const { appErrorMessage, appErrorStatus } =
  await import("@/lib/server/admin.server");

const { diagnose, humanizeError, humanizeFieldErrors, resolve } =
  await import("@/lib/server/error-message.server");

const { ojtFailureStatus, requireOjt } =
  await import("@/lib/server/ojt/result.server");

const termSchema = Schema.Struct({
  endsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  name: Schema.String.pipe(Schema.check(Schema.isMaxLength(3))),
  semester: Schema.Literals(["first", "second", "summer"]),
  startsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

interface TermTestInput {
  readonly endsAt?: unknown;
  readonly name?: unknown;
  readonly semester?: unknown;
  readonly startsAt?: unknown;
}

const decodeFailure = (input: TermTestInput) => {
  const result = Schema.decodeUnknownResult(termSchema, { errors: "all" })(
    input
  );

  if (result._tag !== "Failure") {
    throw new Error("Expected a schema failure for the test input.");
  }

  return result.failure;
};

const termLabels = {
  endsAt: "end date",
  name: "name",
  semester: "semester",
  startsAt: "start date",
};

describe(humanizeError, () => {
  it("reports every schema field in one pass", () => {
    const message = humanizeError(
      decodeFailure({ endsAt: "", name: "ab", semester: "bad", startsAt: "" })
    );

    expect(message).toBe(
      "Enter an end date. Choose a semester: First Semester, Second Semester, or Mid Year. Enter a start date."
    );
    expect(message).not.toContain("Expected");
    expect(message).not.toContain("summer");
    expect(message).not.toContain("[");
  });

  it("keeps a plain domain message unchanged", () => {
    expect(
      humanizeError({
        code: "VALIDATION",
        message: "End date must be at least 3 months after the start date.",
      })
    ).toBe("End date must be at least 3 months after the start date.");
  });

  it("polishes the summer token in a plain domain message", () => {
    expect(
      humanizeError({
        code: "CONFLICT",
        message: "The term runs in summer.",
      })
    ).toBe("The term runs in Mid Year.");
  });

  it("hides a database driver error and logs the original", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = {
        sqlState: "23505",
        message:
          'duplicate key value violates unique constraint "term_code_key" at ["semester"]',
        name: "DatabaseError",
      };

      expect(humanizeError(cause)).toBe(
        "We could not complete that request. Try again."
      );
      expect(humanizeError(cause, "save the term")).toBe(
        "We could not save the term. Try again."
      );
      expect(humanizeError(cause, "save the summer term")).toBe(
        "We could not save the Mid Year term. Try again."
      );
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });

  it("hides a coded message that carries raw detail", () => {
    const logged = vi.spyOn(console, "error");

    try {
      expect(
        humanizeError({
          code: "DATABASE",
          message: "Could not read the term. SELECT * FROM terms failed",
        })
      ).toBe("We could not complete that request. Try again.");
      expect(logged).toHaveBeenCalledWith(
        "[humanize-error]",
        expect.objectContaining({ code: "DATABASE" })
      );
    } finally {
      logged.mockRestore();
    }
  });

  it("falls back for a root level schema failure with no field", () => {
    const rootSchema = Schema.String.pipe(Schema.check(Schema.isMinLength(1)));

    const result = Schema.decodeResult(rootSchema, {
      errors: "all",
    })("");

    expect(result._tag).toBe("Failure");

    const message =
      result._tag === "Failure" ? humanizeError(result.failure) : "";

    expect(message).toBe("Check the highlighted fields and try again.");
    expect(message).not.toContain("Enter a valid .");
  });

  it("names the last path segment for a nested schema failure", () => {
    const nestedSchema = Schema.Struct({
      a: Schema.Struct({
        b: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
      }),
    });

    const result = Schema.decodeResult(nestedSchema, {
      errors: "all",
    })({ a: { b: "" } });

    expect(result._tag).toBe("Failure");

    const failure = result._tag === "Failure" ? result.failure : null;

    expect(failure === null ? "" : humanizeError(failure)).toBe("Enter a b.");
    expect(
      failure === null ? {} : humanizeFieldErrors(failure, { b: "bee" })
    ).toStrictEqual({ b: "Enter a bee." });
  });

  it("reports a missing field from a schema error", () => {
    const schema = Schema.Struct({
      note: Schema.String,
    });

    const result = Schema.decodeUnknownResult(schema, { errors: "all" })({});

    expect(result._tag).toBe("Failure");

    const message =
      result._tag === "Failure" ? humanizeError(result.failure) : "";

    expect(message).toBe("Enter a note.");
  });

  it("uses the article for valid before a vowel-start field", () => {
    const schema = Schema.Struct({ email: Schema.String });

    const result = Schema.decodeUnknownResult(schema, { errors: "all" })({
      email: 42,
    });

    expect(result._tag).toBe("Failure");

    const message =
      result._tag === "Failure" ? humanizeError(result.failure) : "";

    expect(message).toBe("Enter a valid email.");
  });
});

describe(humanizeFieldErrors, () => {
  it("maps start date, end date, and semester sentences", () => {
    const fields = humanizeFieldErrors(
      decodeFailure({
        endsAt: "",
        name: "ab",
        semester: "bad",
        startsAt: "",
      }),
      termLabels
    );

    expect(fields).toStrictEqual({
      endsAt: "Enter an end date.",
      semester:
        "Choose a semester: First Semester, Second Semester, or Mid Year.",
      startsAt: "Enter a start date.",
    });
    expect(JSON.stringify(fields)).not.toContain("summer");
    expect(JSON.stringify(fields)).not.toContain("Expected");
  });

  it("uses a supplied full sentence label for a missing field", () => {
    const fields = humanizeFieldErrors(
      decodeFailure({ name: "ab", semester: "first" }),
      { endsAt: "Enter an end date.", startsAt: "Enter a start date." }
    );

    expect(fields).toStrictEqual({
      endsAt: "Enter an end date.",
      startsAt: "Enter a start date.",
    });
  });

  it("omits the article for a plural valid field", () => {
    const schema = Schema.Struct({ hours: Schema.Finite });

    const result = Schema.decodeUnknownResult(schema, { errors: "all" })({
      hours: "many",
    });

    expect(result._tag).toBe("Failure");

    const fields =
      result._tag === "Failure"
        ? humanizeFieldErrors(result.failure, { hours: "hours" })
        : {};

    expect(fields).toStrictEqual({ hours: "Enter valid hours." });
  });

  it("omits the article for a plural literal field", () => {
    const schema = Schema.Struct({
      statuses: Schema.Literals(["draft", "published"]),
    });

    const result = Schema.decodeUnknownResult(schema, { errors: "all" })({
      statuses: "archived",
    });

    expect(result._tag).toBe("Failure");

    const fields =
      result._tag === "Failure"
        ? humanizeFieldErrors(result.failure, { statuses: "statuses" })
        : {};

    expect(fields).toStrictEqual({
      statuses: "Choose statuses: Draft or Published.",
    });
  });

  it("maps an over long value to a shorter sentence", () => {
    const fields = humanizeFieldErrors(
      decodeFailure({
        endsAt: "2026-05-01",
        name: "longname",
        semester: "first",
        startsAt: "2026-01-01",
      }),
      termLabels
    );

    expect(fields).toStrictEqual({ name: "Keep the name shorter." });
  });

  it("omits unmapped fields and non schema causes", () => {
    const fields = humanizeFieldErrors(
      decodeFailure({
        endsAt: "",
        name: "ab",
        semester: "first",
        startsAt: "2026-01-01",
      }),
      { startsAt: "start date" }
    );

    expect(fields).toStrictEqual({});
    expect(
      humanizeFieldErrors(new Error("raw boom"), termLabels)
    ).toStrictEqual({});
  });

  it("keeps a plain custom schema message", () => {
    const schema = Schema.Struct({
      supervisor: Schema.String.pipe(
        Schema.check(
          Schema.isMinLength(1, { message: "Add the supervisor name." })
        )
      ),
    });

    const result = Schema.decodeResult(schema, { errors: "all" })({
      supervisor: "",
    });

    expect(result._tag).toBe("Failure");

    const fields =
      result._tag === "Failure"
        ? humanizeFieldErrors(result.failure, { supervisor: "supervisor" })
        : {};

    expect(fields).toStrictEqual({ supervisor: "Add the supervisor name." });
  });
});

describe(diagnose, () => {
  it("applies one canonical status table to every failure code", () => {
    const cases: readonly (readonly [string, number])[] = [
      ["VALIDATION", 400],
      ["UNAUTHORIZED", 401],
      ["FORBIDDEN", 403],
      ["NOT_FOUND", 404],
      ["CONFLICT", 409],
      ["UNAVAILABLE", 503],
      ["DATABASE", 500],
      ["INTERNAL", 500],
    ];

    for (const [code, status] of cases) {
      const failure = diagnose({ code, message: "Plain message." });

      expect(failure.code).toBe(code);
      expect(failure.status).toBe(status);
      expect(failure.case).toBe("fail");
      expect(failure.message).toBe("Plain message.");
      expect(Object.keys(failure).toSorted()).toStrictEqual([
        "case",
        "code",
        "message",
        "status",
      ]);
    }
  });

  it("keeps UNAVAILABLE distinct from INTERNAL", () => {
    const unavailable = diagnose({
      code: "UNAVAILABLE",
      message: "The service is unavailable.",
    });

    expect(unavailable.code).toBe("UNAVAILABLE");
    expect(unavailable.status).toBe(503);
    expect(unavailable.code).not.toBe("INTERNAL");
  });

  it("maps an unknown cause to INTERNAL 500 with the plain fallback", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = new Error("raw boom");
      const failure = diagnose(cause);

      expect(failure.code).toBe("INTERNAL");
      expect(failure.status).toBe(500);
      expect(failure.case).toBe("fail");
      expect(failure.message).toBe(
        "We could not complete that request. Try again."
      );
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });

  it("maps a schema cause to VALIDATION 400 with field errors", () => {
    const failure = diagnose(
      decodeFailure({
        endsAt: "",
        name: "abc",
        semester: "first",
        startsAt: "",
      }),
      termLabels
    );

    expect(failure.code).toBe("VALIDATION");
    expect(failure.status).toBe(400);
    expect(failure.case).toBe("fail");
    expect(failure.fieldErrors).toStrictEqual({
      endsAt: "Enter an end date.",
      startsAt: "Enter a start date.",
    });
  });

  it("keeps schema messages humanized and free of raw causes", () => {
    const failure = diagnose(
      decodeFailure({
        endsAt: "",
        name: "abc",
        semester: "first",
        startsAt: "",
      }),
      termLabels
    );

    expect(failure.message).toContain("Enter an end date.");
    expect(failure.message).toContain("Enter a start date.");
    expect(failure.message).not.toContain("Expected");
    expect(failure).not.toHaveProperty("cause");
  });

  it("maps module validation errors to field errors and presentation copy", () => {
    const application = diagnose(
      applicationValidationError("offer_compare_limit")
    );

    const notification = diagnose(
      notificationValidationError("message_required")
    );

    expect(application).toStrictEqual({
      case: "fail",
      code: "VALIDATION",
      fieldErrors: { offerIds: "Choose up to 3 offers to compare." },
      message: "Choose up to 3 offers to compare.",
      status: 400,
    });
    expect(notification).toStrictEqual({
      case: "fail",
      code: "VALIDATION",
      fieldErrors: { body: "Enter a message." },
      message: "Enter a message.",
      status: 400,
    });
  });

  it("logs a module persistence cause and keeps its plain message", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = new Error("raw database detail");

      const failure = diagnose(
        applicationDatabaseError("read_applications", cause)
      );

      expect(failure.code).toBe("DATABASE");
      expect(failure.status).toBe(500);
      expect(failure.message).toBe("Could not read the applications.");
      expect(failure.message).not.toContain("raw database detail");
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });
});

describe("module failure presentation copy", () => {
  it("maps file storage failures to unavailable without raw provider detail", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = new Error("s3 raw provider detail");

      const failure = diagnose(
        fileStorageError({
          cause,
          detail: "raw storage detail",
          reason: "storage_failed",
          transient: true,
        })
      );

      expect(failure).toStrictEqual({
        case: "fail",
        code: "UNAVAILABLE",
        message: "Could not save or retrieve the file. Try again later.",
        status: 503,
      });
      expect(failure.message).not.toContain("s3");
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });

  it("maps an unavailable mailer without exposing provider or env details", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = new Error("SMTP_USER and SMTP_PASSWORD are not set.");

      const failure = diagnose(
        notificationUnavailableError({
          cause,
          detail: cause.message,
          reason: "mail_delivery_failed",
          transient: true,
        })
      );

      expect(failure).toStrictEqual({
        case: "fail",
        code: "UNAVAILABLE",
        message: "The email was not sent. Try again later.",
        status: 503,
      });
      expect(failure.message).not.toContain("SMTP");
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });

  it("maps identity validation reasons to plain copy without raw literals", () => {
    const failure = diagnose(
      identityValidationError("enter_a_valid_email", {
        detail: "secret-internal-resource",
      })
    );

    expect(failure).toStrictEqual({
      case: "fail",
      code: "VALIDATION",
      message: "Enter a valid email.",
      status: 400,
    });
    expect(failure.message).not.toContain("secret");
  });
});

describe("pilot contract decode failures", () => {
  it("maps an invalid application submission to field sentences", () => {
    const input = {
      consent: true,
      coverNote: "A short note.",
      endorsementDocumentId: "",
      postingId: "",
      resumeDocumentId: "",
      sharingAcknowledged: true,
    };

    const result = Schema.decodeUnknownResult(applySchema, {
      errors: "all",
    })(input);

    if (result._tag !== "Failure") {
      throw new Error("Expected a schema failure for the test input.");
    }

    const failure = diagnose(result.failure, {
      endorsementDocumentId: "endorsement letter",
      postingId: "internship",
      resumeDocumentId: "resume",
    });

    expect([failure.status, failure.code]).toStrictEqual([400, "VALIDATION"]);
    expect(failure.fieldErrors).toStrictEqual({
      endorsementDocumentId: "Enter an endorsement letter.",
      postingId: "Enter an internship.",
      resumeDocumentId: "Enter a resume.",
    });
    expect(failure.message).toBe(
      "Enter an endorsement letter. Enter an internship. Enter a resume."
    );
    expect(failure.message).not.toContain("Expected");
    expect(failure.message).not.toContain("[");
  });

  it("maps an invalid inbox message to field sentences", () => {
    const result = Schema.decodeResult(inboxSendSchema, { errors: "all" })({
      body: "   ",
      threadSlug: "",
    });

    if (result._tag !== "Failure") {
      throw new Error("Expected a schema failure for the test input.");
    }

    const failure = diagnose(result.failure, {
      body: "message",
      threadSlug: "conversation",
    });

    expect([failure.status, failure.code]).toStrictEqual([400, "VALIDATION"]);
    expect(failure.fieldErrors).toStrictEqual({
      body: "Enter a message.",
      threadSlug: "Enter a conversation.",
    });
    expect(failure.message).toBe("Enter a message. Enter a conversation.");
    expect(failure.message).not.toContain("Expected");
    expect(failure.message).not.toContain("threadSlug");
  });

  it("maps a missing interview application to a field sentence", () => {
    const result = Schema.decodeResult(confirmInterviewSchema, {
      errors: "all",
    })({ applicationId: "   " });

    if (result._tag !== "Failure") {
      throw new Error("Expected a schema failure for the test input.");
    }

    const failure = diagnose(result.failure, {
      applicationId: "Choose an application first.",
    });

    expect([failure.status, failure.code]).toStrictEqual([400, "VALIDATION"]);
    expect(failure.fieldErrors).toStrictEqual({
      applicationId: "Choose an application first.",
    });
    expect(failure.message).toBe("Choose an application first.");
    expect(failure.message).not.toContain("Expected");
    expect(failure.message).not.toContain("applicationId");
  });

  it("maps an invalid document upload type without enum literals", () => {
    const input = { documentType: "photo" };

    const result = Schema.decodeUnknownResult(uploadApplyDocumentSchema, {
      errors: "all",
    })(input);

    if (result._tag !== "Failure") {
      throw new Error("Expected a schema failure for the test input.");
    }

    const failure = diagnose(result.failure, {
      documentType: "Choose resume or endorsement letter before uploading.",
    });

    expect([failure.status, failure.code]).toStrictEqual([400, "VALIDATION"]);
    expect(failure.fieldErrors).toStrictEqual({
      documentType: "Choose resume or endorsement letter before uploading.",
    });
    expect(failure.message).toBe(
      "Choose resume or endorsement letter before uploading."
    );
    expect(failure.message).not.toContain("Expected");
    expect(failure.message).not.toContain("endorsement_letter");
  });
});

const failureOf = <A>(outcome: Outcome<A>) => {
  if (outcome.ok) {
    throw new Error("Expected a failure outcome.");
  }

  const failure: Failure = outcome.failure;

  return failure;
};

const thrownBy = (thunk: () => void) =>
  Effect.runSync(
    Effect.catchDefect(Effect.sync(thunk), (defect) => Effect.succeed(defect))
  );

class Rejected extends Data.TaggedError("Rejected")<{
  readonly cause: unknown;
}> {}

describe("admin server funnel", () => {
  it("returns a two-entry Outcome on success", async () => {
    runner.result = { ok: true, value: { id: "term-1" } };

    const success = await resolve(Effect.succeed({ id: "term-1" }));

    expect(success).toStrictEqual({ ok: true, value: { id: "term-1" } });
    expect(Object.keys(success).toSorted()).toStrictEqual(["ok", "value"]);
  });

  it("returns a two-entry Outcome with a flat failure", async () => {
    runner.result = {
      error: { code: "CONFLICT", message: "Already exists." },
      ok: false,
    };

    const outcome = await resolve(
      Effect.fail({ code: "CONFLICT", message: "Already exists." })
    );

    expect(Object.keys(outcome).toSorted()).toStrictEqual(["failure", "ok"]);
    expect(failureOf(outcome)).toStrictEqual({
      case: "fail",
      code: "CONFLICT",
      message: "Already exists.",
      status: 409,
    });
    expect(failureOf(outcome)).not.toHaveProperty("cause");
  });

  it("lets the caller select a case by code without deciding transport", async () => {
    runner.result = {
      error: { code: "NOT_FOUND", message: "No such term." },
      ok: false,
    };

    const outcome = await resolve(
      Effect.fail({ code: "NOT_FOUND", message: "No such term." }),
      { byCode: { NOT_FOUND: "empty" } }
    );

    const failure = failureOf(outcome);

    expect(failure.case).toBe("empty");
    expect(failure.code).toBe("NOT_FOUND");
    expect(failure.status).toBe(404);
  });

  it("returns field sentences for a schema failure", () => {
    const failure = decodeFailure({
      endsAt: "",
      semester: "first",
      startsAt: "",
    });

    const message = appErrorMessage(failure);

    expect(message).toContain("Enter an end date.");
    expect(message).toContain("Enter a start date.");
    expect(message).not.toContain("Expected");
    expect(Object.keys(diagnose(failure)).toSorted()).toStrictEqual([
      "case",
      "code",
      "fieldErrors",
      "message",
      "status",
    ]);
  });

  it("reports the canonical status through the admin adapter", () => {
    const failure = decodeFailure({
      endsAt: "",
      semester: "first",
      startsAt: "",
    });

    expect(appErrorStatus(failure)).toBe(400);
    expect(appErrorStatus({ code: "UNAVAILABLE", message: "Plain." })).toBe(
      503
    );
    expect(appErrorStatus({ code: "DATABASE", message: "Plain." })).toBe(500);
  });

  it("rethrows control flow causes unchanged", async () => {
    const thrown = thrownBy(() => redirect(307, "/login"));

    expect(thrown).toBeDefined();

    runner.result = { error: thrown, ok: false };

    const caughtMessage = thrownBy(() => {
      appErrorMessage(thrown);
    });

    expect(caughtMessage).toBe(thrown);

    const caughtStatus = thrownBy(() => {
      appErrorStatus(thrown);
    });

    expect(caughtStatus).toBe(thrown);

    const caughtDiagnose = thrownBy(() => {
      diagnose(thrown);
    });

    expect(caughtDiagnose).toBe(thrown);

    const caughtResolve = await Effect.runPromise(
      Effect.flip(
        Effect.tryPromise({
          catch: (error) => new Rejected({ cause: error }),
          try: async () => await resolve(Effect.succeed(null)),
        })
      )
    );

    expect(caughtResolve.cause).toBe(thrown);
  });
});

describe("OJT failure transport", () => {
  it("maps a status-less failure through the canonical table in requireOjt", () => {
    const failure: Failure = { code: "NOT_FOUND", message: "Missing." };

    expect(ojtFailureStatus(failure)).toBe(404);

    const thrown = thrownBy(() => {
      requireOjt({ failure, ok: false });
    });

    expect(isHttpError(thrown)).toBeTruthy();
    expect(isHttpError(thrown) ? thrown.status : null).toBe(404);
  });
});

describe("placement and ojt-records module failure mapping", () => {
  it("maps a placement validation error with field errors", () => {
    expect(
      diagnose(
        placementValidationError("reason_too_short", { field: "reason" })
      )
    ).toStrictEqual({
      case: "fail",
      code: "VALIDATION",
      fieldErrors: { reason: "Write a reason with 5 characters or more." },
      message: "Write a reason with 5 characters or more.",
      status: 400,
    });
  });

  it("maps an ojt-records conflict error to its presentation copy", () => {
    expect(diagnose(ojtRecordsConflictError("time_date_taken"))).toStrictEqual({
      case: "fail",
      code: "CONFLICT",
      message:
        "This date already has a time record. Edit the existing record instead.",
      status: 409,
    });
  });

  it("logs an ojt-records database cause and keeps a plain message", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = new Error("raw database detail");

      const failure = diagnose(
        ojtRecordsDatabaseError("save_time_record", cause)
      );

      expect(failure.code).toBe("DATABASE");
      expect(failure.status).toBe(500);
      expect(failure.message).toBe("Could not save the time record.");
      expect(failure.message).not.toContain("raw database detail");
      expect(logged).toHaveBeenCalledWith("[humanize-error]", cause);
    } finally {
      logged.mockRestore();
    }
  });
});
