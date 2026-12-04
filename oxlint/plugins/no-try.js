import { z } from "zod";

const fixerSchema = z.object({
  removeRange: z.function({
    input: [z.tuple([z.number(), z.number()])],
  }),
});

const reportSchema = z.function({
  input: [
    z
      .object({
        fix: z.function({ input: [fixerSchema] }).optional(),
        loc: z.unknown().optional(),
        message: z.string(),
        node: z.unknown().optional(),
      })
      .loose(),
  ],
});

const commentSchema = z.object({
  loc: z.unknown(),
  range: z.tuple([z.number(), z.number()]),
});

const contextSchema = z
  .object({
    report: reportSchema,
    sourceCode: z.object({
      getAllComments: z.function({ output: z.array(commentSchema) }),
    }),
  })
  .loose();

const tryStatementSchema = z
  .object({
    handler: z.unknown(),
  })
  .loose();

const programSchema = z.object({
  type: z.literal("Program"),
});

const createNoTry = z
  .function({ input: [contextSchema] })
  .implement((context) => ({
    TryStatement: z
      .function({ input: [tryStatementSchema] })
      .implement((node) => {
        if (node.handler === null) {
          return;
        }

        context.report({
          message: "Use Effect. Do not use try and catch in server code.",
          node,
        });
      }),
  }));

const createNoComments = z
  .function({ input: [contextSchema] })
  .implement((context) => ({
    Program: z.function({ input: [programSchema] }).implement(() => {
      for (const comment of context.sourceCode.getAllComments()) {
        context.report({
          fix: (fixer) => fixer.removeRange(comment.range),
          loc: comment.loc,
          message: "Remove comments. Code should explain itself.",
        });
      }
    }),
  }));

const noTry = {
  create: createNoTry,
  meta: {
    docs: { description: "Disallow try and catch in server code." },
    schema: [],
    type: "problem",
  },
};

const noComments = {
  create: createNoComments,
  meta: {
    docs: { description: "Disallow comments." },
    fixable: "whitespace",
    schema: [],
    type: "problem",
  },
};

export default {
  meta: { name: "catalyst" },
  rules: { "no-comments": noComments, "no-try": noTry },
};
