import {
  listStudentRequirements,
  readStudentRequirement,
} from "@catalyst-v2/core/requirements";
import { Effect } from "effect";

import {
  requirementDetailWithCopy,
  requirementsListWithCopy,
} from "#lib/features/student/requirements/copy.ts";

export const listStudentRequirementsView = (
  input: Parameters<typeof listStudentRequirements>[0]
) => Effect.map(listStudentRequirements(input), requirementsListWithCopy);

export const readStudentRequirementView = (
  input: Parameters<typeof readStudentRequirement>[0]
) => Effect.map(readStudentRequirement(input), requirementDetailWithCopy);
