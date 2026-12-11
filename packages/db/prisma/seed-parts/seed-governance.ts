// Governance reference data: default Admin bootstrap, v1.0 policy
// documents, disabled-by-default AI feature flags, and the canonical
// `system_settings` inventory (NFR v2, "System settings seed inventory").
//
// Integrator wiring (seed.ts core owns its system adviser, programs,
// requirements, skills, and the `--dev`/`--prod` target guard; this module
// owns only the rows below):
//
//   import { seedGovernance } from "./seed-parts/seed-governance";
//   const admin = await seedGovernance(db, {
//     // Optional. `salt:derivedHex` scrypt hash (N=16_384) of an
//     // env-secret initial password, computed with seed.ts `hashPassword`.
//     // Omit to bootstrap the Admin user row without a credential, the
//     // same way seed.ts core creates its credential-less system adviser.
//     adminPasswordHash: process.env["SEED_ADMIN_PASSWORD_HASH"],
//   });
//
// All writes are idempotent upserts keyed by slug / setting_key / flag_key,
// following seed.ts conventions. Re-running re-applies the canonical
// settings values below (Admin-tuned values are reset on re-seed, as with
// the settings previously seeded from seed.ts core).

import { deriveDisplayName } from "@db/index";

import type { Database } from "@db/index";
import type { Prisma } from "../generated/client";

export interface SeedGovernanceOptions {
  /**
   * Scrypt password hash (`salt:derivedHex`, seed.ts `hashPassword` format)
   * for the default Admin credential account. When supplied, the credential
   * account is upserted and the Admin is flagged `mustChangePassword`.
   * When omitted, only the Admin user row is bootstrapped (no credential),
   * mirroring the credential-less system adviser in seed.ts core. Never
   * hardcode a production password in this module.
   */
  adminPasswordHash?: string;
  /**
   * Institution the Admin belongs to (`users.institution_id`, nullable).
   * Matches seed.ts core, which leaves its system adviser unbound. Only set
   * when the integrator has created the institution row first.
   */
  institutionId?: bigint;
}

// Default Admin account (FR v6: one active Admin, the canonical mailbox
// below). Slug follows the seed.ts `seed-*` convention (`seed-adviser`).
const DEFAULT_ADMIN = {
  slug: "seed-admin",
  email: "catalyst.jobportal@gmail.com",
  givenName: "Seed",
  surname: "Admin",
} as const;

// Placeholder effective date for the v1.0 policy drafts. Both source drafts
// state "Effective date: [To be confirmed]"; this aligns with the seed term
// start in seed.ts and MUST be confirmed by the institution before any
// production publication (see POLICY_SEEDS below).
const POLICY_EFFECTIVE_AT = new Date("2026-06-01T00:00:00.000Z");

interface PolicySeed {
  slug: string;
  policyType: "terms_and_conditions" | "data_privacy_notice";
  version: string;
  title: string;
  inlineBody: string;
}

// v1.0 policy rows. The frozen draft texts in docs/requirements
// (Catalyst-Terms-and-Conditions.md, Catalyst-Data-Privacy-Notice.md) are
// "draft for institutional approval" with unconfirmed operator / PIC / DPO
// placeholders, so the seeded bodies keep those placeholders explicit
// instead of inventing legal identity details, and point at the canonical
// draft text. Before production publication the institution must confirm
// the operator/legal entity, PIC and DPO contacts, lawful bases, retention
// and processors, and this function should then seed the approved published
// text (or set `content_url` to the published page). `is_current` is set so
// the acceptance flow can resolve the current v1.0 pair in seeded
// environments; v1.0 body text is treated as immutable on re-seed (REL-02):
// material changes belong in a new version row, never an in-place rewrite.
const POLICY_SEEDS: readonly PolicySeed[] = [
  {
    slug: "terms-and-conditions-v1",
    policyType: "terms_and_conditions",
    version: "1.0",
    title: "Catalyst Terms and Conditions",
    inlineBody: [
      "# Catalyst Terms and Conditions",
      "",
      "**Draft for institutional approval**",
      "Version: 1.0",
      "Effective date: [To be confirmed]",
      // Placeholder operator name from the source draft: confirm the
      // authorized La Concepcion College entity before publication.
      "Operator: [Confirm authorized La Concepcion College entity]",
      "",
      "Seeded v1.0 policy row. Canonical draft text: docs/requirements/Catalyst-Terms-and-Conditions.md (frozen copy).",
      "Replace this body with the institution-approved published text (or set content_url to the published page) once the operator entity and effective date are confirmed.",
    ].join("\n"),
  },
  {
    slug: "data-privacy-notice-v1",
    policyType: "data_privacy_notice",
    version: "1.0",
    title: "Catalyst Data Privacy Notice",
    inlineBody: [
      "# Catalyst Data Privacy Notice",
      "",
      "**Draft for institutional approval**",
      "Version: 1.0",
      "Effective date: [To be confirmed]",
      // Placeholder PIC/DPO details from the source draft: confirm the
      // legal entity, address and Data Protection Officer before
      // publication. The operator entity is the same unconfirmed
      // La Concepcion College entity noted in the Terms.
      "Personal information controller: [confirm legal entity and address]",
      "Data Protection Officer: [name or office, official email and contact details]",
      "Operator: [Confirm authorized La Concepcion College entity]",
      "",
      "Seeded v1.0 policy row. Canonical draft text: docs/requirements/Catalyst-Data-Privacy-Notice.md (frozen copy).",
      "Replace this body with the institution-approved published text (or set content_url to the published page) once the controller, DPO, lawful bases, retention schedule and processors are confirmed.",
      "Acknowledging this notice is not blanket consent to personal data processing.",
    ].join("\n"),
  },
];

