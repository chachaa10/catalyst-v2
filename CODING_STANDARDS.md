# Coding standards

Read this file during review. The implementation agent reads `AGENTS.md` and the relevant docs. Mechanical rules live in the linter, the formatter, and CI. This file holds judgement calls that no guardrail can replace.

When a rule becomes a fixed syntactic pattern, move it to `oxlint.config.ts`, a pre-commit check, or CI. Do not leave it here.

## Review focus

- Check business logic against the use case and the domain rules.
- Check names against the glossary and the surrounding module.
- Check module boundaries against `docs/architecture.md`.
- Check edge cases and failure paths, not only the happy path.
- Check accessibility and UX against `docs/ui-system.md`.
- Prefer self-documenting code. Generated files may keep comments.

## Tests

- Test pure helpers. Do not import UI libraries that need framework transforms into a unit test. Extract a message or mapping helper and test that helper.
- Initialize the varlock runtime before importing server modules that read env values. Import the module after `initVarlockRuntime`.

## Bulk refactors

- Run `bun run check`, `bun run check-types`, and `bun run test:unit -- --run` before you report a bulk lint, codemod, or agent batch as done.
- Check the diff for lines restored from `HEAD`. A restored line can undo earlier lint fixes.
