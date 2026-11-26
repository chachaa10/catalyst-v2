import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  StudentPlacementView,
  WarWeekView,
} from "../src/modules/placements/placements.public";
import {
  listAdviserPlacements,
  listNarrativeHistory,
  listOjtTemplates,
  listWarWeeks,
  openOjtTemplate,
  publishOjtTemplate,
  readAdviserPlacement,
  readAdviserQueue,
  readSectionContexts,
  readStudentPlacement,
  readWarWeek,
} from "../src/modules/placements/placements.public";
import type { Actor } from "../src/shared/actor";
import { makeMemoryReads, runWithMemory } from "./harness/memory-layers";

const student: Actor = {
  assignmentId: "assignment-student",
  role: "student",
  scopeId: "program-1",
  scopeType: "program",
  userId: "student-user",
};
const otherStudent: Actor = { ...student, userId: "other-student-user" };
const adviser: Actor = {
  assignmentId: "assignment-adviser",
  role: "adviser",
  scopeId: "section-1",
  scopeType: "section",
  userId: "adviser-user",
};
const auditor: Actor = {
  assignmentId: "assignment-auditor",
  role: "auditor",
  scopeId: "institution-1",
  scopeType: "institution",
  userId: "auditor-user",
};
const admin: Actor = {
  assignmentId: "assignment-admin",
  role: "admin",
  scopeId: null,
  scopeType: "global",
  userId: "admin-user",
};

const placement: StudentPlacementView = {
  adviserName: "Ada Adviser",
  companyName: "Dela Cruz Trading",
  hours: { recordedMinutes: 600, targetMinutes: 600 },
  id: "placement-1",
  narrativeStatus: "in_review",
  ojtComplete: false,
  pefBlockedReason: null,
  pefOpen: true,
  programCode: "BSIS",
  route: "outside",
  sectionCourseCode: "BSIS4A",
  startedAt: "2026-08-01T00:00:00.000Z",
  status: "active",
  supervisorName: "Robin Supervisor",
};

const week = (overrides: Partial<WarWeekView> = {}): WarWeekView => ({
  canEditDraft: true,
  decidedAt: null,
  draft: {
    dayCount: 2,
    updatedAt: "2026-11-09T00:00:00.000Z",
    weeklyMinutes: 480,
  },
  draftDays: [
    {
      accomplishments: "Cleaned 1 computer",
      netMinutes: 480,
      timeRanges: [{ endMinute: 720, startMinute: 480 }],
      workDate: "2026-11-02T00:00:00.000Z",
    },
  ],
  id: "report-1",
  placementId: "placement-1",
  returnReason: null,
  revision: 1,
  signedFile: {
    documentId: "document-war-1",
    fileName: "war-week-1.pdf",
    sizeBytes: 2048,
  },
  status: "in_review",
  studentName: "Sam Student",
  submittedAt: "2026-11-09T08:00:00.000Z",
  totalMinutes: 480,
  weekEnd: "2026-11-08T00:00:00.000Z",
  weekNumber: 14,
  weekStart: "2026-11-02T00:00:00.000Z",
  ...overrides,
});

const adviserRow: AdviserPlacementRow = {
  companyName: "Dela Cruz Trading",
  hours: { recordedMinutes: 600, targetMinutes: 600 },
  id: "placement-1",
  narrativeStatus: "in_review",
  programCode: "BSIS",
  sectionCourseCode: "BSIS4A",
  startedAt: "2026-08-01T00:00:00.000Z",
  status: "active",
  studentName: "Sam Student",
  warInReview: 1,
};

const narrativeRow: NarrativeHistoryRow = {
  decidedAt: null,
  id: "narrative-1",
  recordedMinutes: null,
  returnReason: null,
  revision: 1,
  signedFile: {
    documentId: "document-narrative-1",
    fileName: "narrative.pdf",
    sizeBytes: 4096,
  },
  status: "in_review",
  submittedAt: "2026-11-20T08:00:00.000Z",
  targetMinutes: null,
};

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  runWithMemory(
    makeMemoryReads({}),
    effect.pipe(
      Effect.match({
        onFailure: (error) => error.code,
        onSuccess: () => "done",
      })
    )
  );

