export type ActionTone = "error" | "info" | "success" | "warning";

const titles: Record<ActionTone, string> = {
  error: "Not done",
  info: "Note",
  success: "Done",
  warning: "Check this",
};

const durations: Record<ActionTone, number> = {
  error: Number.POSITIVE_INFINITY,
  info: 8000,
  success: 5000,
  warning: 9000,
};

export interface ActionFeedback {
  text: string;

  tone: ActionTone;

  title?: string;

  link?: { href: string; label: string };
}

export interface ActionToastMessage {
  readonly description: string;
  readonly duration: number;
  readonly link?: { href: string; label: string } | undefined;
  readonly title: string;
  readonly tone: ActionTone;
}

export const actionToastMessage: (
  feedback: ActionFeedback
) => ActionToastMessage = ({ text, tone, title, link }) => ({
  description: text,
  duration: durations[tone],
  link,
  title: title ?? titles[tone],
  tone,
});
