import {
  createSection,
  createSectionSchema,
  listPrograms,
  listTerms,
} from "@catalyst-v2/core/academics";
import type { ProgramRow, TermRow } from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const termOptionsOf = (terms: readonly TermRow[]) =>
  terms.map((term) => ({
    label: `${term.name} (${term.code})`,
    value: term.code,
  }));

const programOptionsOf = (programs: readonly ProgramRow[]) =>
  programs.map((program) => ({
    label: `${program.name} (${program.code})`,
    value: program.code,
  }));

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [termsResult, programsResult] = await Promise.all([
    runServerEffect(listTerms({ actor, search: "", state: "" })),
    runServerEffect(listPrograms({ actor })),
  ]);

  return {
    programs: programsResult.ok ? programOptionsOf(programsResult.value) : [],
    terms: termsResult.ok ? termOptionsOf(termsResult.value) : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(createSectionSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      createSection({
        actor,
        code: decoded.value.code,
        programCode: decoded.value.programCode,
        termCode: decoded.value.termCode,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Section created.");

    return redirect(307, "/admin/sections");
  },
} satisfies Actions;
