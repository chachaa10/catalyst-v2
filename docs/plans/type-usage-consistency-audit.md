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

## Progress

- [ ] Audit
- [ ] Refactor
- [ ] Verify
