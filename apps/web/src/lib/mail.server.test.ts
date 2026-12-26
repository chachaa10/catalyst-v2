import { describe, expect, it, vi } from "vite-plus/test";

const envPath = vi.hoisted(() => "@/env.server");

vi.mock(import(envPath), () => ({ ENV: {} }));

const { classifyMailError, toMailError } = await import("./mail.server");

describe("SMTP delivery evidence", () => {
  it.each([
    {
      code: "EMESSAGE",
      responseCode: 452,
      response: "452 Daily sending quota exceeded",
      expected: "quota",
    },
    {
      code: "ETIMEDOUT",
      responseCode: 452,
      response: "452 Daily sending quota exceeded",
      expected: "uncertain",
    },
    {
      code: "EUNKNOWN",
      responseCode: undefined,
      response: undefined,
      expected: "uncertain",
    },
    {
      code: "EAI_AGAIN",
      responseCode: undefined,
      response: undefined,
      expected: "transient",
    },
  ])(
    "classifies $code as $expected",
    ({ code, responseCode, response, expected }) => {
      const message =
        code === "EAI_AGAIN"
          ? "Temporary DNS failure"
          : "Daily sending quota exceeded";

      const cause = Object.assign(new Error(message), {
        code,
        responseCode,
        response,
      });

      expect(classifyMailError(toMailError({ cause }))).toBe(expected);
    }
  );
});
