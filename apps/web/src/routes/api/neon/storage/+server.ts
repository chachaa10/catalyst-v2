import type { RequestHandler } from "@sveltejs/kit";

// Private files need a record scope check. This path has no record scope.
const disabled: RequestHandler = () =>
  Response.json({ error: "Not found" }, { status: 404 });

export const GET = disabled;
export const PUT = disabled;
export const DELETE = disabled;
