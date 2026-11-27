/**
 * The role navigation. Ticket #42.
 *
 * Every role reads at most five work destinations. One destination marks the
 * current section. An old link still opens its page inside its section. The
 * account and privacy utilities stay outside the work destinations.
 *
 * The phone, keyboard, contrast, and recovery checks sit beside the journeys.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { roleLabels, workSections } from "../../src/lib/navigation/work-nav";
import type { RoleKey } from "../../src/lib/navigation/work-nav";
import { adminCredentials } from "./env";
import {
  actAs,
  adviserEmail,
  auditorEmail,
  employerEmail,
  studentEmail,
} from "./session";

interface RoleFacts {
  email: string;
  home: string;
  role: RoleKey;
}

const roles: RoleFacts[] = [
  { email: studentEmail, home: "/student", role: "student" },
  { email: adviserEmail, home: "/adviser", role: "adviser" },
  { email: employerEmail, home: "/employer", role: "employer" },
  { email: auditorEmail, home: "/auditor", role: "auditor" },
  { email: adminCredentials.email, home: "/admin", role: "admin" },
];

/** Every page of every role, with the destination that must mark it. */
const linkChecks = roles.flatMap((facts) =>
  workSections[facts.role].flatMap((section) =>
    section.pages.map((page) => ({
      email: facts.email,
      expected: section.href,
      href: page.href,
      role: facts.role,
    }))
  )
);

/** The work navigation of one role. The drawer holds the same name. */
const workNav = (page: Page, role: RoleKey) =>
  page.getByRole("navigation", { name: `${roleLabels[role]} navigation` });

/** The section bar of one section. */
const sectionBar = (page: Page, label: string) =>
  page.getByRole("navigation", { name: `${label} pages` });

/** The one destination that marks the current section. */
const currentDestination = (page: Page, role: RoleKey) =>
  workNav(page, role).locator('a[aria-current="page"]');

/** One sRGB channel, as the WCAG relative luminance states it. */
const linearChannel = (part: number): number => {
  const ratio = part / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
};

/** The WCAG relative luminance of one CSS color. */
const luminanceOf = (color: string): number => {
  const [red = 0, green = 0, blue = 0] =
    color
      .match(/[\d.]+/gu)
      ?.slice(0, 3)
      .map(Number) ?? [];
  return (
    0.2126 * linearChannel(red) +
    0.7152 * linearChannel(green) +
    0.0722 * linearChannel(blue)
  );
};

/** The contrast of the text against its own fill, as WCAG states it. */
const contrastRatio = (text: string, fill: string): number => {
  const [bright, dark] = [luminanceOf(text), luminanceOf(fill)].toSorted(
    (left, right) => right - left
  );
  return ((bright ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};

/** The colors of the current destination, for the contrast checks. */
const currentColors = (page: Page, role: RoleKey) =>
  currentDestination(page, role).evaluate((node) => {
    const style = getComputedStyle(node);
    return { fill: style.backgroundColor, text: style.color };
  });

interface FocusState {
  href: string;
  inNav: boolean;
  outline: string;
  shadow: string;
  text: string;
}

/** Read the focused control, and say whether it sits in the work navigation. */
const focusState = (page: Page, role: RoleKey): Promise<FocusState> =>
  page.evaluate((label) => {
    const node = document.activeElement as HTMLElement | null;
    const style = node ? getComputedStyle(node) : null;
    return {
      href: node?.getAttribute("href") ?? "",
      inNav: Boolean(node?.closest(`nav[aria-label="${label} navigation"]`)),
      outline:
        style === null ? "none" : `${style.outlineStyle} ${style.outlineWidth}`,
      shadow: style?.boxShadow ?? "none",
      text: node?.textContent?.trim() ?? "",
    };
  }, roleLabels[role]);

/** Press Tab until the focus lands in the work navigation, or the budget ends. */
const tabIntoNav = async (
  page: Page,
  role: RoleKey,
  budget: number
): Promise<FocusState> => {
  const state = await focusState(page, role);
  if (state.inNav || budget === 0) {
    return state;
  }
  await page.keyboard.press("Tab");
  return tabIntoNav(page, role, budget - 1);
};

for (const facts of roles) {
  const name = roleLabels[facts.role];

  test(`${name} reads at most five work destinations`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await actAs(page, facts.email);
    await page.goto(facts.home);

    const nav = workNav(page, facts.role);
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link")).toHaveText(
      workSections[facts.role].map((section) => section.label)
    );
    expect(workSections[facts.role].length).toBeLessThanOrEqual(5);
  });

  test(`${name} keeps the account and privacy utilities`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await actAs(page, facts.email);
    await page.goto(facts.home);

    const shell = page.getByRole("complementary").first();
    await expect(
      shell.getByRole("link", { name: "Privacy statement" })
    ).toHaveAttribute("href", "/privacy");
    await expect(
      shell.getByRole("link", { name: "Terms and conditions" })
    ).toHaveAttribute("href", "/terms-and-conditions");
    if (facts.role === "student") {
      await expect(
        shell.getByRole("link", { name: "Data requests" })
      ).toHaveAttribute("href", "/student/data-requests");
    }
  });
}

