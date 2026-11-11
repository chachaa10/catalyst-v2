# Organizations module

The organizations module owns company accounts, employer memberships, and MOAs.

## Rules

- The admin approves or rejects a pending company with a reason.
- The admin suspends an approved company with a reason.
- The admin reinstates a suspended company.
- The admin approves a pending membership or revokes it with a reason.
- The admin approves a pending MOA or rejects it with a reason.
- Each decision writes an audit row in the same transaction.
