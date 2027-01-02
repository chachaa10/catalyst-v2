import {
  inviteStaff,
  reissueInvitation,
  inviteStaffSchema,
  invitationRoles,
} from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { formatStatus } from "#lib/features/admin/format.ts";
import { failWith, textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { deliverInvitation } from "#lib/server/invitation-delivery.server.ts";
import { consumeEmailResendLimits } from "#lib/server/rate-limit-actions.server.ts";
import { db } from "@/services";

import type { Actions, PageServerLoad } from "./$types";

const roleItems = invitationRoles.map((role) => ({
  label: formatStatus(role),
  value: role,
}));

export const load = (async ({ parent }) => {
  await parent();

  return { roles: roleItems };
}) satisfies PageServerLoad;

const resendLimitFailure = async (actorId: string, recipientEmail: string) => {
  const limited = await runServerEffect(
    consumeEmailResendLimits({
      actorId,
      database: db,
      recipientEmail,
    })
  );

  if (!limited.ok) {
    return fail(503, {
      error: "Could not check the resend limit. Try again later.",
    });
  }

  if (!limited.value.allowed) {
    return fail(429, {
      error:
        limited.value.reason === "recipient"
          ? "Wait a minute before resending to this address."
          : "You reached the hourly resend limit. Try again later.",
    });
  }

  return null;
};

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    if (textOf(formData, "operation") === "reissue") {
      const email = textOf(formData, "originalEmail").trim().toLowerCase();

      const correctedEmail =
        textOf(formData, "correctedEmail").trim().toLowerCase() || email;

      const limitFailure = await resendLimitFailure(
        actor.userId,
        correctedEmail
      );

      if (limitFailure !== null) {
        return limitFailure;
      }

      const reissued = await runServerEffect(
        reissueInvitation({ actor, email, correctedEmail })
      );

      if (!reissued.ok) {
        return failWith(reissued.error);
      }

      if (!reissued.value) {
        return fail(400, {
          error:
            "Check the invitation address and delivery status. Only pending accounts with a confirmed delivery outcome can receive a replacement.",
        });
      }

      return {
        error: undefined,
        replacement: {
          email,
          correctedEmail,
          delivery: await deliverInvitation(correctedEmail),
        },
      };
    }

    const release = textOf(formData, "releaseAt");
    const releaseAt = release === "" ? undefined : new Date(`${release}+08:00`);

    if (
      releaseAt !== undefined &&
      (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(release) ||
        !Number.isFinite(releaseAt.getTime()) ||
        releaseAt.getTime() <= Date.now())
    ) {
      return fail(400, {
        error:
          "Choose a future release time in Philippine time or leave it blank to send now.",
      });
    }

    const role = invitationRoles.find(
      (value) => value === textOf(formData, "role")
    );

    if (role === undefined) {
      return fail(400, {
        error: "Choose an OJT Adviser or Company Auditor.",
      });
    }

    const decoded = await runServerEffect(
      Schema.decodeEffect(inviteStaffSchema, { errors: "all" })({
        email: textOf(formData, "email"),
        name: textOf(formData, "name"),
        role,
      })
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const result = await runServerEffect(
      inviteStaff({
        actor,
        releaseAt,
        email: decoded.value.email,
        name: decoded.value.name,
        role: decoded.value.role,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    return {
      error: undefined,
      invitation: {
        email: result.value.email,
        delivery: await deliverInvitation(result.value.email),
        name: result.value.name,
        role: result.value.role,
      },
    };
  },
} satisfies Actions;
