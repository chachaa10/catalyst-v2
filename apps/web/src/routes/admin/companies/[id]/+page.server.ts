import { auditForTarget } from "@catalyst-v2/core/audit";
import { decideCompany, getCompany } from "@catalyst-v2/core/organizations";
import type {
  CompanyDetail,
  CompanyStatus,
} from "@catalyst-v2/core/organizations";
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
import type { DecisionOption } from "./schema.js";
import { companyDecisionFormSchema } from "./schema.js";

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const companyDetailSchema = Schema.Struct({
  accreditation: Schema.NullOr(Schema.String),
  activePlacements: Schema.Finite,
  address: Schema.String,
  contactEmail: Schema.String,
  contactName: Schema.String,
  description: Schema.NullOr(Schema.String),
  id: Schema.String,
  industry: Schema.String,
  members: Schema.Finite,
  moaEndsAt: Schema.NullOr(Schema.String),
  moaStatus: Schema.NullOr(Schema.String),
  name: Schema.String,
  postings: Schema.Finite,
  rejectionReason: Schema.NullOr(Schema.String),
  status: Schema.String,
  suspensionReason: Schema.NullOr(Schema.String),
  website: Schema.NullOr(Schema.String),
});

const isCompanyDetail = (value: unknown): value is CompanyDetail =>
  Schema.is(companyDetailSchema)(value);

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return isText(value) ? value : "";
};

const optionsFor = (status: CompanyStatus) => {
  if (status === "approved") {
    return [
      {
        action: "suspend",
        decision: "suspend",
        label: "Suspend",
        reason: "required",
      },
    ] satisfies DecisionOption[];
  }

  if (status === "suspended") {
    return [
      {
        action: "reinstate",
        decision: "reinstate",
        label: "Reinstate",
        reason: "required",
      },
    ] satisfies DecisionOption[];
  }

  return [] satisfies DecisionOption[];
};

const entries = {
  approve: feedback.approveCompany,
  reinstate: feedback.reinstateCompany,
  reject: feedback.rejectCompany,
  suspend: feedback.suspendCompany,
} as const;

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  if (actor === null || actor === undefined) {
    error(401, "Unauthorized");
  }

  const can = loadCan(actor);

  const result = await runServerEffect(
    getCompany({ actor, companyId: params.id })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const raw: unknown = result.value;

  if (!isCompanyDetail(raw)) {
    error(500, "Company data is invalid.");
  }

  const audit = await runtime.runPromise(
    auditForTarget({ actor, targetId: params.id, targetType: "company" })
  );

  const decisionOptions = optionsFor(raw.status).filter((option) =>
    can("company", option.action)
  );

  return {
    audit,
    company: raw,
    decisionOptions,
    values: {
      decision: decisionOptions[0]?.decision ?? "approve",
      reason: "",
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ params, request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();

    const parsed = companyDecisionFormSchema.safeParse({
      decision: field(form, "decision"),
      reason: field(form, "reason"),
    });

    if (!parsed.success) {
      return fail(400, {
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
      });
    }

    const result = await runServerEffect(
      decideCompany({
        actor,
        companyId: params.id,
        decision: parsed.data.decision,
        reason: parsed.data.reason,
      })
    );

    const entry = entries[parsed.data.decision];

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, { reason: appErrorMessage(result.error) }),
        notice: null,
      });
    }

    const [companyResult, audit] = await Promise.all([
      runServerEffect(getCompany({ actor, companyId: params.id })),
      runtime.runPromise(
        auditForTarget({ actor, targetId: params.id, targetType: "company" })
      ),
    ]);

    if (!companyResult.ok) {
      error(
        appErrorStatus(companyResult.error),
        appErrorMessage(companyResult.error)
      );
    }

    const raw: unknown = companyResult.value;

    if (!isCompanyDetail(raw)) {
      error(500, "Company data is invalid.");
    }

    return {
      announce: entry.announce,
      audit,
      company: raw,
      notice: entry.success,
    };
  },
} satisfies Actions;
