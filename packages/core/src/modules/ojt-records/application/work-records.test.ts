import { describe, expect, it } from "vite-plus/test";

import type { LedgerPlacementFacts } from "./ports/work-records-repository";
import {
  ledgerTextOf,
  workplaceMatchesPlacement,
  workplaceScopeOf,
} from "./work-records";

const placement = {
  branchName: "Cebu Branch",
  companyName: "Records Company",
};

const facts: LedgerPlacementFacts = {
  adviserName: "Ada Adviser",
  companyName: "Records Company",
  officialStartDate: "2026-11-02",
  positionTitle: "OJT Intern",
  programCode: "BSIS",
  programName: "BS Information Systems",
  schedule: "Mon to Fri 09:00 to 17:00",
  sectionName: "BSIS 4-A",
  semesterEndDate: "2026-12-18",
  studentId: "7",
  studentName: "Mika Records",
  studentNumber: "20260089",
  supervisorName: "Rina Supervisor",
};

describe("work record scope and ledger helpers", () => {
  it("uses the placement branch or company as the coverage workplace scope", () => {
    expect({
      branchScope: workplaceScopeOf(placement),
      companyMatch: workplaceMatchesPlacement("Records Company", placement),
      companyOnlyScope: workplaceScopeOf({
        branchName: null,
        companyName: "Records Company",
      }),
      emptyMatch: workplaceMatchesPlacement("", placement),
      otherBranch: workplaceMatchesPlacement("Manila Branch", placement),
      spacedBranch: workplaceMatchesPlacement(" cebu   branch ", placement),
    }).toStrictEqual({
      branchScope: "Cebu Branch",
      companyMatch: true,
      companyOnlyScope: "Records Company",
      emptyMatch: false,
      otherBranch: false,
      spacedBranch: true,
    });
  });

  it("renders stored department periods and private details without adding credit", () => {
    const text = ledgerTextOf(facts, {
      departmentPeriods: [
        {
          department: "Network Operations",
          endedOn: "2026-12-05",
          notes: "Rotation one",
          startedOn: "2026-11-02",
        },
        {
          department: "Service Desk",
          endedOn: null,
          notes: null,
          startedOn: "2026-12-07",
        },
      ],
      privateDetails: "Employee number 1042.",
    });

    expect({
      department: text.includes(
        "- Network Operations: 2026-11-02 to 2026-12-05 (Rotation one)"
      ),
      privateDetails: text.includes(
        "Additional details:\nEmployee number 1042."
      ),
      serviceDesk: text.includes("- Service Desk: 2026-12-07 to present"),
      student: text.includes("Student: Mika Records"),
      zeroCredit: text.includes(
        "Credit effect: this Ledger does not add official credited time."
      ),
    }).toStrictEqual({
      department: true,
      privateDetails: true,
      serviceDesk: true,
      student: true,
      zeroCredit: true,
    });
  });

  it("renders an empty department period list by default", () => {
    const text = ledgerTextOf(facts);

    expect({
      emptyPeriods: text.includes("Department periods: none recorded."),
      noDetails: !text.includes("Additional details:"),
    }).toStrictEqual({ emptyPeriods: true, noDetails: true });
  });
});
