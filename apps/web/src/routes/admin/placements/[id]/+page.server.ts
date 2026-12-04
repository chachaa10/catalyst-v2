import { recordSensitiveRead } from "@catalyst-v2/core/audit";
import {
  endPlacement,
  getPlacement,
  listAdvisers,
  reassignPlacementAdviser,
} from "@catalyst-v2/core/placements";
import type {
  PlacementDetail,
  PlacementOverview,
} from "@catalyst-v2/core/placements";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan, requirePermission } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { endPlacementSchema, reassignPlacementSchema } from "./schema.js";

type NoticeTone = "error" | "success";

const notice = (text: string, tone: NoticeTone) => ({ text, tone });

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const placementDetailSchema = Schema.Struct({
  adviserId: Schema.String,
  adviserName: Schema.String,
  companyId: Schema.NullOr(Schema.String),
  companyName: Schema.String,
  completionId: Schema.NullOr(Schema.String),
  completionStatus: Schema.String,
  employerConfirmed: Schema.Boolean,
  endsAt: Schema.String,
  evaluations: Schema.Array(
    Schema.Struct({
      evaluatorRole: Schema.String,
      id: Schema.String,
      status: Schema.String,
    })
  ),
  id: Schema.String,
  profileId: Schema.String,
  programId: Schema.String,
  sectionCourseId: Schema.String,
  startsAt: Schema.String,
  status: Schema.String,
  studentCode: Schema.String,
  supervisorName: Schema.NullOr(Schema.String),
  termId: Schema.String,
  totals: Schema.Struct({
    approvedHours: Schema.Finite,
    courseHours: Schema.Finite,
  }),
});

const isPlacementDetail = (value: unknown): value is PlacementDetail =>
  Schema.is(placementDetailSchema)(value);

const placementOverviewSchema = Schema.Struct({
  adviserId: Schema.String,
  adviserName: Schema.String,
  companyName: Schema.String,
  hours: Schema.Unknown,
  id: Schema.String,
  programCode: Schema.String,
  sectionCourseCode: Schema.String,
  startedAt: Schema.String,
  status: Schema.String,
  studentName: Schema.String,
});

const isPlacementOverview = (value: unknown): value is PlacementOverview =>
  Schema.is(placementOverviewSchema)(value);

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return isText(value) ? value : "";
};

const readPlacement = async (
  actor: Awaited<ReturnType<typeof loadAdminActor>>["actor"],
  placementId: string
) => {
  const result = await runServerEffect(getPlacement({ actor, placementId }));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const raw: unknown = result.value;

  if (!isPlacementDetail(raw)) {
    error(500, "Placement data is invalid.");
  }

  return raw;
};

export const load = (async ({ params, request }) => {
  const { actor } = await loadAdminActor(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "placement",
    targetId: params.id,
    targetType: "placement",
  });

  const placement = await readPlacement(actor, params.id);

  const can = loadCan(actor);

  const advisers = can("placement", "move")
    ? await runtime.runPromise(listAdvisers({ actor }))
    : [];

  const read = await runServerEffect(
    recordSensitiveRead({
      actor,
      read: "student_record",
      targetId: placement.profileId,
      targetType: "student",
    })
  );

  if (!read.ok) {
    error(appErrorStatus(read.error), appErrorMessage(read.error));
  }

  return {
    advisers,
    canEnd: can("placement", "end"),
    canMove: can("placement", "move"),
    placement,
    values: {
      end: { effectiveDate: "", placementId: placement.id, reason: "" },
      move: { adviserId: "", placementId: placement.id, reason: "" },
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();

    const parsed = endPlacementSchema.safeParse({
      effectiveDate: field(form, "effectiveDate"),
      placementId: field(form, "placementId"),
      reason: field(form, "reason"),
    });

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }

    const result = await runServerEffect(
      endPlacement({
        actor,
        effectiveDate: parsed.data.effectiveDate,
        placementId: parsed.data.placementId,
        reason: parsed.data.reason,
      })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.endPlacement.failure, {
          reason: appErrorMessage(result.error),
        }),
        notice: notice(
          fill(feedback.endPlacement.failure, {
            reason: appErrorMessage(result.error),
          }),
          "error"
        ),
      });
    }

    const placement = await readPlacement(actor, parsed.data.placementId);

    return {
      announce: feedback.endPlacement.announce,
      notice: notice(feedback.endPlacement.success, "success"),
      placement,
    };
  },

  reassign: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();

    const parsed = reassignPlacementSchema.safeParse({
      adviserId: field(form, "adviserId"),
      placementId: field(form, "placementId"),
      reason: field(form, "reason"),
    });

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }

    const result = await runServerEffect(
      reassignPlacementAdviser({
        actor,
        adviserId: parsed.data.adviserId,
        placementId: parsed.data.placementId,
        reason: parsed.data.reason,
      })
    );

    if (!result.ok) {
      const text = fill(feedback.movePlacement.failure, {
        reason: appErrorMessage(result.error),
      });

      return fail(appErrorStatus(result.error), {
        error: text,
        notice: notice(text, "error"),
      });
    }

    const raw: unknown = result.value;

    if (!isPlacementOverview(raw)) {
      error(500, "Adviser handover data is invalid.");
    }

    const placement = await readPlacement(actor, parsed.data.placementId);

    return {
      announce: feedback.movePlacement.announce,
      notice: notice(
        fill(feedback.movePlacement.success, {
          name: raw.adviserName,
        }),
        "success"
      ),
      placement,
    };
  },
} satisfies Actions;
