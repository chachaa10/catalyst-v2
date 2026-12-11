# Effect

Read the installed `node_modules/effect/AGENTS.md` and its linked examples before writing Effect code. Check the [workspace catalog](../package.json) and the installed package for the version. Do not use v3 examples for v4.

Use Effect everywhere by default, including domain function signatures (see ADR 0002). Keep synchronous computation synchronous inside `Effect.gen`. Read the [core layers](../packages/core/src/layers.ts), [runtime](../apps/web/src/lib/server/runtime.server.ts), and [identity example](../packages/core/src/modules/identity/README.md) rather than copying a sample runtime.

Use the [Effect result bridge](../apps/web/src/lib/server/effect-result.server.ts) when a handler must branch on failure. Use [settle](../apps/web/src/lib/settle.ts) in browser code. Do not create a runtime for each request or a new Prisma client in a module layer.
