import type { AuthEmailKind } from "@catalyst-v2/auth";

export interface RenderedEmail {
  html: string;
  subject: string;
  text: string;
}

const BRAND = "Catalyst OJT";
const COBALT = "#2d8fe0";
const COBALT_DEEP = "#145a96";
const CHALK = "#f6f2e9";
const PAPER = "#fffcf5";
const INK = "#1b2428";
const STONE = "#5c6764";
const LINE = "#d8d2c4";

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const displayName = (name?: string): string =>
  name?.replaceAll(/\s+/gu, " ").trim() ?? "";

const greeting = (name?: string): string => {
  const value = displayName(name);
  return value === "" ? "Hello," : `Hello ${escapeHtml(value)},`;
};

const textGreeting = (name?: string): string => {
  const value = displayName(name);
  return value === "" ? "Hello," : `Hello ${value},`;
};

const button = (href: string, label: string): string =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background-color:${COBALT_DEEP};border-radius:10px;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;line-height:1.2;padding:14px 24px;text-decoration:none;">${escapeHtml(label)}</a>`;

const fallbackLink = (url: string): string =>
  `<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:${STONE};">If the button does not work, copy this link into your browser:<br /><span style="color:${COBALT_DEEP};word-break:break-all;">${escapeHtml(url)}</span></p>`;

const renderLayout = (input: {
  body: string;
  preview: string;
  title: string;
}): string => `<!doctype html>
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

const credentialsBox = (email: string, password: string): string =>
  `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:24px 0 0;background-color:${CHALK};border:1px solid ${LINE};border-radius:12px;">
    <tr>
      <td style="padding:18px 20px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${STONE};">Email</div>
        <div style="margin-top:4px;font-size:15px;font-weight:600;color:${INK};">${escapeHtml(email)}</div>
        <div style="height:14px;line-height:14px;">&nbsp;</div>
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${STONE};">Temporary password</div>
        <div style="margin-top:4px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:16px;font-weight:700;color:${INK};">${escapeHtml(password)}</div>
      </td>
    </tr>
  </table>`;

export const renderAccountEmail = (input: {
  email: string;
  loginUrl: string;
  name: string;
  password: string;
}): RenderedEmail => {
  const subject = "Your Catalyst OJT account is ready";
  const body = `<p style="margin:0 0 16px;">${greeting(input.name)}</p>
<p style="margin:0;">Your Catalyst OJT account is ready. Use the details below to sign in for the first time.</p>
${credentialsBox(input.email, input.password)}
<p style="margin:24px 0 0;">${button(input.loginUrl, "Sign in to Catalyst")}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${STONE};">Change the temporary password when you sign in. Do not share this password. If you did not expect this account, contact the OJT office.</p>
${fallbackLink(input.loginUrl)}`;

  const text = `${textGreeting(input.name)}

Your Catalyst OJT account is ready. Use the details below to sign in for the first time.

Email: ${input.email}
Temporary password: ${input.password}

Sign in: ${input.loginUrl}

Change the temporary password when you sign in.
Do not share this password.
If you did not expect this account, contact the OJT office.${textFooter}`;

  return {
    html: renderLayout({
      body,
      preview:
        "Your Catalyst OJT account is ready. Sign in with the temporary password.",
      title: "Your account is ready",
    }),
    subject,
    text,
  };
};

export const renderPasswordResetEmail = (input: {
  name?: string;
  url: string;
}): RenderedEmail => {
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

export const renderVerifyEmail = (input: {
  name?: string;
  url: string;
}): RenderedEmail => {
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

export const renderAuthEmail = (input: {
  kind: AuthEmailKind;
  name: string;
  url: string;
}): RenderedEmail =>
  input.kind === "password-reset"
    ? renderPasswordResetEmail(input)
    : renderVerifyEmail(input);
