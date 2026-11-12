import type { Database } from "../../src/index";
import type { Prisma } from "../generated/client";
import {
  DataSubjectRequestStatus,
  DataSubjectRequestType,
  NotificationChannel,
  NotificationStatus,
  OutboxStatus,
  UserRole,
} from "../generated/client";
import { PERMISSIONS } from "./fixtures";
import type { ApplicationView, SeedPeople, StudentView } from "./types";
import { addDays, getAt, getOrThrow, newId } from "./utils";

const notificationRows = (
  students: StudentView[],
  now: Date
): Prisma.NotificationCreateManyInput[] =>
  students.map((student, index) => ({
    channel: NotificationChannel.email,
    id: newId(),
    payload: {
      action: "view_applications",
      studentName: student.fixture.name,
    },
    readAt: index % 2 === 0 ? addDays(now, -2) : null,
    recipientEmail: student.fixture.email,
    sentAt: addDays(now, -3),
    status: NotificationStatus.sent,
    template: "application_status",
    userId: student.user.id,
  }));

const auditRows = (
  people: SeedPeople,
  applications: Map<string, ApplicationView>,
  now: Date
): Prisma.AuditEventCreateManyInput[] => {
  const accepted = getOrThrow(applications, "maria-northwind-support");

  return [
    {
      action: "company.approved",
      actorId: people.admin.id,
      actorRole: "ADMIN",
      createdAt: addDays(now, -100),
      id: newId(),
      metadata: { company: "Northwind Systems Inc." },
      outcome: "success",
      targetId: accepted.posting.companyId,
      targetType: "company",
    },
    {
      action: "application.accepted",
      actorId: accepted.posting.createdById,
      actorRole: "EMPLOYER",
      createdAt: addDays(now, -70),
      id: newId(),
      metadata: { student: accepted.student.fixture.name },
      outcome: "success",
      targetId: accepted.id,
      targetType: "application",
    },
    {
      action: "report.approved",
      actorId: accepted.posting.createdById,
      actorRole: "EMPLOYER",
      createdAt: addDays(now, -12),
      id: newId(),
      metadata: { week: "current" },
      outcome: "success",
      targetId: null,
      targetType: "weekly_report",
    },
    {
      action: "permission.seeded",
      actorId: people.admin.id,
      actorRole: "ADMIN",
      createdAt: now,
      id: newId(),
      metadata: { permissions: PERMISSIONS.length },
      outcome: "success",
      targetId: null,
      targetType: "permission",
    },
  ];
};

const outboxRows = (
  students: StudentView[],
  now: Date
): Prisma.OutboxEventCreateManyInput[] => [
  {
    attempts: 0,
    availableAt: now,
    createdAt: addDays(now, -1),
    id: newId(),
    lastError: null,
    payload: { template: "welcome", userId: getAt(students, 0).user.id },
    processedAt: null,
    status: OutboxStatus.pending,
    type: "notification.send",
  },
];

const dataSubjectRows = (
  students: StudentView[],
  people: SeedPeople,
  now: Date
): Prisma.DataSubjectRequestCreateManyInput[] => [
  {
    decidedAt: null,
    decidedById: null,
    decision: null,
    details: "Please provide a copy of my application records.",
    id: newId(),
    profileId: getAt(students, 0).profileId,
    status: DataSubjectRequestStatus.submitted,
    type: DataSubjectRequestType.access,
  },
  {
    decidedAt: addDays(now, -10),
    decidedById: people.admin.id,
    decision: "Corrected the contact number in the profile.",
    details: "My mobile number is outdated.",
    id: newId(),
    profileId: getAt(students, 1).profileId,
    status: DataSubjectRequestStatus.approved,
    type: DataSubjectRequestType.correction,
  },
];

export const seedPlatform = async (
  db: Database,
  people: SeedPeople,
  students: StudentView[],
  applications: Map<string, ApplicationView>,
  now: Date
): Promise<void> => {
  const permissionRows = PERMISSIONS.map((permission) => ({
    action: permission.action,
    description: `${permission.action} ${permission.resource}`,
    id: newId(),
    resource: permission.resource,
  }));

  await db.permission.createMany({ data: permissionRows });
  await db.rolePermission.createMany({
    data: permissionRows.map((permission) => ({
      allowed: true,
      id: newId(),
      permissionId: permission.id,
      role: UserRole.ADMIN,
    })),
  });

  await db.notification.createMany({
    data: notificationRows(students, now),
  });
  await db.auditEvent.createMany({
    data: auditRows(people, applications, now),
  });
  await db.outboxEvent.createMany({
    data: outboxRows(students, now),
  });
  await db.consentRecord.createMany({
    data: students.map((student) => ({
      acceptedAt: addDays(now, -60),
      id: newId(),
      ipAddress: "127.0.0.1",
      policyVersion: "2026-01",
      userAgent: "catalyst-seed",
      userId: student.user.id,
    })),
  });
  await db.dataSubjectRequest.createMany({
    data: dataSubjectRows(students, people, now),
  });
  await db.archiveRecord.create({
    data: {
      archivedAt: addDays(now, -30),
      entityId: getOrThrow(applications, "ana-bluehorizon-supply").id,
      entityType: "application",
      id: newId(),
      payload: { reason: "Placement window closed.", status: "rejected" },
      reason: "Retention policy for rejected applications.",
    },
  });
  await db.realtimePing.create({
    data: {
      createdAt: now,
      id: newId(),
      message: "Seed data is ready.",
    },
  });
};
