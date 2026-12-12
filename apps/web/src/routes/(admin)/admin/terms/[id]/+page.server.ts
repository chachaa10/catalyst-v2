import {
  archiveRecordSchema,
  archiveTerm,
  getTerm,
  restoreRecordSchema,
  restoreTerm,
  setTermState,
  setTermStateSchema,
  updateTerm,
  updateTermSchema,
} from "@catalyst-v2/core/academics";
import type { TermDetail } from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface TermFact {
  archived: boolean;
  code: string;
  courseCount: number;
  createdAt: string;
  endsAt: string;
  endsDate: string;
  id: string;
  name: string;
  sectionCount: number;
  startsAt: string;
  startsDate: string;
  state: string;
  studentCount: number;
  updatedAt: string;
}

const termFactOf = (term: TermDetail) => {
  const fact: TermFact = {
    archived: term.archivedAt !== null,
    code: term.code,
    courseCount: term.courseCount,
    createdAt: term.createdAt.toISOString(),
    endsAt: term.endsAt.toISOString(),
    endsDate: term.endsAt.toISOString().slice(0, 10),
    id: term.id,
    name: term.name,
    sectionCount: term.sectionCount,
    startsAt: term.startsAt.toISOString(),
    startsDate: term.startsAt.toISOString().slice(0, 10),
    state: term.state,
    studentCount: term.studentCount,
    updatedAt: term.updatedAt.toISOString(),
  };

  return fact;
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const result = await runServerEffect(getTerm({ actor, id: params.id }));

  let term: ReadResult<TermFact>;

  if (!result.ok) {
    term = readOf(result);
  } else if (result.value === null) {
    term = { message: "Term not found.", ok: false };
  } else {
    term = { ok: true, value: termFactOf(result.value) };
  }

  return { term };
}) satisfies PageServerLoad;

export const actions = {
  update: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(updateTermSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      updateTerm({
        actor,
        code: decoded.value.code,
        endsAt: decoded.value.endsAt,
        id: params.id,
        name: decoded.value.name,
        startsAt: decoded.value.startsAt,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Term updated.");

    return redirect(307, `/admin/terms/${params.id}`);
  },
  state: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(setTermStateSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      setTermState({
        actor,
        id: params.id,
        note: decoded.value.note ?? "",
        state: decoded.value.state,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Term state updated.");

    return redirect(307, `/admin/terms/${params.id}`);
  },
  archive: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(archiveRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      archiveTerm({ actor, id: params.id, reason: decoded.value.reason })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Term archived.");

    return redirect(307, `/admin/terms/${params.id}`);
  },
  restore: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(restoreRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      restoreTerm({
        actor,
        id: params.id,
        reason: decoded.value.reason ?? "Restored by an admin.",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Term restored.");

    return redirect(307, `/admin/terms/${params.id}`);
  },
} satisfies Actions;
