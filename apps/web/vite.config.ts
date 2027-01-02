import { closeSync, mkdirSync, openSync, writeSync } from "node:fs";
import path from "node:path";

import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import { Predicate } from "effect";
import evlog from "evlog/vite";
import type { Plugin } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

import { aliases } from "../../vite-aliases.js";

const isVitePlugin = (value: unknown): value is Plugin =>
  typeof value === "object" &&
  value !== null &&
  "name" in value &&
  typeof value.name === "string";

const isVitePluginList = (value: unknown): value is Plugin[] =>
  Array.isArray(value) && value.every(isVitePlugin);

const varlockPlugins: unknown = varlockVitePlugin({
  ssrInjectMode: "resolved-env",
});

if (!isVitePluginList(varlockPlugins)) {
  throw new Error("The varlock Vite plugins have an unexpected shape.");
}

const writeChunk = (fd: number, chunk: string | Uint8Array) => {
  if (Predicate.isString(chunk)) {
    writeSync(fd, chunk);

    return;
  }

  writeSync(fd, chunk);
};

type WriteDone = (error?: Error | null) => void;

const isWriteDone = (
  value: BufferEncoding | WriteDone | undefined
): value is WriteDone => Predicate.isFunction(value);

const isBufferEncoding = (
  value: BufferEncoding | WriteDone | undefined
): value is BufferEncoding => Predicate.isString(value);

const teeProcessOutput = (stream: NodeJS.WriteStream, fd: number) => {
  const originalWrite = stream.write.bind(stream);

  function write(chunk: string, done?: WriteDone): boolean;
  function write(chunk: Uint8Array, done?: WriteDone): boolean;
  function write(
    chunk: string,
    encoding: BufferEncoding,
    done?: WriteDone
  ): boolean;
  function write(
    chunk: string | Uint8Array,
    encodingOrDone?: BufferEncoding | WriteDone,
    done?: WriteDone
  ) {
    writeChunk(fd, chunk);

    if (Predicate.isString(chunk)) {
      if (isWriteDone(encodingOrDone)) {
        return originalWrite(chunk, encodingOrDone);
      }

      if (isBufferEncoding(encodingOrDone)) {
        return originalWrite(chunk, encodingOrDone, done);
      }

      return originalWrite(chunk, done);
    }

    if (isWriteDone(encodingOrDone)) {
      return originalWrite(chunk, encodingOrDone);
    }

    return originalWrite(chunk, done);
  }

  stream.write = write;

  return () => {
    stream.write = originalWrite;
  };
};

const createDevLogPlugin = () => {
  let restore: (() => void) | null = null;

  return {
    apply: "serve",
    config() {
      if (restore !== null) {
        return;
      }

      const logDir = path.resolve(import.meta.dirname, ".evlog/logs");
      const logPath = path.join(logDir, "dev.log");

      mkdirSync(logDir, { recursive: true });

      const fd = openSync(logPath, "w");
      const restoreStdout = teeProcessOutput(process.stdout, fd);
      const restoreStderr = teeProcessOutput(process.stderr, fd);
      let active = true;

      const close = () => {
        if (!active) {
          return;
        }

        active = false;
        restoreStdout();
        restoreStderr();
        closeSync(fd);
      };

      restore = close;
      process.once("exit", close);
    },
    configureServer(server) {
      server.httpServer?.once("close", () => {
        restore?.();
      });
    },
    name: "catalyst-dev-log",
  } satisfies Plugin;
};

export default defineConfig({
  resolve: {
    alias: {
      ...aliases,
    },
  },
  server: {
    watch: {
      ignored: [
        "**/.devtools/**",
        "**/.evlog/**",
        "**/.impeccable/**",
        "**/.playwright-cli/**",
        "**/.svelte-kit/.svelte-check/**",
        "**/.svelte-kit/output/**",
        "**/.svelte-kit/types/**",
        "**/.turbo/**",
        "**/.vercel/**",
      ],
    },
    warmup: {
      clientFiles: [
        "./src/routes/+layout.svelte",
        "./src/routes/+page.svelte",
        "./src/routes/(auth)/+layout.svelte",
        "./src/routes/(auth)/login/+page.svelte",
      ],
      ssrFiles: [
        "./src/hooks.server.ts",
        "./src/routes/+layout.server.ts",
        "./src/routes/+layout.svelte",
        "./src/routes/+page.server.ts",
        "./src/routes/+page.svelte",
        "./src/routes/(auth)/+layout.svelte",
        "./src/routes/(auth)/login/+page.server.ts",
        "./src/routes/(auth)/login/+page.svelte",
      ],
    },
  },
  ssr: {
    noExternal: ["@tanstack/svelte-table", "@tanstack/svelte-virtual"],
  },
  plugins: lazyPlugins(() => [
    createDevLogPlugin(),
    ...varlockPlugins,
    tailwindcss(),
    sveltekit({
      adapter: adapter({ runtime: "nodejs24.x" }),
      preprocess: vitePreprocess(),
      experimental: { remoteFunctions: true },
      compilerOptions: { experimental: { async: true } },
    }),
    evlog(),
  ]),
});
