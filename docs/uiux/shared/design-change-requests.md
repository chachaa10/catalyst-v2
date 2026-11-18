# Design Change Requests

Scope: shared (all parts)
Last updated: 2026-11-18
Status: Draft

## 1. How to raise a request

A request names the design fact, the UX need, the impact, and the options.
A request stays Open until the user confirms or rejects it.
A confirmed request changes the design and the decisions.
A rejected request stays in the file with the reason.

## 2. Open requests

None.

## 3. Confirmed requests

### DCR-001 In-app notification bell

- **Date:** 2026-11-18
- **Status:** Confirmed
- **What the design says:** The plan excludes an in-app inbox. The portal holds email and the announcement board. The notice record holds no read time.
- **What the UX needs:** A bell in the top bar with an unread count and a notice panel. The notice record needs a read time.
- **Why:** The user states that the bell exists.
- **Impact:** A notice read state, a bell panel, a count, and a mark-read action. The system design adds a read time to the notice record and a notice list query. The plan's no-inbox rule changes.
- **Options:** A bell with a panel and a read state. A bell that opens the board. No bell.
- **Decision:** A bell with a panel, a per-notice read time, and a count. The email and the board stay.
- **Traces to:** SYS-UX-007, SYS-UX-068, SYS-UX-075.

## 4. Rejected requests

None yet.
