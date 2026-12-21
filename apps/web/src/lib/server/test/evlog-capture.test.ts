import { describe, expect, it } from "vite-plus/test";

import type { CapturedJsonValue } from "@/lib/server/evlog-capture.server";
import {
  describeRequest,
  PAYLOAD_LIMIT_BYTES,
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
  it("omits the whole body on a login route", async () => {
    const email = "student.secret@example.test";
    const password = "LoginPassword-raw-123";

    const captured = await describeRequest(
      jsonRequest("/api/login", { identifier: email, password }),
      "/api/login"
    );

    expect({
      contentType: captured.contentType,
      hasBody: Object.hasOwn(captured, "body"),
      omitted: captured.omitted,
    }).toStrictEqual({
      contentType: "application/json",
      hasBody: false,
      omitted: "credentials",
    });

    const serialized = JSON.stringify(captured);
    expect({
      email: serialized.includes(email),
      identifier: serialized.includes("identifier"),
      password: serialized.includes(password),
      passwordKey: serialized.includes("password"),
    }).toStrictEqual({
      email: false,
      identifier: false,
      password: false,
      passwordKey: false,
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
      }),
      "/api/neon/functions"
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
      }),
      "/api/anything"
    );

    expect(captured.body).toStrictEqual({
      items: [
        { password: "[REDACTED]", token: "[REDACTED]" },
        { safe: "visible-value" },
      ],
    });
    expect(JSON.stringify(captured)).not.toContain(password);
  });

  it("omits a body outside the API and a type it cannot read", async () => {
    const outside = await describeRequest(
      new Request("https://catalyst.test/student/journal", {
        body: "private note",
        headers: { "content-type": "text/plain" },
        method: "POST",
      }),
      "/student/journal"
    );

    expect(outside.omitted).toBe("not-an-api-route");
    expect(Object.hasOwn(outside, "body")).toBeFalsy();

    const binary = await describeRequest(
      new Request("https://catalyst.test/api/anything", {
        body: "raw bytes",
        headers: { "content-type": "application/octet-stream" },
        method: "POST",
      }),
      "/api/anything"
    );

    expect(binary.omitted).toBe("content-type");
    expect(Object.hasOwn(binary, "body")).toBeFalsy();
  });

  it("clips an oversized JSON body and marks it truncated", async () => {
    const note = "x".repeat(PAYLOAD_LIMIT_BYTES + 100);

    const captured = await describeRequest(
      jsonRequest("/api/anything", { note }),
      "/api/anything"
    );

    expect(captured.truncated).toBeTruthy();
    expect(captured.body).toBeTypeOf("string");
    expect(String(captured.body).length).toBeLessThanOrEqual(
      PAYLOAD_LIMIT_BYTES
    );
    expect(captured.body).not.toContain(note);
  });
});
