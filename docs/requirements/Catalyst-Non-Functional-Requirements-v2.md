# Catalyst: Non-Functional Requirements v2

Status: Proposed baseline; targets require testing and school approval.
Scope: Five roles, internal and external internship placements, contextual communication, legal acceptance, protected records. AI deferred.
Deployment: Vercel Hobby Functions, Neon PostgreSQL Free, Cloudflare R2; 5,000+ students; capstone followed by institutional deployment.

## Deployment gates

- Capstone uses synthetic data and free quotas; no guaranteed uptime. School production requires approved hosting eligibility, budget, privacy review, operational ownership, capacity and recovery tests.
- Do not weaken security or delete required records to remain within free quotas.
- Verify provider quotas before each release. Vercel Hobby is intended for personal non-commercial use; confirm institutional eligibility or migrate.

## Security

- SEC-01: Enforce role, resource, field and lifecycle authorization server-side; deny by default; test cross-role and cross-scope access.
- SEC-02: Use a vetted authentication provider hashing scheme (Argon2id or
  equivalent; record the configured Better Auth algorithm at deployment);
  passwords minimum 12 characters with letters, numbers, and symbols,
  with the configured maximum length verified in the deployment runbook;
  rate limit authentication and sensitive operations using shared
  persistent state.
- SEC-03: Secure HttpOnly SameSite session cookies, session revocation, CSRF protection, reauthentication for sensitive changes; require MFA before production: TOTP for Admin, OTP-by-email for all
  other roles enforced at first login (panelist requirement).
- SEC-04: HTTPS, parameterized queries, explicit input allowlists, output encoding, security headers, secret isolation and least-privilege database credentials.
- SEC-05: Immutable opaque public slugs with at least 128 random bits; never expose internal IDs in public contracts; slugs do not grant access.
- SEC-06: Private documents; authorize every download; validate file content and size, quarantine pending validation, reject executable content; capstone phase 1 (synthetic data) validates
  content/size by sniffing only and pending files are never public; scan
  untrusted files before production/real-data access (see STORE-05).
- SEC-07: Target OWASP ASVS Level 2; resolve critical/high security findings before production.

## Performance and capacity

| Metric | Capstone | Production target |
| --- | --- | --- |
| Warm read p95 | 800 ms | 500 ms |
| Warm write p95 | 1.5 s | 1 s |
| Cold request p95 | 4 s | 2 s |
| Search p95 | 1.5 s | 1 s |
| LCP p75 | 2.5 s | 2.5 s |
| Standard report | 30 s | 30 s |
| Concurrent users | 50 | 500 |
| Stress test users | 100 | 1000 |
| Unexpected request errors | <1% | <0.5% |

- PERF-01: Benchmark representative role mix, dataset, request rates, warm/cold conditions and deadline bursts; record environment and results. File transfers and exports measured separately. Do not exceed provider load-test rules or quotas.
- PERF-02: Default page size 20, maximum 100; bound queries and exports; avoid N+1; index measured query patterns; select necessary columns only.
- PERF-03: Cache public static/versioned content; invalidate public listings after moderation; never share-cache private data; revalidate authorization and business state on mutations.
- PERF-04: Use focus/navigation refresh and bounded active-screen polling only; no global rapid polling or WebSockets.

## Serverless architecture and scalability

- ARCH-01: Stateless modular monolith, feature-first vertical slices, strict TypeScript, explicit API contracts. No mandatory Redis, Kubernetes or microservices.
- ARCH-02: Serverless-compatible pooled PostgreSQL connections; migration-compatible connection for migrations; colocate functions/database where feasible; no unnecessary keep-alive.
- ARCH-03: Persistent data only in PostgreSQL/object storage; no reliance on instance memory, local disk or work continuing after a response.
- ARCH-04: Durable jobs table as the outbox for email and deferred tasks; bounded batches, idempotent processing, retry/backoff, failure visibility and manual recovery. Use QStash for timely managed delivery and retries, Vercel Cron for daily reconciliation, and Resend for transactional email; all are proposed freemium providers.
- ARCH-05: Storage adapter and standard PostgreSQL exports permit migration without rewriting domain logic.

