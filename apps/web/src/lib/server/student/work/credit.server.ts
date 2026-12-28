import type { Actor } from "@catalyst-v2/core/identity";
import { readPlacementWorkSummary } from "@catalyst-v2/core/ojt-records";

import { studentStatusLabel } from "#lib/features/student/format.ts";
import type { CreditPageRead } from "#lib/features/student/work/credit/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export const readCreditPage = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const result = await runServerEffect(
    readPlacementWorkSummary({
      actor: input.actor,
      placementId: input.placementId,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies CreditPageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies CreditPageRead;
  }

  const { blockedReason, canRecord, credit, placement } = result.value;

  return {
    kind: "ready",
    value: {
      actualMinutes: credit.actualMinutes,
      approvedOvertimeMinutes: credit.approvedOvertimeMinutes,
      authorizedOvertimeMinutes: credit.authorizedOvertimeMinutes,
      blockedReason,
      canRecord,
      carryOverMinutes: credit.carryOverMinutes,
      companyName: placement.companyName,
      creditCeilingMinutes: credit.creditCeilingMinutes,
      creditWithheldMinutes: credit.creditWithheldMinutes,
      deniedOvertimeMinutes: credit.deniedOvertimeMinutes,
      excessMinutes: credit.excessMinutes,
      officialMinutes: credit.officialMinutes,
      pefThresholdMinutes: credit.pefThresholdMinutes,
      pefUnlocked: credit.pefUnlocked,
      pendingOvertimeMinutes: credit.pendingOvertimeMinutes,
      positionTitle: placement.positionTitle,
      programCode: placement.programCode,
      programName: placement.programName,
      progressPercent: credit.progressPercent,
      regularMinutes: credit.regularMinutes,
      remainingMinutes: credit.remainingMinutes,
      statusLabel: studentStatusLabel(placement.status),
      targetMinutes: credit.targetMinutes,
      verifiedMinutes: credit.verifiedMinutes,
    },
  } satisfies CreditPageRead;
};
