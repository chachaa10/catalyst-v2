# Documents module

The documents module owns the file check and the private file access. It holds no
file body. The browser uploads direct to the store and the server records the
metadata.

## Rules

- Each file is at most 10 MB (SYS-DD-011).
- A resume and a cover letter are PDF. A company document, the MOA, an OJT form,
  and a school template are PDF, JPG, or PNG.
- A download waits for the ready state. A rejected file never downloads.
- The download forces a file and never shows it inline.
- A signed link lasts five minutes.
- The server checks the record scope before it hands out a link.
- The absolute blocks hold on the server: an auditor reads no student record, an
  adviser reads no company registration evidence, the admin reads no routine OJT
  file, and a student reads no other student.
- Each private download writes an audit row. A denied scope writes a denial row.
- No malware scan runs in the first release (SYS-DD-004).

## Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `recordUpload` | `document: upload` | Student, employer, adviser |
| `openPrivateFile` | `document: download` and the record scope | All roles within the scope |

## Record scope

| Role | Reaches |
| --- | --- |
| Student | The own student files and the files of the own placement |
| OJT Adviser | The files of the placement where the adviser is the adviser of record, and the own section course templates |
| Employer | The company files of the own company, and the resume and endorsement of an application to the own posting, through one active membership |
| Company Auditor | The recruitment evidence of a request with no declared conflict |
| Admin | The company files only. No routine OJT file |

The journal and the WAR draft are not documents. The journal stays in the
placements module and only the student reads it.

## Bridge to the web layer

`openPrivateFile` returns the store key and the link lifetime in seconds. The web
layer signs the short link. The module never imports a storage client.

```ts
interface PrivateFileGrant {
  declaredType: string;
  documentId: string;
  fileName: string;
  storageKey: string;
  expiresIn: number;
}
```

## Known gaps

- The ready state waits for a background type check that is not built yet. An
  upload stays in `uploaded` until that job runs.
- The retention job does not archive a document yet.
