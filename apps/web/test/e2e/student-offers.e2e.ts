import { createPrismaClient } from "@catalyst-v2/db";
import type { Locator, Page } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import { e2eDatabaseUrl, guardE2eDatabase } from "./env";
import { actAs } from "./session";
import { expect, test } from "./test";

const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
);

const updateOfferStatus = async (
  offerId: string,
  status: "expired" | "open"
) => {
  const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());
  const db = createPrismaClient({ DATABASE_URL: databaseUrl });

  try {
    await db.offer.update({ data: { status }, where: { id: offerId } });
  } finally {
    await db.$disconnect();
  }
};

const contrastRatio = async (locator: Locator) =>
  await locator.evaluate((element) => {
    const weights = [0.2126, 0.7152, 0.0722];

    const luminance = (parts: number[]) => {
      let total = 0;

      for (const [index, value] of parts.slice(0, 3).entries()) {
        const scaled = value / 255;

        const linear =
          scaled <= 0.03928
            ? scaled / 12.92
            : ((scaled + 0.055) / 1.055) ** 2.4;

        total += (weights[index] ?? 0) * linear;
      }

      return total;
    };

    const textParts =
      getComputedStyle(element)
        .color.match(/[\d.]+/gu)
        ?.map(Number) ?? [];

    const text = [
      textParts[0] ?? 0,
      textParts[1] ?? 0,
      textParts[2] ?? 0,
      textParts[3] ?? 1,
    ];

    let current: Element | null = element;
    let background = [255, 255, 255, 1];

    while (current) {
      const parts =
        getComputedStyle(current)
          .backgroundColor.match(/[\d.]+/gu)
          ?.map(Number) ?? [];

      const colour: [number, number, number, number] = [
        parts[0] ?? 0,
        parts[1] ?? 0,
        parts[2] ?? 0,
        parts[3] ?? 1,
      ];

      if (colour[3] > 0) {
        background = colour;
        break;
      }

      current = current.parentElement;
    }

    const lighter = Math.max(luminance(text), luminance(background));
    const darker = Math.min(luminance(text), luminance(background));

    return (lighter + 0.05) / (darker + 0.05);
  });

const overflowOf = async (page: Page) =>
  await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );

const signInAs = async (page: Page, email: string) => {
  await actAs(page, email);
};

