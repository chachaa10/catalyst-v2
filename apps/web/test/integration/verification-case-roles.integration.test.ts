import type { Actor } from "@catalyst-v2/core/identity";
import {
  assignCase,
  listCompanyManagers,
  reassignCase,
} from "@catalyst-v2/core/verification";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

describe("legacy verification case assignment roles", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("limits case assignment reads and writes to the Admin role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const auditors = await Promise.all(
        ["case-role-one", "case-role-two"].map(
          async (slug) =>
            await db.user.create({
              data: {
                email: `${slug}@test.local`,
                givenName: "Case",
                institutionId: institution,
                name: slug,
                role: "auditor",
                slug,
                status: "active",
                surname: "Auditor",
              },
            })
        )
      );

      const [first, second] = auditors;

      if (first === undefined || second === undefined) {
        throw new Error("Expected two seeded auditors.");
      }

      await db.company.create({
        data: {
          address: "Case role address",
          contactEmail: "case@example.test",
          contactPhone: "123",
          industry: "Technology",
          institutionId: institution,
          registeredName: "Case Role Company",
          slug: "case-role-company",
          source: "employer_registered",
          status: "pending_verification",
        },
      });

      const auditorActor: Actor = {
        assignmentId: first.slug,
        role: "auditor",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(first.id),
      };

      const forbidden = {
        code: "FORBIDDEN",
        message: "Only an Admin can assign a request.",
      };

      const listedByAuditor = await run(
        outcomeOf(listCompanyManagers({ actor: auditorActor }))
      );

      const assignedByAuditor = await run(
        outcomeOf(
          assignCase({
            actor: auditorActor,
            caseId: "case-role-company",
            company_managerId: String(second.id),
          })
        )
      );

      const reassignedByAuditor = await run(
        outcomeOf(
          reassignCase({
            actor: auditorActor,
            caseId: "case-role-company",
            company_managerId: String(first.id),
            reason: "Auditor tried to reassign this case.",
          })
        )
      );

      const listedByAdmin = await run(listCompanyManagers({ actor: admin }));

      expect({
        assignedByAuditor,
        listedByAdmin: listedByAdmin.map((row) => row.id).toSorted(),
        listedByAuditor,
        reassignedByAuditor,
      }).toStrictEqual({
        assignedByAuditor: forbidden,
        listedByAdmin: [String(first.id), String(second.id)].toSorted(),
        listedByAuditor: forbidden,
        reassignedByAuditor: forbidden,
      });
    });
  });
});
