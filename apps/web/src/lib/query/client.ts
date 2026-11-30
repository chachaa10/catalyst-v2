import { browser } from "$app/env";
import { QueryClient } from "@tanstack/svelte-query";

export const createQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { enabled: browser } } });
