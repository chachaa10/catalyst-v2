import { redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { appErrorMessage, appErrorStatus } from "@/lib/server/admin.server";
import {
  errorStatusFor,
  humanizeError,
  humanizeFieldErrors,
} from "@/lib/server/error-message.server";

vi.mock(import("@/lib/server/admin-actor"), () => ({
  loadAdminActor: () => {
    throw new Error("loadAdminActor is stubbed in unit tests.");
  },
}));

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

  it("hides a Prisma shaped error and logs the original", () => {
    const logged = vi.spyOn(console, "error");

    try {
      const cause = {
        code: "P2002",
        message:
          'Unique constraint failed on the fields: (`code`) at ["semester"]',
        name: "PrismaClientKnownRequestError",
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
          message: "Could not read the term. PrismaClient SELECT failed",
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

describe(errorStatusFor, () => {
  it("maps every coded cause to its status", () => {
    const cases: readonly (readonly [string, number])[] = [
      ["VALIDATION", 400],
      ["UNAUTHORIZED", 401],
      ["FORBIDDEN", 403],
      ["NOT_FOUND", 404],
      ["CONFLICT", 409],
      ["UNAVAILABLE", 503],
    ];

    for (const [code, status] of cases) {
      expect(errorStatusFor({ code, message: "Plain message." })).toBe(status);
    }

    expect(errorStatusFor({ code: "DATABASE", message: "Plain." })).toBe(500);
    expect(errorStatusFor({ message: "Plain." })).toBe(500);
    expect(errorStatusFor(new Error("boom"))).toBe(500);
  });
});

const thrownBy = (thunk: () => void) =>
  Effect.runSync(
    Effect.catchDefect(Effect.sync(thunk), (defect) => Effect.succeed(defect))
  );

describe("admin server funnel", () => {
  it("returns field sentences and status 400 for a schema failure", () => {
    const failure = decodeFailure({
      endsAt: "",
      semester: "first",
      startsAt: "",
    });

    const message = appErrorMessage(failure);

    expect(message).toContain("Enter an end date.");
    expect(message).toContain("Enter a start date.");
    expect(message).not.toContain("Expected");
    expect(appErrorStatus(failure)).toBe(400);
  });

  it("rethrows control flow causes unchanged", () => {
    const thrown = thrownBy(() => redirect(307, "/login"));

    expect(thrown).toBeDefined();

    const caughtMessage = thrownBy(() => {
      appErrorMessage(thrown);
    });

    expect(caughtMessage).toBe(thrown);

    const caughtStatus = thrownBy(() => {
      appErrorStatus(thrown);
    });

    expect(caughtStatus).toBe(thrown);
  });
});
