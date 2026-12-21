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

  changes?: readonly string[];

  surface?: "alert" | "toast";
}

const MAX_LINE = 100;

const clip = (line: string) =>
  line.length <= MAX_LINE ? line : `${line.slice(0, MAX_LINE - 1)}…`;

const withChanges = (text: string, changes: readonly string[] | undefined) => {
  if (changes === undefined || changes.length === 0) {
    return text;
  }

  const lines = changes.map(clip);
  const shown = lines.slice(0, 2).join(". ");

  if (lines.length <= 2) {
    return `${text} ${shown}.`;
  }

  return `${text} ${shown}. +${lines.length - 2} more changes.`;
};

export interface ActionToastMessage {
  readonly description: string;
  readonly duration: number;
  readonly link?: { href: string; label: string } | undefined;
  readonly title: string;
  readonly tone: ActionTone;
}

export const actionToastMessage: (
  feedback: ActionFeedback
) => ActionToastMessage = ({ text, tone, title, link, changes }) => ({
  description: withChanges(text, changes),
  duration: durations[tone],
  link,
  title: title ?? titles[tone],
  tone,
});
