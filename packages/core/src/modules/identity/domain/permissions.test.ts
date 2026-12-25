import {
  blocksAdminLockout,
  defaultGrantsFor,
  lockoutCriticalGrants,
} from "@core/modules/identity/domain/permissions";
import { describe, expect, it } from "vite-plus/test";

const rowFor = (
  role: string,
  resource: string,
  action: string,
  allowed: boolean
) => ({ action, allowed, resource, role });

const criticalAllowedRows = () =>
  lockoutCriticalGrants.map((grant) => {
    const [resource = "", action = ""] = grant.split(":");

    return rowFor("admin", resource, action, true);
  });

describe(blocksAdminLockout, () => {
  it("blocks when a duplicate later row disables a critical admin grant", () => {
    expect(
      blocksAdminLockout([
        ...criticalAllowedRows(),
        rowFor("admin", "permission", "update", false),
      ])
    ).toBeTruthy();
  });

  it("evaluates case-normalized duplicate rows with last-wins precedence", () => {
    expect(
      blocksAdminLockout([
        ...criticalAllowedRows(),
        rowFor("ADMIN", "ACCOUNT", "READ", false),
      ])
    ).toBeTruthy();

    expect(
      blocksAdminLockout([
        rowFor("ADMIN", "PERMISSION", "UPDATE", false),
        ...criticalAllowedRows(),
      ])
    ).toBeFalsy();
  });

  it("allows non-admin duplicate rows to disable grants", () => {
    expect(
      blocksAdminLockout([
        ...criticalAllowedRows(),
        rowFor("adviser", "permission", "update", false),
      ])
    ).toBeFalsy();
  });

  it("keeps admin company grants read-only without suspension actions", () => {
    const companyGrants = defaultGrantsFor("admin").filter((grant) =>
      grant.startsWith("company:")
    );

    expect(companyGrants).toStrictEqual(["company:read"]);
  });
});
