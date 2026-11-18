# Authentication and Sessions

Scope: shared (Part A5)
Last updated: 2026-11-18
Status: Draft

## 1. Identity types

| Person | Sign-in name | First credential | Account start |
| --- | --- | --- | --- |
| Admin | Email | Invitation link | Admin invitation |
| OJT Adviser | Email | Invitation link | Admin invitation |
| Company Auditor | Email | Invitation link | Admin invitation |
| Student | 8-digit student ID | Generated password in the invitation email | Admin account action |
| Employer | Email | Password at registration | Self-registration, then admin approval |

Better Auth holds the credential and the session.
The student ID is the username. The email is the notice address.
The portal stores no plain password.

## 2. Sign-in paths

- Staff and employer: email and password.
- Student: student ID and password.
- A failed sign-in gives one message: "The sign-in details do not match."
- The message names no field. It does not show whether the account exists.
- The rate limit is 10 tries each minute for each IP and each account.
- After 10 failures, the account waits 15 minutes.
- A successful sign-in writes no audit row.
- A failed sign-in event sits in A8.

## 3. Invitation and first sign-in

### 3.1 Staff invitation

1. The admin enters the name, the email, and the role.
2. The system creates the account in the invited state.
3. The system sends one link. The link is valid for 48 hours and works once.
4. The person opens the link, sets a password, and accepts the role.
5. The account becomes active.

A resend creates a new token. The old token stops.

### 3.2 Student account

1. The admin selects the student rows and starts one action.
2. The system creates one account for each student.
3. The system generates one 12-character password for each student.
4. The email holds the link, the student ID, and the generated password.
5. The link holds no password.
6. The student signs in with the student ID and the generated password.
7. The student sets a new password.
8. The account becomes active.

The link is valid for 7 days. The generated password is valid for 7 days.
A resend creates a new link and a new password. The old pair stops.

### 3.3 Employer registration

1. The employer enters the name, the email, and a password.
2. The email stays unique.
3. The account enters the pending_approval state.
4. The employer can sign in. The screen shows the waiting page only.
5. The admin approves or rejects the account with a reason.
6. Approval sets the account to active. A rejection keeps the reason.

The waiting page shows the account state and the support contact. It shows no company data.

## 4. Password rules

- 12 characters minimum.
- No rule about upper case, lower case, digits, or symbols.
- A list of common passwords stays blocked.
- The password is hashed. The plain text is never stored or logged.
- The generated student password holds 12 characters. It uses letters and digits. It avoids 0, O, 1, l, and I.
- The first student sign-in forces a new password.
- A password change ends the other sessions.
- A reset link is valid for 1 hour and works once.

## 5. Session rules

- A session ends after 8 hours without activity.
- A session ends 7 days after the sign-in.
- The cookie is HttpOnly, Secure, and SameSite=Lax.
- Sign-out ends the session.
- A deactivation ends all sessions of the account.
- A password change ends the other sessions.
- A permission change applies on the next request.
- A role change does not exist. The school creates a new account.
- The session row holds the user, the token hash, the created time, the expiry, the IP, and the user agent.

## 6. Account states

| State | Who sets it | Effect |
| --- | --- | --- |
| invited | Admin | No sign-in until the password is set |
| pending_approval | Employer registration | Sign-in opens the waiting page only |
| active | Invitation accepted, or admin approval | Full role access |
| deactivated | Admin with a reason | No sign-in. All sessions end |

The student record state is separate: active, inactive, superseded.
A deactivated account keeps the records.

## 7. Recovery

- Staff: the reset link. The response is the same for a known and an unknown email.
- Student: the admin sends a new invitation. The admin corrects the email first.
- Employer: the reset link to the registered email. The admin can correct the email.
- Admin: the setup command. It runs when no active admin can sign in. It resets one named admin. It refuses while an active admin can sign in.

## 8. Open questions and risks

- Settled: the student link and the generated password expire in 7 days (SYS-DD-009).
- Settled: a password change ends the other sessions (SYS-DD-009).
- Risk: The Gmail daily cap can delay an invitation. The admin sees the delivery record.
- Risk: The employer signs in before approval. The waiting page must show no company data.
- Risk: A shared computer keeps a session for 8 hours. The sign-out button must stay visible.
- Risk: The student email is wrong. The invitation fails, and the admin must correct the record.
