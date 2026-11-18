# File Handling

Scope: shared (Part A7)
Last updated: 2026-11-18
Status: Draft

## 1. File types and limits

| Use | Types | Limit | Count |
| --- | --- | --- | --- |
| Company document | PDF, JPG, PNG | 10 MB | Many for each company |
| MOA | PDF, JPG, PNG | 10 MB | One current file for each company and program |
| Weekly report | PDF | 10 MB | One file for each revision |
| Resume | PDF | 10 MB | One for each application |
| Cover letter | PDF | 10 MB | One for each application |

The original name stays as metadata. The name is at most 255 characters. The system strips the path.
The file bytes never enter the database.

## 2. Upload flow

1. The person chooses a file.
2. The browser checks the size and the extension.
3. The browser asks the server for a signed upload link (a link with a temporary key).
4. The server checks the permission and the record scope.
5. The server creates the file row in the uploaded state.
6. The browser sends the file to the store.
7. The store returns the result.
8. The browser tells the server.
9. The server queues the type check.
10. The job reads the first bytes.
11. The job sets the state to ready or rejected.
12. The screen shows the state.

A failed upload keeps the row in the uploaded state. The screen shows the failure and a retry button.
A lost connection has the same result.
An orphan row with no store object is cleaned after 24 hours.
A duplicate upload creates a new row. The old file stays.

## 3. Type check

The job reads the first 512 bytes.
The first bytes name the file type:

- PDF starts with `%PDF-`.
- JPG starts with `FF D8 FF`.
- PNG starts with `89 50 4E 47`.

A mismatch sets the state to rejected. The reason is "The file is not a PDF, JPG, or PNG."
A file with the right extension and the wrong bytes is rejected.
The check runs within 1 minute through the outbox job.
The check is not a malware scan (PCR-001).

## 4. Storage and naming

- The bucket is Neon Object Storage.
- The key is `files/{yyyy}/{mm}/{uuid}`.
- The bucket is private. It holds no public URL.
- The database holds the key, the original name, the size, the declared type, the detected type, the uploader, the time, and the state.
- The key is unique, so an upload never overwrites a file.
- The bucket holds no lifecycle delete. The archive keeps the files.

## 5. Access and links

- The server checks the permission and the record scope.
- The server issues a signed download link for 5 minutes.
- The link works more than once inside the 5 minutes.
- The download sets `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- The file never shows inline.
- The employer reads the applicant files for the own postings.
- The auditor reads the case evidence.
- The adviser reads the placement files, not the company documents.
- The student reads the own files.
- The admin reads all files.

## 6. Retention and deletion

- The file stays with the record.
- The archive moves the file row with the record. The bytes stay in the bucket.
- No delete runs before the archive retention ends.
- A rejected file is deleted after 24 hours. The row and the bytes go.
- An orphan upload is deleted after 24 hours.
- A data subject request can remove contact data. The file stays while the record stays. A11 decides.

## 7. Open questions and risks

- Risk: No malware scan (PCR-001). A bad file can reach the school and other employers. The forced download and the type check reduce the risk.
- Risk: A password-protected PDF passes the type check. The reader may fail to open it.
- Risk: A signed link can be shared inside the 5 minutes. The short life limits the exposure.
- Risk: A rejected file stays in the bucket for 24 hours. The cleanup job must run.
- Risk: A 10 MB file on a phone network is slow. The screen shows the upload progress.
