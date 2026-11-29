import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from "@catalyst-v2/auth/password-policy";
import { freeKey, slugify } from "@catalyst-v2/core/shared/keys";
import {
  MembershipStatus,
  RoleScope,
  UserRole,
} from "@catalyst-v2/db/generated";
import type { RequestHandler } from "@sveltejs/kit";
import { Effect } from "effect";
import { z } from "zod";

import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { auth, db } from "../../../../services";

const signupSchema = z.object({
  address: z.string().trim().min(5).max(300),
  companyName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  industry: z.string().trim().min(2).max(120),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE)
    .max(PASSWORD_MAX_LENGTH, "Use 128 characters or fewer.")
    .regex(/[0-9]/u, PASSWORD_POLICY_MESSAGE)
    .regex(/[^A-Za-z0-9\s]/u, PASSWORD_POLICY_MESSAGE),
});

const jsonError = (message: string, status: number): Response =>
  Response.json({ message }, { status });

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Check the company details and try again.", 400);
  }

  const { address, companyName, contactName, email, industry, password } =
    parsed.data;

  const signedUp = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => error,
      try: () =>
        auth.api.signUpEmail({
          asResponse: true,
          body: {
            email,
            name: contactName,
            password,
          },
          headers: request.headers,
        }),
    })
  );

  if (!signedUp.ok) {
    return jsonError("The sign-up service is unavailable. Try again.", 500);
  }

  const response = signedUp.value;

  if (!response.ok) {
    if (response.status === 422) {
      return jsonError("An account with this email already exists.", 422);
    }

    return jsonError(
      "We could not create the account. Try again.",
      response.status
    );
  }

  const payload = (await response
    .clone()
    .json()
    .catch(() => null)) as { user?: { id?: string } } | null;
  const userId = payload?.user?.id;

  if (!userId) {
    return jsonError("We could not create the account. Try again.", 500);
  }

  const created = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => error,
      try: () =>
        db.$transaction(async (tx) => {
          const slugBase = slugify(companyName);
          const takenSlugs = await tx.company.findMany({
            select: { slug: true },
            where: { slug: { startsWith: slugBase } },
          });
          const company = await tx.company.create({
            data: {
              address,
              contactEmail: email,
              contactName,
              createdById: userId,
              industry,
              name: companyName,
              slug: freeKey(
                slugBase,
                takenSlugs.map((row) => row.slug)
              ),
            },
          });

          await tx.companyMembership.create({
            data: {
              companyId: company.id,
              decidedAt: new Date(),
              decidedById: userId,
              status: MembershipStatus.active,
              userId,
            },
          });

          await tx.userRoleAssignment.create({
            data: {
              grantedBy: userId,
              role: UserRole.EMPLOYER,
              scopeId: company.id,
              scopeType: RoleScope.COMPANY,
              userId,
            },
          });

          await tx.auditEvent.create({
            data: {
              action: "account.created",
              actorId: userId,
              actorRole: "employer",
              metadata: { companyId: company.id, source: "self-signup" },
              outcome: "success",
              targetId: userId,
              targetType: "user",
            },
          });
        }),
    })
  );

  if (!created.ok) {
    await db.user.delete({ where: { id: userId } }).catch(() => null);
    return jsonError("We could not create the company record. Try again.", 500);
  }

  return Response.json({ user: payload.user }, { status: response.status });
};
