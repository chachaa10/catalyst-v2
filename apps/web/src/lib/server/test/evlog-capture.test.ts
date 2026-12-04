import { describe, expect, it } from "vitest";

import type { CapturedJsonValue } from "@/lib/server/evlog-capture.server";
import { describeRequest } from "@/lib/server/evlog-capture.server";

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
});