// AI feature flags, seeded DISABLED (NFR: AI deferred; "seeded AI flags ship
// disabled"; an absent flag also means disabled). Keys are the bare names
// from the seeding inventory (`ai_resume_assistant`,
// `ai_weekly_report_assistant`, `ai_semantic_matching`) — note the DBML
// illustrates `ai_resume_assistant.enabled`, so app-side flag checks must
// use exactly these `flag_key` spellings. On re-seed only the description
// is refreshed; `enabled` is preserved so re-seeding never silently
// disables (or enables) a flag an Admin has since toggled.
const FEATURE_FLAGS: readonly { flagKey: string; description: string }[] = [
  {
    flagKey: "ai_resume_assistant",
    description:
      "AI resume assistant. Deferred feature; seeded disabled and must remain disabled until privacy review, provider terms and human oversight are approved.",
  },
  {
    flagKey: "ai_weekly_report_assistant",
    description:
      "AI weekly accomplishment report assistant. Deferred feature; seeded disabled and must remain disabled until privacy review, provider terms and human oversight are approved.",
  },
  {
    flagKey: "ai_semantic_matching",
    description:
      "AI semantic (AI-assisted internship) matching. Deferred feature; seeded disabled and must remain disabled until privacy review, provider terms and human oversight are approved.",
  },
];

// Canonical `system_settings` inventory (NFR v2, 21 keys) plus the daily
// email cap. Upload tiers (FILE-02) map onto the four canonical file keys:
// images/logo -> `image` (2 MB), resume -> `resume` (5 MB),
// documents/evidence/templates/attachments -> `document` (10 MB), and the
// final Narrative Report compilation -> `compilation` (25 MB). No separate
// per-purpose keys exist in the canonical inventory, so none are invented
// here.
//
// Differences from the list formerly seeded inline in seed.ts:
// - `uploads.per_user_quota_bytes` is corrected from 104_857_600 (100 MB)
//   to 209_715_200 (200 MB) per FILE-02 / the NFR inventory.
// - `email.daily_limit` (120) is the derived daily ceiling of the canonical
//   per-hour guard (`email.resend_max_per_hour` 5 x 24h). It is not one of
//   the 21 NFR inventory keys: confirm the intended key/value (and the
//   verified provider quota, COST-02) with the integrator before relying on
//   it, and lower it to the verified provider limit if that is stricter.
const SYSTEM_SETTINGS: readonly (readonly [string, Prisma.InputJsonValue])[] = [
  ["auth.rate_limit.max_requests", 100],
  ["auth.rate_limit.window_seconds", 60],
  ["auth.signin_max_requests", 30],
  ["auth.signin_window_seconds", 60],
  ["email.daily_limit", 120],
  ["email.enabled", true],
  ["email.resend_cooldown_seconds", 60],
  ["email.resend_max_per_hour", 5],
  ["files.max_size_bytes.compilation", 26_214_400], // 25 MB, Narrative Report compilation
  ["files.max_size_bytes.document", 10_485_760], // 10 MB, documents/evidence/templates/attachments
  ["files.max_size_bytes.image", 2_097_152], // 2 MB, images/logo
  ["files.max_size_bytes.resume", 5_242_880], // 5 MB
  ["hours.daily_limit", 480],
  ["notification.retention_days", 90],
  ["pagination.default_page_size", 20],
  ["pagination.max_page_size", 100],
  ["provider.timeout_seconds", 10],
  ["uploads.enabled", true],
  ["uploads.per_user_quota_bytes", 209_715_200], // 200 MB
  ["worker.backoff_base_seconds", 30],
  ["worker.batch_size", 50],
  ["worker.max_attempts", 5],
];

