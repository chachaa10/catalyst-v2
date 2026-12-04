# Toolchain

`apps/web` uses two TypeScript packages at the same time.

| Package | Alias in `apps/web/package.json` | Purpose |
| --- | --- | --- |
| `@typescript/typescript6` | `typescript` | Supplies the JavaScript compiler API for SvelteKit and `svelte-check` |
| `typescript` 7 | `@typescript/native` | Supplies the native `tsc` executable |

TypeScript 7 does not ship the compiler API that SvelteKit 3.4.1 and `svelte-check` need. The split keeps the native compiler and the older API available in one install.

The web scripts use both binaries.

- `build` runs `bunx tsc6 -b ../../packages/core`, then Vite.
- `check-types` runs `bunx tsc6 -b ../../packages/core`, then `svelte-kit sync` and `svelte-check --tsgo`.
- `dev` and `preview` use Vite and do not call `tsc` directly.

The root catalog pins TypeScript 7. Packages other than `apps/web` use the `tsc` binary from that version.

When you change a TypeScript version or a web check script, update both aliases and the scripts together. Run `bun install`, then `bun run check-types`. The web task needs 0 errors and 0 warnings.
