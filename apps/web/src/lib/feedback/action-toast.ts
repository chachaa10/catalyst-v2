import { goto } from "$app/navigation";
import { toast } from "svelte-sonner";
import type { ExternalToast } from "svelte-sonner";

import { settle } from "../settle.ts";

/**
 * The tones of the action feedback. They match the semantic colors in
 * `app.css`, so one word names the state in the code and on the screen.
 */
export type ActionTone = "error" | "info" | "success" | "warning";

/** The short status word that opens every toast. */
const titles: Record<ActionTone, string> = {
  error: "Not done",
  info: "Note",
  success: "Done",
  warning: "Check this",
};

/**
 * How long a toast stays. `Infinity` keeps the toast until the person closes
 * it, which an error needs because it names the recovery. Hovering pauses a
 * timer, so a slow reader keeps the message.
 */
const durations: Record<ActionTone, number> = {
  error: Number.POSITIVE_INFINITY,
  info: 8000,
  success: 5000,
  warning: 9000,
};

export interface ActionFeedback {
  /** The outcome, in the words of the feedback register. */
  text: string;
  /** The state of the outcome. */
  tone: ActionTone;
  /** The status word. It replaces the default word for the tone. */
  title?: string;
  /** An internal related record. It opens from the toast. */
  link?: { href: string; label: string };
}

/**
 * Show one action outcome as a toast. A toast reports what just happened. It
 * never holds a reminder. A reminder stays on the page until the state changes.
 */
export const actionToast = ({ text, tone, title, link }: ActionFeedback) => {
  const options: ExternalToast = {
    closeButton: true,
    duration: durations[tone],
    class: `cn-toast cn-toast-${tone}`,
  };

  if (link) {
    options.action = {
      label: link.label,
      onClick: async () => {
        const result = await settle(() => goto(link.href));
        if (!result.ok) {
          actionToast({
            text: "Could not open the related page.",
            tone: "error",
          });
        }
      },
    };
  }

  toast[tone](title ?? titles[tone], { ...options, description: text });
};

/**
 * The feedback register writes an optional related link as a bracket suffix,
 * for example "Term saved. [View the term]". A toast shows the link as a
 * button, so the bracket text leaves the sentence.
 */
export const withoutBracketHint = (text: string): string =>
  text
    .replaceAll(/\s*\[[^\]]*\]/gu, "")
    .replaceAll("`", "")
    .replaceAll(/\s+/gu, " ")
    .trim();
