import {
  assignProgramAdviser,
  assignProgramAdviserSchema,
  listAdvisers,
  listPrograms,
  listTerms,
} from "@catalyst-v2/core/academics";
import type {
  AdviserOption,
  ProgramRow,
  TermRow,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failFor = (cause: unknown) =>
  Schema.isSchemaError(cause)
    ? fail(400, { error: appErrorMessage(cause) })
    : failWith(cause);

const programOptionsOf = (programs: readonly ProgramRow[]) =>
  programs.map((program) => ({
    label: `${program.code.toUpperCase()} · ${program.name}`,
    value: program.code,
  }));

const termOptionsOf = (terms: readonly TermRow[]) =>
  terms.map((term) => ({
    label: `${term.code} · ${term.name}`,
    value: term.code,
  }));

const adviserOptionsOf = (advisers: readonly AdviserOption[]) =>
  advisers.map((adviser) => ({
    label: `${adviser.name} (${adviser.email})`,
    value: adviser.id,
  }));

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const [programsResult, termsResult, advisersResult] = await Promise.all([
      runServerEffect(listPrograms({ actor })),
      runServerEffect(listTerms({ actor, search: "", state: "all" })),
      runServerEffect(listAdvisers({ actor })),
    ]);

    return {
      advisers: advisersResult.ok ? adviserOptionsOf(advisersResult.value) : [],
      programs: programsResult.ok ? programOptionsOf(programsResult.value) : [],
      terms: termsResult.ok ? termOptionsOf(termsResult.value) : [],
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(assignProgramAdviserSchema, {
        errors: "all",
      })(formRecord(formData))
    );

    if (!decoded.ok) {
      return failFor(decoded.error);
    }

    const result = await runServerEffect(
      assignProgramAdviser({
        actor,
        adviserId: decoded.value.adviserId,
        programCode: decoded.value.programCode,
        termCode: decoded.value.termCode,
      })
    );

    if (!result.ok) {
      return failFor(result.error);
    }

    setFlash(
      cookies,
      `${result.value.adviserName} now owns all sections of ${result.value.programCode.toUpperCase()} in ${result.value.termCode}.`,
      {
        changes: [
          `Program: ${result.value.programCode.toUpperCase()}`,
          `Term: ${result.value.termCode}`,
          `Adviser: ${result.value.adviserName}`,
        ],
        title: "Program adviser assigned",
      }
    );

    return redirect(307, `/admin/section-courses/${result.value.id}`);
  },
} satisfies Actions;
