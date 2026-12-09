<script lang="ts">
  import { replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { Schema } from "effect";

  import {
    actionToast,
    withoutBracketHint,
  } from "./action-toast.ts";
  import type { ActionFeedback, ActionTone } from "./action-toast.ts";

  type Notice = string | { text: string; tone?: ActionTone } | null | undefined;

  let {
    notice,
    message,
    tone = "success",
    title,
    link,
    clearParam,
  }: {
    
    notice?: Notice;
    
    message?: string | null;
    
    tone?: ActionTone;
    
    title?: string;
    
    link?: { href: string; label: string };
    
    clearParam?: string;
  } = $props();

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value);

  const outcome = $derived.by(() => {
    if (isText(notice)) {
      const text = withoutBracketHint(notice);

      return text ? { text, tone } satisfies ActionFeedback : null;
    }

    if (notice && isText(notice.text)) {
      const text = withoutBracketHint(notice.text);

      return text
        ? { text, tone: notice.tone ?? tone } satisfies ActionFeedback
        : null;
    }

    if (isText(message)) {
      const text = withoutBracketHint(message);

      return text ? { text, tone: "error" } satisfies ActionFeedback : null;
    }

    return null;
  });

  
  
  
  let submissions = $state(0);
  let shown = "";
  let shownSubmission = 0;

  $effect(() => {
    const seq = submissions;
    const result = outcome;

    if (!result) {
      return;
    }

    const key = `${result.tone}\u0000${result.text}`;

    if (key === shown && seq <= shownSubmission) {
      return;
    }

    shown = key;
    shownSubmission = seq;

    const feedback: ActionFeedback = {
      text: result.text,
      tone: result.tone,
    };

    if (link !== undefined) {
      feedback.link = link;
    }

    if (title !== undefined) {
      feedback.title = title;
    }

    actionToast(feedback);

    
    
    if (clearParam && page.url.searchParams.has(clearParam)) {
      const url = new URL(page.url.href);
      url.searchParams.delete(clearParam);
      void replaceState(url.href, page.state);
    }
  });
</script>

<svelte:document
  onsubmitcapture={() => {
    submissions += 1;
  }}
/>
