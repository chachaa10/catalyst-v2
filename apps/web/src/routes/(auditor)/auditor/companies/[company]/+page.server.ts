import {
  archiveBlockerLabels,
  archiveCompany,
  archiveCompanySchema,
  companyEvidenceGapMessage,
  companyLifecycleStateLabels,
  getCompany,
  getCompanyLifecycle,
  restoreCompany,
  restoreCompanySchema,
} from "@catalyst-v2/core/organizations";
import {
  vacateRepresentative,
  vacateRepresentativeSchema,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import {
  companyActionLabel,
  companyRestrictionLabels,
  companyStatusLabel,
  companyStatusTone,
  formatManilaDateTime,
  restorationDescription,
} from "#lib/features/companies/company-lifecycle-view.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failureResult = (cause: unknown) => {
  const failure = diagnose(cause);

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
  });
};

const counted = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

export const load = (async ({ locals, params }) => {
  const { account, actor } = await loadRoleHome(locals.session, "auditor");

  const [result, detailResult] = await Promise.all([
    runServerEffect(getCompanyLifecycle({ actor, companyId: params.company })),
    runServerEffect(getCompany({ actor, companyId: params.company })),
  ]);

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  const company = result.value;
  const detail = detailResult.ok ? detailResult.value : null;

  const evidenceGaps = company.evidenceGaps.map((gap) => ({
    ...gap,
    message: companyEvidenceGapMessage(gap),
  }));

  const history = company.history.map((row) => ({
    ...row,
    actionLabel: companyActionLabel(row.action),
    createdAtLabel: formatManilaDateTime(row.createdAt),
    valueLabel:
      row.value === null
        ? null
        : companyStatusLabel(companyLifecycleStateLabels, row.value),
  }));

  return {
    account,
    archivedAtLabel: formatManilaDateTime(company.archivedAt),
    blockerLabels: archiveBlockerLabels,
    company: {
      ...company,
      evidenceGaps,
      history,
      restrictions: companyRestrictionLabels(company),
      statusLabel: companyStatusLabel(
        companyLifecycleStateLabels,
        company.status
      ),
      statusTone: companyStatusTone(company.status),
    },
    lastActivityLabel:
      company.lastRecruitmentActivityAt === null
        ? "No recruitment activity yet"
        : formatManilaDateTime(company.lastRecruitmentActivityAt),
    representative:
      detail === null
        ? null
        : {
            email: detail.representativeEmail,
            name: detail.representativeName,
            userId: detail.representativeUserId,
            vacantAt: detail.vacantAt,
            vacancyReason: detail.vacancyReason,
          },
    restoreDescription: restorationDescription({
      ...company,
      evidenceGaps,
    }),
    verifiedAtLabel: formatManilaDateTime(company.verifiedAt),
  };
}) satisfies PageServerLoad;

export const actions = {
  archive: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const parsed = Schema.decodeOption(archiveCompanySchema)({
      companyId: params.company,
      reason: textOf(body, "reason"),
    });

    if (Option.isNone(parsed)) {
      return fail(400, {
        error: "Write the reason to archive this company.",
        fieldErrors: { reason: "Write the reason to archive this company." },
      });
    }

    const result = await runServerEffect(
      archiveCompany({
        actor,
        companyId: parsed.value.companyId,
        reason: parsed.value.reason,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `${result.value.name} is archived. It is hidden from discovery and new registration choices while authorized history stays available.`,
      ok: true,
    };
  },
  restore: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const parsed = Schema.decodeOption(restoreCompanySchema)({
      companyId: params.company,
      reason: textOf(body, "reason"),
    });

    if (Option.isNone(parsed)) {
      return fail(400, {
        error: "Write the reason to restore this company.",
        fieldErrors: { reason: "Write the reason to restore this company." },
      });
    }

    const result = await runServerEffect(
      restoreCompany({
        actor,
        companyId: parsed.value.companyId,
        reason: parsed.value.reason,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    const { approvalReused, company, requestedEvidence } = result.value;

    if (approvalReused) {
      return {
        message: `${company.name} is restored to Verified. The previous approval is reused because all applicable evidence is valid.`,
        ok: true,
      };
    }

    if (requestedEvidence.length > 0) {
      return {
        message: `${company.name} is restored to Needs revision. Requested ${requestedEvidence
          .map((gap) => `${gap.name} (${gap.reason})`)
          .join(", ")}. Separate restrictions remain in place.`,
        ok: true,
      };
    }

    return {
      message: `${company.name} is restored to ${companyLifecycleStateLabels[company.status]}. Separate restrictions remain in place.`,
      ok: true,
    };
  },
  vacateRepresentative: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const parsed = Schema.decodeOption(vacateRepresentativeSchema)({
      companyId: params.company,
      reason: textOf(body, "reason"),
      userId: textOf(body, "userId"),
    });

    if (Option.isNone(parsed)) {
      return fail(400, {
        error: "Choose the current representative and write a vacancy reason.",
        fieldErrors: {
          reason: "Write the reason for the representative vacancy.",
        },
      });
    }

    const result = await runServerEffect(
      vacateRepresentative(actor, parsed.value)
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    const { cancelledInterviews, notifiedStudents, vacated } = result.value;

    if (!vacated) {
      return {
        message:
          "The previous representative account access is revoked. The approved successor stays active.",
        ok: true,
        title: "Representative access revoked",
      };
    }

    return {
      message: `Representative access revoked. Recruitment is paused until an eligible successor is approved. Cancelled ${counted(cancelledInterviews, "upcoming interview", "upcoming interviews")} and notified ${counted(notifiedStudents, "student", "students")}.`,
      ok: true,
      title: "Representative vacancy",
    };
  },
} satisfies Actions;
