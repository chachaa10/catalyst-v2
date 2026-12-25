import type { AuditInput } from "@core/modules/audit/audit.public";
import type { VerificationNoticeEvent } from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  evidenceDateKey,
  evidenceReminderDayFor,
  evidenceToday,
} from "@core/modules/verification/domain/evidence";
import type { DatabaseClient } from "@core/shared/transaction";

export const readEvidenceReminders = async (db: DatabaseClient, now: Date) => {
  const today = evidenceToday(now);

  const obligations = await db.evidenceObligation.findMany({
    select: { companyId: true, expiry: true, id: true, ruleId: true },
    where: { expiry: { not: null }, required: true },
  });

  if (obligations.length === 0) {
    return { auditEvents: [], noticeEvents: [] };
  }

  const companyIds = [...new Set(obligations.map((item) => item.companyId))];
  const ruleIds = [...new Set(obligations.map((item) => item.ruleId))];

  const [companies, rules] = await Promise.all([
    db.company.findMany({
      select: {
        companyRepresentatives: {
          orderBy: { createdAt: "asc" },
          select: { userId: true },
          take: 1,
          where: {
            isAuthorizedRepresentative: true,
            status: "active",
            userId: { not: null },
          },
        },
        employerUserId: true,
        id: true,
        registeredName: true,
      },
      where: { id: { in: companyIds } },
    }),
    db.evidenceRule.findMany({
      select: { id: true, name: true, version: true },
      where: { id: { in: ruleIds } },
    }),
  ]);

  const companyById = new Map(companies.map((item) => [item.id, item]));
  const ruleById = new Map(rules.map((item) => [item.id, item]));

  const draft = obligations.flatMap((item) => {
    const { expiry } = item;

    if (expiry === null) {
      return [];
    }

    const days = evidenceReminderDayFor(expiry, today);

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
    const expiryKey = evidenceDateKey(expiry);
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

  const existing = await db.notification.findMany({
    select: { slug: true },
    where: { slug: { in: draft.map((item) => item.dedupeKey) } },
  });

  const existingSlugs = new Set(existing.map((row) => row.slug));
  const fresh = draft.filter((item) => !existingSlugs.has(item.dedupeKey));

  if (fresh.length === 0) {
    return { auditEvents: [], noticeEvents: [] };
  }

  const recipients = await db.user.findMany({
    select: { email: true, id: true, role: true },
    where: { id: { in: [...new Set(fresh.map((item) => item.recipientId))] } },
  });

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
