import { auditForTarget } from "@catalyst-v2/core/audit";
import type { AuditRow } from "@catalyst-v2/core/audit";
import {
  assignCase,
  getCase,
  listAuditors,
  reassignCase,
  reopenCase,
} from "@catalyst-v2/core/verification";
import type { VerificationCaseDetail } from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { assignAuditorSchema, reopenCaseSchema } from "./schema.js";

const assignEntries = {
  assign: feedback.assignAuditor,
  reassign: feedback.reassignAuditor,
} as const;

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const auditRowSchema = Schema.Struct({
  action: Schema.String,
  actorId: Schema.NullOr(Schema.String),
  actorName: Schema.NullOr(Schema.String),
  actorRole: Schema.NullOr(Schema.String),
  archivedAt: Schema.Unknown,
  createdAt: Schema.Unknown,
  id: Schema.String,
  metadata: Schema.Unknown,
  outcome: Schema.String,
  reason: Schema.NullOr(Schema.String),
  requestId: Schema.NullOr(Schema.String),
  targetId: Schema.NullOr(Schema.String),
  targetType: Schema.String,
});

const isAuditRows = (value: unknown): value is AuditRow[] =>
  Schema.is(Schema.Array(auditRowSchema))(value);

const verificationCaseDetailSchema = Schema.Struct({
  ageDays: Schema.Finite,
  auditorId: Schema.NullOr(Schema.String),
  auditorName: Schema.NullOr(Schema.String),
  companyId: Schema.String,
  companyName: Schema.String,
  decisionDate: Schema.NullOr(Schema.String),
  decisionReason: Schema.NullOr(Schema.String),
  id: Schema.String,
  programCode: Schema.String,
  programId: Schema.String,
  reopenedAt: Schema.NullOr(Schema.String),
  reopenedById: Schema.NullOr(Schema.String),
  status: Schema.String,
  submittedAt: Schema.NullOr(Schema.String),
  termCode: Schema.String,
  termId: Schema.String,
});

const isVerificationCaseDetail = (
  value: unknown
): value is VerificationCaseDetail =>
  Schema.is(verificationCaseDetailSchema)(value);

const fieldText = (form: FormData, name: string) => {
  const value = form.get(name);

  return isText(value) ? value : "";
};

const refreshCase = async (
  actor: Awaited<ReturnType<typeof loadAdminActor>>["actor"],
  caseId: string
) => {
  const [caseResult, auditResult] = await Promise.all([
    runServerEffect(getCase({ actor, caseId })),
    runServerEffect(
      auditForTarget({ actor, targetId: caseId, targetType: "case" })
    ),
  ]);

  if (!caseResult.ok) {
    error(appErrorStatus(caseResult.error), appErrorMessage(caseResult.error));
  }

  if (!auditResult.ok) {
    error(
      appErrorStatus(auditResult.error),
      appErrorMessage(auditResult.error)
    );
  }

  const caseRaw: unknown = caseResult.value;
  const auditRaw: unknown = auditResult.value;

  if (!isVerificationCaseDetail(caseRaw)) {
    error(500, "Case data is invalid.");
  }

  if (!isAuditRows(auditRaw)) {
    error(500, "Audit data is invalid.");
  }

  return { audit: auditRaw, caseRow: caseRaw };
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const can = loadCan(actor);
  const result = await runServerEffect(getCase({ actor, caseId: params.id }));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const caseRaw: unknown = result.value;

  if (!isVerificationCaseDetail(caseRaw)) {
    error(500, "Case data is invalid.");
  }

  const caseRow = caseRaw;
  const canAssign = can("case", "assign");

  const auditors = canAssign
    ? await runtime.runPromise(listAuditors({ actor }))
    : [];

  const auditResult = await runServerEffect(
    auditForTarget({ actor, targetId: caseRow.id, targetType: "case" })
  );

  if (!auditResult.ok) {
    error(
      appErrorStatus(auditResult.error),
      appErrorMessage(auditResult.error)
    );
  }

  const auditRaw: unknown = auditResult.value;

  if (!isAuditRows(auditRaw)) {
    error(500, "Audit data is invalid.");
  }

  return {
    audit: auditRaw,
    auditors,
    canAssign,
    canReopen: can("case", "reopen"),
    caseRow,
    values: {
      auditorId: "",
      mode:
        caseRow.auditorId === null || caseRow.auditorId === ""
          ? ("assign" as const)
          : ("reassign" as const),
      reason: "",
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  assign: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();

    const parsed = assignAuditorSchema.safeParse({
      auditorId: fieldText(form, "auditorId"),
      mode: fieldText(form, "mode"),
      reason: fieldText(form, "reason"),
    });

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
        values: Object.fromEntries(form),
      });
    }

    const entry = assignEntries[parsed.data.mode];
    const reason = parsed.data.reason.trim();

    if (parsed.data.mode === "reassign" && reason.length === 0) {
      return fail(400, {
        error: fill(entry.failure, { reason: "The reason is needed." }),
        notice: null,
      });
    }

    const result = await runServerEffect(
      parsed.data.mode === "reassign"
        ? reassignCase({
            actor,
            auditorId: parsed.data.auditorId,
            caseId: params.id,
            reason,
          })
        : assignCase({
            actor,
            auditorId: parsed.data.auditorId,
            caseId: params.id,
          })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        notice: null,
      });
    }

    const assignedRaw: unknown = result.value;

    if (!isVerificationCaseDetail(assignedRaw)) {
      error(500, "Case data is invalid.");
    }

    return {
      announce: entry.announce,
      notice: fill(entry.success, {
        name: assignedRaw.auditorName ?? "the auditor",
      }),
      ...(await refreshCase(actor, params.id)),
    };
  },
  reopen: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();

    const parsed = reopenCaseSchema.safeParse({
      reason: fieldText(form, "reason"),
    });

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }

    const result = await runServerEffect(
      reopenCase({ actor, caseId: params.id, reason: parsed.data.reason })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.reopenCase.failure, {
          reason: appErrorMessage(result.error),
        }),
        notice: null,
      });
    }

    return {
      announce: feedback.reopenCase.announce,
      notice: feedback.reopenCase.success,
      ...(await refreshCase(actor, params.id)),
    };
  },
} satisfies Actions;
