import { z } from "zod";

export const resendNoticeSchema = z.object({
  noticeId: z.string().trim().min(1, "Choose a failed notice."),
});
