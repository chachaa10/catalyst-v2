import type { Actor } from "@catalyst-v2/core/identity";
import {
  listStudentNotices,
  StudentNoticesRepository,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { all } from "../orm-client";
import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const seedNoticeWorld = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "notice-2026-1",
    endDate: "2026-12-18",
    institutionId: institution,
    name: "2026-2027 First Semester",
    semester: "first",
    slug: "notice-term",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "notice-program",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "notice-section",
    termId: term.id,
    yearLevel: 3,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@notice.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Notice Company",
    slug: "notice-company",
    source: "employer_registered",
    status: "verified",
  });

  const adviser = await db.orm.public.User.create({
    email: "notice-adviser@example.test",
    givenName: "Nora",
    institutionId: institution,
    name: "Nora Adviser",
    role: "adviser",
    slug: "notice-adviser",
    status: "active",
    surname: "Adviser",
  });

  const makeStudent = async (input: {
    email: string;
    givenName: string;
    slug: string;
    surname: string;
  }) => {
    const user = await db.orm.public.User.create({
      email: input.email,
      givenName: input.givenName,
      institutionId: institution,
      name: `${input.givenName} ${input.surname}`,
      role: "student",
      slug: input.slug,
      status: "active",
      surname: input.surname,
    });

    const enrollment = await db.orm.public.Enrollment.create({
      programId: program.id,
      sectionId: section.id,
      slug: `enrollment-${input.slug}`,
      status: "enrolled",
      studentId: user.id,
      termId: term.id,
      yearLevel: 3,
    });

    const actor: Actor = {
      assignmentId: user.slug,
      role: "student",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(user.id),
    };

    return { actor, enrollment, user };
  };

  const main = await makeStudent({
    email: "notice-main@example.test",
    givenName: "Mina",
    slug: "notice-main",
    surname: "Main",
  });

  const other = await makeStudent({
    email: "notice-other@example.test",
    givenName: "Omar",
    slug: "notice-other",
    surname: "Other",
  });

  const makePlacement = async (
    student: typeof main,
    slug: string,
    positionTitle: string
  ) =>
    await db.orm.public.Placement.create({
      adviserId: adviser.id,
      companyId: company.id,
      confirmedAt: new Date("2026-08-20T00:00:00.000Z"),
      enrollmentId: student.enrollment.id,
      officialStartDate: "2026-08-17",
      pefThresholdHoursSnapshot: 300,
      positionTitle,
      programId: program.id,
      requiredHoursSnapshot: 300,
      sectionId: section.id,
      slug,
      source: "internal",
      status: "active",
      studentId: student.user.id,
    });

  const placement = await makePlacement(
    main,
    "notice-placement-main",
    "OJT Intern"
  );

  const otherPlacement = await makePlacement(
    other,
    "notice-placement-other",
    "OJT Intern"
  );

  const makeWeeklyReport = async (
    student: typeof main,
    placementId: bigint,
    slug: string,
    weekStartDate: string,
    weekEndDate: string
  ) =>
    await db.orm.public.WeeklyReport.create({
      placementId,
      slug,
      studentId: student.user.id,
      summary: "Weekly summary",
      weekEndDate,
      weekStartDate,
    });

  await makeWeeklyReport(
    main,
    placement.id,
    "notice-weekly-main",
    "2026-08-17",
    "2026-08-21"
  );
  await makeWeeklyReport(
    other,
    otherPlacement.id,
    "notice-weekly-other",
    "2026-08-17",
    "2026-08-21"
  );

  const proofFile = await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: "proof.pdf",
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug: "notice-proof-file",
    storageKey: "notice/proof.pdf",
    uploadedById: main.user.id,
  });

  const external = await db.orm.public.ExternalPlacementRequest.create({
    companyId: company.id,
    positionTitle: "External Intern",
    proofOfAcceptanceFileId: proofFile.id,
    slug: "notice-external-main",
    studentId: main.user.id,
  });

  await db.orm.public.ExternalPlacementRequest.create({
    companyId: company.id,
    positionTitle: "External Intern",
    proofOfAcceptanceFileId: proofFile.id,
    slug: "notice-external-other",
    studentId: other.user.id,
  });

  await db.orm.public.CompanyComplaint.create({
    companyId: company.id,
    complainantId: main.user.id,
    details: "Complaint details",
    slug: "notice-complaint-main",
    subject: "Complaint subject",
  });
  await db.orm.public.CompanyComplaint.create({
    companyId: company.id,
    complainantId: other.user.id,
    details: "Complaint details",
    slug: "notice-complaint-other",
    subject: "Complaint subject",
  });

  await db.orm.public.AccountCorrectionRequest.create({
    proposedChanges: { givenName: "Mina" },
    reason: "Correction reason",
    recordVersion: 1,
    requesterId: main.user.id,
    slug: "notice-correction-main",
    targetUserId: main.user.id,
  });
  await db.orm.public.AccountCorrectionRequest.create({
    proposedChanges: { givenName: "Omar" },
    reason: "Correction reason",
    recordVersion: 1,
    requesterId: other.user.id,
    slug: "notice-correction-other",
    targetUserId: other.user.id,
  });
  await db.orm.public.AccountCorrectionRequest.create({
    proposedChanges: { givenName: "Mina" },
    reason: "Correction reason",
    recordVersion: 1,
    requesterId: other.user.id,
    slug: "notice-correction-target",
    targetUserId: main.user.id,
  });

  const makeAnnouncement = async (input: {
    audienceResolved: boolean;
    slug: string;
    status: "archived" | "draft" | "published";
    title: string;
  }) =>
    await db.orm.public.Announcement.create({
      audienceResolved: input.audienceResolved,
      authorId: adviser.id,
      body: "Announcement body",
      programId: program.id,
      publishAt: new Date("2026-05-01T00:00:00.000Z"),
      scopeType: "program",
      slug: input.slug,
      status: input.status,
      termId: term.id,
      title: input.title,
    });

  await makeAnnouncement({
    audienceResolved: true,
    slug: "notice-announcement-published",
    status: "published",
    title: "Published",
  });
  await makeAnnouncement({
    audienceResolved: true,
    slug: "notice-announcement-draft",
    status: "draft",
    title: "Draft",
  });

  const receiptMain = await makeAnnouncement({
    audienceResolved: true,
    slug: "notice-announcement-receipt-main",
    status: "draft",
    title: "Receipt main",
  });

  const receiptOther = await makeAnnouncement({
    audienceResolved: true,
    slug: "notice-announcement-receipt-other",
    status: "draft",
    title: "Receipt other",
  });

  await makeAnnouncement({
    audienceResolved: false,
    slug: "notice-announcement-unresolved",
    status: "draft",
    title: "Unresolved",
  });
  await makeAnnouncement({
    audienceResolved: true,
    slug: "notice-announcement-archived",
    status: "archived",
    title: "Archived",
  });

  await db.orm.public.AnnouncementReceipt.create({
    announcementId: receiptMain.id,
    userId: main.user.id,
  });
  await db.orm.public.AnnouncementReceipt.create({
    announcementId: receiptOther.id,
    userId: other.user.id,
  });

  const posting = await db.orm.public.Posting.create({
    availableSlots: 2,
    companyId: company.id,
    createdById: adviser.id,
    deadline: "2026-12-31",
    description: "Posting description",
    location: "Cebu City",
    positionTitle: "OJT Developer",
    slug: "notice-posting",
    workArrangement: "onsite",
  });

  const application = await db.orm.public.Application.create({
    enrollmentId: main.enrollment.id,
    postingId: posting.id,
    slug: "notice-application-main",
    studentId: main.user.id,
  });

  const otherApplication = await db.orm.public.Application.create({
    enrollmentId: other.enrollment.id,
    postingId: posting.id,
    slug: "notice-application-other",
    studentId: other.user.id,
  });

  await db.orm.public.Offer.create({
    applicationId: application.id,
    offeredById: adviser.id,
    slug: "notice-offer-main",
  });
  await db.orm.public.Offer.create({
    applicationId: otherApplication.id,
    offeredById: adviser.id,
    slug: "notice-offer-other",
  });

  const activeRequirement = await db.orm.public.Requirement.create({
    createdById: adviser.id,
    name: "Resume",
    slug: "notice-requirement-active",
    stage: "pre_deployment",
    status: "active",
  });

  const archivedRequirement = await db.orm.public.Requirement.create({
    createdById: adviser.id,
    name: "Archived requirement",
    slug: "notice-requirement-archived",
    stage: "pre_deployment",
    status: "archived",
  });

  await db.orm.public.DocumentSubmission.create({
    placementId: placement.id,
    requirementId: activeRequirement.id,
    slug: "notice-submission-main",
    studentId: main.user.id,
  });
  await db.orm.public.DocumentSubmission.create({
    placementId: placement.id,
    requirementId: archivedRequirement.id,
    slug: "notice-requirement-archived",
    studentId: main.user.id,
  });
  await db.orm.public.DocumentSubmission.create({
    placementId: otherPlacement.id,
    requirementId: activeRequirement.id,
    slug: "notice-submission-other",
    studentId: other.user.id,
  });

  await db.orm.public.PlacementChangeRequest.create({
    placementId: placement.id,
    reason: "Request reason",
    requestType: "detail_correction",
    requestedById: main.user.id,
    slug: "notice-request-main",
  });
  await db.orm.public.PlacementChangeRequest.create({
    placementId: otherPlacement.id,
    reason: "Request reason",
    requestType: "detail_correction",
    requestedById: other.user.id,
    slug: "notice-request-other",
  });

  await db.orm.public.TimeRecord.create({
    placementId: placement.id,
    slug: "notice-time-main",
    studentId: main.user.id,
    timeIn: new Date("2026-11-05T08:00:00.000Z"),
    timeOut: new Date("2026-11-05T17:00:00.000Z"),
    workDate: "2026-11-05",
  });
  await db.orm.public.TimeRecord.create({
    placementId: otherPlacement.id,
    slug: "notice-time-other",
    studentId: other.user.id,
    timeIn: new Date("2026-11-05T08:00:00.000Z"),
    timeOut: new Date("2026-11-05T17:00:00.000Z"),
    workDate: "2026-11-05",
  });

  return { main, other, placement, external };
};

