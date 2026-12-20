import { createPrismaInboxRepository } from "./inbox-prisma-repository";
import { createPrismaNoticeOutboxRepository } from "./prisma-notice-outbox-repository";
import { createPrismaNoticeReadsRepository } from "./prisma-notice-reads-repository";
import { createPrismaStudentNoticesRepository } from "./prisma-student-notices-repository";

export const createPrismaNotificationsAdapter = () => ({
  ...createPrismaInboxRepository(),
  ...createPrismaNoticeOutboxRepository(),
  ...createPrismaNoticeReadsRepository(),
  ...createPrismaStudentNoticesRepository(),
});
