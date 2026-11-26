/**
 * Issue 37: finish OJT with the PEF and the Narrative Report.
 *
 * The student reads why the PEF is closed or gets the download, the school
 * signature steps, the receipt of the report, and the reason for a return. The
 * adviser reads why an acceptance is closed and names the student and the
 * effect before the commit. Only the adviser of record decides.
 */
import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading } from "./journeys";
import { actAs, adviserEmail, studentEmail } from "./session";

const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
);

const pendingStudentEmail = "e2e.bea@lcc.edu.ph";
const secondAdviserEmail = "e2e.mark@lcc.edu.ph";

/** The WCAG contrast ratio of an element's text against its nearest ground. */
const contrastRatio = (locator: Locator): Promise<number> =>
  locator.evaluate((element) => {
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
    const parse = (value: string): [number, number, number, number] => {
      const parts = value.match(/[\d.]+/gu)?.map(Number) ?? [];
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    // eslint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser
    const channel = (value: number): number => {
      const scaled = value / 255;
      return scaled <= 0.03928
        ? scaled / 12.92
        : ((scaled + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([red, green, blue]: [number, number, number, number]) =>
      0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    const ground = (node: Element | null): [number, number, number, number] => {
      let current = node;
      while (current) {
        const colour = parse(getComputedStyle(current).backgroundColor);
        if (colour[3] > 0) {
          return colour;
        }
        current = current.parentElement;
      }
      return [255, 255, 255, 1];
    };

    const text = parse(getComputedStyle(element).color);
    const background = ground(element);
    const lighter = Math.max(luminance(text), luminance(background));
    const darker = Math.min(luminance(text), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
  });

test.describe("the student finishes OJT", () => {
  test.beforeEach(async ({ page }) => {
    await actAs(page, studentEmail);
  });

  test("the records screen shows the open PEF, the school steps, and the receipt", async ({
    page,
  }) => {
    await page.goto("/student/records");
    await expectHeading(page, "Finish OJT");

    // The card states the recorded minutes beside the confirmed target.
    await expect(
      page.getByText("Recorded 10 h. Program target 10 h.")
    ).toBeVisible();
    // The school signature steps stay beside the form in every state.
    await expect(
      page.getByText(
        "The adviser signs first. Then the supervisor evaluates and signs the same form."
      )
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the PEF" })
    ).toBeVisible();

    // The receipt names the file, the next actor, and the limit of a receipt.
    const receipt = page.getByRole("status").filter({
      hasText: "Receipt: the adviser holds your report",
    });
    await expect(receipt).toBeVisible();
    await expect(receipt).toContainText("narrative.pdf");
    await expect(page.getByText(/Next: your adviser decides\./u)).toBeVisible();
    await expect(
      page.getByText(/A receipt is not an acceptance\./u)
    ).toBeVisible();

    // A report already waits, so the screen offers no second send.
    await expect(
      page.getByRole("button", { name: "Submit the finished report" })
    ).toHaveCount(0);
    await expect(
      page.getByText("A report waits for the adviser.", { exact: false })
    ).toBeVisible();
  });

  test("the closed PEF names the target, keeps the steps, and hides the send", async ({
    page,
  }) => {
    await actAs(page, pendingStudentEmail);
    await page.goto("/student/records");
    await expectHeading(page, "Finish OJT");

    await expect(
      page.getByText("Recorded 0 min. Program target 10 h.")
    ).toBeVisible();
    await expect(page.getByText("The PEF download is closed")).toBeVisible();
    await expect(
      page.getByText("The recorded hours do not reach the program target yet.")
    ).toBeVisible();
    await expect(
      page.getByText(
        "The adviser signs first. Then the supervisor evaluates and signs the same form."
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Submit the finished report" })
    ).toHaveCount(0);
  });

  test("the history keeps the return reason, the file, and the earlier version", async ({
    page,
  }) => {
    await actAs(page, pendingStudentEmail);
    await page.goto("/student/records");

    // The newest revision waits, and the returned revision keeps its reason.
    await expect(page.getByText("Revision 1")).toBeVisible();
    await expect(page.getByText("Revision 2")).toBeVisible();
    await expect(
      page.getByText("Returned for correction").first()
    ).toBeVisible();
    await expect(
      page.getByText(/The signed PEF is missing from the folder\./u)
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the file" })
    ).toHaveCount(2);
  });

  test("the student sends the report once and keeps one receipt", async ({
    page,
  }) => {
    await actAs(page, fixtures().finishOjtSend.email);
    await page.goto("/student/records");
    await page.waitForLoadState("networkidle");
    await expectHeading(page, "Finish OJT");

    // The send is open, and no receipt shows before the send.
    const submit = page.getByRole("button", {
      name: "Submit the finished report",
    });
    await expect(submit).toBeVisible();
    await expect(
      page.getByText("Receipt: the adviser holds your report")
    ).toHaveCount(0);

    await page.getByLabel("Finished OJT Narrative Report").setInputFiles({
      buffer: pdf,
      mimeType: "application/pdf",
      name: "cleo-narrative.pdf",
    });
    await page.getByLabel(/The report holds the initial documents/u).check();
    await submit.click();

    // The receipt names the file, the next actor, and the limit of a receipt.
    const receipt = page.getByRole("status").filter({
      hasText: "Receipt: the adviser holds your report",
    });
    await expect(receipt).toContainText("Received cleo-narrative.pdf");
    await expect(receipt).toContainText("Next: your adviser decides.");
    await expect(receipt).toContainText("A receipt is not an acceptance.");

    // One send means one revision, and the send does not open again.
    await expect(page.getByText("Revision 1")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Submit the finished report",
      })
    ).toHaveCount(0);

    // The receipt stays after a reload, because it reads the record.
    await page.reload();
    await expect(
      page.getByRole("status").filter({
        hasText: "Receipt: the adviser holds your report",
      })
    ).toContainText("Received cleo-narrative.pdf");
    await expect(page.getByText("Revision 1")).toBeVisible();
  });

  test("the records screen fits a phone and keeps the keyboard and contrast rules", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/student/records");
    await page.evaluate(() => document.fonts.ready);

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const download = page.getByRole("link", { name: "Download the PEF" });
    const box = await download.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // The receipt and the gate text keep WCAG AA contrast.
    const receipt = page.getByRole("status").filter({
      hasText: "Receipt: the adviser holds your report",
    });
    const targetLine = page.getByText("Recorded 10 h. Program target 10 h.");
    const ratios = await Promise.all(
      [receipt, targetLine].map((item) => contrastRatio(item))
    );
    for (const ratio of ratios) {
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }

    // The keyboard reaches the download with a visible focus ring.
    await download.focus();
    await expect(download).toBeFocused();
    const focus = await download.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(
      focus.boxShadow !== "none" ||
        (focus.outlineStyle !== "none" && focus.outlineWidth !== "0px")
    ).toBe(true);
  });

  test("an ended session returns the entry and the records screen stays closed", async ({
    page,
  }) => {
    await page.goto("/student/records");
    await expectHeading(page, "Finish OJT");
    await page.context().clearCookies();

    await page.goto("/student/records");
    await page.waitForURL((url) => url.pathname === "/login");
    expect(new URL(page.url()).pathname).toBe("/login");
  });
});

test.describe("the adviser decides the Narrative Report", () => {
  test.beforeEach(async ({ page }) => {
    await actAs(page, adviserEmail);
  });

  test("the closed gate names why the acceptance waits", async ({ page }) => {
    await page.goto(`/adviser/placements/${fixtures().finishOjt.placementId}`);
    await expectHeading(page, "Bea Navarro");

    await expect(
      page.getByText("Recorded 0 min. Program target 10 h.")
    ).toBeVisible();
    await expect(page.getByText("The acceptance is closed")).toBeVisible();
    await expect(
      page.getByText("The recorded hours do not reach the program target yet.")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Accept the finished report" })
    ).toBeDisabled();
    // The return stays open, so the student can correct the report.
    await expect(
      page.getByRole("button", { name: "Return the report" })
    ).toBeEnabled();
  });

  test("the acceptance names the student and the effect before the commit", async ({
    page,
  }) => {
    await page.goto(`/adviser/placements/${fixtures().placement.id}`);
    await page.waitForLoadState("networkidle");
    await expectHeading(page, "Maria Clara Santos");

    await expect(
      page.getByText("Recorded 10 h. Program target 10 h.")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Accept the finished report" })
    ).toBeEnabled();

    await page
      .getByRole("button", { name: "Accept the finished report" })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Accept the finished Narrative Report?");
    await expect(dialog).toContainText(
      "This completes OJT for Maria Clara Santos."
    );
    await expect(dialog).toContainText(
      "The decision is final, and the official grade stays with the school."
    );

    // A cancel writes nothing, and the report still waits.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("In review").first()).toBeVisible();
  });

  test("only the adviser of record reaches the report", async ({ page }) => {
    // The second adviser holds the section, but not this student.
    await actAs(page, secondAdviserEmail);
    const response = await page.goto(
      `/adviser/placements/${fixtures().finishOjt.placementId}`
    );
    expect(response?.status()).toBe(404);
  });
});
