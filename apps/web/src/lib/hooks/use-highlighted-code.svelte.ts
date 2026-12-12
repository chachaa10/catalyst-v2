import type { GrammarState } from "shiki/core";

import { loadHighlighter } from "#lib/highlighter.js";
import type { Highlighter, HighlightedLine } from "#lib/highlighter.js";

interface HighlightState {
  highlighter: Highlighter | null;
  text: string;
  lines: HighlightedLine[];
  state?: GrammarState;
}

export const useHighlightedCode = (
  value: () => string,
  language: () => string
) => {
  let loaded = $state.raw<{
    language: string;
    highlighter: Highlighter | null;
  } | null>(null);

  $effect(() => {
    const lang = language();
    let cancelled = false;

    const load = async () => {
      try {
        const next = await loadHighlighter(lang);

        if (!cancelled) {
          loaded = { language: lang, highlighter: next };
        }
      } catch {
        if (!cancelled) {
          loaded = { language: lang, highlighter: null };
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  });

  let done: HighlightState = { highlighter: null, text: "", lines: [] };

  const lines: HighlightedLine[] = $derived.by(() => {
    const raw = value();
    const code = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
    const lang = language();
    const highlighter = loaded?.language === lang ? loaded.highlighter : null;

    if (!highlighter) {
      return code.split("\n");
    }

    let next = done;

    if (next.highlighter !== highlighter || !code.startsWith(next.text)) {
      next = { highlighter, text: "", lines: [] };
    }

    const end = code.lastIndexOf("\n") + 1;

    if (end > next.text.length) {
      const result = highlighter.highlight(
        code.slice(next.text.length, end - 1),
        next.state
      );

      next = {
        highlighter,
        text: code.slice(0, end),
        lines: [...next.lines, ...result.lines],
      };

      if (result.state !== undefined) {
        next.state = result.state;
      }
    }

    done = next;

    const tail = code.slice(end);

    const tailLine = highlighter.highlight(tail, next.state).lines[0] ?? [];

    return [...next.lines, tailLine];
  });

  return {
    get current() {
      return lines;
    },
  };
};
