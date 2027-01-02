import { describe, expect, it } from "vite-plus/test";

import type { CapturedJsonValue } from "@/lib/server/evlog-capture.server";
import {
  describeRequest,
  describeResponse,
  redactStringRecord,
} from "@/lib/server/evlog-capture.server";

const encoder = new TextEncoder();

const streamOfChunks = (chunks: readonly Uint8Array[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }

      controller.close();
    },
  });

const chunksOf = (bytes: Uint8Array, size: number) => {
  const chunks: Uint8Array[] = [];

  for (let offset = 0; offset < bytes.length; offset += size) {
    chunks.push(bytes.subarray(offset, offset + size));
  }

  return chunks;
};

const jsonRequest: (path: string, body: CapturedJsonValue) => Request = (
  path,
  body
) =>
  new Request(`https://catalyst.test${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });

describe("describeRequest payload capture", () => {
  it("captures a login body and redacts the password", async () => {
    const email = "student.secret@example.test";
    const password = "LoginPassword-raw-123";

    const captured = await describeRequest(
      jsonRequest("/api/login", { identifier: email, password })
    );

    expect(captured).toMatchObject({
      body: {
        identifier: email,
        password: "[REDACTED]",
      },
      contentType: "application/json",
    });
    expect(JSON.stringify(captured)).not.toContain(password);
  });

  it("captures page route bodies too", async () => {
    const captured = await describeRequest(
      new Request("https://catalyst.test/student/journal", {
        body: "private note",
        headers: { "content-type": "text/plain" },
        method: "POST",
      })
    );

    expect(captured).toMatchObject({
      body: "private note",
      contentType: "text/plain",
    });
  });

  it("redacts secrets in urlencoded form bodies", async () => {
    const password = "FormPassword-raw-123";
    const token = "form-reset-token-456";
    const code = "654321";

    const captured = await describeRequest(
      new Request("https://catalyst.test/login", {
        body: new URLSearchParams({
          code,
          email: "student@example.test",
          newPassword: password,
          note: "keep this",
          password,
          token,
        }).toString(),
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
      })
    );

    expect(captured.body).toStrictEqual({
      code: "[REDACTED]",
      email: "student@example.test",
      newPassword: "[REDACTED]",
      note: "keep this",
      password: "[REDACTED]",
      token: "[REDACTED]",
    });
    expect(JSON.stringify(captured)).not.toContain(password);
    expect(JSON.stringify(captured)).not.toContain(token);
    expect(JSON.stringify(captured)).not.toContain(code);
  });

  it("can omit bodies outside development", async () => {
    const captured = await describeRequest(
      jsonRequest("/api/login", { password: "never-log-this" }),
      false
    );

    expect(captured.omitted).toBe("disabled");
    expect(JSON.stringify(captured)).not.toContain("never-log-this");
  });

  it("redacts sensitive request headers", async () => {
    const captured = await describeRequest(
      new Request("https://catalyst.test/student/postings", {
        headers: {
          authorization: "Bearer raw-token",
          cookie: "session=raw-session",
          "user-agent": "catalyst-test",
        },
      })
    );

    expect(captured.headers).toMatchObject({
      authorization: "[REDACTED]",
      cookie: "[REDACTED]",
      "user-agent": "catalyst-test",
    });
  });

  it("redacts nested credential and document values without keeping the raw text", async () => {
    const password = "NestedPassword-raw-456";
    const token = "raw.jwt.token.789";
    const document = "Private document sentence 123";

    const captured = await describeRequest(
      jsonRequest("/api/neon/functions", {
        metadata: {
          password,
          session: { token },
        },
        upload: { document },
        safe: "visible-value",
      })
    );

    expect(captured.body).toMatchObject({
      metadata: { password: "[REDACTED]", session: { token: "[REDACTED]" } },
      safe: "visible-value",
      upload: { document: "[REDACTED]" },
    });

    const serialized = JSON.stringify(captured);

    for (const secret of [password, token, document]) {
      expect(serialized, "no raw secret reaches the event").not.toContain(
        secret
      );
    }
  });

  it("drops forbidden keys and redacts credentials inside arrays", async () => {
    const password = "ArrayPassword-raw-012";

    const captured = await describeRequest(
      jsonRequest("/api/anything", {
        items: [
          { password, token: "raw.array.token" },
          { constructor: "drop this", safe: "visible-value" },
        ],
      })
    );

    expect(captured.body).toStrictEqual({
      items: [
        { password: "[REDACTED]", token: "[REDACTED]" },
        { safe: "visible-value" },
      ],
    });
    expect(JSON.stringify(captured)).not.toContain(password);
  });

  it("omits a binary body and reports an empty body", async () => {
    const binary = await describeRequest(
      new Request("https://catalyst.test/api/anything", {
        body: "raw bytes",
        headers: { "content-type": "application/octet-stream" },
        method: "POST",
      })
    );

    expect(binary.omitted).toBe("content-type");
    expect(Object.hasOwn(binary, "body")).toBeFalsy();

    const empty = await describeRequest(
      new Request("https://catalyst.test/student/postings")
    );

    expect(empty.omitted).toBe("empty");
  });

  it("keeps a large JSON body whole", async () => {
    const note = "x".repeat(10_000);

    const captured = await describeRequest(
      jsonRequest("/api/anything", { note })
    );

    expect(captured).toMatchObject({ body: { note } });
  });
});

describe("describeResponse payload capture", () => {
  it("can omit response bodies outside development", async () => {
    const captured = await describeResponse(
      Response.json({ email: "student@example.test" }),
      false
    );

    expect(captured.omitted).toBe("disabled");
    expect(JSON.stringify(captured)).not.toContain("student@example.test");
  });

  it("captures an HTML response body and headers", async () => {
    const captured = await describeResponse(
      new Response("<main>Explore internships</main>", {
        headers: {
          "content-type": "text/html",
          "set-cookie": "session=raw-session",
        },
      })
    );

    expect(captured).toMatchObject({
      body: "<main>Explore internships</main>",
      contentType: "text/html",
      headers: {
        "content-type": "text/html",
        "set-cookie": "[REDACTED]",
      },
    });
  });

  it("captures JSON response data and skips streams", async () => {
    const captured = await describeResponse(
      Response.json({ ok: true, message: "visible" })
    );

    expect(captured.body).toStrictEqual({ ok: true, message: "visible" });

    const streamed = await describeResponse(
      new Response("data: {}\n\n", {
        headers: { "content-type": "text/event-stream" },
      })
    );

    expect(streamed.omitted).toBe("stream");
  });
});

describe("describeResponse chunked capture", () => {
  it("decodes multibyte UTF-8 split across chunk boundaries", async () => {
    const body = "<main>héllo — 世界 🚀 café</main>\n".repeat(20);
    const bytes = encoder.encode(body);

    const captured = await describeResponse(
      new Response(streamOfChunks(chunksOf(bytes, 5)), {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );

    expect(captured.body).toBe(body);
    expect(captured.sizeBytes).toBe(bytes.byteLength);
    expect(captured.contentType).toBe("text/html");
  });

  it("parses and scrubs chunked JSON split across chunk boundaries", async () => {
    const body = JSON.stringify({
      list: ["safe", { token: "raw-token" }],
      message: "héllo 🚀 world",
      nested: { ok: true, password: "raw-password" },
    });

    const bytes = encoder.encode(body);

    const captured = await describeResponse(
      new Response(streamOfChunks(chunksOf(bytes, 7)), {
        headers: { "content-type": "application/json" },
      })
    );

    expect(captured.body).toStrictEqual({
      list: ["safe", { token: "[REDACTED]" }],
      message: "héllo 🚀 world",
      nested: { ok: true, password: "[REDACTED]" },
    });
    expect(captured.sizeBytes).toBe(bytes.byteLength);
    expect(JSON.stringify(captured)).not.toContain("raw-token");
    expect(JSON.stringify(captured)).not.toContain("raw-password");
  });

  it("captures a large body streamed in 16KB chunks", async () => {
    const body = `<main>${"x".repeat(512 * 1024)}</main>`;
    const bytes = encoder.encode(body);

    const captured = await describeResponse(
      new Response(streamOfChunks(chunksOf(bytes, 16 * 1024)), {
        headers: { "content-type": "text/html" },
      })
    );

    expect(captured.body).toBe(body);
    expect(captured.sizeBytes).toBe(bytes.byteLength);
  });

  it("captures concurrent chunked responses independently", async () => {
    const bodies = [
      "<main>alpha café</main>".repeat(50),
      "<main>beta 世界</main>".repeat(50),
      '{"safe":"visible","token":"raw-token"}',
    ];

    const captured = await Promise.all(
      bodies.map(
        async (body, index) =>
          await describeResponse(
            new Response(streamOfChunks(chunksOf(encoder.encode(body), 11)), {
              headers: {
                "content-type":
                  index === 2 ? "application/json" : "text/html; charset=utf-8",
              },
            })
          )
      )
    );

    expect(captured[0]?.body).toBe(bodies[0]);
    expect(captured[1]?.body).toBe(bodies[1]);
    expect(captured[2]?.body).toStrictEqual({
      safe: "visible",
      token: "[REDACTED]",
    });
  });

  it("decodes invalid UTF-8 bytes the same as streaming decode", async () => {
    const bytes = new Uint8Array([
      0x3c, 0x6d, 0x61, 0x69, 0x6e, 0x3e, 0xff, 0xfe, 0x80, 0xc3, 0x28, 0xe2,
      0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80, 0xed, 0xa0, 0x80, 0x3c, 0x2f, 0x6d,
      0x61, 0x69, 0x6e, 0x3e,
    ]);

    const captured = await describeResponse(
      new Response(
        streamOfChunks(Array.from(bytes, (byte) => new Uint8Array([byte]))),
        { headers: { "content-type": "text/html" } }
      )
    );

    expect(captured.body).toBe(
      "<main>\uFFFD\uFFFD\uFFFD\uFFFD(€😀\uFFFD\uFFFD\uFFFD</main>"
    );
    expect(captured.sizeBytes).toBe(bytes.byteLength);
  });

  it("keeps whitespace-only bodies as null with the byte size", async () => {
    const captured = await describeResponse(
      new Response("  \n\t  ", {
        headers: { "content-type": "application/json" },
      })
    );

    expect(captured.body).toBeNull();
    expect(captured.sizeBytes).toBe(6);
  });

  it("falls back to text for invalid JSON and preserves content-length", async () => {
    const captured = await describeResponse(
      new Response(streamOfChunks([encoder.encode("{not-json")]), {
        headers: {
          "content-length": "999",
          "content-type": "application/json",
        },
      })
    );

    expect(captured.body).toBe("{not-json");
    expect(captured.sizeBytes).toBe(999);
  });

  it("omits unreadable streams, downloads and stream markers", async () => {
    const failed = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode("<main>partial"));
        controller.error(new Error("stream failed"));
      },
    });

    const unreadable = await describeResponse(
      new Response(failed, { headers: { "content-type": "text/html" } })
    );

    const download = await describeResponse(
      new Response("file", {
        headers: {
          "content-disposition": 'attachment; filename="a.txt"',
          "content-type": "text/plain",
        },
      })
    );

    const vercelStream = await describeResponse(
      new Response("text", {
        headers: {
          "content-type": "text/plain",
          "x-vercel-ai-ui-message-stream": "1",
        },
      })
    );

    expect(unreadable.omitted).toBe("unreadable");
    expect(download.omitted).toBe("download");
    expect(vercelStream.omitted).toBe("stream");
  });

  it("omits empty and unsupported response bodies", async () => {
    const emptyStream = await describeResponse(
      new Response(streamOfChunks([]), {
        headers: { "content-type": "text/html" },
      })
    );

    const emptyBody = await describeResponse(
      new Response(null, { headers: { "content-type": "text/html" } })
    );

    const binary = await describeResponse(
      new Response("raw bytes", {
        headers: { "content-type": "application/octet-stream" },
      })
    );

    expect(emptyStream.omitted).toBe("empty");
    expect(emptyBody.omitted).toBe("empty");
    expect(binary.omitted).toBe("content-type");
  });

  it("captures a streamed JSON request body", async () => {
    const body = JSON.stringify({ password: "raw-password", safe: "visible" });
    const bytes = encoder.encode(body);

    const init: RequestInit & { readonly duplex: "half" } = {
      body: streamOfChunks(chunksOf(bytes, 4)),
      duplex: "half",
      headers: { "content-type": "application/json" },
      method: "POST",
    };

    const captured = await describeRequest(
      new Request("https://catalyst.test/api/login", init)
    );

    expect(captured.body).toStrictEqual({
      password: "[REDACTED]",
      safe: "visible",
    });
    expect(captured.sizeBytes).toBe(bytes.byteLength);
  });
});

describe("query and parameter redaction", () => {
  it("redacts private query and parameter keys", () => {
    expect(
      redactStringRecord({
        token: "raw-token",
        posting: "scenario-posting-logistics",
      })
    ).toStrictEqual({
      posting: "scenario-posting-logistics",
      token: "[REDACTED]",
    });
  });
});
