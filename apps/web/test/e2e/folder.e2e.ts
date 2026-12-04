import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { baseURL } from "./env";
import { expectHeading } from "./journeys";
import { actAs } from "./session";

const pdf = (name: string) => ({
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
  ),
  mimeType: "application/pdf",
  name,
});

const uploadFolder = async (page: Page) => {
  await page
    .locator('input[name="companyAcceptance"]')
    .setInputFiles(pdf("acceptance.pdf"));
  await page.locator('input[name="memorandum"]').setInputFiles(pdf("moa.pdf"));
  await page
    .locator('input[name="statementOfCoResponsibility"]')
    .setInputFiles(pdf("scr.pdf"));
};

test("the outside checklist keeps valid work and sends one receipt on a phone", async ({
  page,
}) => {
  await actAs(page, fixtures().students.omar.email);
  await page.setViewportSize({ height: 800, width: 320 });
  await page.goto("/student/placement");
  await expectHeading(page, "Initial folder");

  await expect(
    page.getByRole("radio", { name: /Outside company/u })
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: /Catalyst offer/u })
  ).toBeDisabled();
  await expect(page.getByText(/No accepted offer yet/u)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Choose a file", exact: true })
  ).toHaveCount(3);

  await page.getByLabel("Outside company name").fill("Mabini Trading");
  await page
    .locator('input[name="companyAcceptance"]')
    .setInputFiles(pdf("acceptance.pdf"));
  await page.getByRole("button", { name: "Send the full folder" }).click();

  await expect(
    page.getByText("Check the marked fields. Your other entries stay.")
  ).toBeVisible();
  await expect(
    page.getByText("Enter the outside company address.")
  ).toBeVisible();
  await expect(page.getByText("Choose the sealed MOA.")).toBeVisible();
  await expect(page.getByText("Choose the sealed SCR.")).toBeVisible();
  await expect(
    page.getByText("Choose the signed company acceptance form.")
  ).toHaveCount(0);
  await expect(page.getByText("acceptance.pdf")).toBeVisible();
  await expect(page.getByLabel("Outside company name")).toHaveValue(
    "Mabini Trading"
  );

  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
  ).toBe(false);

  await page.getByLabel("Outside company name").focus();
  await expect(page.getByLabel("Outside company name")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Outside company address")).toBeFocused();

  await page
    .getByLabel("Outside company address")
    .fill("9 Mabini Street, Cebu City");
  await page.locator('input[name="memorandum"]').setInputFiles(pdf("moa.pdf"));
  await page
    .locator('input[name="statementOfCoResponsibility"]')
    .setInputFiles(pdf("scr.pdf"));
  await page.getByRole("button", { name: "Send the full folder" }).click();

  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(page.getByText("Mabini Trading", { exact: true })).toBeVisible();

  await expect(page.getByText("acceptance.pdf").first()).toBeVisible();
  await expect(page.getByText("moa.pdf").first()).toBeVisible();
  await expect(page.getByText("scr.pdf").first()).toBeVisible();
  await expect(page.getByText("Elena Ramos")).toBeVisible();
  await expect(
    page.getByText("Do not start OJT yet", { exact: true })
  ).toBeVisible();
});

test("a lost reply waits for a check, and a repeat send keeps the receipt", async ({
  page,
}) => {
  await actAs(page, fixtures().students.jose.email);
  await page.goto("/student/placement");
  await expectHeading(page, "Initial folder");

  await expect(
    page.getByRole("radio", { name: /Catalyst offer/u })
  ).toBeChecked();
  await expect(page.getByText(fixtures().company.name).first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open the template" })
  ).toHaveCount(3);

  await uploadFolder(page);
  await expect(page.getByText("acceptance.pdf")).toBeVisible();
  await expect(page.getByText("moa.pdf")).toBeVisible();
  await expect(page.getByText("scr.pdf")).toBeVisible();

  let sent = false;
  await page.route(
    (url) => url.pathname === "/student/placement" && url.search === "?/submit",
    async (route) => {
      if (sent) {
        await route.continue();

        return;
      }

      sent = true;
      await route.fetch();
      await route.abort("failed");
    }
  );

  await page.getByRole("button", { name: "Send the full folder" }).click();
  await expect(
    page.getByText("The send result is unknown", { exact: true })
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Send the full folder" })
  ).toBeDisabled();

  await page.getByRole("link", { name: "Check the send" }).click();
  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Do not start OJT yet", { exact: true })
  ).toBeVisible();
  await expect(page.getByText("Elena Ramos")).toBeVisible();
  await expect(page.getByText("acceptance.pdf").first()).toBeVisible();
  await expect(page.getByText("moa.pdf").first()).toBeVisible();
  await expect(page.getByText("scr.pdf").first()).toBeVisible();
  await expect(page.getByText("Revision 1").first()).toBeVisible();

  const received = page.getByText("Received", { exact: true });
  const firstTime = await received.locator("..").locator("dd").textContent();

  const repeat = await page.request.post(
    `${baseURL}/student/placement?/submit`,
    {
      form: { route: "portal" },
      headers: {
        accept: "application/json",
        origin: baseURL,
        "x-sveltekit-action": "true",
      },
    }
  );

  expect(repeat.ok()).toBe(true);
  await page.reload();
  await expect(page.getByText("Send receipt", { exact: true })).toBeVisible();
  await expect(page.getByText("Revision 1").first()).toBeVisible();

  const secondTime = await page
    .getByText("Received", { exact: true })
    .locator("..")
    .locator("dd")
    .textContent();

  expect(secondTime).toBe(firstTime);
});
