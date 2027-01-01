import type { AuthEmailKind } from "@catalyst-v2/auth";

const BRAND = "Catalyst OJT";
const COBALT = "#0070c0";
const COBALT_DEEP = "#005a9e";
const CHALK = "#f8fafc";
const PAPER = "#ffffff";
const INK = "#1e293b";
const STONE = "#64748b";
const LINE = "#cbd5e1";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const displayName = (name?: string) =>
  name?.replaceAll(/\s+/gu, " ").trim() ?? "";

const greeting = (name?: string) => {
  const value = displayName(name);

  return value === "" ? "Hello," : `Hello ${escapeHtml(value)},`;
};

const textGreeting = (name?: string) => {
  const value = displayName(name);

  return value === "" ? "Hello," : `Hello ${value},`;
};

const button = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background-color:${COBALT_DEEP};border-radius:10px;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;line-height:1.2;padding:14px 24px;text-decoration:none;">${escapeHtml(label)}</a>`;

const fallbackLink = (url: string) =>
  `<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:${STONE};">If the button does not work, copy this link into your browser:<br /><span style="color:${COBALT_DEEP};word-break:break-all;">${escapeHtml(url)}</span></p>`;

const renderLayout = (input: {
  body: string;
  preview: string;
  title: string;
}) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${escapeHtml(input.title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:${CHALK};color:${INK};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:${CHALK};">${escapeHtml(input.preview)}</div>
    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color:${CHALK};padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:${PAPER};border:1px solid ${LINE};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:6px;background-color:${COBALT};font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:32px 36px 0;">
                <div style="font-size:12px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:${COBALT_DEEP};">Catalyst <span style="color:${COBALT};">OJT</span></div>
                <h1 style="margin:14px 0 0;font-size:26px;line-height:1.25;color:${INK};font-weight:700;">${escapeHtml(input.title)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 36px 0;font-size:15px;line-height:1.65;color:${INK};">${input.body}</td>
            </tr>
            <tr>
              <td style="padding:28px 36px 32px;background-color:${CHALK};border-top:1px solid ${LINE};">
                <p style="margin:0;font-size:12px;line-height:1.6;color:${STONE};">${BRAND}<br />This is an automated message. Do not reply.<br />If you need help, contact the OJT office.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

const textFooter = `\n\n--\n${BRAND}\nThis is an automated message. Do not reply.\nIf you need help, contact the OJT office.`;

const renderPasswordResetEmail = (input: { name?: string; url: string }) => {
  const subject = "Reset your Catalyst OJT password";

  const body = `<p style="margin:0 0 16px;">${greeting(input.name)}</p>
<p style="margin:0;">We received a request to reset your Catalyst OJT password. Use the button below to choose a new password.</p>
<p style="margin:24px 0 0;">${button(input.url, "Reset password")}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${STONE};">If you did not request this, ignore this email. Your password will not change.</p>
${fallbackLink(input.url)}`;

  const text = `${textGreeting(input.name)}

We received a request to reset your Catalyst OJT password. Open this link to choose a new password:

${input.url}

If you did not request this, ignore this email. Your password will not change.${textFooter}`;

  return {
    html: renderLayout({
      body,
      preview: "Choose a new password for your Catalyst OJT account.",
      title: "Reset your password",
    }),
    subject,
    text,
  };
};

const renderTwoFactorOtpEmail = (input: {
  code?: string | undefined;
  name?: string | undefined;
}) => {
  const subject = "Your Catalyst OJT verification code";
  const code = escapeHtml(input.code ?? "");

  const body = `<p style="margin:0 0 16px;">${greeting(input.name)}</p>
<p style="margin:0;">Use this code to finish signing in to Catalyst OJT. It expires in 5 minutes.</p>
<p style="margin:24px 0 0;font-size:28px;font-weight:700;letter-spacing:0.2em;color:${COBALT_DEEP};">${code}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${STONE};">If you did not try to sign in, change your password and contact the OJT office.</p>`;

  const text = `${textGreeting(input.name)}

Use this code to finish signing in to Catalyst OJT: ${input.code ?? ""}

This code expires in 5 minutes. If you did not try to sign in, change your password and contact the OJT office.${textFooter}`;

  return {
    html: renderLayout({
      body,
      preview: "Your Catalyst OJT verification code.",
      title: "Your verification code",
    }),
    subject,
    text,
  };
};

const renderVerifyEmail = (input: { name?: string; url: string }) => {
  const subject = "Verify your Catalyst OJT email";

  const body = `<p style="margin:0 0 16px;">${greeting(input.name)}</p>
<p style="margin:0;">Confirm your email address to finish setting up your Catalyst OJT account.</p>
<p style="margin:24px 0 0;">${button(input.url, "Verify email")}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${STONE};">If you did not create this account, ignore this email.</p>
${fallbackLink(input.url)}`;

  const text = `${textGreeting(input.name)}

Confirm your email address to finish setting up your Catalyst OJT account. Open this link to verify your email:

${input.url}

If you did not create this account, ignore this email.${textFooter}`;

  return {
    html: renderLayout({
      body,
      preview: "Confirm your email address for your Catalyst OJT account.",
      title: "Verify your email",
    }),
    subject,
    text,
  };
};

const linkify = (escaped: string) =>
  escaped.replaceAll(/https?:\/\/[^\s<]+/gu, (raw) => {
    const trimmed = raw.replaceAll(/[.,;:!?]+$/gu, "");
    const suffix = raw.slice(trimmed.length);

    return `<a href="${trimmed}" style="color:${COBALT_DEEP};word-break:break-all;">${trimmed}</a>${suffix}`;
  });

export const renderNoticeEmail = (input: { subject: string; text: string }) => {
  const subject =
    input.subject.trim() === "" ? "Catalyst OJT notice" : input.subject.trim();

  const paragraphs = input.text
    .trim()
    .split(/\n{2,}/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;">${linkify(escapeHtml(paragraph)).replaceAll("\n", "<br />")}</p>`
    )
    .join("\n");

  return {
    html: renderLayout({
      body,
      preview: subject,
      title: subject,
    }),
    subject,
    text: input.text,
  };
};

export const renderInvitationEmail = (input: {
  name?: string | undefined;
  url: string;
}) => {
  const subject = "Activate your Catalyst account";

  const body = `<p style="margin:0 0 16px;">${greeting(input.name)}</p>
<p style="margin:0;">Set your permanent password within three days using the button below.</p>
<p style="margin:24px 0 0;">${button(input.url, "Activate account")}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${STONE};">This link expires in three days. If you did not expect this email, ignore it.</p>
${fallbackLink(input.url)}`;

  const text = `${textGreeting(input.name)}

Set your permanent password within three days using this link:

${input.url}

This link expires in three days. If you did not expect this email, ignore it.${textFooter}`;

  return {
    html: renderLayout({
      body,
      preview:
        "Activate your Catalyst account and set your permanent password.",
      title: "Activate your account",
    }),
    subject,
    text,
  };
};

export const renderAuthEmail = (input: {
  code?: string | undefined;
  kind: AuthEmailKind;
  name: string;
  url: string;
}) => {
  if (input.kind === "password-reset") {
    return renderPasswordResetEmail({ name: input.name, url: input.url });
  }

  if (input.kind === "two-factor-otp") {
    return renderTwoFactorOtpEmail(input);
  }

  return renderVerifyEmail({ name: input.name, url: input.url });
};
