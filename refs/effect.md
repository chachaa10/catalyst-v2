# Effect

## Learning more about Effect

This repository uses the Effect TypeScript library.

Before writing any Effect code, first read `node_modules/effect/AGENTS.md` **completely**. Follow the links in that file when necessary.

If you need to learn more about Effect APIs and concepts that the guide does not cover, search the source code in `node_modules/effect/src`.

The installed version is Effect 4.1.3. Effect v4 differs from v3. Do not copy v3 examples from the internet. Use the version-matched examples in `node_modules/effect/ai-docs/src`.

Add `"effect": "catalog:"` to each package that imports it at runtime. Bun hoists the package, so `import { Effect } from "effect"` resolves in every package. Add the version to the workspace catalog.

## Where Effect belongs

- Use Effect in server modules only: `packages/core`, `packages/auth`, `packages/db`, and `apps/web` server files (`*.server.ts`, `+server.ts`, `+page.server.ts`, `hooks.server.ts`, `context.ts`).
- Use Effect for server domain logic that needs typed errors, resource management, retries, or concurrency. Do not rewrite working async code only to use Effect, except to remove `try` and `catch`, which this repository forbids.
- Effect does not replace oRPC, Prisma, or SvelteKit. It sits behind those boundaries.
- Do not import Effect in Svelte components, browser modules, or client bundles.
- Keep oRPC contracts in Zod. The OpenAPI reference uses `ZodToJsonSchemaConverter`, so oRPC inputs and outputs stay Zod schemas.
- Use `Schema` for Effect domain models, configuration, and errors.
- Keep database access in `packages/db`. Pass the existing Prisma client into a layer with `Layer.succeed` or `Layer.effect`. Do not create a second client.

## Code style

- Prefer `Effect.gen` for inline code.
- Use `Effect.fn("name")` for reusable functions that need a tracing span.
- Use `Effect.fnUntraced` for library code and hot paths.
- Do not write a function that only wraps and returns `Effect.gen`. Add behaviour with combinators.
- Name every generator function. Oxlint enforces `func-names`.
- Use `DateTime` instead of `Date` and `Date.now` in Effect code.
- Use `Predicate` helpers instead of custom `isRecord`, `isString`, or `isObject` functions.
- Use `yield*` inside `Effect.gen`. Use combinators when the generator has no yield.

## Services

Define a service with `Context.Service`. Use the package name and the file path as the service identifier. Attach a static `layer` with `Layer.succeed` when the service has no dependencies. Use `Layer.effect` and `Effect.gen` when the service needs dependencies.

File: `packages/core/src/users/user-repo.ts`

```ts
import { Context, Effect, Layer } from "effect";

import { UserNotFound } from "./user-not-found";

export interface User {
  readonly id: string;
  readonly name: string;
}

export class UserRepo extends Context.Service<
  UserRepo,
  {
    readonly findById: (id: string) => Effect.Effect<User, UserNotFound>;
  }
>()("@catalyst-v2/core/users/UserRepo") {
  static readonly layer = Layer.succeed(
    UserRepo,
    UserRepo.of({
      findById: Effect.fn("UserRepo.findById")(function* findById(
        id: string
      ): Effect.fn.Return<User, UserNotFound> {
        yield* Effect.logInfo("Finding user", id);
        if (id === "") {
          return yield* new UserNotFound({ id });
        }
        return { id, name: "Ada" };
      }),
    })
  );
}
```

File: `packages/core/src/users/user-not-found.ts`

```ts
// oxlint-disable throw-new-error
import { Schema } from "effect";

export class UserNotFound extends Schema.TaggedError<UserNotFound>()(
  "UserNotFound",
  {
    id: Schema.String,
  }
) {}
```

Ultracite enforces one class per file. Put each service, model, and tagged error in its own file. Use kebab-case file names.

Ultracite reports `unicorn(throw-new-error)` on the curried `Schema.TaggedError` declaration. This is a false positive. Add `// oxlint-disable throw-new-error` at the top of each file that defines one.

## Error handling

- Define expected errors with `Schema.TaggedError`.
- Handle errors with `Effect.catchTag` or `Effect.catchTags`. Do not use `try` and `catch` inside Effect code.
- Return an error with `return yield* new MyError({ ... })`. The `return` keeps TypeScript narrowing correct.
- Do not throw. Effect tracks failures in the error channel.
- Do not use `try` and `catch` in any server code.
- Use `runServerEffect` from `apps/web/src/lib/server/effect-result.server.ts` when the handler must branch on failure. It returns `{ ok: true, value }` or `{ ok: false, error }`. Use a bare `runtime.runPromise` when a rejection should reach the SvelteKit error page.
- Browser modules cannot import Effect. Use `settle` from `apps/web/src/lib/settle.ts`.
- Oxlint reports `catalyst/no-try` on a `try` statement in a server path.

## Layers and the runtime bridge

SvelteKit and oRPC do not run Effect. Create one `ManagedRuntime` for the process. Run programs with `runPromise` at the handler edge.

Compose the application layer in `packages/core/src/layers.ts` and export it as `AppLayer`.

File: `apps/web/src/lib/runtime.server.ts`

```ts
import { AppLayer } from "@catalyst-v2/core/layers";
import { ManagedRuntime } from "effect";

export const runtime = ManagedRuntime.make(AppLayer);
```

File: `apps/web/src/routes/api/example/+server.ts`

```ts
import { UserRepo } from "@catalyst-v2/core/users/user-repo";

import { runtime } from "#lib/runtime.server";

export const GET = async (): Promise<Response> => {
  const user = await runtime.runPromise(
    UserRepo.use((repo) => repo.findById("1"))
  );
  return Response.json(user);
};
```

- Create the runtime once per process. Never create one per request.
- Use `Layer.makeMemoMapUnsafe()` when several runtimes share layers.
- Await `runtime.dispose()` only during shutdown.
- Keep Effect types inside the service boundary. Handlers receive plain values and promises.

## Observability

- Use `Effect.logInfo`, `Effect.logError`, `Effect.annotateLogs`, and `Effect.withSpan` in Effect code.
- This repository uses evlog for request logging. Do not add a second request logger.
- Let Effect failures reach the oRPC `onError` interceptor. Do not swallow them.

## Verification

- Run `bun run check` after changes. It runs Ultracite and reports lint and format issues.
- Run `bun run check-types` to type-check all packages.
- Read the relevant file in `node_modules/effect/ai-docs/src` before you write a new Effect feature.
