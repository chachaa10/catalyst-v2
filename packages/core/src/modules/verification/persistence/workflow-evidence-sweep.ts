import type { DatabaseClient } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type { VerificationNoticeEvent } from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  evidenceDateFromInput,
  evidenceDateKey,
  evidenceReminderDayFor,
  evidenceToday,
} from "@core/modules/verification/domain/evidence";

export const readEvidenceReminders = async (db: DatabaseClient, now: Date) => {
  const today = evidenceToday(now);

  const obligations = await db.orm.public.EvidenceObligation.select(
    "companyId",
    "expiry",
    "id",
    "ruleId"
  )
    .where({ required: true })
    .where((o) => o.expiry.isNotNull())
    .all();

  if (obligations.length === 0) {
    return { auditEvents: [], noticeEvents: [] };
  }

  const companyIds = [...new Set(obligations.map((item) => item.companyId))];
  const ruleIds = [...new Set(obligations.map((item) => item.ruleId))];

  const [companies, rules] = await Promise.all([
    db.orm.public.Company.select("employerUserId", "id", "registeredName")
      .include("companyRepresentatives", (r) =>
        r
          .select("userId")
          .where({ isAuthorizedRepresentative: true, status: "active" })
          .where((representative) => representative.userId.isNotNull())
          .orderBy((representative) => representative.createdAt.asc())
          .limit(1)
      )
      .where((c) => c.id.in(companyIds))
      .all(),
    db.orm.public.EvidenceRule.select("id", "name", "version")
      .where((r) => r.id.in(ruleIds))
      .all(),
  ]);

  const companyById = new Map(companies.map((item) => [item.id, item]));
  const ruleById = new Map(rules.map((item) => [item.id, item]));

  const draft = obligations.flatMap((item) => {
    const { expiry } = item;

    if (expiry === null) {
      return [];
    }

    const expiryDate = evidenceDateFromInput(expiry);

    if (expiryDate === null) {
      return [];
    }

    const days = evidenceReminderDayFor(expiryDate, today);

    if (days === null) {
      return [];
    }

    const company = companyById.get(item.companyId);

    const recipient =
      company?.employerUserId ?? company?.companyRepresentatives[0]?.userId;

    if (!company || recipient === undefined || recipient === null) {
      return [];
    }

    const rule = ruleById.get(item.ruleId);
    const expiryKey = evidenceDateKey(expiryDate);
    const dedupeKey = `evidence-reminder-${String(item.id)}-${expiryKey}-${String(days)}-${String(recipient)}`;

    return [
      {
        body: `${rule?.name ?? "Required evidence"} for ${company.registeredName} expires on ${expiryKey}. Submit a renewal to keep recruitment eligibility.`,
        companyId: company.id,
        dedupeKey,
        days,
        expiryKey,
        obligationId: item.id,
        recipientId: recipient,
        ruleName: rule?.name ?? "Required evidence",
        ruleVersion: rule?.version ?? 0,
        title: `Company evidence expires in ${days} days`,
      },
    ];
  });

  if (draft.length === 0) {
    return { auditEvents: [], noticeEvents: [] };
  }

  const existing = await db.orm.public.Notification.select("slug")
    .where((n) => n.slug.in(draft.map((item) => item.dedupeKey)))
    .all();

  const existingSlugs = new Set(existing.map((row) => String(row.slug)));
  const fresh = draft.filter((item) => !existingSlugs.has(item.dedupeKey));

  if (fresh.length === 0) {
    return { auditEvents: [], noticeEvents: [] };
  }

  const recipients = await db.orm.public.User.select("email", "id", "role")
    .where((u) => u.id.in([...new Set(fresh.map((item) => item.recipientId))]))
    .all();

  const recipientById = new Map(
    recipients.map((recipient) => [recipient.id, recipient])
  );

  const noticeEvents: VerificationNoticeEvent[] = [];
  const auditEvents: AuditInput[] = [];

  for (const item of fresh) {
    const recipient = recipientById.get(item.recipientId);

    if (recipient === undefined) {
      continue;
    }

    noticeEvents.push({
      body: item.body,
      dedupeKey: item.dedupeKey,
      recipient: {
        email: recipient.email,
        id: String(recipient.id),
        role: recipient.role,
      },
      relatedId: `evidence-${String(item.obligationId)}`,
      relatedType: "evidence_obligation",
      title: item.title,
    });

    auditEvents.push({
      action: "verification.evidence.reminder",
      actorId: null,
      actorRole: "system",
      metadata: {
        companyId: String(item.companyId),
        days: item.days,
        expiry: item.expiryKey,
        obligationId: String(item.obligationId),
        recipientId: String(item.recipientId),
        ruleName: item.ruleName,
        ruleVersion: item.ruleVersion,
      },
      outcome: "done",
      previousValues: {},
      reason: null,
      targetId: String(item.companyId),
      targetType: "company",
    });
  }

  return { auditEvents, noticeEvents };
};
