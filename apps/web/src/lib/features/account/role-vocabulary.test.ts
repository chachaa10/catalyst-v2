import { describe, expect, it } from "vite-plus/test";

import { roleKeys, roleLabels } from "#lib/navigation/work-nav.ts";

import { roleVocabulary } from "./role-vocabulary.ts";

describe("role vocabulary", () => {
  it.each(roleKeys)("%s has a human-readable label and description", (role) => {
    const entry = roleVocabulary[role];

    expect({
      descriptionHasRoleKey: entry.description.includes(role),
      descriptionHasUnderscore: entry.description.includes("_"),
      descriptionIsLong: entry.description.trim().length > 20,
      labelHasUnderscore: entry.label.includes("_"),
      labelIsLong: entry.label.trim().length > 1,
      labelIsRawRole: entry.label === role,
      labelMatchesNavigation: entry.label === roleLabels[role],
    }).toStrictEqual({
      descriptionHasRoleKey: false,
      descriptionHasUnderscore: false,
      descriptionIsLong: true,
      labelHasUnderscore: false,
      labelIsLong: true,
      labelIsRawRole: false,
      labelMatchesNavigation: true,
    });
  });

  it("uses the current wording for every role", () => {
    expect(roleVocabulary).toStrictEqual({
      admin: {
        description: "Manages accounts, school configuration and governance.",
        label: "Admin",
      },
      adviser: {
        description:
          "The school official responsible for MOA records, deployment clearance, official hours, formal holds and completion.",
        label: "OJT Adviser",
      },
      auditor: {
        description:
          "The school reviewer for business legitimacy, representative authority, replacement and posting takedowns.",
        label: "Company Auditor",
      },
      company_representative: {
        description:
          "The one person authorized to manage a company's recruitment in Catalyst.",
        label: "Company Representative",
      },
      student: {
        description:
          "The learner who applies for or independently arranges an internship and completes the academic requirements.",
        label: "Student",
      },
    });
  });
});
