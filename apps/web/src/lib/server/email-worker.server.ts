import {
  relayDueNotices,
  relayEmailJobs,
} from "@catalyst-v2/core/notifications";
import { Effect } from "effect";

import { runServerEffect } from "./effect-result.server";
import { deliverInvitationEffect } from "./invitation-delivery.server";

export interface EmailWorkerResult {
  readonly failed: number;
  readonly invitations: number;
  readonly notices: number;
  readonly other: number;
  readonly rounds: number;
  readonly sent: number;
}

export type EmailWorkerOutcome =
  | { readonly ok: true; readonly value: EmailWorkerResult }
  | { readonly error: unknown; readonly ok: false };

const maxRounds = 25;
const maxInvitationsPerRound = 50;

interface InvitationDrain {
  readonly failed: number;
  readonly invitations: number;
  readonly sent: number;
}

interface WorkerTotals extends InvitationDrain {
  readonly notices: number;
  readonly other: number;
}

const drainInvitations = Effect.gen(function* drainInvitationsEffect() {
  let failed = 0;
  let invitations = 0;
  let sent = 0;

  for (let index = 0; index < maxInvitationsPerRound; index += 1) {
    const outcome = yield* deliverInvitationEffect();

    if (outcome === "idle") {
      break;
    }

    invitations += 1;

    if (outcome === "accepted") {
      sent += 1;
    } else {
      failed += 1;
    }
  }

  return { failed, invitations, sent } satisfies InvitationDrain;
});

const emptyTotals: WorkerTotals = {
  failed: 0,
  invitations: 0,
  notices: 0,
  other: 0,
  sent: 0,
};

const workerStep = (totals: WorkerTotals, now: Date) =>
  Effect.gen(function* workerStepEffect() {
    const otherResult = yield* relayEmailJobs({ now });
    const noticeResult = yield* relayDueNotices({ now });
    const invitationResult = yield* drainInvitations;

    const nextTotals: WorkerTotals = {
      failed:
        totals.failed +
        otherResult.failed +
        noticeResult.failed +
        invitationResult.failed,
      invitations: totals.invitations + invitationResult.invitations,
      notices: totals.notices + noticeResult.sent + noticeResult.failed,
      other: totals.other + otherResult.sent + otherResult.failed,
      sent:
        totals.sent +
        otherResult.sent +
        noticeResult.sent +
        invitationResult.sent,
    };

    const progress =
      otherResult.sent +
      otherResult.failed +
      noticeResult.sent +
      noticeResult.failed +
      invitationResult.invitations;

    return { progress, totals: nextTotals };
  });

const runWorkerEffect = (now: Date) =>
  Effect.gen(function* workerEffect() {
    let totals = emptyTotals;
    let rounds = 0;

    for (let round = 0; round < maxRounds; round += 1) {
      const step = yield* workerStep(totals, now);

      const { totals: nextTotals } = step;

      totals = nextTotals;
      rounds = round + 1;

      if (step.progress === 0) {
        break;
      }
    }

    return { ...totals, rounds } satisfies EmailWorkerResult;
  });

export const runEmailWorker = async (input?: { now?: Date }) => {
  const result = await runServerEffect(
    runWorkerEffect(input?.now ?? new Date())
  );

  if (!result.ok) {
    return {
      error: result.error,
      ok: false,
    } satisfies EmailWorkerOutcome;
  }

  return { ok: true, value: result.value } satisfies EmailWorkerOutcome;
};
