import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  aiGateway: true,
  auth: true,

  branch: (branch) => {
    if (branch.isDefault ?? false) {
      return {};
    }

    if (!branch.exists) {
      return { ttl: "7d" };
    }

    return {};
  },
  buckets: {
    assets: { access: "private" },
  },
  functions: {
    hello: { name: "Hello World", source: "./hello.ts" },
  },
  preview: {
    realtime: true,
  },
});