const seedFilterWorld = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);

  const student = await db.orm.public.User.create({
    email: "notice-filter@example.test",
    givenName: "Fina",
    institutionId: BigInt(institutionId),
    name: "Fina Filter",
    role: "student",
    slug: "notice-filter",
    status: "active",
    surname: "Filter",
  });

  const actor: Actor = {
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  };

  const announcement = await db.orm.public.Announcement.create({
    authorId: BigInt(admin.userId),
    body: "Filter body",
    publishAt: new Date("2026-05-01T00:00:00.000Z"),
    scopeType: "system_wide",
    slug: "notice-filter-announcement",
    status: "published",
    title: "Filter announcement",
  });

  return { actor, announcement, student };
};

const noticeCases = [
  {
    slug: "placement-main",
    subjectSlug: "notice-placement-main",
    subjectType: "placement",
    expected: "/student/placement",
  },
  {
    slug: "placement-other",
    subjectSlug: "notice-placement-other",
    subjectType: "placement",
    expected: null,
  },
  {
    slug: "placement-missing",
    subjectSlug: "notice-placement-missing",
    subjectType: "placement",
    expected: null,
  },
  {
    slug: "weekly-main",
    subjectSlug: "notice-weekly-main",
    subjectType: "weekly_report",
    expected: "/student/war",
  },
  {
    slug: "weekly-other",
    subjectSlug: "notice-weekly-other",
    subjectType: "weekly_report",
    expected: null,
  },
  {
    slug: "application-main",
    subjectSlug: "notice-application-main",
    subjectType: "application",
    expected: "/student/applications/notice-application-main",
  },
  {
    slug: "internship-application-main",
    subjectSlug: "notice-application-main",
    subjectType: "internship_application",
    expected: "/student/applications/notice-application-main",
  },
  {
    slug: "application-other",
    subjectSlug: "notice-application-other",
    subjectType: "application",
    expected: null,
  },
  {
    slug: "offer-main",
    subjectSlug: "notice-offer-main",
    subjectType: "offer",
    expected: "/student/offers/notice-offer-main",
  },
  {
    slug: "offer-other",
    subjectSlug: "notice-offer-other",
    subjectType: "offer",
    expected: null,
  },
  {
    slug: "requirement-active",
    subjectSlug: "notice-requirement-active",
    subjectType: "requirement",
    expected: "/student/requirements",
  },
  {
    slug: "requirement-fallback",
    subjectSlug: "notice-requirement-archived",
    subjectType: "requirement",
    expected: "/student/requirements",
  },
  {
    slug: "requirement-other-submission",
    subjectSlug: "notice-submission-other",
    subjectType: "requirement",
    expected: null,
  },
  {
    slug: "submission-main",
    subjectSlug: "notice-submission-main",
    subjectType: "document_submission",
    expected: "/student/requirements",
  },
  {
    slug: "submission-other",
    subjectSlug: "notice-submission-other",
    subjectType: "document_submission",
    expected: null,
  },
  {
    slug: "announcement-published",
    subjectSlug: "notice-announcement-published",
    subjectType: "announcement",
    expected: "/student/announcements/notice-announcement-published",
  },
  {
    slug: "announcement-draft",
    subjectSlug: "notice-announcement-draft",
    subjectType: "announcement",
    expected: null,
  },
  {
    slug: "announcement-receipt-main",
    subjectSlug: "notice-announcement-receipt-main",
    subjectType: "announcement",
    expected: "/student/announcements/notice-announcement-receipt-main",
  },
  {
    slug: "announcement-receipt-other",
    subjectSlug: "notice-announcement-receipt-other",
    subjectType: "announcement",
    expected: null,
  },
  {
    slug: "announcement-unresolved",
    subjectSlug: "notice-announcement-unresolved",
    subjectType: "announcement",
    expected: "/student/announcements/notice-announcement-unresolved",
  },
  {
    slug: "announcement-archived",
    subjectSlug: "notice-announcement-archived",
    subjectType: "announcement",
    expected: "/student/announcements/notice-announcement-archived",
  },
  {
    slug: "announcement-missing",
    subjectSlug: "notice-announcement-missing",
    subjectType: "announcement",
    expected: null,
  },
  {
    slug: "external-main",
    subjectSlug: "notice-external-main",
    subjectType: "external_placement",
    expected: "/student/external/notice-external-main",
  },
  {
    slug: "external-request-main",
    subjectSlug: "notice-external-main",
    subjectType: "external_placement_request",
    expected: "/student/external/notice-external-main",
  },
  {
    slug: "external-other",
    subjectSlug: "notice-external-other",
    subjectType: "external_placement",
    expected: null,
  },
  {
    slug: "complaint-main",
    subjectSlug: "notice-complaint-main",
    subjectType: "company_complaint",
    expected: "/student/concerns/notice-complaint-main",
  },
  {
    slug: "complaint-other",
    subjectSlug: "notice-complaint-other",
    subjectType: "company_complaint",
    expected: null,
  },
  {
    slug: "correction-main",
    subjectSlug: "notice-correction-main",
    subjectType: "account_correction",
    expected: "/student/requests",
  },
  {
    slug: "correction-request-main",
    subjectSlug: "notice-correction-main",
    subjectType: "account_correction_request",
    expected: "/student/requests",
  },
  {
    slug: "correction-other",
    subjectSlug: "notice-correction-other",
    subjectType: "account_correction",
    expected: null,
  },
  {
    slug: "correction-target",
    subjectSlug: "notice-correction-target",
    subjectType: "account_correction",
    expected: "/student/requests",
  },
  {
    slug: "request-main",
    subjectSlug: "notice-request-main",
    subjectType: "placement_request",
    expected: "/student/requests",
  },
  {
    slug: "request-other",
    subjectSlug: "notice-request-other",
    subjectType: "placement_request",
    expected: null,
  },
  {
    slug: "time-main",
    subjectSlug: "notice-time-main",
    subjectType: "time_record",
    expected: "/student/time-records",
  },
  {
    slug: "time-other",
    subjectSlug: "notice-time-other",
    subjectType: "time_record",
    expected: null,
  },
  {
    slug: "unknown-type",
    subjectSlug: "notice-placement-main",
    subjectType: "unknown_type",
    expected: null,
  },
  {
    slug: "null-type",
    subjectSlug: "notice-placement-main",
    subjectType: null,
    expected: null,
  },
  {
    slug: "empty-slug",
    subjectSlug: "",
    subjectType: "placement",
    expected: null,
  },
  {
    slug: "null-slug",
    subjectSlug: null,
    subjectType: "placement",
    expected: null,
  },
  {
    slug: "whitespace-slug",
    subjectSlug: "   ",
    subjectType: "placement",
    expected: null,
  },
  {
    slug: "padded-main",
    subjectSlug: " notice-placement-main ",
    subjectType: " Placement ",
    expected: "/student/placement",
  },
  {
    slug: "uppercase-main",
    subjectSlug: "notice-submission-main",
    subjectType: "DOCUMENT_SUBMISSION",
    expected: "/student/requirements",
  },
] as const;

