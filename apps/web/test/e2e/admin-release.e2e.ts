import type { APIRequestContext, Page } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { baseURL } from "./env";
import { expectHeading } from "./journeys";
import { expect, test } from "./test";

test.describe("the admin screens", () => {
  test("the OJT report filters by program and offers the CSV", async ({
    page,
  }) => {
    await page.goto("/admin/reports");
    await expectHeading(page, "OJT report");

    await expect(page.getByRole("link", { name: /CSV/iu })).toBeVisible();

    const program = page.locator("select").first();
    await expect(program).toBeVisible();
    await program.selectOption({ index: 1 });
    const selectedProgram = await program.inputValue();
    await page
      .getByRole("button", { name: /apply|filter|show/iu })
      .first()
      .click();

    await expectHeading(page, "OJT report");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("program"))
      .toBe(selectedProgram);
  });

  test("the students roster lists the seeded students", async ({ page }) => {
    await page.goto("/admin/students");
    await expectHeading(page, "Students");

    await expect(page.getByText("20260001").first()).toBeVisible();
    await expect(page.getByText("20260006").first()).toBeVisible();
  });

  test("the company screen shows the seeded company record", async ({
    page,
  }) => {
    await page.goto(`/admin/companies/${fixtures().company.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: fixtures().company.name })
    ).toBeVisible();
  });
});

test.describe("admin report filters without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the native GET filter keeps the selected program", async ({ page }) => {
    await page.goto("/admin/reports");
    await expectHeading(page, "OJT report", { hydrated: false });

    const program = page.getByLabel("Program", { exact: true });
    await program.selectOption({ index: 1 });
    const selectedProgram = await program.inputValue();
    await page.getByRole("button", { name: "Apply filters" }).click();

    await expect(page).toHaveURL(/program=/u);
    expect(new URL(page.url()).searchParams.get("program")).toBe(
      selectedProgram
    );
    await expectHeading(page, "OJT report", { hydrated: false });
  });
});

test.describe("the admin release actions", () => {
  test("the daily job action reports what it ran", async ({ page }) => {
    const answer = await page.request.post("/admin?/runJobs", {
      form: {},
      headers: { origin: baseURL },
      maxRedirects: 0,
    });

    expect(answer.status()).toBe(200);
    expect(await answer.text()).toContain("Expired");
  });

  test("the handover action moves the placement", async ({ page }) => {
    const placementId = fixtures().litoPlacement.id;
    await page.goto(`/admin/placements/${placementId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Placement"
    );

    const options = page.locator("#handover-adviser option");
    const count = await options.count();
    expect(count).toBeGreaterThan(2);
    const adviserId = await options.nth(2).getAttribute("value");
    expect(adviserId).toBeTruthy();

    const answer = await page.request.post(
      `/admin/placements/${placementId}?/reassign`,
      {
        form: {
          adviserId: adviserId ?? "",
          placementId,
          reason: "The adviser left the school.",
        },
        headers: { origin: baseURL },
        maxRedirects: 0,
      }
    );

    expect(answer.status()).toBe(200);
    expect(await answer.text()).toContain("Placement handed");
  });
});

const groupPath = "/admin/permissions?view=resource:invitation";
const groupApiPath = "/admin/permissions/group";
const savePath = /\/admin\/permissions\?.*\/save/u;
const studentRead = "student:invitation:read";

const checkedCells = async (page: Page) =>
  await page.locator('input[name="cells"]').evaluateAll((nodes) =>
    nodes
      .filter(
        (node): node is HTMLInputElement => node instanceof HTMLInputElement
      )
      .filter((node) => node.checked)
      .map((node) => node.value)
  );

const confirmMatrixSave = async (page: Page) => {
  const dialog = page.getByRole("dialog", {
    name: "Confirm permission changes",
  });

  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save changes" }).click();
};

const postGroup = async (
  request: APIRequestContext,
  assignment: string,
  cells: string[]
) => {
  const body = new URLSearchParams({
    assignment,
    group: "resource:invitation",
  });

  for (const key of cells) {
    body.append("cells", key);
  }

  return await request.post("/admin/permissions?/save", {
    data: body.toString(),
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
      origin: baseURL,
      "x-sveltekit-action": "true",
    },
  });
};

