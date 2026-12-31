---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Role permissions

Role permissions are established by the system and fixed in code. No person can change the matrix at runtime. The product has no permission management screen.

Check current role, record ownership, stage and scope for each action, direct URL, search, attachment, archive and export. A notification or old session cannot restore revoked access. Apply [stage-specific company visibility](../plans/permissions-and-visibility.md) within these boundaries.

| Role | Account email | Authority | Access limits |
| --- | --- | --- | --- |
| Student | Personal | Own profile, applications, external proposal, evidence, attendance, WAR, PEF scan and score | Own records only. Journal stays private. No credit or completion decisions. |
| Company Representative | Personal or business | Own company public profile, postings, applications, offers and internal intern summary | No external placement access even after a claim. No academic evidence, PEF score or official hours edits. |
| Company Auditor | Personal or institutional | School-wide verification queue, claims, protected changes, replacement and individual posting takedown | Preview authorized evidence only. No MOA approval, credit decisions or direct edits to verified submissions. |
| OJT Adviser | Personal or institutional | Assigned program and term, covered continuing placements, MOAs, WAR, overtime, PEF and completion | No other program access by shared term or section. Reports recheck scope. No business verification. |
| Admin | Configured administrative address | Provisioning, enrollment, program assignments, school corrections, verification reassignment and aggregate counts | No individual internship details, academic files, termination, verification decisions or privacy case processing. |

Use **Account email** as the field label. Authenticator-based TOTP is mandatory for Admin. Require email OTP for the other four roles from first login. Keep authentication delivery independent of notification preferences.

## Account boundaries

Admin corrects protected student and staff identity data with evidence, history and notice. Verify changed email ownership. No self-approval of protected Admin changes. Representatives edit personal contact details and public company information. They submit protected identity, account email and legal changes to the Auditor. Verify changed email. Only the Auditor approves representative replacement. Admin assists representatives with recovery only. For reassignment of verification work, show Admin only company name, assigned Auditor and review status.

## Archive and exports

The centralized Admin Archive covers student and staff accounts, terms, programs, courses, sections and announcements. Search, filter by type and archival date, show actor and reason, and log eligible restoration. Retain history. Never permanently delete through Archive. Recheck current access and assignment constraints before restoring. Company archival belongs to the Auditor. Exclude individual internship records, files, private conversations and verification evidence.

Admin exports filtered enrollment and assignment lists in CSV or XLSX. Filtered audit CSV requires a logged reason. No dedicated Admin Reports page. Retain authorized Adviser and Auditor operational reports. Exclude dedicated privacy requests across roles. Preserve corrections, policy surfaces and access to authorized support.
