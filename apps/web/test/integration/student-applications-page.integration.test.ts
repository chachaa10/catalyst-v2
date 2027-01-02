import {
  getStudentApplicationsPage,
  listStudentApplicationDrafts,
  listStudentApplications,
} from "@catalyst-v2/core/applications";
import type { StudentApplicationTab } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const applicationCount = 25;
const draftCount = 5;

const statuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
  "offer_accepted",
  "rejected",
  "withdrawn",
  "closed",
] as const;

const activeStatuses: ReadonlySet<string> = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
]);

const historyStatuses: ReadonlySet<string> = new Set([
  "offer_accepted",
  "rejected",
  "withdrawn",
  "closed",
]);

const seedScenario = async (db: Parameters<typeof seedAdmin>[0]) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();

  const representative = await db.orm.public.User.create({
    email: "page-rep@test.local",
    givenName: "Page",
    institutionId: institution,
    name: "Page Representative",
    role: "company_representative",
    slug: "page-rep",
    status: "active",
    surname: "User",
  });

  const student = await db.orm.public.User.create({
    email: "page-student@test.local",
    givenName: "Page",
    institutionId: institution,
    name: "Page Student",
    role: "student",
    slug: "page-student",
    status: "active",
    surname: "User",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20261000",
    userId: student.id,
  });

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "1234567",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Page Company",
    slug: "page-company",
    source: "employer_registered",
    status: "verified",
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "PAGE-2026-1",
    endDate: new Date(now.getTime() + 120 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    institutionId: institution,
    name: "Page Term",
    semester: "first",
    slug: "page-term",
    startDate: new Date(now.getTime() - 30 * 86_400_000)
      .toISOString()
      .slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "page-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "page-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "page-enrollment",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  const deadline = new Date(now.getTime() + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const postingPromises: ReturnType<typeof db.orm.public.Posting.create>[] = [];

  for (let index = 0; index < applicationCount + draftCount; index += 1) {
    postingPromises.push(
      db.orm.public.Posting.create({
        availableSlots: 5,
        companyId: company.id,
        createdById: representative.id,
        deadline,
        description: "Page test posting",
        eligibleAllPrograms: true,
        location: "Manila",
        positionTitle: `Page Role ${index}`,
        publishedAt: now,
        slug: `page-posting-${index}`,
        status: "published",
        workArrangement: "onsite",
      })
    );
  }

  const postings = await Promise.all(postingPromises);

  const postingsBySlug = new Map(
    postings.map((posting) => [posting.slug, posting])
  );

  const postingIdFor = (slug: string) => {
    const posting = postingsBySlug.get(slug);

    if (posting === undefined) {
      throw new Error("Missing test posting");
    }

    return posting.id;
  };

  const applicationPromises: ReturnType<
    typeof db.orm.public.Application.create
  >[] = [];

  for (let index = 0; index < applicationCount; index += 1) {
    const status = statuses[index % statuses.length] ?? "submitted";

    applicationPromises.push(
      db.orm.public.Application.create({
        appliedAt: new Date(now.getTime() + index * 60_000),
        enrollmentId: enrollment.id,
        postingId: postingIdFor(`page-posting-${index}`),
        slug: `page-app-${index}`,
        status,
        studentId: student.id,
      })
    );
  }

  const applications = await Promise.all(applicationPromises);

  await Promise.all(
    applications.flatMap((application, index) =>
      index % 10 === 3
        ? [
            db.orm.public.Offer.create({
              applicationId: application.id,
              expiresAt: new Date(now.getTime() + 7 * 86_400_000),
              offeredById: representative.id,
              slug: `page-offer-${index}`,
              status: "pending",
              versionNo: 1,
            }),
          ]
        : []
    )
  );

  await Promise.all(
    applications.flatMap((application, index) =>
      index % 5 === 0
        ? [
            db.orm.public.InterviewRound.create({
              applicationId: application.id,
              durationMinutes: 30,
              mode: "video",
              originalDurationMinutes: 30,
              originalStartsAt: new Date(now.getTime() + 2 * 86_400_000),
              roundNumber: 1,
              slug: `page-round-${index}`,
              startsAt: new Date(now.getTime() + 2 * 86_400_000),
            }),
          ]
        : []
    )
  );

  await db.orm.public.AuditLog.create({
    action: "application.interview",
    entitySlug: "page-app-1",
    entityType: "application",
    newValues: {
      mode: "video",
      scheduledAt: new Date(now.getTime() + 3 * 86_400_000).toISOString(),
    },
  });

  const draftPromises: ReturnType<
    typeof db.orm.public.ApplicationDraft.create
  >[] = [];

  for (let index = 0; index < draftCount; index += 1) {
    draftPromises.push(
      db.orm.public.ApplicationDraft.create({
        coverNote: `Draft ${index}`,
        postingId: postingIdFor(`page-posting-${applicationCount + index}`),
        step: 1,
        studentId: student.id,
        updatedAt: new Date(now.getTime() + index * 60_000),
      })
    );
  }

  await Promise.all(draftPromises);

  const actor: Actor = {
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  };

  return { actor };
};

const countsFor = (
  items: readonly {
    interview: unknown;
    pendingOfferId: string | null;
    status: string;
  }[]
) => ({
  active: items.filter((item) => activeStatuses.has(item.status)).length,
  all: items.length,
  history: items.filter((item) => historyStatuses.has(item.status)).length,
  interviews: items.filter((item) => item.interview !== null).length,
  offers: items.filter((item) => item.pendingOfferId !== null).length,
});

const filterItems = <
  T extends {
    interview: unknown;
    pendingOfferId: string | null;
    status: string;
  },
>(
  items: readonly T[],
  tab: Exclude<StudentApplicationTab, "drafts">
) => {
  if (tab === "active") {
    return items.filter((item) => activeStatuses.has(item.status));
  }

  if (tab === "history") {
    return items.filter((item) => historyStatuses.has(item.status));
  }

  if (tab === "interviews") {
    return items.filter((item) => item.interview !== null);
  }

  if (tab === "offers") {
    return items.filter((item) => item.pendingOfferId !== null);
  }

  return [...items];
};

const pageSnapshot = (
  page: {
    counts: unknown;
    drafts: readonly { postingSlug: string }[];
    items: readonly { applicationId: string }[];
    page: number;
    pageCount: number;
    size: number;
    total: number;
  },
  extra?: { drafts?: readonly { postingSlug: string }[] }
) => ({
  counts: page.counts,
  drafts: (extra?.drafts ?? page.drafts).map((draft) => draft.postingSlug),
  items: page.items.map((item) => item.applicationId),
  page: page.page,
  pageCount: page.pageCount,
  size: page.size,
  total: page.total,
});

describe("student applications page", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("paginates and counts every tab in SQL with parity to the full list", async () => {
    await withTestDatabase(
      async (suite) => {
        const { actor } = await seedScenario(suite.db);

        const [fullItems, fullDrafts] = await Promise.all([
          suite.run(listStudentApplications({ actor })),
          suite.run(listStudentApplicationDrafts({ actor })),
        ]);

        const expectedCounts = {
          ...countsFor(fullItems),
          drafts: fullDrafts.length,
        };

        expect({
          drafts: fullDrafts.length,
          items: fullItems.length,
        }).toStrictEqual({
          drafts: draftCount,
          items: applicationCount,
        });

        const tabs = [
          "all",
          "active",
          "history",
          "interviews",
          "offers",
        ] as const;

        const tabChecks = await Promise.all(
          tabs.map(async (tab) => {
            const expected = filterItems(fullItems, tab);

            const expectedPageCount = Math.max(
              1,
              Math.ceil(expected.length / 7)
            );

            const [page, secondPage, lastPage] = await Promise.all([
              suite.run(
                getStudentApplicationsPage({ actor, page: 1, size: 7, tab })
              ),
              suite.run(
                getStudentApplicationsPage({ actor, page: 2, size: 7, tab })
              ),
              suite.run(
                getStudentApplicationsPage({ actor, page: 99, size: 7, tab })
              ),
            ]);

            return {
              actual: {
                first: pageSnapshot(page),
                last: pageSnapshot(lastPage),
                second: pageSnapshot(secondPage),
              },
              expected: {
                first: {
                  counts: expectedCounts,
                  drafts: [],
                  items: expected.slice(0, 7).map((item) => item.applicationId),
                  page: 1,
                  pageCount: expectedPageCount,
                  size: 7,
                  total: expected.length,
                },
                last: {
                  counts: expectedCounts,
                  drafts: [],
                  items: expected
                    .slice((expectedPageCount - 1) * 7)
                    .map((item) => item.applicationId),
                  page: expectedPageCount,
                  pageCount: expectedPageCount,
                  size: 7,
                  total: expected.length,
                },
                second: {
                  counts: expectedCounts,
                  drafts: [],
                  items: expected
                    .slice(
                      (Math.min(2, expectedPageCount) - 1) * 7,
                      Math.min(2, expectedPageCount) * 7
                    )
                    .map((item) => item.applicationId),
                  page: Math.min(2, expectedPageCount),
                  pageCount: expectedPageCount,
                  size: 7,
                  total: expected.length,
                },
              },
            };
          })
        );

        expect(tabChecks.map((check) => check.actual)).toStrictEqual(
          tabChecks.map((check) => ({
            first: check.expected.first,
            last: check.expected.last,
            second: check.expected.second,
          }))
        );

        const [firstAllPage, firstDraftsPage, secondDraftsPage] =
          await Promise.all([
            suite.run(
              getStudentApplicationsPage({
                actor,
                page: 0,
                size: 10,
                tab: "all",
              })
            ),
            suite.run(
              getStudentApplicationsPage({
                actor,
                page: 1,
                size: 2,
                tab: "drafts",
              })
            ),
            suite.run(
              getStudentApplicationsPage({
                actor,
                page: 2,
                size: 2,
                tab: "drafts",
              })
            ),
          ]);

        expect({
          all: firstAllPage.items.map((item) => item.applicationId),
          draftFirst: {
            counts: firstDraftsPage.counts,
            drafts: firstDraftsPage.drafts.map((draft) => draft.postingSlug),
            items: firstDraftsPage.items,
            page: firstDraftsPage.page,
            pageCount: firstDraftsPage.pageCount,
            total: firstDraftsPage.total,
          },
          draftSecond: secondDraftsPage.drafts.map(
            (draft) => draft.postingSlug
          ),
        }).toStrictEqual({
          all: fullItems.slice(0, 10).map((item) => item.applicationId),
          draftFirst: {
            counts: expectedCounts,
            drafts: fullDrafts.slice(0, 2).map((draft) => draft.postingSlug),
            items: [],
            page: 1,
            pageCount: 3,
            total: draftCount,
          },
          draftSecond: fullDrafts.slice(2, 4).map((draft) => draft.postingSlug),
        });
      },
      { isolation: "truncate" }
    );
  });
});
