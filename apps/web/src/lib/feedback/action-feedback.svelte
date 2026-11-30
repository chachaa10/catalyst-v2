<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import {
    actionToast,
    withoutBracketHint,
  } from "./action-toast.ts";
  import type { ActionTone } from "./action-toast.ts";

  type Notice = string | { text: string; tone?: ActionTone } | null | undefined;

  let {
    notice,
    message,
    tone = "success",
    title,
    link,
    clearParam,
  }: {
    /** The action result. A plain string or a text and tone pair. */
    notice?: Notice;
    /** The form failure text, for example a superforms message. */
    message?: string | null;
    /** The tone of a plain string notice. */
    tone?: ActionTone;
    /** The status word that opens the toast. */
    title?: string;
    /** A related record. It opens from the toast. */
    link?: { href: string; label: string };
    /** A search parameter that named the result. It leaves the address. */
    clearParam?: string;
  } = $props();

  const outcome = $derived.by((): { text: string; tone: ActionTone } | null => {
    if (typeof notice === "string") {
      const text = withoutBracketHint(notice);
      return text ? { text, tone } : null;
    }
    if (notice && typeof notice.text === "string") {
      const text = withoutBracketHint(notice.text);
      return text ? { text, tone: notice.tone ?? tone } : null;
    }
    if (typeof message === "string") {
      const text = withoutBracketHint(message);
      return text ? { text, tone: "error" } : null;
    }
    return null;
  });

  // A form submission shows its outcome even when the words repeat, because a
  // person who saves twice deserves an answer twice. A repeat render with the
  // same result stays quiet, so a resize never repeats the toast.
  let submissions = $state(0);
  let shown = "";
  let shownSubmission = 0;

  const countSubmission = () => {
    submissions += 1;
  };

  $effect(() => {
    document.addEventListener("submit", countSubmission, true);
    return () => {
      document.removeEventListener("submit", countSubmission, true);
    };
  });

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
    actionToast({ link, text: result.text, title, tone: result.tone });

    // A redirect carried the result in the address. Show it once, then drop
    // the parameter so a refresh does not repeat the message.
    if (clearParam && page.url.searchParams.has(clearParam)) {
      const url = new URL(page.url.href);
      url.searchParams.delete(clearParam);
      void goto(url.href, {
        replace: true,
        reset: false,
        shallow: true,
        state: page.state,
      });
    }
  });
</script>
