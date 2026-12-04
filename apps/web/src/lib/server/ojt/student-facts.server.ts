import { listStudents } from "@catalyst-v2/core/students";

import { runOjt } from "./result.server.js";
import type { ActorInput } from "./result.server.js";

export interface OwnStudentFacts {
  placementState: "active" | "completed" | "ended" | "none";
  programCode: string;
  yearLevel: number;
}

export const getOwnStudentFacts = async (input: ActorInput) =>
  await runOjt(listStudents({ actor: input.actor })).then((result) => {
    if (!result.ok) {
      return result;
    }

    const [row] = result.value;

    return {
      ok: true as const,
      value:
        row === undefined
          ? null
          : {
              placementState: row.placementState,
              programCode: row.programCode,
              yearLevel: row.yearLevel,
            },
    };
  });
