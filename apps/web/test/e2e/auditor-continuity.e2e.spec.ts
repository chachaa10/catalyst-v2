import { randomUUID } from "node:crypto";

import { createPrismaClient } from "@catalyst-v2/db";
import { expect, test } from "@playwright/test";

import { all } from "../orm-client";
import { gotoSettled, signInAsAdmin, signInWithMfa } from "./admin.fixture";
import { seedAuditorContinuityFixture } from "./auditor-continuity.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

const url = guardE2eDatabase(e2eDatabaseUrl());

const tag = () => randomUUID().slice(0, 8);

const searchStaff = async (
  page: import("@playwright/test").Page,
  email: string
) => {
  const search = page.getByLabel(
    "Search by name, email, role, or state (optional)",
    { exact: true }
  );

  await search.fill(email);
  await search.press("Enter");
  await page.waitForURL(
    (target) => target.searchParams.get("search") === email
  );
  await page.waitForLoadState("networkidle");
};

test.describe("Auditor continuity", () => {
  test.describe.configure({ mode: "serial" });

  test("admin sees minimal assignment fields and reassigns an open request", async ({
    page,
  }) => {
    const seeded = await seedAuditorContinuityFixture(url);
    const db = createPrismaClient({ DATABASE_URL: url });
    const suffix = tag();
    const companyName = `Minimal Assignment ${suffix}`;
    const reference = `ASSIGN-${suffix}`;

    try {
      await db.orm.public.VerificationRequest.create({
        applicantId: seeded.student.id,
        activityAt: new Date(),
        city: "City",
        companyName,
        duplicates: [],
        industry: "Technology",
        institutionId: seeded.seeded.institution.id,
        kind: "registration",
        missing: ["business"],
        organizationType: "Private",
        ownerId: seeded.leaving.user.id,
        province: "Province",
        reference,
        status: "reviewing",
        submittedAt: new Date(),
      });
      await db.orm.public.VerificationEvent.create({
        action: "note",
        actorId: seeded.leaving.user.id,
        ownerId: seeded.leaving.user.id,
        reference,
        text: "Secret internal note for admin leak check",
      });
      await db.close();

      await signInAsAdmin(page);
      await gotoSettled(page, "/admin/verification");
      await page.waitForLoadState("networkidle");

      const article = page.getByRole("article", {
        name: `Verification request for ${companyName}`,
        exact: true,
      });

      await expect(article).toBeVisible();
      await expect(
        article.getByRole("heading", { name: companyName, exact: true })
      ).toBeVisible();
      await expect(article).toContainText("Under review");
      await expect(article).toContainText("Assigned Auditor: Leaving Auditor");
      await expect(article).not.toContainText("Secret internal note");
      await expect(article).not.toContainText(seeded.student.email);
      await expect(article).not.toContainText(reference);
      await expect(
        page.getByRole("button", { name: "Approve", exact: true })
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Reject", exact: true })
      ).toHaveCount(0);

      await article
        .getByRole("combobox", {
          name: `New Company Auditor for ${companyName}`,
          exact: true,
        })
        .click();
      await page
        .getByRole("option", { name: "Remaining Auditor", exact: true })
        .click();
      await article
        .getByRole("button", { name: "Reassign request", exact: true })
        .click();
      await page.waitForLoadState("networkidle");

      await expect(
        page.getByText(`${companyName} reassigned to Remaining Auditor.`, {
          exact: false,
        })
      ).toBeVisible();
      await expect(article).toContainText(
        "Assigned Auditor: Remaining Auditor"
      );

      const stored =
        await db.orm.public.VerificationRequest.where(all()).firstOrThrow();

      expect(stored.ownerId).toBe(seeded.remaining.user.id);
    } finally {
      await db.close();
    }
  });

  test("admin deactivation revokes sessions and returns unfinished work to the shared queue", async ({
    browser,
    page,
  }) => {
    const seeded = await seedAuditorContinuityFixture(url);
    const db = createPrismaClient({ DATABASE_URL: url });
    const suffix = tag();
    const companyName = `Returned Work ${suffix}`;
    const reference = `RETURN-${suffix}`;

    try {
      await db.orm.public.VerificationRequest.create({
        applicantId: seeded.student.id,
        activityAt: new Date(),
        city: "City",
        companyName,
        duplicates: [],
        industry: "Technology",
        institutionId: seeded.seeded.institution.id,
        kind: "registration",
        missing: [],
        organizationType: "Private",
        ownerId: seeded.leaving.user.id,
        province: "Province",
        reference,
        status: "reviewing",
        submittedAt: new Date(),
      });
      await db.orm.public.Session.create({
        expiresAt: new Date(Date.now() + 86_400_000),
        token: `continuity-session-${suffix}`,
        userId: seeded.leaving.user.id,
      });
      await db.close();

      await signInAsAdmin(page);
      await gotoSettled(page, "/admin/staff");
      await page.waitForLoadState("networkidle");
      await searchStaff(page, seeded.leaving.credentials.email);

      const row = page
        .getByRole("row")
        .filter({ hasText: seeded.leaving.credentials.email })
        .first();

      await row
        .getByRole("button", { name: "Deactivate", exact: true })
        .click();
      const dialog = page.getByRole("dialog");

      await expect(dialog).toBeVisible();
      await dialog
        .getByLabel("Reason", { exact: true })
        .fill("Auditor left the school for a new role.");
      await dialog
        .getByRole("button", { name: "Deactivate", exact: true })
        .click();
      await page.waitForURL("**/admin/staff");
      await page.waitForLoadState("networkidle");
      await searchStaff(page, seeded.leaving.credentials.email);
      await expect(
        page
          .getByRole("row")
          .filter({ hasText: seeded.leaving.credentials.email })
          .first()
      ).toContainText("Deactivated");

      const storedUser = await db.orm.public.User.where({
        id: seeded.leaving.user.id,
      }).firstOrThrow();

      const storedRequest =
        await db.orm.public.VerificationRequest.where(all()).firstOrThrow();

      const sessions = await db.orm.public.Session.where({
        userId: seeded.leaving.user.id,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const adminNotice = await db.orm.public.Notification.where({
        recipientId: seeded.admin.id,
        title: "Company Auditor deactivated",
      })
        .orderBy((x) => x.id.desc())
        .first();

      expect({
        banned: storedUser.banned,
        ownerId: storedRequest.ownerId,
        status: storedUser.status,
        requestStatus: storedRequest.status,
        sessions,
      }).toStrictEqual({
        banned: true,
        ownerId: null,
        status: "deactivated",
        requestStatus: "submitted",
        sessions: 0,
      });
      expect(adminNotice?.body).toContain("Leaving Auditor");

      const remainingPage = await browser.newPage();

      try {
        await signInWithMfa(remainingPage, seeded.remaining.credentials);
        await gotoSettled(remainingPage, "/auditor/queue");
        await remainingPage
          .getByRole("link", { name: "Unassigned", exact: true })
          .click();
        await remainingPage.waitForLoadState("networkidle");
        await expect(
          remainingPage.getByRole("article").filter({ hasText: companyName })
        ).toBeVisible();
      } finally {
        await remainingPage.close();
      }
    } finally {
      await db.close();
    }
  });

  test("admin cannot deactivate the last active Auditor from the staff screen", async ({
    page,
  }) => {
    const seeded = await seedAuditorContinuityFixture(url);
    const db = createPrismaClient({ DATABASE_URL: url });

    const otherAuditors = await db.orm.public.User.where({
      archivedAt: null,
      banned: false,
    })
      .where((x) => x.id.neq(seeded.leaving.user.id))
      .where({ role: "auditor", status: "active" })
      .select("id")
      .all();

    const otherIds = otherAuditors.map((user) => user.id);
    const suffix = tag();
    const reference = `BLOCKED-${suffix}`;

    try {
      await db.orm.public.User.where({
        id: seeded.leaving.user.id,
      }).updateFirst({ banned: false, status: "active" });
      await db.orm.public.User.where((x) => x.id.in(otherIds)).updateAndCount({
        banned: true,
        status: "deactivated",
      });
      await db.orm.public.VerificationRequest.create({
        applicantId: seeded.student.id,
        activityAt: new Date(),
        city: "City",
        companyName: `Blocked Deactivation ${suffix}`,
        duplicates: [],
        industry: "Technology",
        institutionId: seeded.seeded.institution.id,
        kind: "registration",
        missing: [],
        organizationType: "Private",
        ownerId: seeded.leaving.user.id,
        province: "Province",
        reference,
        status: "reviewing",
        submittedAt: new Date(),
      });

      await signInAsAdmin(page);
      await gotoSettled(page, "/admin/staff");
      await page.waitForLoadState("networkidle");
      await searchStaff(page, seeded.leaving.credentials.email);

      const row = page
        .getByRole("row")
        .filter({ hasText: seeded.leaving.credentials.email })
        .first();

      await row
        .getByRole("button", { name: "Deactivate", exact: true })
        .click();
      const dialog = page.getByRole("dialog");

      await dialog
        .getByLabel("Reason", { exact: true })
        .fill("Attempting to deactivate the only active Auditor.");
      await dialog
        .getByRole("button", { name: "Deactivate", exact: true })
        .click();
      await expect(
        page.getByText("You cannot deactivate the last active auditor.", {
          exact: true,
        })
      ).toBeVisible();

      const storedUser = await db.orm.public.User.where({
        id: seeded.leaving.user.id,
      }).firstOrThrow();

      const storedRequest =
        await db.orm.public.VerificationRequest.where(all()).firstOrThrow();

      expect({
        banned: storedUser.banned,
        ownerId: storedRequest.ownerId,
        status: storedUser.status,
      }).toStrictEqual({
        banned: false,
        ownerId: seeded.leaving.user.id,
        status: "active",
      });
    } finally {
      await db.orm.public.User.where((x) => x.id.in(otherIds)).updateAndCount({
        banned: false,
        status: "active",
      });
      await db.close();
    }
  });
});
