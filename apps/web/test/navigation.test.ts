import { describe, expect, it } from "vitest";

import { adminGroups, buildBreadcrumbs } from "../src/lib/admin/navigation";

describe("admin navigation", () => {
  it("holds the six documented groups", () => {
    expect(adminGroups.map((group) => group.label)).toEqual([
      "Home",
      "Setup",
      "People",
      "Companies",
      "Records",
      "Output",
    ]);
  });

  it("holds the Setup screens, including Courses", () => {
    const setup = adminGroups.find((group) => group.label === "Setup");
    expect(setup?.items.map((item) => item.href)).toContain("/admin/courses");
  });

  it("holds the Staff accounts screen and no Advisers or Auditors screens", () => {
    const hrefs = adminGroups.flatMap((group) =>
      group.items.map((item) => item.href)
    );
    expect(hrefs).toContain("/admin/staff");
    expect(hrefs).not.toContain("/admin/advisers");
    expect(hrefs).not.toContain("/admin/auditors");
    expect(hrefs).not.toContain("/admin/programs");
    expect(hrefs).not.toContain("/admin/catalog");
    expect(hrefs).not.toContain("/admin/approvals");
    expect(hrefs).not.toContain("/admin/moas");
  });

  it("keeps Settings in the account menu, out of the nav", () => {
    const hrefs = adminGroups.flatMap((group) =>
      group.items.map((item) => item.href)
    );
    expect(hrefs.some((href) => href.startsWith("/admin/settings"))).toBe(
      false
    );
  });

  it("builds a breadcrumb for a detail route", () => {
    const crumbs = buildBreadcrumbs("/admin/terms/abc");
    expect(crumbs.at(-1)?.label).toBe("abc");
    expect(crumbs.some((crumb) => crumb.label === "Terms")).toBe(true);
  });
});
