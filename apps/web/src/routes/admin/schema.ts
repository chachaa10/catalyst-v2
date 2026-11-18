import { z } from "zod";

/**
 * A resend names the failed notice and nothing else.
 * The admin reads the notice on the home, so the form holds no typed field.
 */
export const resendNoticeSchema = z.object({
  noticeId: z.string().trim().min(1, "Choose a failed notice."),
});

export type ResendNoticeForm = typeof resendNoticeSchema;
