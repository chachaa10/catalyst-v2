import { deriveDisplayName } from "@db/index";
import type { Database } from "@db/index";
import type { JsonValue } from "@prisma/orm-framework/contract/types";
import { and } from "@prisma/orm-postgres/orm-client";

export interface SeedGovernanceOptions {
  adminEmail?: string;
  adminPasswordHash?: string;
  deployedAdmin?: { email: string; id: bigint; slug: string };

  institutionId?: bigint;
  skipPolicies?: boolean;
}

const DEFAULT_ADMIN = {
  slug: "seed-admin",
  email: "catalyst.jobportal@gmail.com",
  givenName: "Seed",
  surname: "Admin",
} as const;

const POLICY_EFFECTIVE_AT = new Date("2026-06-01T00:00:00.000Z");

interface PolicySeed {
  slug: string;
  policyType: "terms_and_conditions" | "data_privacy_notice";
  version: string;
  title: string;
  inlineBody: string;
}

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

const SYSTEM_SETTINGS: readonly (readonly [string, JsonValue])[] = [
  ["applications.endorsement_required", true],
  ["auth.rate_limit.max_requests", 100],
  ["auth.rate_limit.window_seconds", 60],
  ["auth.signin_max_requests", 30],
  ["auth.signin_window_seconds", 60],
  ["email.daily_limit", 120],
  ["email.enabled", true],
  ["email.resend_cooldown_seconds", 60],
  ["email.resend_max_per_hour", 5],
  ["files.max_size_bytes.compilation", 26_214_400],
  ["files.max_size_bytes.document", 10_485_760],
  ["files.max_size_bytes.image", 2_097_152],
  ["files.max_size_bytes.resume", 5_242_880],
  ["hours.daily_limit", 480],
  ["matching.weight_location", 0.2],
  ["matching.weight_program", 0.4],
  ["matching.weight_skills", 0.4],
  ["notification.retention_days", 90],
  ["pagination.default_page_size", 20],
  ["pagination.max_page_size", 100],
  ["provider.timeout_seconds", 10],
  ["uploads.enabled", true],
  ["uploads.per_user_quota_bytes", 209_715_200],
  ["worker.backoff_base_seconds", 30],
  ["worker.batch_size", 50],
  ["worker.max_attempts", 5],
];

export const seedGovernance = async (
  prisma: Database,
  options: SeedGovernanceOptions = {}
) => {
  const adminName = deriveDisplayName({
    givenName: DEFAULT_ADMIN.givenName,
    surname: DEFAULT_ADMIN.surname,
  });

  const adminEmail =
    options.adminEmail?.trim().toLowerCase() ?? DEFAULT_ADMIN.email;

  const admin =
    options.deployedAdmin ??
    (await prisma.orm.public.User.upsert({
      create: {
        slug: DEFAULT_ADMIN.slug,
        email: adminEmail,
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
        email: adminEmail,
        emailVerified: true,
        name: adminName,
        givenName: DEFAULT_ADMIN.givenName,
        surname: DEFAULT_ADMIN.surname,
        role: "admin",
        status: "active",

        ...(options.adminPasswordHash !== undefined && {
          mustChangePassword: true,
        }),
        ...(options.institutionId !== undefined && {
          institutionId: options.institutionId,
        }),
      },
      conflictOn: ["slug"],
    }));

  if (!options.deployedAdmin && options.adminPasswordHash !== undefined) {
    await prisma.orm.public.Account.upsert({
      create: {
        accountId: String(admin.id),
        password: options.adminPasswordHash,
        providerId: "credential",
        userId: admin.id,
      },
      update: { password: options.adminPasswordHash },
      conflictOn: ["providerId", "accountId"],
    });
  }

  let policyChain: Promise<null> = Promise.resolve(null);

  for (const policy of options.deployedAdmin !== undefined ||
  options.skipPolicies === true
    ? []
    : POLICY_SEEDS) {
    policyChain = policyChain.then(async () => {
      await prisma.orm.public.PolicyDocument.where({
        policyType: policy.policyType,
        isCurrent: true,
      })
        .where((p) => p.slug.neq(policy.slug))
        .updateAndCount({ isCurrent: false });

      await prisma.orm.public.PolicyDocument.upsert({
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
        conflictOn: ["slug"],
      });

      return null;
    });
  }

  await policyChain;

  const [termsPolicy, privacyPolicy] = await Promise.all([
    prisma.orm.public.PolicyDocument.where((policy) =>
      and(
        policy.archivedAt.eq(null),
        policy.effectiveAt.lte(new Date()),
        policy.isCurrent.eq(true),
        policy.policyType.eq("terms_and_conditions")
      )
    )
      .orderBy([
        (policy) => policy.effectiveAt.desc(),
        (policy) => policy.createdAt.desc(),
        (policy) => policy.version.desc(),
      ])
      .first(),
    prisma.orm.public.PolicyDocument.where((policy) =>
      and(
        policy.archivedAt.eq(null),
        policy.effectiveAt.lte(new Date()),
        policy.isCurrent.eq(true),
        policy.policyType.eq("data_privacy_notice")
      )
    )
      .orderBy([
        (policy) => policy.effectiveAt.desc(),
        (policy) => policy.createdAt.desc(),
        (policy) => policy.version.desc(),
      ])
      .first(),
  ]);

  if (termsPolicy !== null && privacyPolicy !== null) {
    await prisma.orm.public.PolicyAcceptance.upsert({
      create: {
        acceptedAt: POLICY_EFFECTIVE_AT,
        ipAddress: "127.0.0.1",
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: admin.id,
        userAgent: "Catalyst seed setup",
      },
      update: {},
      conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
    });

    await prisma.orm.public.User.where({ id: admin.id }).updateFirst({
      termsPolicyId: termsPolicy.id,
    });
  }

  await Promise.all(
    FEATURE_FLAGS.map(
      async (flag) =>
        await prisma.orm.public.FeatureFlag.upsert({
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
          conflictOn: ["flagKey"],
        })
    )
  );

  await Promise.all(
    SYSTEM_SETTINGS.map(
      async ([settingKey, settingValue]) =>
        await prisma.orm.public.SystemSetting.upsert({
          create: { settingKey, settingValue, updatedById: admin.id },
          update: { settingValue, updatedById: admin.id },
          conflictOn: ["settingKey"],
        })
    )
  );

  return admin;
};
