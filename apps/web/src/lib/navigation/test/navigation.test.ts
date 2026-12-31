import { describe, expect, it } from "vite-plus/test";

import { roleBreadcrumbs } from "@/lib/navigation/role-breadcrumbs";
import { sectionOfPath, workSections } from "@/lib/navigation/work-nav";

const adminSections = workSections.admin;

const buildBreadcrumbs = (pathname: string) =>
  roleBreadcrumbs("admin", pathname);

const groupForPath = (pathname: string) =>
  sectionOfPath("admin", pathname)?.id ?? "home";

describe("admin navigation", () => {
  it("holds the Staff accounts screen and no Advisers or Auditors screens", () => {
    const hrefs = new Set(
      adminSections.flatMap((section) => section.pages.map((page) => page.href))
    );

    expect(
      [
        "/admin/advisers",
        "/admin/approvals",
        "/admin/auditors",
        "/admin/catalog",
        "/admin/moas",
        "/admin/programs",
        "/admin/staff",
      ].filter((href) => hrefs.has(href))
    ).toStrictEqual(["/admin/staff"]);
  });

  it("keeps Settings in the account menu, out of the work destinations", () => {
    const hrefs = adminSections.flatMap((section) =>
      section.pages.map((page) => page.href)
    );

    expect(
      hrefs.some((href) => href.startsWith("/admin/settings"))
    ).toBeFalsy();
    expect(groupForPath("/admin/settings/profile")).toBe("people");
  });

  it("tints the section that holds the open screen", () => {
    expect(groupForPath("/admin/terms")).toBe("setup");
    expect(groupForPath("/admin/verification")).toBe("companies");
    expect(groupForPath("/admin/audit")).toBe("records");
  });

  it("builds a breadcrumb for a list route", () => {
    const crumbs = buildBreadcrumbs("/admin/terms");
    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "School setup",
      "Terms",
    ]);
  });

  it("stops the breadcrumb at the list page on a detail route", () => {
    const crumbs = buildBreadcrumbs(
      "/admin/students/2444b7be-995d-4b12-8e80-30af2a5b19e9"
    );

    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("stops the breadcrumb at the list page on an uppercase UUID route", () => {
    const crumbs = buildBreadcrumbs(
      "/admin/students/2444B7BE-995D-4B12-8E80-30AF2A5B19E9"
    );

    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("stops the breadcrumb at the list page on a form route", () => {
    const crumbs = buildBreadcrumbs("/admin/students/new");
    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("stops the breadcrumb at the list page on a token record route", () => {
    const crumbs = buildBreadcrumbs(
      "/admin/students/AbC123dEf456gHi789jKl012mNo"
    );

    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("stops the breadcrumb at the list page on an import route", () => {
    const crumbs = buildBreadcrumbs("/admin/students/import");

    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
    ]);
  });

  it("keeps a readable code segment in the breadcrumb", () => {
    const crumbs = buildBreadcrumbs("/admin/students/BSIS3A");

    expect(crumbs.map((crumb) => crumb.label)).toStrictEqual([
      "Admin",
      "People",
      "Students",
      "BSIS3A",
    ]);
  });
});
