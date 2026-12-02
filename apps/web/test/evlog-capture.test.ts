import { describe, expect, it } from "vitest";

import { describeRequest } from "../src/lib/server/evlog-capture.server";

const jsonRequest = (path: string, body: unknown): Request =>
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

    expect(captured).toMatchObject({
      contentType: "application/json",
      omitted: "credentials",
    });
    expect(captured).not.toHaveProperty("body");

    const serialized = JSON.stringify(captured);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain("identifier");
    expect(serialized).not.toContain("password");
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
});
