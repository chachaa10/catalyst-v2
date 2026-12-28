import { Effect } from "effect";

import { StudentRequirementsRepository } from "./ports/requirements-repository";
import type { InitialRequirementsClearanceInput } from "./ports/requirements-repository";

export const readInitialRequirementsClearance = Effect.fn(
  "requirements.readInitialRequirementsClearance"
)(function* readInitialRequirementsClearance(
  input: readonly InitialRequirementsClearanceInput[]
) {
  const repository = yield* StudentRequirementsRepository;

  return yield* repository.readInitialRequirementsClearance(input);
});
