import { ORPCError, os } from "@orpc/server";
import type { RouterClient } from "@orpc/server";

import type { Context } from "./context";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireActor = o.middleware(({ context, next }) => {
  if (!context.actor) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return next({
    context: {
      actor: context.actor,
      session: context.session,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireActor);

export const appRouter = {
  healthCheck: publicProcedure.handler(() => "OK"),
  privateData: protectedProcedure.handler(({ context }) => ({
    actor: context.actor,
    message: "This is private",
    user: context.session?.user,
  })),
};

export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
