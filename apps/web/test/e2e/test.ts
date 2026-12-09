import { test as base } from "@playwright/test";
import type { ConsoleMessage, Page } from "@playwright/test";

export { expect, request } from "@playwright/test";

type BrowserErrorSource = "console" | "pageerror";

interface BrowserError {
  message: string;
  source: BrowserErrorSource;
}

const ignoredConsoleErrors = new Set([
  "Failed to load resource: net::ERR_FAILED",
  "Failed to load resource: the server responded with a status of 400 (Bad Request)",
  "Failed to load resource: the server responded with a status of 403 (Forbidden)",
  "Failed to load resource: the server responded with a status of 404 (Not Found)",
  "Failed to load resource: the server responded with a status of 409 (Conflict)",
]);

export const test = base.extend<{ browserErrors: undefined }>({
  browserErrors: [
    async ({ context }, use) => {
      const errors: BrowserError[] = [];
      const seen = new Set<string>();
      const pages = new Set<Page>();

      const addError = (source: BrowserErrorSource, message: string) => {
        const text = message.trim();

        if (!text || seen.has(text)) {
          return;
        }

        seen.add(text);
        errors.push({ message: text, source });
      };

      const onConsole = (message: ConsoleMessage) => {
        if (
          message.type() === "error" &&
          !ignoredConsoleErrors.has(message.text())
        ) {
          addError("console", message.text());
        }
      };

      const onPageError = (error: Error) => {
        addError("pageerror", error.message);
      };

      const watchPage = (page: Page) => {
        if (pages.has(page)) {
          return;
        }

        pages.add(page);
        page.on("pageerror", onPageError);
      };

      const onPage = (page: Page) => {
        watchPage(page);
      };

      context.on("console", onConsole);
      context.on("page", onPage);

      for (const page of context.pages()) {
        watchPage(page);
      }

      await use(undefined);

      context.off("console", onConsole);
      context.off("page", onPage);

      for (const page of pages) {
        page.off("pageerror", onPageError);
      }

      if (errors.length > 0) {
        const details = errors.map(
          (error) => `- ${error.source}: ${error.message}`
        );

        throw new Error(
          `Browser errors (${errors.length}):\n${details.join("\n")}`
        );
      }
    },
    { auto: true },
  ],
});