test.describe("the permission matrix group", () => {
  test("loads one group, keeps pending edits, and uses card surfaces", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/admin/permissions");
    await expectHeading(page, "Permission matrix");

    const group = page.getByRole("region", { name: "Resource: Account" });
    await expect(group).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
    });
    await expect(group).toHaveCSS("background-color", "rgb(21, 31, 46)");
    await expect(
      group.getByRole("checkbox", { name: "account read for Admin" })
    ).toBeEnabled();
    expect(await page.locator('input[name="cells"]').count()).toBe(125);

    await page.getByLabel("Role or resource").selectOption("role:student");
    await page.getByRole("button", { name: "Show group" }).click();
    await expect(page).toHaveURL(/view=role(?::|%3A)student/u);
    await expectHeading(page, "Permission matrix");

    const student = page.getByRole("checkbox", {
      name: "account read for Student",
    });

    await expect(student).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: "account read for Admin" })
    ).toHaveCount(0);

    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeDisabled();

    await student.uncheck();
    await expect(save).toBeEnabled();
    await page.getByLabel("Role or resource").selectOption("resource:account");
    await page.getByRole("button", { name: "Show group" }).click();
    await expectHeading(page, "Permission matrix");
    await expect(
      page.getByRole("checkbox", { name: "account read for Admin" })
    ).toBeVisible();
    await page.getByLabel("Role or resource").selectOption("role:student");
    await page.getByRole("button", { name: "Show group" }).click();
    await expectHeading(page, "Permission matrix");
    await expect(
      page.getByRole("checkbox", { name: "account read for Student" })
    ).not.toBeChecked();
    await expect(
      page.getByRole("button", { name: "Save changes" })
    ).toBeEnabled();

    await page.getByRole("button", { name: "Discard" }).click();
    await expect(
      page.getByRole("button", { name: "Save changes" })
    ).toBeDisabled();
    await expect(
      page.getByRole("checkbox", { name: "account read for Student" })
    ).toBeChecked();
  });

  test("reconciles a save, rolls back a failure, and skips no-op refetch", async ({
    page,
    request,
  }) => {
    await page.goto(groupPath);
    await expectHeading(page, "Permission matrix");

    const assignment = await page
      .locator('input[name="assignment"]')
      .inputValue();

    const original = await checkedCells(page);

    const target = page.getByRole("checkbox", {
      name: "invitation read for Student",
    });

    try {
      const reads: string[] = [];
      page.on("request", (call) => {
        if (new URL(call.url()).pathname === groupApiPath) {
          reads.push(call.url());
        }
      });

      await expect(target).not.toBeChecked();
      await target.check();
      await expect(
        page.getByRole("button", { name: "Save changes" })
      ).toBeEnabled();

      const release = Promise.withResolvers<undefined>();
      await page.route(
        savePath,
        async (route) => {
          await release.promise;
          await route.continue();
        },
        { times: 1 }
      );
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByRole("dialog")).toContainText(
        "Invitation · Read · Student"
      );
      await confirmMatrixSave(page);
      await expect(target).toBeChecked();
      await expect(
        page.getByRole("button", { name: "Saving..." })
      ).toBeDisabled();
      expect(reads).toEqual([]);
      release.resolve(undefined);
      await expect(page.getByText("Permissions saved.").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Save changes" })
      ).toBeDisabled();
      expect(reads).toHaveLength(1);

      const current = [...original, studentRead];
      const noop = await postGroup(request, assignment, current);
      expect(noop.status()).toBe(200);
      expect(await noop.text()).toContain("unchanged");

      await page.route(
        savePath,
        async (route) => {
          await route.fulfill({
            body: await noop.text(),
            contentType: "application/json",
            status: 200,
          });
        },
        { times: 1 }
      );
      await target.uncheck();
      await page.getByRole("button", { name: "Save changes" }).click();
      await confirmMatrixSave(page);
      await expect(
        page.getByText("No permissions changed.").first()
      ).toBeVisible();
      await expect(target).toBeChecked();
      expect(reads).toHaveLength(1);

      const fail = Promise.withResolvers<undefined>();
      await page.route(
        savePath,
        async (route) => {
          await fail.promise;
          await route.abort();
        },
        { times: 1 }
      );
      await target.uncheck();
      await page.getByRole("button", { name: "Save changes" }).click();
      await confirmMatrixSave(page);
      await expect(target).not.toBeChecked();
      fail.resolve(undefined);
      await expect(page.getByRole("alert")).toContainText(
        "Could not confirm the permission change."
      );
      await expect(target).toBeChecked();
      expect(reads).toHaveLength(1);
    } finally {
      const restore = await postGroup(request, assignment, original);
      expect(restore.status()).toBe(200);
    }
  });
});

test.describe("the permission matrix without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("keeps native checkbox values and reports the saved group", async ({
    page,
    request,
  }) => {
    await page.goto(groupPath);

    const assignment = await page
      .locator('input[name="assignment"]')
      .inputValue();

    const original = await checkedCells(page);

    try {
      const target = page.getByRole("checkbox", {
        name: "invitation read for Student",
      });

      await expect(target).not.toBeChecked();
      await target.check();
      await page.getByRole("button", { name: "Save changes" }).click();
      await expectHeading(page, "Permission matrix", { hydrated: false });
      await expect(page.getByText("Permissions saved.").first()).toBeVisible();
      await expect(target).toBeChecked();
      await expect(page).toHaveURL(/view=resource(?::|%3A)invitation/u);
    } finally {
      const restore = await postGroup(request, assignment, original);
      expect(restore.status()).toBe(200);
    }
  });
});
