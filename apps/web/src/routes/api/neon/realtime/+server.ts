import type { RequestHandler } from "@sveltejs/kit";

import { getRealtime, realtimePingsQuery } from "../../../../lib/neon.server";
import { db } from "../../../../services";

const PROBE_TIMEOUT_MS = 15_000;

export const POST: RequestHandler = async () => {
  const sealed = await getRealtime().seal({ query: realtimePingsQuery });
  return Response.json({ ok: true, query: sealed });
};

export const GET: RequestHandler = async () => {
  const subscription = await getRealtime().subscribe(realtimePingsQuery);
  const message = `probe-${crypto.randomUUID()}`;

  try {
    const ping = await db.realtimePing.create({ data: { message } });
    await subscription.awaitRows(
      (rows) => rows.some((row) => row.id === ping.id),
      PROBE_TIMEOUT_MS
    );
    const snapshot = subscription.getSnapshot();
    return Response.json({
      inserted: { id: ping.id, message },
      ok: true,
      rows: snapshot.data?.slice(0, 5) ?? [],
      status: snapshot.status,
    });
  } finally {
    subscription.unsubscribe();
  }
};
