import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

const dateInTerm = async (input: Locator, offset: number) => {
  const day = new Date(`${await input.getAttribute("min")}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + offset);

  return day.toISOString().slice(0, 10);
};

const calendarPath = "/admin/holidays/calendar";
const holidaysPath = "/admin/holidays";

test("holiday writes are optimistic, reconcile and keep unchanged outcomes quiet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  const requests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;

    if (path === calendarPath || path.endsWith("/__data.json")) {
      requests.push(path);
    }
  });
  await page.goto(holidaysPath);
  const group = page.getByRole("region", { name: "Add a date" });
  await expect(group).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(group).toHaveCSS("background-color", "rgb(21, 31, 46)");
  const date = group.getByLabel("Date");
  const name = group.getByLabel("Name");
  const row = page.getByRole("row").filter({ hasText: "Keyboard holiday" });
  const day = await dateInTerm(date, 5);
  const release = Promise.withResolvers<undefined>();
  await page.route(
    /\/admin\/holidays\?\/add$/u,
    async (route) => {
      await release.promise;
      await route.continue();
    },
    { times: 1 }
  );

  await date.fill(day);
  await name.fill("  Keyboard holiday  ");
  await name.press("Tab");
  const submit = group.getByRole("button", { name: "Add a date" });
  await expect(submit).toBeFocused();
  await submit.press("Enter");
  await expect(row).toBeVisible();
  await expect(group.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toHaveCount(0);
  expect(requests).toEqual([]);
  release.resolve(undefined);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toBeVisible();
  await expect(row).toContainText("Keyboard holiday");
  expect(requests).toEqual([calendarPath]);

  await date.fill(day);
  await name.fill("Keyboard holiday");
  await name.press("Enter");
  await expect(
    page.getByText("That holiday is already saved. No changes made.")
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toHaveCount(0);
  expect(requests).toEqual([calendarPath]);

  const fail = Promise.withResolvers<undefined>();
  await page.route(
    /\/admin\/holidays\?\/remove$/u,
    async (route) => {
      await fail.promise;
      await route.abort();
    },
    { times: 1 }
  );
  await row.getByRole("button", { name: "Remove" }).press("Enter");
  await expect(row).toHaveCount(0);
  fail.resolve(undefined);
  await expect(page.getByRole("alert")).toContainText(
    "Could not confirm the holiday change."
  );
  await expect(row).toBeVisible();
  expect(requests).toEqual([calendarPath]);

  await row.getByRole("button", { name: "Remove" }).press("Enter");
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(requests).toEqual([calendarPath, calendarPath]);
  await page.getByRole("button", { name: "Undo", exact: true }).press("Enter");
  await expect(row).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toBeVisible();
  expect(requests).toEqual([calendarPath, calendarPath, calendarPath]);

  const previous = requests.filter((path) => path === calendarPath).length;
  await page.getByRole("link", { name: "Back to terms" }).click();
  await expect(page).toHaveURL(/\/admin\/terms$/u);
  await page.goBack();
  await expect(page).toHaveURL(holidaysPath);
  await expect(row).toBeVisible();
  expect(requests.filter((path) => path === calendarPath)).toHaveLength(
    previous
  );
});

test.describe("holidays without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("shows server validation, keeps entries and accepts a native post", async ({
    page,
  }) => {
    await page.goto(holidaysPath);
    const group = page.getByRole("region", { name: "Add a date" });
    const date = group.getByLabel("Date");
    const name = group.getByLabel("Name");
    const day = await dateInTerm(date, 6);
    await date.fill(day);
    await name.press("Enter");
    await expect(group.getByText("Enter the holiday name.")).toBeVisible();
    await expect(date).toHaveValue(day);
    await name.fill("Native holiday");
    await name.press("Enter");
    await expect(
      page.getByText("Holiday added.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("row").filter({ hasText: "Native holiday" })
    ).toBeVisible();
  });
});
