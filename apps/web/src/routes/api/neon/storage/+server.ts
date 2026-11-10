import type { RequestHandler } from "@sveltejs/kit";

import { getStorage } from "../../../../lib/neon.server";

const keyFrom = (url: URL): string | null =>
  url.searchParams.get("key")?.trim() ?? null;

export const PUT: RequestHandler = async ({ request, url }) => {
  const key = keyFrom(url);
  if (!key) {
    return Response.json({ error: "Missing ?key=" }, { status: 400 });
  }

  const body = new Uint8Array(await request.arrayBuffer());
  const stored = await getStorage().upload(key, body, {
    contentType:
      request.headers.get("content-type") ?? "application/octet-stream",
  });
  return Response.json({ object: stored, ok: true });
};

export const GET: RequestHandler = async ({ url }) => {
  const key = keyFrom(url);
  if (!key) {
    return Response.json({ error: "Missing ?key=" }, { status: 400 });
  }

  const storage = getStorage();
  if (!(await storage.exists(key))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (url.searchParams.get("presign") === "1") {
    const signedUrl = await storage.url(key, { expiresIn: 300 });
    return Response.json({ ok: true, url: signedUrl });
  }

  const file = await storage.download(key);
  return new Response(await file.arrayBuffer(), {
    headers: { "content-type": file.type },
  });
};

export const DELETE: RequestHandler = async ({ url }) => {
  const key = keyFrom(url);
  if (!key) {
    return Response.json({ error: "Missing ?key=" }, { status: 400 });
  }

  await getStorage().delete(key);
  return Response.json({ ok: true });
};
