/**
 * Durable agent harness for this repository.
 *
 * The harness keeps one conversation in `.pi-durable/session.sqlite`.
 * A run that stops before its answer continues on the next start.
 *
 * Run: bun run durable "your question"
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { opencodeGoProvider } from "@earendil-works/pi-ai/providers/opencode-go";
import {
  AssistantEntry,
  createRegistry,
  Harness,
} from "@earendil-works/pi-durable";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { CodingTools } from "@earendil-works/pi-durable/tools";

const PROVIDER = "opencode-go";
const DEFAULT_MODEL = "deepseek-v4.1-flash";
const STORAGE_PATH = path.join(
  process.cwd(),
  ".pi-durable",
  process.env.PI_DURABLE_STORAGE ?? "session.sqlite"
);
const PI_AUTH_FILE = path.join(homedir(), ".pi/agent/auth.json");

type PiAuth = Record<string, { key?: string } | undefined>;

interface TextBlock {
  type: "text";
  text: string;
}

/**
 * Get the OpenCode Go key.
 * Read it from the environment first, then from the Pi auth file.
 */
const readOpenCodeKey = async (): Promise<string | undefined> => {
  const fromEnv = process.env.OPENCODE_API_KEY;

  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }

  if (!existsSync(PI_AUTH_FILE)) {
    return undefined;
  }

  const auth = JSON.parse(await readFile(PI_AUTH_FILE, "utf-8")) as PiAuth;

  return auth[PROVIDER]?.key;
};

const isTextBlock = (block: unknown): block is TextBlock =>
  typeof block === "object" &&
  block !== null &&
  "type" in block &&
  block.type === "text" &&
  "text" in block &&
  typeof block.text === "string";

const readAnswerText = (entry: {
  model?: readonly { content?: unknown }[];
}) => {
  const message = entry.model?.[0];
  const content = Array.isArray(message?.content) ? message.content : [];

  return content
    .filter(isTextBlock)
    .map((block) => block.text)
    .join("");
};

const key = await readOpenCodeKey();

if (key === undefined) {
  console.error(
    "No OpenCode Go key found. Set OPENCODE_API_KEY or run the Pi login."
  );
  process.exit(1);
}

// The provider reads the key from the environment at request time.
process.env.OPENCODE_API_KEY = key;

const context = BACKGROUND_CONTEXT;
const models = createModels();

models.setProvider(opencodeGoProvider());

// The conversation needs file and shell access to do repository work.
const registry = createRegistry();
registry.install(CodingTools);

const storage = await openNodeSqliteStorage(STORAGE_PATH);
const harness = await Harness.open(
  storage,
  {
    env: ({ cwd }) => new NodeExecutionEnv({ cwd: cwd ?? process.cwd() }),
    models,
    registry,
  },
  context
);

// The root conversation is created on the first start and reused after that.
const root = await harness.root(context, {
  agent: {
    cwd: process.env.PI_DURABLE_CWD ?? process.cwd(),
    model: {
      provider: PROVIDER,
      modelId: process.env.PI_DURABLE_MODEL ?? DEFAULT_MODEL,
    },
  },
});

// Continue work that the last process left unfinished.
harness.resume();

const prompt = process.argv.slice(2).join(" ").trim();

if (prompt.length === 0) {
  console.error('Usage: bun run durable "your question"');
  await harness.close(context);
  process.exit(1);
}

const submission = await root.submit(
  { type: "input", content: prompt },
  context
);

const settled = await submission.wait(context);

if (settled.status === "done" && settled.answer !== undefined) {
  const answer = await root.commit(
    (tx) => tx.entry(AssistantEntry, settled.answer),
    context
  );

  console.log(answer === undefined ? "" : readAnswerText(answer));
} else {
  console.error(`The input is unanswered: ${settled.reason}`);
  process.exitCode = 1;
}

await harness.close(context);
