# Placements module

The placements module owns placement records, evaluation locks, and completion overrides.

## Rules

- The admin reads every placement.
- The admin ends an active placement with a reason.
- The admin reopens a submitted evaluation with a reason.
- The admin overrides completion only after an employer evaluation.
- Each change writes an audit row in the same transaction.
