import { describe, expect, it } from "vitest";

import {
  accountUtilities,
  roleKeys,
  roleLabels,
  sectionOfPath,
  workSections,
} from "@/lib/navigation/work-nav";
import type { RoleKey } from "@/lib/navigation/work-nav";

const specLabels: Record<RoleKey, string[]> = {
  admin: ["Home", "School setup", "People", "Companies", "Records"],
  adviser: ["Home", "Reviews", "Students", "School forms", "Hours targets"],
  company_manager: ["Home", "Reviews"],
  employer: ["Home", "Company", "Openings", "Applications", "Hosted students"],
  student: ["Home", "Find a company", "My OJT", "Forms"],
};

const navLinks: Record<RoleKey, string[]> = {
  admin: [
    "/admin",
    "/admin/terms",
    "/admin/sections",
    "/admin/section-courses",
    "/admin/holidays",
    "/admin/courses",
    "/admin/students",
    "/admin/staff",
    "/admin/permissions",
    "/admin/companies",
    "/admin/memberships",
    "/admin/verification",
    "/admin/placements",
    "/admin/audit",
    "/admin/reports",
    "/admin/data-requests",
  ],
  adviser: [
    "/adviser",
    "/adviser/placements",
    "/adviser/war",
    "/adviser/sections",
    "/adviser/templates",
    "/adviser/announcements",
    "/adviser/programs",
  ],
  company_manager: ["/company-manager", "/company-manager/queue"],
  employer: [
    "/employer",
    "/employer/company",
    "/employer/postings",
    "/employer/applications",
    "/employer/placements",
  ],
  student: [
    "/student",
    "/student/postings",
    "/student/applications",
    "/student/placement",
    "/student/journal",
    "/student/war",
    "/student/records",
    "/student/templates",
    "/student/data-requests",
  ],
};

const roles: readonly RoleKey[] = roleKeys;

describe("the role navigation for issue 42", () => {
  it.each(roles)("%s reads at most five work destinations", (role) => {
    expect(workSections[role].length).toBeLessThanOrEqual(5);
    expect(workSections[role].length).toBeGreaterThan(0);
  });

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

  it.each(roles)("%s holds no duplicate destination label", (role) => {
    const labels = workSections[role].map((section) => section.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it.each(roles)("%s keeps every nav link inside a section", (role) => {
    for (const href of navLinks[role]) {
      const section = sectionOfPath(role, href);
      const utility = accountUtilities(role).some((item) => item.href === href);
      expect(
        section !== null || utility,
        `${href} still has a place`
      ).toBeTruthy();
    }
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
        expect(href, `${href} is a utility`).not.toContain("/settings");
      }
    }
  });

  it("offers privacy and terms to every role", () => {
    for (const role of roles) {
      const hrefs = accountUtilities(role).map((item) => item.href);
      expect(hrefs).toContain("/privacy");
      expect(hrefs).toContain("/terms-and-conditions");
    }
  });

  it.each(["admin", "student"] as const)(
    "%s keeps its own Data requests screen easy to find",
    (role) => {
      const requestHref = `/${role}/data-requests`;
      const utilities = accountUtilities(role).map((item) => item.href);

      const records = workSections[role].flatMap((section) =>
        section.pages.map((page) => page.href)
      );

      expect(
        utilities.includes(requestHref) || records.includes(requestHref),
        `${requestHref} stays easy to find`
      ).toBeTruthy();
    }
  );

  it("holds the role names the shell shows", () => {
    expect(roleLabels).toStrictEqual({
      admin: "Admin",
      adviser: "OJT Adviser",
      company_manager: "Company Manager",
      employer: "Employer",
      student: "Student",
    });
  });

  it("marks the School setup section for a deep admin page", () => {
    expect(
      sectionOfPath("admin", "/admin/section-courses/sample-record")?.label
    ).toBe("School setup");
    expect(sectionOfPath("admin", "/admin/holidays")?.label).toBe(
      "School setup"
    );
  });

  it("marks no section outside the role", () => {
    expect(sectionOfPath("student", "/admin")).toBeNull();
  });
});
