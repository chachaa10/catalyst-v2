# Verification module

The verification module owns accreditation cases for one company, program, and term.

## Rules

- The auditor decides a submitted case.
- The admin reads every case.
- The admin reopens a rejected case with a reason.
- A reopen returns the case to submitted.
- The system keeps the reopen actor and time.
- Each reopen writes an audit row in the same transaction.
