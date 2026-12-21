import { z } from "zod";

import { sendMail } from "#lib/mail.server.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server.ts";

const htmlEntitySchema = z.enum(["&", "<", ">", '"', "'"]);

const htmlEntities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
} satisfies Record<z.infer<typeof htmlEntitySchema>, string>;

const escapeHtml = (value: string) =>
  value.replaceAll(/[&<>"']/gu, (character) => {
    const parsed = htmlEntitySchema.safeParse(character);

    return parsed.success ? htmlEntities[parsed.data] : character;
  });

export const sendStudentAccountEmail = async (input: {
  email: string;
  name: string;
  password: string;
  studentId: string;
}) => {
  const loginUrl = `${ENV.BETTER_AUTH_URL.replace(/\/$/u, "")}/login`;
  const subject = "Your Catalyst OJT student account";

  const text = `Hello ${input.name},

Your Catalyst OJT student account is ready.

Student ID: ${input.studentId}
Email: ${input.email}
Temporary password: ${input.password}

Sign in: ${loginUrl}

Change the password at the first sign-in.
Do not share this password.
If you did not expect this account, contact the OJT office.`;

  const html = `<p>Hello ${escapeHtml(input.name)},</p>
<p>Your Catalyst OJT student account is ready.</p>
<p><strong>Student ID:</strong> ${escapeHtml(input.studentId)}<br />
<strong>Email:</strong> ${escapeHtml(input.email)}<br />
<strong>Temporary password:</strong> ${escapeHtml(input.password)}</p>
<p><a href="${escapeHtml(loginUrl)}">Sign in to Catalyst</a></p>
<p>Change the password at the first sign-in. Do not share this password.</p>
<p>If you did not expect this account, contact the OJT office.</p>`;

  const result = await settle(
    async () => await sendMail({ html, subject, text, to: input.email })
  );

  return result.ok;
};
