import {
  defaultGrantRowsFor,
  defaultGrantsFor,
  permissionResources,
} from "@core/modules/identity/domain/permissions";
import { describe, expect, it } from "vite-plus/test";

describe("system-managed permissions", () => {
  it("keeps admin company grants read-only without suspension actions", () => {
    const companyGrants = defaultGrantsFor("admin").filter((grant) =>
      grant.startsWith("company:")
    );

    expect(companyGrants).toStrictEqual(["company:read"]);
  });

  it("does not define a permission management resource", () => {
    expect(permissionResources).not.toContain("permission");
  });

  it("does not grant dedicated privacy requests", () => {
    expect(permissionResources).not.toContain("data_request");

    for (const role of [
      "admin",
      "adviser",
      "auditor",
      "company_representative",
      "student",
    ] as const) {
      expect(
        defaultGrantsFor(role).filter((grant) =>
          grant.startsWith("data_request:")
        )
      ).toStrictEqual([]);
    }
  });

  it("keeps admin grants out of individual internship and evidence records", () => {
    const grants = defaultGrantsFor("admin");

    for (const grant of [
      "application:read",
      "company_document:read",
      "completion:read",
      "document:download",
      "document:read",
      "evaluation:read",
      "interview:read",
      "posting:read",
      "time_entry:read",
      "weekly_report:read",
    ]) {
      expect(grants).not.toContain(grant);
    }
  });

  it("keeps admin out of membership and verification decisions", () => {
    const grants = defaultGrantsFor("admin");

    expect(grants).toContain("case:assign");

    for (const grant of [
      "membership:read",
      "membership:decide",
      "case:read",
      "case:decide",
      "case:reopen",
      "offer:read",
    ]) {
      expect(grants).not.toContain(grant);
    }
  });

  it("assigns legacy membership decisions to auditors", () => {
    const grants = defaultGrantsFor("auditor");

    expect(grants).toContain("membership:read");
    expect(grants).toContain("membership:decide");
  });

  it("keeps representative reports internal-only without export", () => {
    const grants = defaultGrantsFor("company_representative");

    expect(grants).toContain("report:read");
    expect(grants).not.toContain("report:export");
  });

  it("keeps auditor evidence preview-only and MOA status read-only", () => {
    const grants = defaultGrantsFor("auditor");

    expect(grants).toContain("document:read");
    expect(grants).not.toContain("document:download");
    expect(grants).toContain("moa:read");
    expect(grants).not.toContain("moa:decide");
  });

  it("returns only the allowed grant rows for a role", () => {
    const rows = defaultGrantRowsFor("student");

    expect(
      rows.every((row) => row.allowed && row.role === "student")
    ).toBeTruthy();
    expect(
      rows.some((row) => row.resource === "journal" && row.action === "create")
    ).toBeTruthy();
    expect(
      rows.some((row) => row.resource === "audit" && row.action === "read")
    ).toBeFalsy();
    expect(
      rows.map((row) => `${row.resource}:${row.action}`).toSorted()
    ).toStrictEqual([...defaultGrantsFor("student")].toSorted());
  });
});
