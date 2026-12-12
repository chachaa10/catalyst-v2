const createNoTry = (context) => ({
  TryStatement(node) {
    const { handler } = node;

    if (handler !== null) {
      context.report({
        message: "Use Effect. Do not use try and catch in server code.",
        node,
      });
    }
  },
});

const createNoComments = (context) => ({
  Program() {
    for (const comment of context.sourceCode.getAllComments()) {
      context.report({
        fix: (fixer) => fixer.removeRange(comment.range),
        loc: comment.loc,
        message: "Remove comments. Code should explain itself.",
      });
    }
  },
});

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
