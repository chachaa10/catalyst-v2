import type { Cookies } from "@sveltejs/kit";
import { Effect, Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { decide, field } from "@/lib/server/flash.server";
import type { ConsequenceField } from "@/lib/server/flash.server";

type CookieOptions = Parameters<Cookies["set"]>[2];

interface RecordedSet {
  readonly name: string;
  readonly options: CookieOptions;
  readonly value: string;
}

const cookieFeedbackSchema = Schema.Struct({
  changes: Schema.optional(Schema.Array(Schema.String)),
  surface: Schema.optional(Schema.Literals(["alert", "toast"])),
  text: Schema.String,
  title: Schema.optional(Schema.String),
  tone: Schema.String,
  v: Schema.optional(Schema.Finite),
});

const cookieJar = () => {
  const sets: RecordedSet[] = [];

  const cookies: Cookies = {
    delete: () => {},
    get: () => "",
    getAll: () => [],
    parse: () => ({ name: "", value: undefined }),
    serialize: (name, value) => `${name}=${value}`,
    set: (name, value, options) => {
      sets.push({ name, options, value });
    },
  };

  return { cookies, sets };
};

const feedbackOf = (sets: readonly RecordedSet[]) => {
  const flash = sets.find((set) => set.name === "admin_flash");

  if (flash === undefined) {
    return null;
  }

  const candidate: unknown = JSON.parse(decodeURIComponent(flash.value));

  return Option.getOrNull(
    Schema.decodeUnknownOption(cookieFeedbackSchema)(candidate)
  );
};

interface Term {
  readonly name: string;
  readonly state: string;
}

interface Triple {
  readonly a: string;
  readonly b: string;
  readonly c: string;
}

const beforeTerm: Term = { name: "Old", state: "Planned" };
const afterTerm: Term = { name: "New", state: "Planned" };

const termFields = (before: Term, after: Term) => [
  field("Name", before.name, after.name),
  field("State", before.state, after.state),
];

const tripleFields = (before: Triple, after: Triple) => [
  field("A", before.a, after.a),
  field("B", before.b, after.b),
  field("C", before.c, after.c),
];

const inputFor = <Before, After>(
  cookies: Cookies,
  before: Effect.Effect<Option.Option<Before>, string>,
  write: Effect.Effect<After, string>,
  changes: (before: Before, after: After) => readonly ConsequenceField[],
  text: (after: After) => string,
  noChangesText: (after: After) => string
) => ({
  before,
  changes,
  cookies,
  noChangesText,
  text,
  title: "Term updated",
  write,
});

const updated = (after: Term) => `${after.name} was updated.`;
const unchanged = (after: Term) => `${after.name} had no changes.`;
const tripleUpdated = () => "Records were updated.";
const tripleUnchanged = () => "No records changed.";

describe(decide, () => {
  it("reports only changed fields with old-to-new text", async () => {
    const jar = cookieJar();

    const value = await Effect.runPromise(
      decide(
        inputFor(
          jar.cookies,
          Effect.succeedSome(beforeTerm),
          Effect.succeed(afterTerm),
          termFields,
          updated,
          unchanged
        )
      )
    );

    expect(value).toBe(afterTerm);
    expect(feedbackOf(jar.sets)).toStrictEqual({
      changes: ["Name: Old → New"],
      surface: "toast",
      text: "New was updated.",
      title: "Term updated",
      tone: "success",
      v: 1,
    });
  });

  it("omits unchanged fields and shows an em dash for empty before values", async () => {
    const jar = cookieJar();
    const before = { name: "   ", state: "Planned" };
    const after = { name: "New", state: "Planned" };

    await Effect.runPromise(
      decide(
        inputFor(
          jar.cookies,
          Effect.succeedSome(before),
          Effect.succeed(after),
          termFields,
          updated,
          unchanged
        )
      )
    );

    expect(feedbackOf(jar.sets)?.changes).toStrictEqual(["Name: — → New"]);
  });

  it("uses noChangesText and omits changes when no lines differ", async () => {
    const jar = cookieJar();
    const before = { name: "Same", state: "Planned" };
    const after = { name: "Same", state: "Planned" };

    await Effect.runPromise(
      decide(
        inputFor(
          jar.cookies,
          Effect.succeedSome(before),
          Effect.succeed(after),
          termFields,
          updated,
          unchanged
        )
      )
    );

    const feedback = feedbackOf(jar.sets);

    expect(feedback?.text).toBe("Same had no changes.");
    expect(feedback?.changes).toBeUndefined();
  });

  it("uses alert for three or more lines and toast otherwise", async () => {
    const alertJar = cookieJar();
    const alertBefore = { a: "a1", b: "b1", c: "c1" };
    const alertAfter = { a: "a2", b: "b2", c: "c2" };

    await Effect.runPromise(
      decide(
        inputFor(
          alertJar.cookies,
          Effect.succeedSome(alertBefore),
          Effect.succeed(alertAfter),
          tripleFields,
          tripleUpdated,
          tripleUnchanged
        )
      )
    );

    expect(feedbackOf(alertJar.sets)?.surface).toBe("alert");
    expect(feedbackOf(alertJar.sets)?.changes).toHaveLength(3);

    const toastJar = cookieJar();
    const toastBefore = { a: "a1", b: "b1", c: "c1" };
    const toastAfter = { a: "a1", b: "b2", c: "c1" };

    await Effect.runPromise(
      decide(
        inputFor(
          toastJar.cookies,
          Effect.succeedSome(toastBefore),
          Effect.succeed(toastAfter),
          tripleFields,
          tripleUpdated,
          tripleUnchanged
        )
      )
    );

    expect(feedbackOf(toastJar.sets)?.surface).toBe("toast");
  });

  it("fails on a before error without running write or setting a cookie", async () => {
    const order: string[] = [];
    const jar = cookieJar();

    const write = Effect.succeed(afterTerm).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          order.push("write");
        })
      )
    );

    await expect(
      Effect.runPromise(
        decide(
          inputFor(
            jar.cookies,
            Effect.fail("read failed"),
            write,
            termFields,
            updated,
            unchanged
          )
        )
      )
    ).rejects.toBe("read failed");

    expect(order).toStrictEqual([]);
    expect(jar.sets).toStrictEqual([]);
  });

  it("fails on a write error without setting a cookie", async () => {
    const jar = cookieJar();

    await expect(
      Effect.runPromise(
        decide(
          inputFor(
            jar.cookies,
            Effect.succeedSome(beforeTerm),
            Effect.fail("write failed"),
            termFields,
            updated,
            unchanged
          )
        )
      )
    ).rejects.toBe("write failed");

    expect(jar.sets).toStrictEqual([]);
  });

  it("returns the after value and runs before before write", async () => {
    const order: string[] = [];
    const jar = cookieJar();

    const before = Effect.succeedSome(beforeTerm).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          order.push("before");
        })
      )
    );

    const write = Effect.succeed(afterTerm).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          order.push("write");
        })
      )
    );

    const value = await Effect.runPromise(
      decide(
        inputFor(jar.cookies, before, write, termFields, updated, unchanged)
      )
    );

    expect(value).toBe(afterTerm);
    expect(order).toStrictEqual(["before", "write"]);
  });

  it("sets the flash cookie with the feedback options", async () => {
    const jar = cookieJar();

    await Effect.runPromise(
      decide(
        inputFor(
          jar.cookies,
          Effect.succeedSome(beforeTerm),
          Effect.succeed(afterTerm),
          termFields,
          updated,
          unchanged
        )
      )
    );

    expect(jar.sets).toHaveLength(1);
    expect(jar.sets[0]?.options).toStrictEqual({
      httpOnly: true,
      maxAge: 30,
      path: "/admin",
      sameSite: "lax",
    });
  });

  it("returns a plain field value without transforming it", () => {
    expect(field("Name", "Old", "New")).toStrictEqual({
      label: "Name",
      before: "Old",
      after: "New",
    });
  });

  it("still writes when there is no before image", async () => {
    const jar = cookieJar();

    const value = await Effect.runPromise(
      decide(
        inputFor(
          jar.cookies,
          Effect.succeed(Option.none<Term>()),
          Effect.succeed(afterTerm),
          termFields,
          updated,
          unchanged
        )
      )
    );

    expect(value).toBe(afterTerm);
    expect(feedbackOf(jar.sets)?.text).toBe("New had no changes.");
    expect(feedbackOf(jar.sets)?.changes).toBeUndefined();
  });
});
