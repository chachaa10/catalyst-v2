import { listStudents } from "@catalyst-v2/core/students";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult } from "./result.server.js";

/**
 * The own student facts that the posting screens show: the year level, the
 * program, and the live placement state. The screen uses the facts for the
 * eligibility note. The apply action still enforces the rule.
 */
export interface OwnStudentFacts {
  placementState: "active" | "completed" | "ended" | "none";
  programCode: string;
  yearLevel: number;
}

export const getOwnStudentFacts = (
  input: ActorInput
): Promise<OjtResult<OwnStudentFacts | null>> =>
  runOjt(listStudents({ actor: input.actor })).then((result) => {
    if (!result.ok) {
      return result;
    }
    const [row] = result.value;
    return {
      ok: true as const,
      value: row
        ? {
            placementState: row.placementState,
            programCode: row.programCode,
            yearLevel: row.yearLevel,
          }
        : null,
    };
  });
