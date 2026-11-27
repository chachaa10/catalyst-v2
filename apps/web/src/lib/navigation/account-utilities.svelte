<script lang="ts">
  import { Button } from "#lib/components/ui/button/index.js";
  import { accountUtilities } from "./work-nav.ts";
  import type { RoleKey } from "./work-nav.ts";

  interface Props {
    onSignOut: () => Promise<void> | void;
    role: RoleKey;
  }

  let { onSignOut, role }: Props = $props();

  const utilities = $derived(accountUtilities(role));
</script>

<!-- The account and privacy links. They stay outside the work destinations. -->
<div class="border-t border-border p-4">
  <p
    class="px-1 text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase"
  >
    Account and privacy
  </p>
  <ul class="mt-2 space-y-1">
    {#each utilities as item (item.href)}
      <li>
        <a
          href={item.href}
          class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground underline-offset-4 hover:bg-muted hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {item.label}
        </a>
      </li>
    {/each}
  </ul>
  <Button class="mt-3 w-full" onclick={onSignOut} variant="outline">
    Sign out
  </Button>
</div>
