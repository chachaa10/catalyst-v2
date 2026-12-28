import type { StudentRequirementsFacts } from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { Effect, Option } from "effect";

import { PlacementCreditReader } from "./ports/placement-credit-reader";

export const withPlacementCredit = (
  actor: Actor,
  facts: StudentRequirementsFacts
) =>
  Effect.gen(function* withPlacementCreditEffect() {
    if (facts.placement === null) {
      return facts;
    }

    const reader = yield* Effect.serviceOption(PlacementCreditReader);

    if (Option.isNone(reader)) {
      return facts;
    }

    const summary = yield* reader.value.readSummary({
      actor,
      placementId: facts.placement.slug,
    });

    return {
      ...facts,
      placement: {
        ...facts.placement,
        approvedMinutes: summary.officialMinutes,
        officialMinutes: summary.officialMinutes,
      },
    } satisfies StudentRequirementsFacts;
  });
