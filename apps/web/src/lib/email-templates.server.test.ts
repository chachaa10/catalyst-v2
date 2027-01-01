import { describe, expect, it } from "vite-plus/test";

import {
  renderAuthEmail,
  renderInvitationEmail,
  renderNoticeEmail,
} from "./email-templates.server";

describe("email templates", () => {
  it("wraps notice text in the branded HTML layout", () => {
    const rendered = renderNoticeEmail({
      subject: "Account correction approved",
      text: "The approved values are now on your account.\n\nOpen https://catalyst.example.test/student to review.",
    });

    expect(rendered.subject).toBe("Account correction approved");
    expect(rendered.html).toContain("<!doctype html>");
    expect(rendered.html).toContain("Catalyst <span style=");
    expect(rendered.html).toContain(
      "The approved values are now on your account."
    );
    expect(rendered.html).toContain(
      'href="https://catalyst.example.test/student"'
    );
  });

  it("escapes HTML in notice text", () => {
    const rendered = renderNoticeEmail({
      subject: "Security notice",
      text: "<script>alert('x')</script> & details",
    });

    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain(
      "&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;"
    );
    expect(rendered.html).toContain("&amp; details");
  });

  it("renders an activation email with a button and fallback link", () => {
    const rendered = renderInvitationEmail({
      name: "Chalex Mmonde Garlejo Marmol",
      url: "https://catalyst.example.test/activate?token=abc",
    });

    expect(rendered.subject).toBe("Activate your Catalyst account");
    expect(rendered.text).toContain(
      "https://catalyst.example.test/activate?token=abc"
    );
    expect(rendered.html).toContain("Hello Chalex Mmonde Garlejo Marmol,");
    expect(rendered.html).toContain("Activate account");
    expect(rendered.html).toContain(
      'href="https://catalyst.example.test/activate?token=abc"'
    );
  });

  it("uses the branded layout for all auth email kinds", () => {
    const kinds = [
      renderAuthEmail({
        kind: "verification",
        name: "Dana Student",
        url: "https://catalyst.example.test/verify-email?token=abc",
      }),
      renderAuthEmail({
        kind: "password-reset",
        name: "Dana Student",
        url: "https://catalyst.example.test/reset-password?token=abc",
      }),
      renderAuthEmail({
        code: "655452",
        kind: "two-factor-otp",
        name: "Dana Student",
        url: "",
      }),
    ];

    for (const rendered of kinds) {
      expect(rendered.html).toContain("<!doctype html>");
      expect(rendered.html).toContain("Catalyst <span style=");
      expect(rendered.html).toContain(
        "This is an automated message. Do not reply."
      );
    }
  });
});
