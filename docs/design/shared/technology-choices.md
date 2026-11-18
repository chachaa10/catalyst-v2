# Technology Choices

Scope: shared (Part A2)
Last updated: 2026-11-18
Status: Draft

## 1. How to read a choice

- Each row holds one area, the choice, the reason, and the main alternative.
- The reason uses plain terms.
- A choice that changes a planning rule needs a plan change request.

## 2. Choice table

| Area | Choice | Reason | Main alternative |
| --- | --- | --- | --- |
| Application stack | SvelteKit, Prisma, Better Auth, oRPC, and Effect | The repository already holds them. | A new stack |
| Web host | Vercel, Pro plan | The repo holds the Vercel config and the deploy scripts. The per-minute job needs Pro. | One VPS with Docker |
| Database | Neon Postgres | The repo holds the Neon env files. Managed backup and preview branches. | A self-hosted Postgres |
| File store | Neon Object Storage | The school already uses Neon. S3-compatible signed links. | Cloudflare R2 |
| Background work | Outbox table plus a Vercel cron each minute | One web app. No queue service. The job is idempotent. | A queue service |
| Reports | Postgres read models, CSV stream | One database. No report server. | A separate analytics store |
| Search | Postgres full-text | One database. | A search service |
| Email | Gmail SMTP with an app password. The sender is `catalyst.jobportal@gmail.com`. | The school holds the credential in the environment. | Resend |
| Malware scan | No scan in the first release. Type and size check only. | PCR-001. | A private ClamAV container |

## 3. Rejected alternatives

- A single VPS with Docker. Rejected. The school has no server operator. Vercel and Neon remove the patch work.
- Cloudflare R2. Rejected. A second provider for one bucket. Neon Object Storage keeps one account.
- A queue service. Rejected. The outbox holds the work, and the volume is low.
- A separate analytics store. Rejected. The reports read one database.
- A search service. Rejected. Postgres full-text covers the postings.
- A private ClamAV container. Rejected by the school. PCR-001 records the change.

## 4. Version and upgrade policy

- Use the versions in the repository lock file.
- Upgrade one dependency group at a time.
- Run the type check, the lint, and the tests before a merge.
- A major upgrade needs a design decision.

## 5. Open questions and risks

- SYS-OQ-104: What is the notice volume on the busiest day? Measure it in the pilot.
- Risk: A free Gmail account sends about 500 recipients a day. A large invitation batch can reach the cap.
- Risk: The Gmail sender address is a personal address. A school domain gives better trust and deliverability.
- Risk: No malware scan. A bad file can reach the school and other employers.
- Risk: Vercel Pro adds a monthly cost. The per-minute cron needs it.
- Risk: A cron job can run late. The notice waits, and the record shows the delay.
