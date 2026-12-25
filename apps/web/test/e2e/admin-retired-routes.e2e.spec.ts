import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import {
  OPS_COMPANY_NAME,
  readAdminOperationsRetainedRecords,
  seedAdminOperationsFixture,
} from "./admin-operations.fixture";
import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { createSignedSessionCookie } from "./session.fixture";

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

const adminSessionCookie = async () => {
  const db = createPrismaClient({ DATABASE_URL: databaseUrl });

  try {
    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
      select: { id: true },
    });

    return await createSignedSessionCookie(db, admin.id);
  } finally {
    await db.$disconnect();
  }
};

test("Admin cannot open retired routes or submit placement decisions", async ({
  context,
}) => {
  const { placement } = await seedAdminOperationsFixture(databaseUrl);
  const cookie = await adminSessionCookie();
  await context.addCookies([{ ...cookie, url: baseURL }]);
  const before = await readAdminOperationsRetainedRecords(databaseUrl);
  const raw = { maxRedirects: 0 };

  const companyPage = await context.request.get("/admin/companies", raw);
  expect(companyPage.status()).toBe(200);

  const placementPath = `/admin/placements/${placement.slug}`;

  const paths = [
    "/admin/placements",
    placementPath,
    "/admin/reports",
    "/admin/reports/export",
    "/admin/reports/student-progress",
    "/admin/reports/student-progress/export",
    "/admin/data-requests",
  ];

  await Promise.all(
    paths.map(async (href) => {
      const response = await context.request.get(href, raw);
      expect(response.status(), href).toBe(404);
    })
  );

  const submission = await context.request.post(`${placementPath}?/terminate`, {
    form: { reason: "Retired route check" },
    headers: { origin: baseURL },
    ...raw,
  });

  expect(submission.status()).toBe(404);
  expect(await readAdminOperationsRetainedRecords(databaseUrl)).toStrictEqual(
    before
  );
  expect(before).toStrictEqual({
    company: {
      archivedAt: null,
      registeredName: OPS_COMPANY_NAME,
      status: "verified",
    },
    placement: { endReason: null, endedAt: null, status: "active" },
    timeRecord: { renderedMinutes: 480, status: "approved" },
  });
});
