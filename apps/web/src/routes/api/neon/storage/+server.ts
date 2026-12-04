import type { RequestHandler } from "@sveltejs/kit";

const disabled: RequestHandler = () =>
  Response.json({ error: "Not found" }, { status: 404 });

export const GET = disabled;
export const PUT = disabled;
export const DELETE = disabled;
