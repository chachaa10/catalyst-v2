# Next task: Type Usage Consistency and Refactoring Audit

Status: in progress
Created: 2027-01-01
Updated: 2027-01-01

## Task brief

Audit the entire TypeScript codebase to identify functions, classes, methods, parameters, return values, and variables that unnecessarily redefine, duplicate, or inconsistently use existing types and interfaces.

Ensure that existing types are consistently reused throughout the codebase by applying appropriate TypeScript mechanisms such as type inference, indexed access types, `typeof`, `ReturnType`, `Parameters`, `InstanceType`, `Pick`, `Omit`, `Extract`, and `Exclude`.

Focus on:

1. **Function Signatures** – Reuse existing types for parameters and return values instead of introducing redundant inline or separately defined types.
2. **Class Implementations** – Ensure classes correctly implement existing interfaces and extend appropriate base types without duplicating contracts.
3. **Variable Declarations** – Remove unnecessary explicit annotations when TypeScript can safely infer the correct type.
4. **Method Signatures** – Keep method parameters and return types consistent with existing contracts.
5. **Type Derivation** – Derive types from existing functions, objects, classes, and interfaces whenever appropriate.
6. **Contract Consistency** – Identify mismatches between actual implementations and their declared types.
7. **Unnecessary Type Assertions** – Remove redundant `as` assertions, non-null assertions, and unsafe casts where proper typing or inference is possible.

## Constraints

- Maintain a single source of truth without introducing unnecessary coupling between unrelated modules.
- Do not create abstractions or shared types merely to eliminate a small amount of duplication.
- Do not overuse type inference when explicit annotations improve readability or define important public contracts.
- Preserve module boundaries and architectural independence.
- Do not introduce `any`, unnecessary generics, or unsafe type assertions.
- Avoid changing runtime behavior.
- Preserve backward compatibility and existing public APIs unless a change is necessary and justified.
- Follow the existing project architecture and coding conventions.

## Expected Outcome

For every identified issue:

- Explain the existing problem.
- Identify the existing type or source from which the type should be derived.
- Apply the smallest appropriate refactoring.
- Explain why the change improves consistency without introducing coupling.

Run relevant type checks, linting, unit tests, and integration tests after refactoring.

**Do not perform cosmetic refactoring. Prioritize correctness, maintainability, explicit contracts, and a consistent type system across the entire codebase.**

## Custom lint rule set

Status: completed

Added `oxlint/plugins/type-usage.js`, registered as `catalyst-type-usage` in `vite.config.ts`, with tests in `oxlint/plugins/type-usage.test.ts` (`RuleTester`, 18 cases).

- `no-duplicate-type-shape`: flags named type or interface declarations that repeat the member signature of another declaration in the same file, and inline object type annotations that repeat an existing named type. Reuse the existing type or derive with `Pick`, `Omit`, or an alias. Two or more property members are required, generic and `extends` declarations are exempt, and generated/test files are excluded.
- `derive-core-types`: for web source files, parses imported `@catalyst-v2/core/*` and `@core/*` public declarations with `oxc-parser` and flags local declarations or inline object annotations that repeat an imported core contract. Re-export the core type or derive from it. Handles inherited interface members, ignores non-object aliases such as `T[]` or `T | null` and intersection or union RHS types, tolerates JSDoc and comments, and invalidates its content-hash cache when a core file changes. Excludes generated and test files.
- `prefer-inferred-variable-type`: flags explicit array or object type annotations on non-exported variable declarations with a matching literal initializer, and removes the annotation with an autofix. Declarations exported inline or by a later `export { name }` are exempt because their annotation is a public contract. Empty arrays, non-literal initializers, tuple or union element types, and literal or nullable member types are exempt because inference would change the type. Primitive literal annotations stay with the built-in `typescript/no-inferrable-types` rule to avoid duplicate diagnostics.

Unnecessary `as` assertions, non-null assertions, and `any` remain covered by the existing `typescript/consistent-type-assertions`, `typescript/no-non-null-assertion`, and `typescript/no-explicit-any` rules. The lint rules use structural signatures only. They do not detect semantic duplication across unrelated modules, where deriving would add coupling.

### Primitive literal annotations

`const name: string = "a"` and `const count: number = 1` remain valid cases under `prefer-inferred-variable-type` on purpose. The built-in `typescript/no-inferrable-types` rule already reports these and `check:fast` auto-fixes them. Reporting them twice would produce duplicate diagnostics on the same line. Our rule covers only array and object literal annotations that the built-in rule does not handle.

## False positive check

Status: completed

Checked with 22 `RuleTester` cases and an end-to-end `vp lint` probe covering derived types (`Pick`, `Omit`), generic declarations, `extends`, single-member types, optional and `readonly` modifiers, nullability differences, exported declarations, empty arrays, non-literal array elements, and `satisfies`.

Two false positives were found in `prefer-inferred-variable-type` and fixed with failing tests first:

1. Non-literal expressions in array or object initializers (for example `[first ?? '']`) were treated as string literals because the fallback string conversion ran on any AST node. `literalKind` now accepts `Literal` nodes only.
2. Object annotations with `optional` or `readonly` members were flagged even though inference does not preserve those modifiers. `annotationMembers` now rejects them.

All 6 reports on the current codebase are true structural duplicates. One suggestion in `apps/web/src/lib/features/broadcasts.svelte` needs care: the rule points to `AudienceOption` for program and term filter options, which share the shape but describe a different concept. Introduce a neutral option type there rather than reusing `AudienceOption` by name.

Known limits: the rules compare structural signatures within one file and against imported core public types. They cannot judge whether two equal shapes represent different obligations across modules, and they cache parsed core declarations for the lifetime of the lint process. Inline `oxlint-disable` comments are unavailable because `catalyst/no-comments` forbids comments; use a config override in `vite.config.ts` for an intentional duplicate.

## Progress

- [x] Audit
- [x] Refactor
- [x] Verify
