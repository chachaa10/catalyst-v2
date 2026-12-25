import {
  evidenceDateKey,
  evidenceReminderDayFor,
  evidenceToday,
} from "@core/modules/verification/domain/evidence";
import type { DatabaseClient } from "@core/shared/transaction";

export const runEvidenceReminders = async (db: DatabaseClient, now: Date) => {
  const today = evidenceToday(now);

  const obligations = await db.evidenceObligation.findMany({
    where: { expiry: { not: null }, required: true },
    select: { companyId: true, expiry: true, id: true, ruleId: true },
  });

  if (obligations.length === 0) {
    return 0;
  }

  const companyIds = [...new Set(obligations.map((item) => item.companyId))];
  const ruleIds = [...new Set(obligations.map((item) => item.ruleId))];

  const [companies, rules] = await Promise.all([
    db.company.findMany({
      where: { id: { in: companyIds } },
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
    }),
    db.evidenceRule.findMany({
      where: { id: { in: ruleIds } },
      select: { id: true, name: true, version: true },
    }),
  ]);

  const companyById = new Map(companies.map((item) => [item.id, item]));
  const ruleById = new Map(rules.map((item) => [item.id, item]));

  const rows = obligations.flatMap((item) => {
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

    return [
      {
        body: `${rule?.name ?? "Required evidence"} for ${company.registeredName} expires on ${expiryKey}. Submit a renewal to keep recruitment eligibility.`,
        notificationType: "company_verification" as const,
        recipientId: recipient,
        slug: `evidence-reminder-${item.id}-${expiryKey}-${days}-${recipient}`,
        subjectId: item.id,
        subjectSlug: `evidence-${item.id}`,
        subjectType: "evidence_obligation",
        title: `Company evidence expires in ${days} days`,
      },
    ];
  });

  if (rows.length === 0) {
    return 0;
  }

  const created = await db.notification.createMany({
    data: rows,
    skipDuplicates: true,
  });

  return created.count;
};
