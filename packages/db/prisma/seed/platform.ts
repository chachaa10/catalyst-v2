import type { Database } from "@db/index";

import {
  DataSubjectRequestStatus,
  DataSubjectRequestType,
  MatchFeedbackKind,
  NotificationChannel,
  NotificationStatus,
  OutboxStatus,
  SkillState,
  UserRole,
} from "../generated/client";
import { PERMISSIONS, SKILLS } from "./seed.fixture";
import type {
  ApplicationView,
  PostingView,
  SeedPeople,
  StudentView,
} from "./types";
import { addDays, getAt, getOrThrow, newId } from "./utils";

const notificationRows = (students: StudentView[], now: Date) =>
  students.map((student) => ({
    channel: NotificationChannel.email,
    id: newId(),
    payload: {
      action: "view_applications",
      studentName: student.fixture.name,
    },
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
) => {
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

const outboxRows = (students: StudentView[], now: Date) => [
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
) => [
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

const skillRows = SKILLS.map((skill) => ({
  category: skill.category,
  id: newId(),
  name: skill.name,
  state: SkillState.active,
}));

const studentSkillRows = (students: StudentView[], now: Date) =>
  students.flatMap((student, studentIndex) => {
    const start = studentIndex % (SKILLS.length - 1);

    return SKILLS.slice(start, start + 2).map((_skill, skillIndex) => ({
      addedAt: addDays(now, -(studentIndex % 20) - skillIndex),
      id: newId(),
      profileId: student.profileId,
      skillId: skillRows[start + skillIndex]?.id ?? "",
    }));
  });

const postingSkillRows = (postings: readonly PostingView[], now: Date) =>
  postings.flatMap((posting, postingIndex) => {
    const start = postingIndex % (SKILLS.length - 2);

    return SKILLS.slice(start, start + 2).map((_skill, skillIndex) => ({
      addedAt: addDays(now, -(postingIndex % 15) - skillIndex),
      id: newId(),
      postingId: posting.id,
      skillId: skillRows[start + skillIndex]?.id ?? "",
    }));
  });

const matchFeedbackRows = (
  students: StudentView[],
  postings: readonly PostingView[],
  now: Date
) =>
  students.flatMap((student, studentIndex) => {
    if (studentIndex % 10 !== 0) {
      return [];
    }

    const posting =
      postings.find(
        (entry) => entry.fixture.programCode === student.fixture.programCode
      ) ?? getAt(postings, 0);

    return [
      {
        createdAt: addDays(now, -(studentIndex % 20)),
        id: newId(),
        kind: MatchFeedbackKind.not_interested,
        postingId: posting.id,
        profileId: student.profileId,
        reason: "The schedule does not fit the term.",
      },
    ];
  });

export const seedPlatform = async (
  db: Database,
  people: SeedPeople,
  students: StudentView[],
  applications: Map<string, ApplicationView>,
  postings: readonly PostingView[],
  now: Date
) => {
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

  await db.skill.createMany({ data: skillRows });
  await db.studentSkill.createMany({ data: studentSkillRows(students, now) });
  await db.postingSkill.createMany({ data: postingSkillRows(postings, now) });
  await db.matchFeedback.createMany({
    data: matchFeedbackRows(students, postings, now),
  });

  await db.matchSetting.upsert({
    create: { id: "global" },
    update: {},
    where: { id: "global" },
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
  await db.dataSubjectRequest.createMany({
    data: dataSubjectRows(students, people, now),
  });
  await db.realtimePing.create({
    data: {
      createdAt: now,
      id: newId(),
      message: "Seed data is ready.",
    },
  });
};
