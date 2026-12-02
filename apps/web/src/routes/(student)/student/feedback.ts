/**
 * The Student action feedback register, copied from
 * `docs/uiux/03-student/04-action-feedback-register.md`.
 *
 * The shared register in `#lib/feedback/register.ts` currently holds only the
 * Admin rows. These entries use the same `FeedbackEntry` shape and the same
 * `fill` helper, so they can move into the shared register without a call-site
 * change. Until then they stay next to the Student routes.
 */
import type { FeedbackEntry } from "#lib/feedback/register.ts";

export const studentFeedback = {
  submitApplication: {
    action: "Submit the application",
    announce: "Application sent.",
    failure: "The application was not sent. `<reason>`. [Retry]",
    id: "STU-AF-005",
    screen: "STU-SC-005",
    success: "Application sent. The employer is told. [View the application]",
  },
  withdrawApplication: {
    action: "Withdraw the application",
    announce: "Application withdrawn.",
    failure: "The application was not withdrawn. `<reason>`. [Retry]",
    id: "STU-AF-006",
    screen: "STU-SC-007",
    success: "Application withdrawn. The employer is told.",
  },
  acceptOffer: {
    action: "Accept the offer",
    announce: "Offer accepted.",
    failure:
      "The offer was not accepted. The offer expired. [View the application]",
    id: "STU-AF-008",
    screen: "STU-SC-007",
    success: "Offer accepted. The employer is told. [View the placement]",
  },
  declineOffer: {
    action: "Decline the offer",
    announce: "Offer declined.",
    failure:
      "The offer was not declined. The offer expired. [View the application]",
    id: "STU-AF-009",
    screen: "STU-SC-007",
    success: "Offer declined. The employer is told.",
  },
  saveFolderDraft: {
    action: "Save the folder draft",
    announce: "Draft saved.",
    failure: "The draft was not saved. `<reason>`. [Retry]",
    id: "STU-AF-010",
    screen: "STU-SC-008",
    success: "Draft saved.",
  },
  sendFolder: {
    action: "Send the initial folder",
    announce: "Folder sent.",
    failure: "The folder was not sent. `<reason>`. [Retry]",
    id: "STU-AF-012",
    screen: "STU-SC-008",
    success:
      "The folder is with your OJT Adviser. Do not start OJT yet. The adviser must clear the folder first.",
  },
} as const satisfies Record<string, FeedbackEntry>;

export type StudentFeedbackKey = keyof typeof studentFeedback;
