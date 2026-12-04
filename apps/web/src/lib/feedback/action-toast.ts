import { goto } from "$app/navigation";
import { toast } from "svelte-sonner";
import type { ExternalToast } from "svelte-sonner";

import { settle } from "@/lib/settle.ts";

import { actionToastMessage } from "./action-toast-message.ts";
import type { ActionFeedback } from "./action-toast-message.ts";

export type { ActionFeedback, ActionTone } from "./action-toast-message.ts";

const showFailure = (text: string) => {
  actionToast({ text, tone: "error" });
};

export const actionToast = (feedback: ActionFeedback) => {
  const message = actionToastMessage(feedback);

  const options: ExternalToast = {
    closeButton: true,
    duration: message.duration,
    class: `cn-toast cn-toast-${message.tone}`,
  };

  if (message.link) {
    const { href, label } = message.link;

    options.action = {
      label,
      onClick: async () => {
        const result = await settle(async () => {
          await goto(href);
        });

        if (!result.ok) {
          showFailure("Could not open the related page.");
        }
      },
    };
  }

  toast[message.tone](message.title, {
    ...options,
    description: message.description,
  });
};

export const withoutBracketHint = (text: string) =>
  text
    .replaceAll(/\s*\[[^\]]*\]/gu, "")
    .replaceAll("`", "")
    .replaceAll(/\s+/gu, " ")
    .trim();