export const seedGovernance = async (
  prisma: Database,
  options: SeedGovernanceOptions = {}
) => {
  // Default Admin bootstrap. Mirrors the seed.ts core system-adviser upsert
  // (slug-keyed user row, `deriveDisplayName`-built display name, active
  // status) with role `admin`; FR v6 allows only one active Admin. The
  // credential account is created only when the integrator supplies a
  // password hash, using the same `credential` provider row shape as the
  // seed.ts development demo. `twoFactorEnabled` stays false: no TOTP is
  // enrolled by seeding, and Admin TOTP enrollment (SEC-03) is completed
  // at first login / by the integrator, never faked here.
  const adminName = deriveDisplayName({
    givenName: DEFAULT_ADMIN.givenName,
    surname: DEFAULT_ADMIN.surname,
  });

  const admin = await prisma.user.upsert({
    where: { slug: DEFAULT_ADMIN.slug },
    create: {
      slug: DEFAULT_ADMIN.slug,
      email: DEFAULT_ADMIN.email,
      emailVerified: true,
      name: adminName,
      givenName: DEFAULT_ADMIN.givenName,
      surname: DEFAULT_ADMIN.surname,
      role: "admin",
      status: "active",
      mustChangePassword: true,
      ...(options.institutionId !== undefined && {
        institutionId: options.institutionId,
      }),
    },
    update: {
      email: DEFAULT_ADMIN.email,
      emailVerified: true,
      name: adminName,
      givenName: DEFAULT_ADMIN.givenName,
      surname: DEFAULT_ADMIN.surname,
      role: "admin",
      status: "active",
      // Only a freshly supplied credential forces a password change; a
      // plain re-seed must not re-lock an Admin who already rotated it.
      ...(options.adminPasswordHash !== undefined && {
        mustChangePassword: true,
      }),
      ...(options.institutionId !== undefined && {
        institutionId: options.institutionId,
      }),
    },
  });

  if (options.adminPasswordHash !== undefined) {
    await prisma.account.upsert({
      where: {
        providerId_accountId: {
          accountId: String(admin.id),
          providerId: "credential",
        },
      },
      create: {
        accountId: String(admin.id),
        password: options.adminPasswordHash,
        providerId: "credential",
        userId: admin.id,
      },
      update: { password: options.adminPasswordHash },
    });
  }

  // Policy documents v1.0 (one current row per policy type). The demotion
  // upholds the exactly-one-current invariant before each upsert; the
  // seeded body is written on create only (see POLICY_SEEDS note).
  for (const policy of POLICY_SEEDS) {
    await prisma.policyDocument.updateMany({
      where: {
        policyType: policy.policyType,
        slug: { not: policy.slug },
        isCurrent: true,
      },
      data: { isCurrent: false },
    });

    await prisma.policyDocument.upsert({
      where: { slug: policy.slug },
      create: {
        slug: policy.slug,
        policyType: policy.policyType,
        version: policy.version,
        title: policy.title,
        contentUrl: null,
        inlineBody: policy.inlineBody,
        effectiveAt: POLICY_EFFECTIVE_AT,
        isCurrent: true,
        createdById: admin.id,
        updatedById: admin.id,
      },
      update: {
        title: policy.title,
        isCurrent: true,
        updatedById: admin.id,
      },
    });
  }

  // Feature flags: created disabled; `enabled` preserved on re-seed.
  await Promise.all(
    FEATURE_FLAGS.map(
      async (flag) =>
        await prisma.featureFlag.upsert({
          where: { flagKey: flag.flagKey },
          create: {
            flagKey: flag.flagKey,
            enabled: false,
            description: flag.description,
            updatedById: admin.id,
          },
          update: {
            description: flag.description,
            updatedById: admin.id,
          },
        })
    )
  );

  // System settings: canonical defaults applied on every seed, including
  // the `uploads.enabled` / `email.enabled` kill switches (present and on;
  // Admins flip them at runtime, knowing a re-seed restores defaults).
  await Promise.all(
    SYSTEM_SETTINGS.map(
      async ([settingKey, settingValue]) =>
        await prisma.systemSetting.upsert({
          where: { settingKey },
          create: { settingKey, settingValue, updatedById: admin.id },
          update: { settingValue, updatedById: admin.id },
        })
    )
  );

  return admin;
};
