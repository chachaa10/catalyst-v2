import { fail, redirect } from "@sveltejs/kit";

import type { NewRequestType } from "#lib/features/student/account/requests/types.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { createConcernFromForm } from "#lib/server/student/account/concerns.server.ts";
import {
  createAnnouncementInquiryFromForm,
  createCorrectionRequestFromForm,
  createPlacementRequestFromForm,
  readAnnouncementInquiryPage,
  readNewRequestPage,
} from "#lib/server/student/account/requests.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const requestTypes: readonly NewRequestType[] = [
  "placement",
  "correction",
  "concern",
];

const selectedTypeOf = (value: string | null) =>
  requestTypes.find((type) => type === value) ?? null;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const announcementSlug = url.searchParams.get("announcement");
  const selectedType = selectedTypeOf(url.searchParams.get("type"));

  const deferred = (async () => {
    if (announcementSlug !== null) {
      return {
        announcementInquiry: await readAnnouncementInquiryPage({
          actor,
          announcementSlug,
        }),
        page: null,
        selectedType: null,
      };
    }

    const page = await readNewRequestPage({ actor });

    return {
      announcementInquiry: null,
      page,
      selectedType,
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  askAnnouncement: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await createAnnouncementInquiryFromForm({
      actor,
      formData: await request.formData(),
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    const created = outcome.value;

    const text = created.created
      ? `Started a private conversation about "${created.title}" with ${created.authorName}. Your question is now in the thread.`
      : `Added your question to the existing conversation about "${created.title}" with ${created.authorName}.`;

    setStudentFlash(cookies, text, {
      title: created.created ? "Conversation started" : "Question sent",
      tone: "success",
    });

    return redirect(303, `/student/inbox/${encodeURIComponent(created.slug)}`);
  },
  createConcern: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await createConcernFromForm({
      actor,
      formData: await request.formData(),
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    const created = outcome.value;
    setStudentFlash(
      cookies,
      `"${created.subject}" was sent for ${created.companyName}. Only you and authorized school case staff can see it.`,
      { title: "Concern submitted", tone: "success" }
    );

    return redirect(
      303,
      `/student/concerns/${encodeURIComponent(created.slug)}`
    );
  },
  createCorrection: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await createCorrectionRequestFromForm({
      actor,
      formData: await request.formData(),
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    const created = outcome.value;

    const fields =
      created.fieldLabels.length > 0
        ? created.fieldLabels.join(", ")
        : "protected fields";

    setStudentFlash(
      cookies,
      `Correction for ${fields} sent to Admin. Current values stay in effect until Admin decides.`,
      { title: "Correction request submitted", tone: "success" }
    );

    return redirect(
      303,
      `/student/requests/${encodeURIComponent(created.slug)}`
    );
  },
  createPlacement: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await createPlacementRequestFromForm({
      actor,
      formData: await request.formData(),
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    const created = outcome.value;
    setStudentFlash(
      cookies,
      `${created.typeLabel} request for ${created.companyName} sent to ${created.office}. The placement stays unchanged until a decision.`,
      { title: `${created.typeLabel} request submitted`, tone: "success" }
    );

    return redirect(
      303,
      `/student/requests/${encodeURIComponent(created.slug)}`
    );
  },
} satisfies Actions;
