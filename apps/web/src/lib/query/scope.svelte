<script lang="ts">
  import { QueryClientProvider } from "@tanstack/svelte-query";
  import { onDestroy } from "svelte";
  import type { Snippet } from "svelte";

  import { createQueryClient } from "./client.js";

  const { children }: { children: Snippet } = $props();
  const client = createQueryClient();

  onDestroy(() => client.clear());
</script>

<QueryClientProvider {client}>
  {@render children()}
</QueryClientProvider>
