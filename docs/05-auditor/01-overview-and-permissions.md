# Company Auditor Overview and Permissions

Role: Company Auditor
Last updated: 2026-11-25

Status: Confirmed

## 1. Purpose

The auditor checks company registration and the representative’s authority. These are separate decisions for recruitment in Catalyst.



## 2. Success for this role

Each Review Request has a named decision owner and a reason. There is no assignment or review timer (AUD-D-009).


## 3. Who holds this role

An institution user the Admin invites. The Admin can assign a Review Request, or an authorized auditor can claim it at any time.


## 4. What they can see

The assigned requests, their company profile, and their evidence. An authorized auditor can also read evidence in an unclaimed request. Catalyst logs each document read.


The auditor does not read student data or grades.

## 5. What they can create

Nothing.

## 6. What they can edit

Nothing.

## 7. What they can approve

The auditor can approve, return an item for correction, or reject an assigned request. Each result needs a reason (AUD-D-010).


## 8. What they can delete or archive

Nothing.

## 9. What they must never do

Never decide a request assigned to another auditor or a request no auditor owns.


Never edit a company record or a document.

Never read student data or grades.

## 10. Access checks and denial behaviour

The server checks the auditor’s permission and the assignment on each request. Before claim, an auditor can read but cannot change a request.


The screen hides a control when the permission is absent.

The screen is not a security boundary.

## 11. Account lifecycle

The admin invites the account by email (ADM-D-012).

The admin deactivates the account with a reason (ADM-D-019).

The admin reassigns a case with a reason (AUD-D-002).

## 12. Non-functional needs

The auditor works on a desktop.

The system supports 100 companies in the first release.

## 13. Related files

- [Decision log](./decision-log.md)
- [Open questions](./open-questions.md)
- [Session log](../../session-log.md)
- [Business rules](../shared/business-rules.md)
