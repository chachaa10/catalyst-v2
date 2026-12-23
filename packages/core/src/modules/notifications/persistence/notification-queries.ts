import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";

export const notificationSelect = {
  body: true,
  createdAt: true,
  id: true,
  isRead: true,
  notificationType: true,
  readAt: true,
  recipient: { select: { email: true } },
  recipientId: true,
  slug: true,
  subjectSlug: true,
  subjectType: true,
  title: true,
} as const;

export type NotificationRecord = Prisma.NotificationGetPayload<{
  select: typeof notificationSelect;
}>;

export const jobSelect = {
  attempts: true,
  completedAt: true,
  id: true,
  idempotencyKey: true,
  lastError: true,
  leaseExpiresAt: true,
  payload: true,
  status: true,
} as const;

export type JobRecord = Prisma.JobGetPayload<{
  select: typeof jobSelect;
}>;

export type JobRecordWithSubject = JobRecord & { subjectId: bigint };

export const jobsByNotification = async (
  client: Pick<Database, "job"> | DatabaseClient,
  notificationIds: readonly bigint[]
) => {
  if (notificationIds.length === 0) {
    return new Map<string, JobRecord & { subjectId: bigint }>();
  }

  const jobs = await client.job.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { ...jobSelect, subjectId: true },
    take: 200,
    where: {
      jobType: "email_notification",
      subjectId: { in: [...notificationIds] },
      subjectType: "notification",
    },
  });

  const byNotification = new Map<string, JobRecord & { subjectId: bigint }>();

  for (const job of jobs) {
    const key = String(job.subjectId);

    if (!byNotification.has(key)) {
      byNotification.set(key, job);
    }
  }

  return byNotification;
};

export const findNotification = async (
  client: Pick<Database, "notification"> | DatabaseClient,
  id: string
) => {
  const numericId = toBigIntId(id);

  const where: Prisma.NotificationWhereInput =
    numericId === null
      ? { slug: id }
      : { OR: [{ slug: id }, { id: numericId }] };

  return await client.notification.findFirst({
    select: notificationSelect,
    where,
  });
};
