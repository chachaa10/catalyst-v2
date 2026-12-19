import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

const storageEndpointPort = Number(process.env["E2E_STORAGE_PORT"] ?? "9000");

export const storageEndpoint = `http://127.0.0.1:${storageEndpointPort}`;

interface StoredObject {
  body: Buffer;
  contentType: string;
  lastModified: Date;
}

const keyOf = (url: string | undefined) => {
  if (url === undefined) {
    return "/";
  }

  const parsed = new URL(url, "http://storage-stub");

  return parsed.pathname;
};

const respond = (
  response: ServerResponse,
  status: number,
  headers: Record<string, string | number>,
  body?: Buffer
) => {
  response.writeHead(status, headers);
  response.end(body);
};

const etagOf = (body: Buffer) =>
  `"${createHash("md5").update(body).digest("hex")}"`;

export const startStorageStub = async () => {
  const objects = new Map<string, StoredObject>();
  let failWrites = process.env["E2E_STORAGE_FAIL"] === "1";

  const handler = (request: IncomingMessage, response: ServerResponse) => {
    const parsed = new URL(request.url ?? "/", "http://storage-stub");

    if (parsed.pathname === "/__stub__/fail") {
      failWrites = parsed.searchParams.get("on") === "1";
      request.resume();
      request.on("end", () =>
        respond(
          response,
          200,
          { "content-type": "application/json" },
          Buffer.from(JSON.stringify({ failWrites }))
        )
      );

      return;
    }

    if (parsed.pathname === "/__stub__/reset") {
      objects.clear();
      failWrites = false;
      request.resume();
      request.on("end", () => respond(response, 200, { "content-length": "0" }));

      return;
    }

    const key = keyOf(request.url);

    if (request.method === "GET" || request.method === "HEAD") {
      const stored = objects.get(key);

      if (stored === undefined) {
        const headers = {
          etag: '"e2e-storage-stub"',
          "content-length": "0",
          "last-modified": new Date().toUTCString(),
        };

        respond(response, 200, headers);

        return;
      }

      const total = stored.body.length;
      const headers = {
        "accept-ranges": "bytes",
        "content-length": total,
        "content-type": stored.contentType,
        etag: etagOf(stored.body),
        "last-modified": stored.lastModified.toUTCString(),
      };
      const range = request.headers["range"];

      if (typeof range === "string" && range.startsWith("bytes=")) {
        const [startRaw, endRaw] = range.slice(6).split("-");
        const start = Number(startRaw ?? "0");
        const end =
          endRaw === undefined || endRaw === ""
            ? total - 1
            : Math.min(Number(endRaw), total - 1);

        if (
          Number.isFinite(start) &&
          Number.isFinite(end) &&
          start >= 0 &&
          start <= end &&
          start < total
        ) {
          const slice = stored.body.subarray(start, end + 1);
          const rangeHeaders = {
            ...headers,
            "content-length": slice.length,
            "content-range": `bytes ${start}-${end}/${total}`,
          };

          if (request.method === "HEAD") {
            respond(response, 206, rangeHeaders);
          } else {
            respond(response, 206, rangeHeaders, slice);
          }

          return;
        }
      }

      if (request.method === "HEAD") {
        respond(response, 200, headers);
      } else {
        respond(response, 200, headers, stored.body);
      }

      return;
    }

    if (request.method === "PUT") {
      const chunks: Buffer[] = [];

      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        if (failWrites) {
          respond(
            response,
            500,
            { "content-type": "text/plain" },
            Buffer.from("Storage stub forced failure")
          );

          return;
        }

        const body = Buffer.concat(chunks);
        const contentType =
          typeof request.headers["content-type"] === "string"
            ? request.headers["content-type"]
            : "application/octet-stream";

        objects.set(key, { body, contentType, lastModified: new Date() });
        respond(response, 200, {
          "content-length": "0",
          etag: etagOf(body),
        });
      });

      return;
    }

    if (request.method === "DELETE") {
      request.resume();
      request.on("end", () => {
        objects.delete(key);
        respond(response, 204, {});
      });

      return;
    }

    request.resume();
    request.on("end", () => {
      response.writeHead(200, { "content-length": "0" });
      response.end();
    });
  };

  const server = createServer(handler);
  server.listen(storageEndpointPort, "127.0.0.1");
  await once(server, "listening");

  return server;
};

export const stopStorageStub = async (server: Server) => {
  server.close();
  await once(server, "close");
};
