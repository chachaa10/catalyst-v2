import { describe, expect, it } from "vite-plus/test";

import type { CapturedJsonValue } from "@/lib/server/evlog-capture.server";
import {
  describeRequest,
  describeResponse,
  redactStringRecord,
} from "@/lib/server/evlog-capture.server";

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