for (const check of linkChecks) {
  test(`${check.href} marks the ${check.expected} section`, async ({
    page,
  }) => {
    await page.setViewportSize({ height: 900, width: 1280 });
    await actAs(page, check.email);
    await page.goto(check.href);

    await expect(
      page.getByRole("heading", { level: 1 }),
      `${check.href} shows a page`
    ).toBeVisible();
    const current = currentDestination(page, check.role);
    await expect(current, `${check.href} marks one section`).toHaveCount(1);
    await expect(current).toHaveAttribute("href", check.expected);
  });
}

test("the section bar holds the other pages of the section", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, adminCredentials.email);
  await page.goto("/admin/holidays");

  await expect(
    page.getByRole("heading", { level: 1, name: "Holidays" })
  ).toBeVisible();
  const bar = sectionBar(page, "School setup");
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link")).toHaveText([
    "Terms",
    "Sections",
    "Section courses",
    "Holidays",
    "Courses",
  ]);
  await expect(bar.locator('a[aria-current="page"]')).toHaveAttribute(
    "href",
    "/admin/holidays"
  );
});

test("an old student link opens its page inside My internship", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, studentEmail);
  await page.goto("/student/war");

  await expect(currentDestination(page, "student")).toHaveAttribute(
    "href",
    "/student/placement"
  );
  const bar = sectionBar(page, "My internship");
  await expect(bar.getByRole("link")).toHaveText([
    "Initial folder",
    "Weekly reports",
    "Journal",
    "OJT records",
  ]);
  await expect(bar.locator('a[aria-current="page"]')).toHaveAttribute(
    "href",
    "/student/war"
  );
});

test("an old adviser link opens its page inside School forms", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, adviserEmail);
  await page.goto("/adviser/announcements");

  await expect(
    page.getByRole("heading", { level: 1, name: "Announcements" })
  ).toBeVisible();
  await expect(currentDestination(page, "adviser")).toHaveAttribute(
    "href",
    "/adviser/templates"
  );
});

test("a small phone reads the whole navigation in the drawer", async ({
  page,
}) => {
  await page.setViewportSize({ height: 720, width: 320 });
  await actAs(page, studentEmail);
  await page.goto("/student");

  const nav = workNav(page, "student");
  await expect(nav).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your OJT record" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(nav).toBeVisible();

  const links = nav.getByRole("link");
  await expect(links).toHaveText(
    workSections.student.map((section) => section.label)
  );
  const nodes = await links.all();
  const boxes = await Promise.all(nodes.map((link) => link.boundingBox()));
  for (const box of boxes) {
    expect(box?.height ?? 0, "one 44 pixel target").toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0, "one 44 pixel target").toBeGreaterThanOrEqual(44);
  }

  const reflow = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(reflow.scroll, "no sideways scroll at 320 pixels").toBeLessThanOrEqual(
    reflow.client + 1
  );

  await nav.getByRole("link", { name: "My internship" }).click();
  await expect(page).toHaveURL(/\/student\/placement$/u);
  await expect(nav).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: "Initial folder" })
  ).toBeVisible();
});

test("a keyboard user reaches the work destinations and opens one", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, studentEmail);
  await page.goto("/student");

  const state = await tabIntoNav(page, "student", 30);
  expect(state.inNav, "the Tab key reaches the work navigation").toBe(true);
  expect(
    state.text.length,
    "the focus lands on one named control"
  ).toBeGreaterThan(0);
  const ring = state.shadow !== "none" || !state.outline.includes("none");
  expect(ring, "the focused control shows a focus ring").toBe(true);

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${state.href}$`, "u"));
});

test("the current destination meets the AA text contrast", async ({ page }) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, adminCredentials.email);
  await page.goto("/admin/reports");

  const colors = await currentColors(page, "admin");
  expect(contrastRatio(colors.text, colors.fill)).toBeGreaterThanOrEqual(4.5);
});

test("the dark theme marks the same section with AA text contrast", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, studentEmail);
  await page.goto("/student/records");
  // The dark theme starts before the first paint, so no color moves.
  await page.addInitScript(() => {
    document.documentElement.classList.add("dark");
  });
  await page.reload();

  await expect(currentDestination(page, "student")).toHaveAttribute(
    "href",
    "/student/placement"
  );
  const colors = await currentColors(page, "student");
  expect(contrastRatio(colors.text, colors.fill)).toBeGreaterThanOrEqual(4.5);
});

test("a student reads no admin destination and recovers after a refusal", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await actAs(page, studentEmail);
  await page.goto("/student");

  const texts = await workNav(page, "student")
    .getByRole("link")
    .allTextContents();
  const labels = texts.map((label) => label.trim());
  expect(labels).not.toContain("Admin");
  expect(labels).not.toContain("People");

  const refusal = await page.goto("/admin");
  expect(refusal?.status(), "the admin workspace is refused").toBe(403);

  await page.goto("/student");
  await expect(currentDestination(page, "student")).toHaveAttribute(
    "href",
    "/student"
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Your OJT record" })
  ).toBeVisible();
});