describe("student notice record lookups", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("resolves every notice branch in batch with the same result as single lookups", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedNoticeWorld(db);
      const base = Date.parse("2026-06-01T00:00:00.000Z");

      await db.orm.public.Notification.createAll(
        noticeCases.map((entry, index) => ({
          body: `Body ${entry.slug}`,
          createdAt: new Date(base + index * 1000),
          isRead: index % 4 === 0,
          notificationType: "announcement" as const,
          recipientId: world.main.user.id,
          slug: `notice-${entry.slug}`,
          subjectSlug: entry.subjectSlug,
          subjectType: entry.subjectType,
          title: `Title ${entry.slug}`,
        }))
      );

      const list = await run(
        listStudentNotices({
          actor: world.main.actor,
          category: null,
          from: null,
          search: null,
          to: null,
          view: null,
        })
      );

      const expectedBySlug = new Map(
        noticeCases.map((entry) => [`notice-${entry.slug}`, entry.expected])
      );

      const expected = noticeCases.toReversed().map((entry) => ({
        href: entry.expected,
        id: `notice-${entry.slug}`,
        recordAvailable: entry.expected !== null,
      }));

      expect(
        list.items.map((item) => ({
          href: item.recordHref,
          id: item.id,
          recordAvailable: item.recordAvailable,
        }))
      ).toStrictEqual(expected);
      expect(
        list.items.every(
          (item) => item.recordHref === expectedBySlug.get(item.id)
        )
      ).toBeTruthy();
      expect(list.unreadCount).toBe(
        noticeCases.length -
          noticeCases.filter(
            (entry, index) => index % 4 === 0 && entry.slug.length > 0
          ).length
      );

      const singleHrefs = await run(
        Effect.gen(function* singleHrefs() {
          const repository = yield* StudentNoticesRepository;

          return yield* Effect.forEach(
            list.items,
            (item) =>
              repository.resolveNoticeRecordHref({
                actorId: world.main.actor.userId,
                subjectSlug: item.subjectSlug,
                subjectType: item.subjectType,
              }),
            { concurrency: "unbounded" }
          );
        })
      );

      expect(singleHrefs).toStrictEqual(
        list.items.map((item) => item.recordHref)
      );
    });
  });

  it("keeps filters, order, duplicates and empty batch input stable", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedFilterWorld(db);
      const base = Date.parse("2026-06-02T00:00:00.000Z");

      await db.orm.public.Notification.createAll([
        {
          body: "First body",
          createdAt: new Date(base + 1000),
          isRead: false,
          notificationType: "application",
          recipientId: world.student.id,
          slug: "notice-filter-1",
          subjectSlug: "notice-application-missing",
          subjectType: "application",
          title: "Application notice",
        },
        {
          body: "Second body",
          createdAt: new Date(base + 2000),
          isRead: true,
          notificationType: "announcement",
          recipientId: world.student.id,
          slug: "notice-filter-2",
          subjectSlug: "notice-filter-announcement",
          subjectType: "announcement",
          title: "Announcement notice",
        },
        {
          body: "Third body",
          createdAt: new Date(base + 3000),
          isRead: false,
          notificationType: "announcement",
          recipientId: world.student.id,
          slug: "notice-filter-3",
          subjectSlug: "notice-application-missing",
          subjectType: "application",
          title: "Duplicate subject notice",
        },
      ]);

      const announcements = await run(
        listStudentNotices({
          actor: world.actor,
          category: "announcements",
          from: null,
          search: null,
          to: null,
          view: null,
        })
      );

      expect(
        announcements.items.map((item) => ({
          href: item.recordHref,
          id: item.id,
        }))
      ).toStrictEqual([
        { href: null, id: "notice-filter-3" },
        {
          href: "/student/announcements/notice-filter-announcement",
          id: "notice-filter-2",
        },
      ]);

      const unread = await run(
        listStudentNotices({
          actor: world.actor,
          category: null,
          from: null,
          search: "notice",
          to: null,
          view: "unread",
        })
      );

      expect(unread.items.map((item) => item.id)).toStrictEqual([
        "notice-filter-3",
        "notice-filter-1",
      ]);
      expect(unread.unreadCount).toBe(2);

      const direct = await run(
        Effect.gen(function* directLookup() {
          const repository = yield* StudentNoticesRepository;

          return {
            duplicates: yield* repository.resolveNoticeRecordHrefs({
              actorId: world.actor.userId,
              subjects: [
                {
                  subjectSlug: "notice-filter-announcement",
                  subjectType: "announcement",
                },
                {
                  subjectSlug: "notice-filter-announcement",
                  subjectType: "announcement",
                },
                {
                  subjectSlug: "",
                  subjectType: "announcement",
                },
              ],
            }),
            empty: yield* repository.resolveNoticeRecordHrefs({
              actorId: world.actor.userId,
              subjects: [],
            }),
            invalidActor: yield* repository.resolveNoticeRecordHrefs({
              actorId: "not-a-number",
              subjects: [
                {
                  subjectSlug: "notice-filter-announcement",
                  subjectType: "announcement",
                },
              ],
            }),
          };
        })
      );

      expect(direct).toStrictEqual({
        duplicates: [
          "/student/announcements/notice-filter-announcement",
          "/student/announcements/notice-filter-announcement",
          null,
        ],
        empty: [],
        invalidActor: [null],
      });

      await db.orm.public.Notification.where(all()).deleteAll();

      const cleared = await run(
        listStudentNotices({
          actor: world.actor,
          category: null,
          from: null,
          search: null,
          to: null,
          view: null,
        })
      );

      expect(cleared).toStrictEqual({ items: [], unreadCount: 0 });
    });
  });
});
