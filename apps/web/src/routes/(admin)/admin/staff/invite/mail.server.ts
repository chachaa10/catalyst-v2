import { sendMail } from "#lib/mail.server.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server.ts";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export const sendInvitationEmail = async (input: {
  email: string;
  link: string;
  name: string;
  role: string;
}) => {
  const roleLabel = input.role.charAt(0).toUpperCase() + input.role.slice(1);
  const subject = "Your Catalyst OJT staff invitation";

  const text = `Hello ${input.name},

The OJT office invited you as ${roleLabel}.

Open this link to set your password and sign in:
${input.link}

The link works one time and expires in 48 hours.
Do not share this link.
If you did not expect this invitation, contact the OJT office.`;

  const html = `<p>Hello ${escapeHtml(input.name)},</p>
<p>The OJT office invited you as ${escapeHtml(roleLabel)}.</p>
<p><a href="${escapeHtml(input.link)}">Set your password and sign in</a></p>
<p>The link works one time and expires in 48 hours. Do not share this link.</p>
<p>If you did not expect this invitation, contact the OJT office.</p>`;

  const result = await settle(
    async () => await sendMail({ html, subject, text, to: input.email })
  );

  return result.ok;
};

export const invitationLink = (token: string) =>
  `${ENV.BETTER_AUTH_URL.replace(/\/$/u, "")}/accept-invitation?token=${encodeURIComponent(token)}`;
