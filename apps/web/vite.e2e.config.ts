import type { Plugin } from "vite-plus";
import { defineConfig } from "vite-plus";

import baseConfig from "./vite.config.ts";

const e2eEntries = [
  "./src/routes/design-system/+*.{svelte,js,ts}",
  "!./src/routes/design-system/+*server.*",
];

const narrowOptimizeEntries: Plugin = {
  configResolved(config) {
    config.optimizeDeps.entries = e2eEntries;
  },
  name: "catalyst-e2e-optimize-entries",
};

const warmupFiles = [
  "./src/routes/design-system/+layout.svelte",
  "./src/routes/design-system/+page.svelte",
];

export default defineConfig({
  ...baseConfig,
  environments: {
    client: { dev: { sourcemap: false } },
    ssr: { dev: { preTransformRequests: true, sourcemap: false } },
  },
  optimizeDeps: {
    entries: e2eEntries,
    include: [
      "@hugeicons/core-free-icons/Alert02Icon",
      "@hugeicons/core-free-icons/ArrowDown01Icon",
      "@hugeicons/core-free-icons/ArrowUp01Icon",
      "@hugeicons/core-free-icons/Building02Icon",
      "@hugeicons/core-free-icons/Calendar01Icon",
      "@hugeicons/core-free-icons/Cancel01Icon",
      "@hugeicons/core-free-icons/Chat01Icon",
      "@hugeicons/core-free-icons/CheckmarkCircle02Icon",
      "@hugeicons/core-free-icons/CircleDashedIcon",
      "@hugeicons/core-free-icons/CircleIcon",
      "@hugeicons/core-free-icons/Compass01Icon",
      "@hugeicons/core-free-icons/DatabaseIcon",
      "@hugeicons/core-free-icons/FormIcon",
      "@hugeicons/core-free-icons/GraduationCapIcon",
      "@hugeicons/core-free-icons/InformationCircleIcon",
      "@hugeicons/core-free-icons/Layers01Icon",
      "@hugeicons/core-free-icons/LayoutDashboardIcon",
      "@hugeicons/core-free-icons/LayoutTemplateIcon",
      "@hugeicons/core-free-icons/Loading03Icon",
      "@hugeicons/core-free-icons/Message01Icon",
      "@hugeicons/core-free-icons/MinusSignIcon",
      "@hugeicons/core-free-icons/Moon01Icon",
      "@hugeicons/core-free-icons/MousePointer01Icon",
      "@hugeicons/core-free-icons/MultiplicationSignCircleIcon",
      "@hugeicons/core-free-icons/SidebarLeftIcon",
      "@hugeicons/core-free-icons/Sun01Icon",
      "@hugeicons/core-free-icons/SwatchIcon",
      "@hugeicons/core-free-icons/Tick02Icon",
      "@hugeicons/core-free-icons/UnfoldMoreIcon",
      "@hugeicons/core-free-icons/UsersIcon",
      "@hugeicons/svelte",
      "@internationalized/date",
      "@tanstack/svelte-table",
      "bits-ui",
      "clsx",
      "mode-watcher",
      "svelte",
      "svelte-sonner",
      "tailwind-merge",
      "tailwind-variants",
    ],
  },
  plugins: [...(baseConfig.plugins ?? []), narrowOptimizeEntries],
  server: {
    hmr: false,
    warmup: {
      clientFiles: warmupFiles,
      ssrFiles: [
        ...warmupFiles,
        "./src/hooks.server.ts",
        "./src/lib/features/design-system/catalog.remote.ts",
        "./src/services.ts",
      ],
    },
  },
});
