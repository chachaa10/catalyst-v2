/**
 * The admin sidebar reads the five work destinations of ticket #42.
 * The section bar holds the pages of one section, and the breadcrumb names the
 * section and the page.
 */
import { describe, expect, it } from "vitest";

import {
  adminSections,
  buildBreadcrumbs,
  groupForPath,
} from "../src/lib/admin/navigation";

describe("admin navigation", () => {
  it("holds the five documented destinations", () => {
    expect(adminSections.map((section) => section.label)).toEqual([
      "Home",
      "School setup",
      "People",
      "Companies",
      "Records",
    ]);
  });

  it("holds the setup screens, including Courses", () => {
    const setup = adminSections.find(
      (section) => section.label === "School setup"
    );
    expect(setup?.pages.map((page) => page.href)).toContain("/admin/courses");
  });

  it("holds the Staff accounts screen and no Advisers or Auditors screens", () => {
    const hrefs = adminSections.flatMap((section) =>
      section.pages.map((page) => page.href)
    );
    expect(hrefs).toContain("/admin/staff");
    expect(hrefs).not.toContain("/admin/advisers");
    expect(hrefs).not.toContain("/admin/auditors");
    expect(hrefs).not.toContain("/admin/programs");
    expect(hrefs).not.toContain("/admin/catalog");
    expect(hrefs).not.toContain("/admin/approvals");
    expect(hrefs).not.toContain("/admin/moas");
  });

  it("keeps Settings in the account menu, out of the work destinations", () => {
    const hrefs = adminSections.flatMap((section) =>
      section.pages.map((page) => page.href)
    );
    expect(hrefs.some((href) => href.startsWith("/admin/settings"))).toBe(
      false
    );
    expect(groupForPath("/admin/settings/profile")).toBe("people");
  });

  it("tints the section that holds the open screen", () => {
    expect(groupForPath("/admin/holidays")).toBe("setup");
    expect(groupForPath("/admin/verification")).toBe("companies");
    expect(groupForPath("/admin/reports")).toBe("records");
  });

  it("builds a breadcrumb for a list route", () => {
    const crumbs = buildBreadcrumbs("/admin/terms");
    expect(crumbs.at(-1)?.label).toBe("Terms");
    expect(crumbs.some((crumb) => crumb.label === "School setup")).toBe(true);
  });

  it("stops the breadcrumb at the list page on a detail route", () => {
    const crumbs = buildBreadcrumbs(
      "/admin/students/2444b7be-995d-4b12-8e80-30af2a5b19e9"
    );
    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("stops the breadcrumb at the list page on a form route", () => {
    const crumbs = buildBreadcrumbs("/admin/students/new");
    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });
});
