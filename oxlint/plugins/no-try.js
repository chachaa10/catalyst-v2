const noTry = {
  create(context) {
    return {
      TryStatement(node) {
        if (node.handler === null) {
          return;
        }

        context.report({
          message: "Use Effect. Do not use try and catch in server code.",
          node,
        });
      },
    };
  },
  meta: {
    docs: { description: "Disallow try and catch in server code." },
    schema: [],
    type: "problem",
  },
};

export default {
  meta: { name: "catalyst" },
  rules: { "no-try": noTry },
};