## File storage

- FILE-01: Private Cloudflare R2 bucket for sensitive files; public store only for explicitly public assets. Never treat obscure URLs as access control.
- FILE-02: Tiered maximum upload sizes by purpose (settings-driven):
  images/logo 2 MB, resume 5 MB, documents/evidence/templates and
  attachments 10 MB, final Narrative Report compilation 25 MB; per-user
  upload quota default 200 MB. Encourage compressed PDF; use authorized
  direct client uploads when needed, with scoped short-lived upload
  authorization and verified completion. Enforce the purpose cap at
  presign time and verify actual content/size after upload before use.
- FILE-03: Store metadata and ownership in PostgreSQL; immutable versions; reconcile failed uploads and orphaned objects safely; preserve retention and legal holds.
- FILE-04: Monitor bytes, operations and transfer; reject new uploads gracefully before exhaustion, preserve existing records; never silently discard submissions.

## Reliability and data integrity

- REL-01: Foreign keys, unique/check constraints, transactions, locking and idempotency enforce business invariants including one ongoing placement, capacity and nonduplicate hours.
- REL-02: Preserve historical versions and approval history; audit significant changes; no silent overwrites. Store UTC timestamps and display Asia/Manila; durations in integer minutes.
- REL-03: Handle provider timeouts and transient failures with bounded retries only where safe; no false success; email failure does not roll back committed business records.
- REL-04: Persist legal acceptance and enforce current required policy versions on backend.

## Availability and recovery

- OPS-01: Capstone best effort; production target 99.5% monthly availability including planned downtime, measured externally; not a provider SLA.
- OPS-02: Production RPO <=24 hours and RTO <=4 hours; encrypted daily independent database and file backups, coordinated metadata/object manifests, 30-day proposed retention subject to policy; monthly restore drills. Capstone backup before defense and major migrations, daily while actively collecting test data.
- OPS-03: Neon short restore window is not independent backup. Verify recovery of both database and files; document incident and rollback procedures.
- OPS-04: Monitor provider quota usage at 50%, 75%, 90%; plan upgrade at 75%, restrict optional workload at 90%; protect core records and notify operators. Thresholds are proposed and require monitoring implementation.

## Usability, accessibility and compatibility

- UX-01: Responsive web UI from 320 CSS px; latest two stable major versions of Chrome, Firefox, Edge, Safari and modern Android/iOS browsers.
- UX-02: Consistent role navigation, plain English, labels, actionable errors, loading/empty/success states, confirmation for destructive actions, preserve safe form inputs after failures.
- UX-03: Target WCAG 2.2 AA; keyboard access, visible focus, screen reader labels, contrast 4.5:1 normal text and 3:1 large text, 200% zoom, no color-only status; prefer 44px touch targets.

## Privacy and compliance

- PRIV-01: Philippine Data Privacy Act and applicable rules; school/DPO approval of lawful bases, processors, cross-border handling, retention, privacy rights and breach response before real data use.
- PRIV-02: Data minimization, private files, least privilege, no credentials or sensitive document contents in logs; authorized disposal overrides ordinary soft deletion when legally required.
- PRIV-03: Separate consent where legally necessary; combined terms acceptance/privacy acknowledgment checkbox is not blanket consent. Preserve legal versions and timestamps.
- PRIV-04: Synthetic data in development and public demonstrations; no real data in preview branches without authorization and safeguards.

## Observability and maintainability

- OBS-01: Structured redacted logs with correlation IDs; separate durable business audit events from operational logs. Monitor errors, latency, quotas, database, job failures and backup status; avoid high-volume operational logs in PostgreSQL.
- OBS-02: Assign school operational owner and incident escalation contact before production; document monitoring and alert response.
- MAINT-01: Git, lockfiles, linting, formatting, type checks, versioned migrations, setup/API/deployment/recovery documentation; keep business logic separate from UI.
- MAINT-02: Separate development, preview/staging and production credentials/data; CI validates tests/builds; migration and rollback rehearsals; never expose production secrets to previews.

## Testing and release acceptance

