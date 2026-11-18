# Admin Open Questions

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. Open questions

None.

## 2. Answered questions

### ADM-OQ-101 The import file type

Answer: CSV only in the first release. A template holds the nine fields. XLSX waits.

Decision: ADM-DD-001.

### ADM-OQ-102 The term reopen

Answer: A closed term has no reopen path. The admin starts a new term.

Decision: ADM-DD-002.

### ADM-OQ-103 The holiday screen

Answer: The admin enters a date and a name for one term. The school-day clock reads the list.

Decision: ADM-DD-003.

### ADM-OQ-104 The school record owner

Answer: The setup command sets the school name and the time zone. The admin reads them. No edit screen.

Decision: SYS-DD-017.

## 3. Risks

- Risk: The admin queue can grow during a term start. The home counts and the filters help.
- Risk: A bad CSV file can fail many rows. The preview shows each row error before the save.
- Risk: The admin holds the widest access. A wrong permission cell can open a record. The scope rules limit the rows.
- Risk: The completion override can pass an incomplete record. The guard checks both evaluations and the minutes.
- Risk: The archive grows in the same table. The archive query needs the time index.
