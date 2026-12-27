import type {
  InboxAudience,
  InboxMessageRecord,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result } from "effect";

import {
  inboxAudienceUserRowSchema,
  inboxMessageRowRecordSchema,
  inboxThreadRowRecordSchema,
} from "./notification-row-schemas";

const iso = (value: Date) => value.toISOString();

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

export interface InboxAudienceUserRow {
  email: string;
  id: bigint;
  name: string | null;
  role: string;
}

export const inboxAudienceOf = (userInput: InboxAudienceUserRow | null) => {
  if (userInput === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(inboxAudienceUserRowSchema, userInput),
    (user) =>
      ({
        email: user.email,
        name: user.name ?? "Staff member",
        role: user.role,
        userId: String(user.id),
      }) satisfies InboxAudience
  );
};

export interface InboxThreadRowRecord {
  createdAt: Date;
  id: bigint;
  slug: string;
  status: string;
  subjectId: bigint;
  subjectSlug: string | null;
  subjectType: string;
  threadMessages: {
    body: string;
    createdAt: Date;
    sender: { name: string };
    senderId: bigint;
  }[];
  threadParticipants: {
    participantRole: string | null;
    userId: bigint;
    user: { email: string; name: string; role: string };
  }[];
  title: string | null;
  updatedAt: Date;
}

export const inboxThreadCandidateOf = (
  threadInput: InboxThreadRowRecord,
  lastReadAt: Date | null,
  unreadCount: number
) =>
  Result.map(
    decodeRowResult(inboxThreadRowRecordSchema, threadInput),
    (thread) => {
      const [lastMessage] = thread.threadMessages;

      return {
        createdAt: iso(thread.createdAt),
        id: String(thread.id),
        lastMessage:
          lastMessage === undefined
            ? null
            : {
                body: lastMessage.body,
                createdAt: iso(lastMessage.createdAt),
                senderId: String(lastMessage.senderId),
                senderName: lastMessage.sender.name,
              },
        lastReadAt: isoOrNull(lastReadAt),
        participants: thread.threadParticipants.map((participant) => ({
          email: participant.user.email,
          name: participant.user.name,
          participantRole: participant.participantRole,
          role: participant.user.role,
          userId: String(participant.userId),
        })),
        slug: thread.slug,
        status: thread.status,
        subjectId: String(thread.subjectId),
        subjectSlug: thread.subjectSlug,
        subjectType: thread.subjectType,
        title: thread.title,
        unreadCount,
        updatedAt: iso(thread.updatedAt),
      } satisfies InboxThreadCandidateRecord;
    }
  );

export interface InboxMessageRowRecord {
  body: string;
  createdAt: Date;
  id: bigint;
  sender: { name: string; role: string };
  senderId: bigint;
  slug: string;
  threadMessageFiles: {
    file: {
      mimeType: string;
      originalFilename: string;
      sizeBytes: bigint;
      slug: string;
    };
  }[];
}

export const inboxMessageRecordOf = (rowInput: InboxMessageRowRecord) =>
  Result.map(
    decodeRowResult(inboxMessageRowRecordSchema, rowInput),
    (row) =>
      ({
        attachments: row.threadMessageFiles.map((link) => ({
          fileName: link.file.originalFilename,
          id: link.file.slug,
          mimeType: link.file.mimeType,
          sizeBytes: Number(link.file.sizeBytes),
        })),
        body: row.body,
        createdAt: iso(row.createdAt),
        id: String(row.id),
        senderId: String(row.senderId),
        senderName: row.sender.name,
        senderRole: row.sender.role,
        slug: row.slug,
      }) satisfies InboxMessageRecord
  );