const messageOf = <A, E extends { message: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  runWithMemory(
    makeMemoryReads({}),
    effect.pipe(
      Effect.match({
        onFailure: (error) => error.message,
        onSuccess: () => "done",
      })
    )
  );

describe("student read side", () => {
  it("returns the own placement with the hours and the gates", async () => {
    const memory = makeMemoryReads({
      reads: {
        readStudentPlacement: (input) =>
          Effect.succeed(input.userId === student.userId ? placement : null),
      },
    });

    const value = await runWithMemory(
      memory,
      readStudentPlacement({ actor: student })
    );

    expect(value.id).toBe("placement-1");
    expect(value.hours).toEqual({ recordedMinutes: 600, targetMinutes: 600 });
    expect(value.pefOpen).toBe(true);
    expect(value.status).toBe("active");
  });

  it("answers not found when the student holds no placement", async () => {
    const memory = makeMemoryReads({
      reads: { readStudentPlacement: () => Effect.succeed(null) },
    });

    const outcome = await runWithMemory(
      memory,
      readStudentPlacement({ actor: student }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("NOT_FOUND");
  });

  it("keeps the adviser and the auditor out of the student placement", async () => {
    const adviserRead = await codeOf(readStudentPlacement({ actor: adviser }));
    const auditorRead = await codeOf(readStudentPlacement({ actor: auditor }));

    expect(adviserRead).toBe("FORBIDDEN");
    expect(auditorRead).toBe("FORBIDDEN");
  });

  it("shows the own draft text to the student", async () => {
    const memory = makeMemoryReads({
      reads: {
        listWarWeeks: () => Effect.succeed([week()]),
        readStudentPlacement: () => Effect.succeed(placement),
      },
    });

    const weeks = await runWithMemory(
      memory,
      listWarWeeks({ actor: student, placementId: "placement-1" })
    );

    expect(weeks).toHaveLength(1);
    expect(weeks[0]?.draftDays).toHaveLength(1);
    expect(weeks[0]?.id).toBe("report-1");
  });

  it("hides the draft text of another student's placement", async () => {
    const memory = makeMemoryReads({
      reads: {
        listWarWeeks: () => Effect.succeed([week()]),
        // The other student holds a different placement.
        readStudentPlacement: (input) =>
          Effect.succeed(
            input.userId === otherStudent.userId
              ? { ...placement, id: "placement-2" }
              : placement
          ),
      },
    });

    const outcome = await runWithMemory(
      memory,
      listWarWeeks({ actor: otherStudent, placementId: "placement-1" }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("NOT_FOUND");
  });
});

describe("adviser read side", () => {
  it("lists the assigned placements with the recorded hours", async () => {
    const memory = makeMemoryReads({
      reads: {
        listAdviserPlacements: (input) =>
          Effect.succeed(
            input.adviserId === adviser.userId ? [adviserRow] : []
          ),
      },
    });

    const rows = await runWithMemory(
      memory,
      listAdviserPlacements({ actor: adviser })
    );

    expect(rows.map((row) => row.id)).toEqual(["placement-1"]);
    expect(rows[0]?.warInReview).toBe(1);
  });

  it("keeps the student out of the adviser list", async () => {
    const outcome = await codeOf(listAdviserPlacements({ actor: student }));
    expect(outcome).toBe("FORBIDDEN");
  });

  it("reads a week without the draft text", async () => {
    const memory = makeMemoryReads({
      reads: { readWarWeek: () => Effect.succeed(week()) },
    });

    const value = await runWithMemory(
      memory,
      readWarWeek({ actor: adviser, reportId: "report-1" })
    );

    expect(value.draftDays).toBeNull();
    expect(value.draft?.weeklyMinutes).toBe(480);
    expect(value.signedFile?.documentId).toBe("document-war-1");
    expect(Object.keys(value)).toContain("revision");
  });

  it("answers not found for a week outside the assignment", async () => {
    const memory = makeMemoryReads({
      reads: {
        listAdviserPlacements: () => Effect.succeed([]),
        listWarWeeks: () => Effect.succeed([]),
        readWarWeek: () => Effect.succeed(null),
      },
    });

    const outcome = await runWithMemory(
      memory,
      listWarWeeks({ actor: adviser, placementId: "placement-9" }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("NOT_FOUND");
  });

  it("builds the placement detail with redacted weeks and the history", async () => {
    const memory = makeMemoryReads({
      reads: {
        listAdviserPlacements: () => Effect.succeed([adviserRow]),
        listNarrativeHistory: () => Effect.succeed([narrativeRow]),
        listWarWeeks: () => Effect.succeed([week()]),
      },
    });

    const detail = await runWithMemory(
      memory,
      readAdviserPlacement({ actor: adviser, placementId: "placement-1" })
    );

    expect(detail.placement.id).toBe("placement-1");
    expect(detail.warWeeks[0]?.draftDays).toBeNull();
    expect(detail.narratives.map((row) => row.id)).toEqual(["narrative-1"]);
  });

  it("counts the adviser queue", async () => {
    const memory = makeMemoryReads({
      reads: {
        listAdviserQueue: () =>
          Effect.succeed({
            narratives: [
              {
                ...narrativeRow,
                companyName: "Dela Cruz Trading",
                placementId: "placement-1",
                studentName: "Sam Student",
              },
            ],
            war: [week()],
          }),
      },
    });

    const queue = await runWithMemory(
      memory,
      readAdviserQueue({ actor: adviser })
    );

    expect(queue.counts).toEqual({ narratives: 1, war: 1 });
    expect(queue.war[0]?.draftDays).toBeNull();
  });

  it("keeps the student out of the report history of a placement", async () => {
    const memory = makeMemoryReads({
      reads: {
        listNarrativeHistory: () => Effect.succeed([narrativeRow]),
        readStudentPlacement: (input) =>
          Effect.succeed(
            input.userId === otherStudent.userId
              ? { ...placement, id: "placement-2" }
              : placement
          ),
      },
    });

    const outcome = await runWithMemory(
      memory,
      listNarrativeHistory({
        actor: otherStudent,
        placementId: "placement-1",
      }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("NOT_FOUND");
  });
});

describe("section context", () => {
  const context = {
    adviserName: "Ada Adviser",
    code: "BSIS4A",
    id: "section-1",
    ojtTargetMinutes: 25_800,
    programCode: "BSIS",
    programName: "BS Information Systems",
    studentCount: 32,
    termCode: "2026-1",
  };

  it("reads the adviser course and the student course", async () => {
    const memory = makeMemoryReads({
      reads: {
        listAdviserSectionContexts: () => Effect.succeed([context]),
        listStudentSectionContexts: () => Effect.succeed([context]),
      },
    });

    const adviserContext = await runWithMemory(
      memory,
      readSectionContexts({ actor: adviser })
    );
    const studentContext = await runWithMemory(
      memory,
      readSectionContexts({ actor: student })
    );

    expect(adviserContext[0]?.code).toBe("BSIS4A");
    expect(studentContext[0]?.ojtTargetMinutes).toBe(25_800);
  });

  it("keeps the admin out of the section context", async () => {
    const outcome = await codeOf(readSectionContexts({ actor: admin }));
    expect(outcome).toBe("FORBIDDEN");
  });
});

describe("school templates", () => {
  const template = {
    document: {
      documentId: "template-pef",
      fileName: "pef.pdf",
      sizeBytes: 1024,
    },
    instructions: "The adviser signs first, then the supervisor.",
    kind: "performance_evaluation_form" as const,
    publishedAt: "2026-08-02T00:00:00.000Z",
    version: 2,
  };

  it("lists the current templates of the own section course", async () => {
    const memory = makeMemoryReads({
      templates: {
        listCurrentTemplates: () => Effect.succeed([template]),
        scopedSectionCourseIds: () => Effect.succeed(["section-1"]),
      },
    });

    const rows = await runWithMemory(
      memory,
      listOjtTemplates({ actor: student })
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.label).toBe("Performance Evaluation Form (PEF)");
    expect(rows[0]?.version).toBe(2);
  });

  it("answers not found when the account holds no section course", async () => {
    const memory = makeMemoryReads({
      templates: { scopedSectionCourseIds: () => Effect.succeed([]) },
    });

    const outcome = await runWithMemory(
      memory,
      listOjtTemplates({ actor: adviser }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("NOT_FOUND");
  });

  it("keeps the PEF closed below the program target", async () => {
    const memory = makeMemoryReads({
      reads: {
        readStudentPlacement: () =>
          Effect.succeed({
            ...placement,
            hours: { recordedMinutes: 14_400, targetMinutes: 25_800 },
            pefBlockedReason:
              "The recorded hours do not reach the program target yet.",
            pefOpen: false,
          }),
      },
      templates: {
        findCurrentTemplate: () =>
          Effect.succeed({
            ...template,
            declaredType: "application/pdf",
            documentId: "template-pef",
            scanStatus: "ready",
            storageKey: "store/pef-v2.pdf",
          }),
        scopedSectionCourseIds: () => Effect.succeed(["section-1"]),
      },
    });

    const outcome = await runWithMemory(
      memory,
      openOjtTemplate({
        actor: student,
        kind: "performance_evaluation_form",
      }).pipe(
        Effect.match({
          onFailure: (error) => error.message,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toContain("do not reach the program target");
    expect(outcome).toContain("240 h");
  });

  it("opens the PEF at the target with a short link", async () => {
    const memory = makeMemoryReads({
      reads: { readStudentPlacement: () => Effect.succeed(placement) },
      templates: {
        findCurrentTemplate: () =>
          Effect.succeed({
            ...template,
            declaredType: "application/pdf",
            documentId: "template-pef",
            scanStatus: "ready",
            storageKey: "store/pef-v2.pdf",
          }),
        scopedSectionCourseIds: () => Effect.succeed(["section-1"]),
      },
    });

    const grant = await runWithMemory(
      memory,
      openOjtTemplate({ actor: student, kind: "performance_evaluation_form" })
    );

    expect(grant.expiresIn).toBe(300);
    expect(grant.storageKey).toBe("store/pef-v2.pdf");
    expect(grant.version).toBe(2);
  });

  it("opens a template that needs no hours target", async () => {
    const memory = makeMemoryReads({
      reads: {
        readStudentPlacement: () =>
          Effect.sync(() => {
            throw new Error("The endorsement letter needs no placement read.");
          }),
      },
      templates: {
        findCurrentTemplate: () =>
          Effect.succeed({
            ...template,
            declaredType: "application/pdf",
            documentId: "template-endorsement",
            kind: "endorsement_letter",
            scanStatus: "ready",
            storageKey: "store/endorsement-v1.pdf",
            version: 1,
          }),
        scopedSectionCourseIds: () => Effect.succeed(["section-1"]),
      },
    });

    const grant = await runWithMemory(
      memory,
      openOjtTemplate({ actor: student, kind: "endorsement_letter" })
    );

    expect(grant.kind).toBe("endorsement_letter");
    expect(grant.label).toBe("Endorsement letter");
  });

  it("lets the adviser open the PEF without the hours gate", async () => {
    const memory = makeMemoryReads({
      templates: {
        findCurrentTemplate: () =>
          Effect.succeed({
            ...template,
            declaredType: "application/pdf",
            documentId: "template-pef",
            scanStatus: "ready",
            storageKey: "store/pef-v2.pdf",
          }),
        scopedSectionCourseIds: () => Effect.succeed(["section-1"]),
      },
    });

    const grant = await runWithMemory(
      memory,
      openOjtTemplate({ actor: adviser, kind: "performance_evaluation_form" })
    );

    expect(grant.documentId).toBe("template-pef");
  });

  it("publishes a template with the label and records the version", async () => {
    const memory = makeMemoryReads({
      templates: {
        publishTemplate: (input) =>
          Effect.succeed({
            ...template,
            instructions: input.instructions,
            kind: input.kind,
            version: 3,
          }),
      },
    });

    const row = await runWithMemory(
      memory,
      publishOjtTemplate({
        actor: adviser,
        documentId: "document-template",
        instructions: "The adviser signs first, then the supervisor.",
        kind: "performance_evaluation_form",
        sectionCourseId: "section-1",
      })
    );

    expect(row.version).toBe(3);
    expect(row.label).toBe("Performance Evaluation Form (PEF)");
  });

  it("refuses a template publish with short instructions", async () => {
    const memory = makeMemoryReads({});

    const outcome = await runWithMemory(
      memory,
      publishOjtTemplate({
        actor: adviser,
        documentId: "document-template",
        instructions: "short",
        kind: "memorandum_of_agreement",
        sectionCourseId: "section-1",
      }).pipe(
        Effect.match({
          onFailure: (error) => error.code,
          onSuccess: () => "done",
        })
      )
    );

    expect(outcome).toBe("VALIDATION");
  });

  it("keeps the auditor out of the template publish", async () => {
    const outcome = await codeOf(
      publishOjtTemplate({
        actor: auditor,
        documentId: "document-template",
        instructions: "The adviser shares the school draft with the student.",
        kind: "memorandum_of_agreement",
        sectionCourseId: "section-1",
      })
    );

    expect(outcome).toBe("FORBIDDEN");
  });
});

void messageOf;
