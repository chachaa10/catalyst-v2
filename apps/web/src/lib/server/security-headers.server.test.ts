import { describe, expect, it } from "vite-plus/test";

import {
  applySecurityHeaders,
  securityHeaders,
} from "./security-headers.server";

describe("security headers", () => {
  it("adds global browser hardening headers", () => {
    const headers = securityHeaders(false);

    expect({
      contentTypeOptions: headers["X-Content-Type-Options"],
      csp: headers["Content-Security-Policy"],
      frameOptions: headers["X-Frame-Options"],
      permissions: headers["Permissions-Policy"],
      referrer: headers["Referrer-Policy"],
      strictTransport: headers["Strict-Transport-Security"],
    }).toStrictEqual({
      contentTypeOptions: "nosniff",
      csp: "default-src 'self'; base-uri 'self'; connect-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; img-src 'self' data: blob:; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'",
      frameOptions: "DENY",
      permissions:
        "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
      referrer: "strict-origin-when-cross-origin",
      strictTransport: "max-age=63072000; includeSubDomains; preload",
    });
  });

  it("keeps route specific headers and avoids HSTS in development", () => {
    const response = new Response("ok", {
      headers: {
        "content-security-policy": "default-src 'none'",
        "referrer-policy": "no-referrer",
      },
    });

    const secured = applySecurityHeaders(response, true);

    expect({
      csp: secured.headers.get("content-security-policy"),
      frame: secured.headers.get("x-frame-options"),
      hsts: secured.headers.get("strict-transport-security"),
      referrer: secured.headers.get("referrer-policy"),
    }).toStrictEqual({
      csp: "default-src 'none'",
      frame: "DENY",
      hsts: null,
      referrer: "no-referrer",
    });
  });
});
