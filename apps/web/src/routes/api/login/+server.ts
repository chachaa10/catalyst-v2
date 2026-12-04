import type { RequestHandler } from "@sveltejs/kit";
import { Data, Effect, Predicate } from "effect";
import { z } from "zod";

import { runServerEffect } from "@/lib/server/effect-result.server";
import { auth, db } from "@/services";

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

const GENERIC_ERROR = "The account or password is incorrect.";

class SignInFailure extends Data.TaggedError("SignInFailure")<{
  cause?: unknown;
}> {}

const signInFailure = ({ cause }: { cause?: unknown }) =>
  new SignInFailure({ cause });

const jsonError = (message: string, status: number) =>
  Response.json({ message }, { status });

export const POST: RequestHandler = async ({ request }) => {
  const body: unknown = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Enter your account and password.", 400);
  }

  const { identifier, password } = parsed.data;
  let email = identifier;

  if (!identifier.includes("@")) {
    const profile = await db.studentProfile.findFirst({
      select: { userId: true },
      where: { state: "active", studentId: identifier },
    });

    if (!profile) {
      return jsonError(GENERIC_ERROR, 401);
    }

    const user = await db.user.findUnique({
      select: { email: true },
      where: { id: profile.userId ?? "" },
    });

    if (!user) {
      return jsonError(
        "This student account is not ready. Contact the OJT office.",
        401
      );
    }

    const { email: accountEmail } = user;
    email = accountEmail;
  }

  const account = await db.user.findUnique({
    select: { deactivatedAt: true },
    where: { email },
  });

  if (account?.deactivatedAt) {
    return Response.json(
      {
        code: "ACCOUNT_DEACTIVATED",
        message: "This account is deactivated. Contact the OJT office.",
      },
      { status: 403 }
    );
  }

  const signedIn = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => signInFailure({ cause: error }),
      try: async () =>
        await auth.api.signInEmail({
          asResponse: true,
          body: { email, password },
          headers: request.headers,
        }),
    })
  );

  if (!signedIn.ok) {
    return jsonError("The sign-in service is unavailable. Try again.", 500);
  }

  const response = signedIn.value;

  if (response.status === 429) {
    return response;
  }

  if (response.status === 403) {
    const payload: unknown = await response.json().catch(() => null);

    if (
      Predicate.isObject(payload) &&
      Predicate.hasProperty(payload, "code") &&
      payload.code === "EMAIL_NOT_VERIFIED"
    ) {
      return Response.json(
        {
          code: "EMAIL_NOT_VERIFIED",
          message: "Verify your email before you sign in.",
        },
        { status: 403 }
      );
    }
  }

  if (!response.ok) {
    return jsonError(GENERIC_ERROR, 401);
  }

  return response;
};
