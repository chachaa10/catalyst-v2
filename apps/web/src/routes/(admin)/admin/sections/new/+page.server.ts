import {
  createSection,
  createSectionSchema,
  listPrograms,
  listSections,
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
    abbreviation: program.abbreviation,
    label: `${program.name} (${program.code})`,
    ojtStartYear: program.ojtStartYear,
    value: program.code,
  }));

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const [termsResult, programsResult, sectionsResult] = await Promise.all([
      runServerEffect(listTerms({ actor, search: "", state: "" })),
      runServerEffect(listPrograms({ actor })),
      runServerEffect(
        listSections({
          actor,
          programCode: "",
          termCode: "",
          search: "",
          archive: "all",
        })
      ),
    ]);

    const termCodeById = new Map(
      (termsResult.ok ? termsResult.value : []).map((term) => [
        term.id,
        term.code,
      ])
    );

    return {
      existingSections: sectionsResult.ok
        ? sectionsResult.value.map((section) => ({
            archived: section.archivedAt !== null,
            code: section.code,
            programCode: section.programCode,
            termCode: termCodeById.get(section.termId) ?? section.termCode,
          }))
        : [],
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
      Schema.decodeUnknownEffect(createSectionSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      createSection({
        actor,
        programCode: decoded.value.programCode,
        sectionLetter: decoded.value.sectionLetter,
        termCode: decoded.value.termCode,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Section ${result.value.code} created in ${result.value.programName} (${result.value.programCode}) for term ${result.value.termCode}.`,
      {
        changes: [
          `Program: ${result.value.programName} (${result.value.programCode})`,
          `Term: ${result.value.termCode}`,
        ],
        link: {
          href: `/admin/sections/${result.value.id}`,
          label: "View section",
        },
        title: "Section created",
      }
    );

    return redirect(307, "/admin/sections");
  },
} satisfies Actions;