- TEST-01: Unit, PostgreSQL integration, end-to-end, authorization, concurrency, security, accessibility, load and restore tests.
- TEST-02: Cover all critical invariants: protected identity changes, adviser scope, company identity approvals, one ongoing placement, capacity, duplicate hours, private file access, legal acceptance, historical immutability, external placements without Employer accounts.
- TEST-03: Test provider quota exhaustion, cold starts, upload failures, duplicate callbacks, email retries and database unavailability.
- TEST-04: Record evidence for each target; production blocked until critical security, privacy, capacity and recovery criteria pass.

## Freemium infrastructure and cost controls

- COST-01: Use Vercel Functions, Neon PostgreSQL, Cloudflare R2, QStash, Resend, Vercel Cron, Sentry, GitHub and GitHub Actions as the proposed baseline. Each external service must have a usable free tier or approved budget before activation. Do not assume free usage is a hard spending cap.
- COST-02: Verify current pricing, quotas, billing requirements, institutional eligibility and data processing terms before enabling each provider. Record the verified limits in an operational runbook. Use synthetic data for the capstone.
- COST-03: Track database storage, compute and transfer; function invocations, CPU and memory; object bytes and operations; queue deliveries, email volume, monitoring events and CI usage. Apply OPS-04 thresholds and application-side quotas where feasible. Configure provider spending controls where available; obtain approval for paid usage.
- COST-04: No mandatory Redis, dedicated worker server, Kubernetes, microservices or real-time messaging infrastructure. AI remains deferred. Do not remove essential security or academic records to reduce cost.
- COST-05: School production is conditional on measured capacity, provider eligibility and approved funding; 5,000+ registered students is a planning population, not a guarantee of free-tier capacity.

## Object storage implementation

- STORE-01: Use private R2 buckets through an S3-compatible adapter. Keep credentials server-side and scoped to required operations; separate environments and public assets from private documents.
- STORE-02: Authorize each upload/download against role, resource, field and lifecycle rules. Issue short-lived presigned URLs (proposed 1 to 5 minutes); treat URLs as bearer credentials, avoid logging them and never cache private responses publicly. Use random immutable object keys without personal information.
- STORE-03: Reserve upload metadata and enforce per-user quotas before issuing upload authorization. Bind upload to an expected key and content type; verify actual size, content and ownership after upload. A presigned PUT alone does not guarantee size limits. Quarantine and reject invalid files; use an upload mechanism with enforceable size bounds where required.
- STORE-04: Prevent replay or overwrite of approved objects by promoting validated staging uploads to immutable final keys inaccessible to client writes. Make completion idempotent; reconcile storage/database failures and expire abandoned staging objects only after checking references and retention obligations.
- STORE-05: Phased malware scanning. Capstone phase 1 (synthetic data)
  validates content/size by sniffing only and pending files are never
  public. Before real-data/production use, malware scanning and validation
  are required and other users' downloads require a clean scan status
  (the uploader may access their own pending files). A scanning provider or isolated execution environment must be selected and tested before real data use; no free scanning service is assumed. Do not transmit sensitive files to public scanning services without approval.
- STORE-06: Maintain independent encrypted backups of database and retained objects, with manifests and restore tests. R2 durability is not a backup. Backup destination and costs remain open.

## Background jobs and transactional email

- JOB-01: Keep applications, approvals, rendered hours, audit records and in-app notifications synchronous and transactional. Insert required jobs rows (email jobs referencing their notification
  rows) in the same PostgreSQL transaction as the business change.
- JOB-02: After commit, attempt immediate dispatch to QStash or process a bounded task directly. QStash invokes authenticated Vercel Function endpoints; verify signatures and reject replay where applicable. Persist job state in PostgreSQL, not function memory. Vercel after()/waitUntil() may assist dispatch but must not be the sole reliability mechanism.
- JOB-03: Persist the delivery lifecycle in the jobs table (notifications
  carry no delivery state). Track pending, processing, retry and
  completed/failed states, attempts, next retry time, lease expiry, idempotency key and sanitized error details. Claim jobs atomically, recover expired leases, use bounded exponential backoff with jitter, and expose failed jobs for authorized manual recovery. Assume at-least-once delivery; use provider idempotency where available and tolerate duplicate callbacks.