test.describe("the student offer journey", () => {
  test("the posting list shows the company, place, deadline, and eligibility", async ({
    page,
  }) => {
    await signInAs(page, fixtures().studentOffers.nina.email);
    await page.goto("/student/postings");

    const row = page.getByRole("link", { name: "Data Analyst Intern" }).first();

    await expect(
      page.getByText("Data Analyst Intern", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByText("Horizon Labs").first()).toBeVisible();
    await expect(row.getByText("Makati City")).toBeVisible();
    await row.click();
    await expect(page.getByText("Apply by", { exact: true })).toBeVisible();

    const preview = page.getByRole("complementary", {
      name: "Posting preview",
    });

    await expect(preview.getByText("Eligible to apply")).toBeVisible();
    await expect(preview.getByText(/Open to year 4/u)).toBeVisible();
  });

  test("the list tells no search match from no open posting", async ({
    page,
  }) => {
    await signInAs(page, fixtures().studentOffers.nina.email);
    await page.goto("/student/postings?search=zzz-no-match");

    await expect(
      page.getByText("No posting matches your search", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Clear the search" }).first()
    ).toBeVisible();
    await expect(
      page.getByText("No open posting", { exact: true })
    ).toHaveCount(0);

    await signInAs(page, fixtures().studentOffers.noa.email);
    await page.goto("/student/postings");

    await expect(
      page.getByText("No open posting", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("No posting matches your search", { exact: true })
    ).toHaveCount(0);
  });

  test("the apply sends a receipt, keeps the search, and confirms a withdrawal", async ({
    page,
  }) => {
    const { nina } = fixtures().studentOffers;
    await signInAs(page, nina.email);
    await page.goto("/student/postings?search=Data");

    await expect(
      page.getByText("Data Analyst Intern", { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByText("QA Tester Intern", { exact: true })
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Data Analyst Intern" }).click();
    await page.getByRole("link", { name: "Open full posting" }).click();
    await expect(
      page.getByRole("link", { name: "Back to Find a company" })
    ).toHaveAttribute("href", "/student/postings?search=Data");

    await page.setInputFiles("#apply-resume", {
      buffer: pdf,
      mimeType: "application/pdf",
      name: "nina-resume.pdf",
    });
    await page.setInputFiles("#apply-endorsement", {
      buffer: pdf,
      mimeType: "application/pdf",
      name: "nina-endorsement.pdf",
    });
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Send the application" }).click();

    await page.waitForURL(
      (url) =>
        url.pathname.startsWith("/student/applications/") &&
        url.searchParams.get("receipt") === "1" &&
        url.searchParams.get("search") === "Data"
    );
    await expect(
      page.getByText("Application received", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Application receipt", { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/Next: The company/u)).toBeVisible();
    await expect(page.getByText("Resume attached")).toBeVisible();
    await expect(page.getByText("Endorsement letter attached")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to the applications" })
    ).toHaveAttribute("href", "/student/applications?search=Data");

    await page
      .getByRole("button", { name: "Withdraw the application" })
      .click();
    const withdraw = page.getByRole("alertdialog");
    await expect(withdraw).toContainText("Withdraw this application?");
    await expect(
      withdraw.getByRole("button", { name: "Withdraw the application" })
    ).toBeDisabled();
    await expect(withdraw.getByRole("status")).toHaveText(
      "Enter a reason to continue."
    );
    await withdraw.getByRole("textbox").fill("I accepted another posting.");
    await withdraw
      .getByRole("button", { name: "Withdraw the application" })
      .click();

    await expect(
      page.getByText("Application withdrawn. The employer is told.").last()
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Withdraw the application" })
    ).toHaveCount(0);
  });

  test("the offer confirm accepts into the folder step and denies a start", async ({
    page,
  }) => {
    const { nina } = fixtures().studentOffers;
    await signInAs(page, nina.email);
    await page.goto(
      `/student/applications/${nina.offerApplicationId}?search=QA`
    );

    await expect(page.getByText(/Next: You/u)).toBeVisible();
    await page.getByRole("button", { name: "Accept the offer" }).click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Accept this offer?");
    await expect(dialog).toContainText("Horizon Labs");
    await expect(dialog).toContainText("QA Tester Intern");
    await expect(dialog).toContainText("does not clear you to start");

    await page.evaluate(() => {
      Object.assign(window, { e2eMarker: "kept" });
    });
    await dialog.getByRole("button", { name: "Accept the offer" }).click();

    expect(
      await page.evaluate(() =>
        "e2eMarker" in window ? window.e2eMarker : null
      )
    ).toBe("kept");
    await expect(
      page.getByText("Offer accepted. The employer is told.").last()
    ).toBeVisible();
    await expect(
      page.getByText(
        "Your OJT Adviser checks the initial folder. An accepted offer is not clearance to start OJT.",
        { exact: true }
      )
    ).toBeVisible();
    const folder = page.getByRole("link", { name: "Open the initial folder" });
    await expect(folder).toHaveAttribute("href", "/student/placement");
    await expect(page.getByRole("button", { name: /start/iu })).toHaveCount(0);

    await folder.click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Initial folder" })
    ).toBeVisible();
  });

  test("the offer keeps keyboard focus and AA contrast", async ({ page }) => {
    const { nina } = fixtures().studentOffers;
    await signInAs(page, nina.email);

    await page.goto(`/student/applications/${nina.offerApplicationId}`);
    await expect(
      page.getByText("Application receipt", { exact: true })
    ).toBeVisible();

    const receipt = page.getByText("Application receipt", { exact: true });

    const next = page
      .getByRole("region", { name: /Next:/u })
      .locator("p")
      .first();

    await expect(next).toBeVisible();

    const ratios = await Promise.all(
      [receipt, next].map(async (item) => await contrastRatio(item))
    );

    for (const ratio of ratios) {
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }

    await signInAs(page, fixtures().studentOffers.noa.email);
    await page.goto(
      `/student/applications/${fixtures().studentOffers.noa.offerApplicationId}`
    );
    await expect(page.getByText(/Next: You/u)).toBeVisible();

    const accept = page.getByRole("button", { name: "Accept the offer" });
    await accept.focus();
    await expect(accept).toBeFocused();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(accept).toBeFocused();
  });

  test("a stale offer answer is refused and the page reloads the state", async ({
    page,
  }) => {
    const { noa } = fixtures().studentOffers;
    await signInAs(page, noa.email);
    await page.goto(`/student/applications/${noa.offerApplicationId}`);
    await expect(page.getByText(/Next: You/u)).toBeVisible();

    await updateOfferStatus(noa.offerId, "expired");

    try {
      await page.getByRole("button", { name: "Accept the offer" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Accept the offer" })
        .click();

      await expect(
        page
          .getByRole("alert")
          .getByText("The offer was not accepted. The offer expired.")
      ).toBeVisible();
      await expect(
        page.getByText("Offer Expired", { exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Accept the offer" })
      ).toHaveCount(0);
    } finally {
      await updateOfferStatus(noa.offerId, "open");
    }
  });

  test("the offer confirm declines and names the company", async ({ page }) => {
    const { noa } = fixtures().studentOffers;
    await signInAs(page, noa.email);
    await page.goto(`/student/applications/${noa.offerApplicationId}`);
    await expect(page.getByText(/Next: You/u)).toBeVisible();

    await page.getByRole("button", { name: "Decline the offer" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Decline this offer?");
    await expect(dialog).toContainText("Horizon Labs");
    await expect(dialog).toContainText("QA Tester Intern");
    await expect(dialog).toContainText("company sees your answer");
    await dialog.getByRole("button", { name: "Decline the offer" }).click();

    await expect(
      page.getByText("Offer declined. The employer is told.").last()
    ).toBeVisible();
    await expect(
      page.getByText("Offer Declined", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Decline the offer" })
    ).toHaveCount(0);
  });

  test("the posting and offer screens fit a phone and keep 44 pixel targets", async ({
    page,
  }) => {
    const { nina } = fixtures().studentOffers;
    await signInAs(page, nina.email);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/student/postings");
    expect(await overflowOf(page)).toBeLessThanOrEqual(1);
    const open = page.getByRole("link", { name: /Intern/u }).first();
    const openBox = await open.boundingBox();
    expect(openBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.goto(`/student/applications/${nina.offerApplicationId}`);
    expect(await overflowOf(page)).toBeLessThanOrEqual(1);
    const folder = page.getByRole("link", { name: "Open the initial folder" });
    const folderBox = await folder.boundingBox();
    expect(folderBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/student/postings");
    expect(await overflowOf(page)).toBeLessThanOrEqual(1);
  });
});
