import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface StudentNoticeSubjectLookup {
  readonly subjectSlug: string | null;
  readonly subjectType: string | null;
}

export interface StudentNoticesRepositoryContract {
  readonly listStudentNotifications: (input: {
    userId: string;
  }) => RepositoryEffect<StudentNotificationRecord[]>;
  readonly markStudentNotificationRead: (input: {
    noticeId: string;
    now: Date;
    userId: string;
  }) => RepositoryEffect<{
    changed: boolean;
    notification: StudentNotificationRecord;
  }>;
  readonly markStudentNotificationsRead: (input: {
    noticeIds?: readonly string[];
    now: Date;
    userId: string;
  }) => RepositoryEffect<number>;
  readonly resolveNoticeRecordHref: (input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }) => RepositoryEffect<string | null>;
  readonly resolveNoticeRecordHrefs: (input: {
    actorId: string;
    subjects: readonly StudentNoticeSubjectLookup[];
  }) => RepositoryEffect<readonly (string | null)[]>;
}

export class StudentNoticesRepository extends Context.Service<
  StudentNoticesRepository,
  StudentNoticesRepositoryContract
>()("catalyst-v2/notifications/StudentNoticesRepository") {}
