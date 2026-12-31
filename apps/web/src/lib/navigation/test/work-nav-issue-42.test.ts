import { describe, expect, it } from "vite-plus/test";

import {
  accountPathsFor,
  accountUtilities,
  roleKeys,
  roleLabels,
  sectionOfPath,
  workSections,
} from "@/lib/navigation/work-nav";
import type { RoleKey } from "@/lib/navigation/work-nav";

const specLabels: Record<RoleKey, string[]> = {
  admin: [
    "Home",
    "School setup",
    "People",
    "Companies",
    "Communication",
    "Records",
    "Settings",
  ],
  adviser: ["Home", "Reviews", "Students", "School forms", "Hours targets"],
  auditor: ["Home", "Reviews"],
  company_representative: [
    "Home",
    "Company",
    "Openings",
    "Applications",
    "Hosted students",
  ],
  student: ["Home", "Internships", "My OJT", "Resources"],
};

const roles: readonly RoleKey[] = roleKeys;

describe("the role navigation for issue 42", () => {
  it.each(roles)("%s names the destinations from the parent spec", (role) => {
    expect(workSections[role].map((section) => section.label)).toStrictEqual(
      specLabels[role]
    );
  });

  it.each(roles)("%s opens one section page from each destination", (role) => {
    for (const section of workSections[role]) {
      expect(
        section.pages.map((page) => page.href),
        `${section.label} holds its destination`
      ).toContain(section.href);
    }
  });

  it.each(["admin", "auditor"] as const)(
    "opens assigned account corrections for %s",
    (role) => {
      expect(
        workSections[role].flatMap((section) =>
          section.pages.map((page) => page.href)
        )
      ).toContain(`/${role}/corrections`);
    }
  );

  it("marks School setup destinations", () => {
    expect(sectionOfPath("admin", "/admin/courses")?.label).toBe(
      "School setup"
    );
    expect(sectionOfPath("admin", "/admin/terms")?.label).toBe("School setup");
    expect(
      sectionOfPath("admin", "/admin/section-courses/sample-record")?.label
    ).toBe("School setup");
  });

  it.each(roles)("%s marks the section of a deep page", (role) => {
    for (const section of workSections[role]) {
      for (const page of section.pages) {
        expect(
          sectionOfPath(role, page.href)?.label,
          `${page.href} sits in ${section.label}`
        ).toBe(section.label);
        expect(
          sectionOfPath(role, `${page.href}/sample-record`)?.label,
          `a record of ${page.href} sits in ${section.label}`
        ).toBe(section.label);
      }
    }
  });

  it("keeps the account and privacy utilities out of the work destinations", () => {
    for (const role of roles) {
      const hrefs = workSections[role].flatMap((section) =>
        section.pages.map((page) => page.href)
      );

      for (const href of hrefs) {
        expect(href.startsWith("/privacy"), `${href} is a utility`).toBeFalsy();
        expect(
          href.startsWith("/terms-and-conditions"),
          `${href} is a utility`
        ).toBeFalsy();
      }

      expect(
        hrefs.filter((href) => href.includes("/settings")),
        "settings destinations belong to Admin only"
      ).toStrictEqual(
        role === "admin"
          ? [
              "/admin/settings/profile",
              "/admin/settings/security",
              "/admin/settings/email",
            ]
          : []
      );
    }
  });

  it.each(roles)(
    "offers the role profile and security links as account utilities",
    (role) => {
      const hrefs = accountUtilities(role).map((item) => item.href);

      expect(hrefs).toContain(accountPathsFor(role).profile);
      expect(hrefs).toContain(accountPathsFor(role).security);
    }
  );

  it("offers privacy and terms to every role", () => {
    for (const role of roles) {
      const hrefs = accountUtilities(role).map((item) => item.href);
      expect(hrefs).toContain("/privacy");
      expect(hrefs).toContain("/terms-and-conditions");
    }
  });

  it.each([
    "permissions",
    "placements",
    "reports",
    "data-requests",
    "memberships",
  ])("excludes %s from Admin navigation", (path) => {
    expect(
      workSections.admin.flatMap((section) =>
        section.pages.map((page) => page.href)
      )
    ).not.toContain(`/admin/${path}`);
  });

  it("omits the retired student Data requests screen", () => {
    const sectionPages = workSections.student.flatMap((section) =>
      section.pages.map((page) => page.href)
    );

    expect(sectionPages).not.toContain("/student/data-requests");
    expect(accountUtilities("student").map((item) => item.href)).not.toContain(
      "/student/data-requests"
    );
  });

  it("holds the role names the shell shows", () => {
    expect(roleLabels).toStrictEqual({
      admin: "Admin",
      adviser: "OJT Adviser",
      auditor: "Company Auditor",
      company_representative: "Company Representative",
      student: "Student",
    });
  });

  it("marks no section outside the role", () => {
    expect(sectionOfPath("student", "/admin")).toBeNull();
  });
});
