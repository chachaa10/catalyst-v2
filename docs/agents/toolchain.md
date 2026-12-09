# Toolchain

`apps/web` keeps two TypeScript packages for SvelteKit, the editor, and Svelte diagnostics. The `check-types` tasks use the TypeScript checker built into Bun. No package uses `tsc` to build.

| Package | Alias in `apps/web/package.json` | Purpose |
| --- | --- | --- |
| `@typescript/typescript6` | `typescript` | Supplies the JavaScript compiler API for SvelteKit and `svelte-check` |
| `typescript` 7 | `@typescript/native` | Supplies TypeScript diagnostics for `svelte-check --tsgo` |

TypeScript 7 does not ship the compiler API that SvelteKit 3.4.1 and `svelte-check` need. The split keeps the native compiler and the older API available in one install.

`bun check` checks `.ts` files with each package's `tsconfig.json`. It checks workspace source directly and writes no build output. Workspace tsconfigs do not use project references or emit declarations. `svelte-check` checks `.svelte` files and CSS. Its `js` diagnostic source is off, so it does not repeat the TypeScript check. Type errors inside Svelte scripts still come from `svelte-check`.

- `check-types` runs `bun check` in every package. The web task also runs `svelte-kit sync` and `svelte-check --diagnostic-sources 'svelte,css'`.
- `build` runs Vite. Workspace packages export TypeScript source and need no declaration build.
- `dev` and `preview` use Vite. No script calls `tsc` directly.

`bun check` runs an existing `check` script instead of the built-in checker. The web package has a `check` script for Svelte diagnostics, so its type-check script passes `--no-script`.

`apps/web/tsconfig.json` extends `tsconfig.base.json` and `$app/tsconfig`. The base config enables all strict compiler flags, including `exactOptionalPropertyTypes`, `noUnusedLocals`, and `noUnusedParameters`. The web check scripts run `svelte-check` with the `svelte,js,css` diagnostic sources and `--fail-on-warnings`. TypeScript diagnostics in Svelte scripts therefore fail the check.

`bun run check` also runs `knip` through `check:deadcode`. Knip fails on unused files, unused exports, unused types, unused subpaths, unused dependencies, unlisted binaries, unresolved imports, and duplicate exports. Its workspace patterns live in `knip.json`. Do not add ignore patterns to hide new dead code. Fix the code or the entry configuration instead.

When you change a TypeScript version or a web check script, update both aliases and the scripts together. Run `bun install`, then `bun run check` and `bun run check-types`. The web task needs 0 errors and 0 warnings.
