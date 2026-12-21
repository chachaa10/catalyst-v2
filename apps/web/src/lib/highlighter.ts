import { createHighlighterCore } from "shiki/core";
import type { GrammarState, HighlighterCore, ThemedToken } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

import {
  languageAliases,
  languageLoaders,
} from "#lib/highlighter-languages.js";

export interface HighlightedToken {
  content: string;
  style?: string;
  class?: string;
}

export type HighlightedLine = string | HighlightedToken[];

type LanguageName = keyof typeof languageLoaders;

const loadersByName = new Map<string, (typeof languageLoaders)[LanguageName]>(
  Object.entries(languageLoaders)
);

const aliasesByName = new Map<string, LanguageName>(
  Object.entries(languageAliases)
);

let highlighterPromise: Promise<HighlighterCore> | undefined;

const getLanguage = (language: string) => {
  const name = language.toLowerCase();

  if (name === "ansi") {
    return name;
  }

  if (loadersByName.has(name)) {
    return name;
  }

  return aliasesByName.get(name) ?? null;
};

const toHighlightedLine = (tokens: ThemedToken[]) =>
  tokens.map((token) => ({
    content: token.content,
    style: Object.entries(token.htmlStyle ?? {})
      .map(([property, value]) => `${property}:${value}`)
      .join(";"),
    class: "text-(--shiki-light) dark:text-(--shiki-dark)",
  }));

export type Highlighter = NonNullable<
  Awaited<ReturnType<typeof loadHighlighter>>
>;

export const loadHighlighter = async (language: string) => {
  const lang = getLanguage(language);

  if (lang === null) {
    return null;
  }

  highlighterPromise ??= createHighlighterCore({
    themes: [
      import("shiki/themes/github-light.mjs"),
      import("shiki/themes/github-dark.mjs"),
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });

  const shiki = await highlighterPromise;

  const loader = lang === "ansi" ? undefined : loadersByName.get(lang);

  if (loader !== undefined && !shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(loader);
  }

  return {
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) => {
        const baseOptions = {
          lang,
          themes: { light: "github-light", dark: "github-dark" } as const,
          defaultColor: false as const,
        };

        const options =
          state === undefined
            ? baseOptions
            : { ...baseOptions, grammarState: state };

        return shiki.codeToTokens(text, options).tokens;
      };

      const tokens =
        lang === "ansi"
          ? code.split("\n").flatMap((line) => tokenize(line))
          : tokenize(code);

      return {
        lines: tokens.map((line) => toHighlightedLine(line)),
        state: shiki.getLastGrammarState(tokens),
      };
    },
  };
};

export const highlightCode = async (code: string, language: string) => {
  const loaded = await loadHighlighter(language);

  return loaded ? loaded.highlight(code).lines : null;
};