- JOB-04: Use Vercel Cron for daily reconciliation, abandoned upload cleanup and maintenance within plan limits. Validate offer/posting expiration on access and mutation regardless of scheduler timing. Protect cron endpoints with secrets; prevent overlapping runs. Do not rely on daily cron alone for activation or password reset.
- JOB-05: Proposed target: initiate eligible transactional email dispatch within 60 seconds under normal conditions; measure dispatch separately from inbox delivery. Provide resend controls with rate limits and token expiry; handle provider outages without falsely reporting delivery. Retry only while relevant and safe; expired security tokens must not be sent.
- JOB-06: Use Resend with a verified sender domain for transactional email; minimize sensitive content, link to authenticated resources, track provider acceptance and delivery failures separately. In-app notifications remain authoritative. Domain registration may require a paid budget.
- JOB-07: Queue payloads contain opaque task references rather than personal records or secrets. Workers revalidate current eligibility, use bounded execution time and batch sizes, and avoid unnecessary database wakeups. Large exports and scanning may use deferred jobs only when justified.
- JOB-08: Test lost dispatch after commit, duplicate deliveries, concurrent claims, expired leases, provider throttling, exhausted retries, scheduler failure and recovery. Daily reconciliation is a fallback, not a timely delivery guarantee; production must demonstrate timely recovery or provision a more frequent approved scheduler.

## System settings seed inventory

Canonical seed keys applied by migrations/fixtures (values are defaults;
Admin may tune within policy). Keys live in `system_settings` unless noted.

- Files/uploads: `files.max_size_bytes.image` (2 MB),
  `files.max_size_bytes.resume` (5 MB), `files.max_size_bytes.document`
  (10 MB), `files.max_size_bytes.compilation` (25 MB),
  `uploads.per_user_quota_bytes` (200 MB), `uploads.enabled`.
- Auth/email guards: `auth.rate_limit.window_seconds`,
  `auth.rate_limit.max_requests`, `auth.signin_window_seconds`,
  `auth.signin_max_requests`, `email.resend_cooldown_seconds`,
  `email.resend_max_per_hour`, `email.enabled`.
- Worker/provider: `worker.batch_size`, `worker.max_attempts`,
  `worker.backoff_base_seconds`, `provider.timeout_seconds`.
- Pagination/hours/notifications: `pagination.default_page_size` (20),
  `pagination.max_page_size` (100), `hours.daily_limit` (480 minutes),
  `notification.retention_days` (90).
- Feature flags are separate (`feature_flags` table): seeded AI flags
  ship disabled; an absent flag means disabled for optional features.

## Monitoring and deployment additions

- OBS-03: Use Sentry or equivalent freemium error tracking with PII scrubbing, restricted access and sampling. Disable sensitive request bodies, session replay and document capture by default. Provider dashboards and alerts supplement durable business audit records.
- MAINT-03: Use GitHub and GitHub Actions for source control and CI, with Vercel deployment integration. Require passing type checks, lint, tests and builds before production release; protect secrets and production deployment permissions.

## Provider planning reference

Verify current plan terms and limits using official documentation; no quota or price is guaranteed by this specification.

- Vercel: <https://vercel.com/docs/plans/hobby> ; <https://vercel.com/docs/cron-jobs>
- Neon: <https://neon.com/pricing>
- Cloudflare R2: <https://developers.cloudflare.com/r2/pricing/> ; <https://developers.cloudflare.com/r2/api/s3/presigned-urls/>
- QStash: <https://upstash.com/pricing/qstash>
- Resend: <https://resend.com/pricing>
- Sentry: <https://sentry.io/pricing/>
- GitHub: <https://github.com/pricing>

## Open decisions

Actual intern population, peak traffic, verified provider quotas and billing controls, sender domain, malware scanning, backup destination, production budget, school hosting eligibility, retention, regions and privacy approval remain unconfirmed. All numeric application targets are proposed, not benchmarked. No production availability or free-tier capacity guarantee is implied.
