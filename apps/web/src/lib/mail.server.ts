import nodemailer from "nodemailer";

import { ENV } from "../env.server";

export interface MailMessage {
  html?: string;
  subject: string;
  text: string;
  to: string;
}

let transport: nodemailer.Transporter | null = null;

const getTransport = (): nodemailer.Transporter => {
  const user = ENV.SMTP_USER;
  const password = ENV.SMTP_PASSWORD;
  if (!(user && password)) {
    throw new Error("SMTP_USER and SMTP_PASSWORD are not set");
  }
  transport ??= nodemailer.createTransport({
    auth: { pass: password, user },
    host: ENV.SMTP_HOST ?? "smtp.gmail.com",
    port: ENV.SMTP_PORT ?? 587,
    requireTLS: true,
    secure: false,
  });
  return transport;
};

export const sendMail = async ({
  html,
  subject,
  text,
  to,
}: MailMessage): Promise<string | undefined> => {
  const info = await getTransport().sendMail({
    from: ENV.MAIL_FROM ?? ENV.SMTP_USER,
    html,
    subject,
    text,
    to,
  });
  return info.messageId;
};
