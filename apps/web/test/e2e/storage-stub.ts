/**
 * A local S3 endpoint for the browser journeys.
 * The app stores each private file before it records the document. The e2e
 * run has no cloud bucket, so this stub accepts the PutObject request and
 * returns the ETag that the storage client reads.
 */
import { once } from "node:events";
import { createServer } from "node:http";
import type { Server } from "node:http";

export const storageEndpointPort = Number(
  process.env["E2E_STORAGE_PORT"] ?? "9000"
);
export const storageEndpoint = `http://127.0.0.1:${storageEndpointPort}`;

export const startStorageStub = async (): Promise<Server> => {
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      if (request.method === "PUT") {
        response.writeHead(200, {
          ETag: '"e2e-storage-stub"',
        });
        response.end();
        return;
      }
      if (request.method === "HEAD") {
        response.writeHead(200, {
          "Content-Length": "8",
          "Last-Modified": new Date().toUTCString(),
        });
        response.end();
        return;
      }
      response.writeHead(200, {
        "Content-Length": "0",
      });
      response.end();
    });
  });
  server.listen(storageEndpointPort, "127.0.0.1");
  await once(server, "listening");
  return server;
};

export const stopStorageStub = async (server: Server): Promise<void> => {
  server.close();
  await once(server, "close");
};
