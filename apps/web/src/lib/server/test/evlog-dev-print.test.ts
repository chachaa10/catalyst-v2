import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { DrainContext, WideEvent } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import { createDevDrain } from "@/lib/server/evlog-dev-print.server";

const event = (overrides: Partial<WideEvent> = {}) => {
  const value: WideEvent = {
    duration: "12ms",
    environment: "development",
    level: "info",
    method: "POST",
    path: "/api/login",
    request: {
      body: { identifier: "student@example.test", password: "[REDACTED]" },
      contentType: "application/json",
      headers: { "content-type": "application/json" },
      sizeBytes: 58,
    },
    response: {
      body: { ok: true },
      contentType: "application/json",
      headers: { "content-type": "application/json" },
      sizeBytes: 11,
    },
    service: "catalyst-v2-web",
    status: 200,
    timestamp: "2027-01-01T07:00:00.000Z",
    ...overrides,
  };

  return value;
};

const context = (ctx: WideEvent = event()) => {
  const value: DrainContext = { event: ctx };

  return value;
};

describe(createDevDrain, () => {
  it("prints request and response payloads to the terminal", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "catalyst-evlog-"));
    const lines: string[] = [];

    try {
      const drain = createDevDrain({
        dir,
        write: (text) => {
          lines.push(text);
        },
      });

      await drain(context());

      const output = lines.join("");

      const expected = [
        "POST /api/login 200 in 12ms",
        "request:",
        '"identifier": "student@example.test"',
        '"password": "[REDACTED]"',
        "response:",
        '"ok": true',
      ];

      for (const text of expected) {
        expect(output).toContain(text);
      }
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("writes the full event to a readable log file for agents", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "catalyst-evlog-"));

    try {
      const lines: string[] = [];

      const drain = createDevDrain({
        dir,
        write: (text) => {
          lines.push(text);
        },
      });

      await drain(context());

      const files = await readdir(dir);
      const logFile = files.find((file) => file.endsWith(".jsonl"));

      expect(logFile).toBeDefined();

      const content = await readFile(path.join(dir, logFile ?? ""), "utf-8");

      const expected = [
        '"identifier":"student@example.test"',
        '"response":{"body":{"ok":true}',
      ];

      for (const text of expected) {
        expect(content).toContain(text);
      }
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("marks omitted response bodies in the terminal output", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "catalyst-evlog-"));
    const lines: string[] = [];

    try {
      const drain = createDevDrain({
        dir,
        write: (text) => {
          lines.push(text);
        },
      });

      await drain(
        context(
          event({
            response: {
              contentType: "text/event-stream",
              headers: { "content-type": "text/event-stream" },
              omitted: "stream",
              sizeBytes: null,
            },
          })
        )
      );

      expect(lines.join("")).toContain(
        "response: text/event-stream (streamed)"
      );
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });
});
