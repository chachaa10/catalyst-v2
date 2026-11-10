import type { RequestHandler } from "@sveltejs/kit";

import { neonFunctionUrl } from "../../../../lib/neon.server";

const FUNCTION_NAME = /^[a-z0-9-]+$/iu;

export const GET: RequestHandler = async ({ url }) => {
  const name = url.searchParams.get("name") ?? "hello";
  if (!FUNCTION_NAME.test(name)) {
    return Response.json({ error: "Invalid function name" }, { status: 400 });
  }

  const target = neonFunctionUrl(name, url.searchParams.get("path") ?? "");
  const response = await fetch(target);
  const body = await response.text();
  return Response.json({
    body,
    ok: response.ok,
    status: response.status,
    target,
  });
};
