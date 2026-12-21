<script lang="ts">
  import { EmptyState, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import type { PageProps } from "./$types";
  import HolidayCalendarView from "./holiday-calendar.svelte";

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Holidays · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Add the school days off in the active term. A date leaves the school-day count."
    title="Holidays"
  >
    {#snippet actions()}
      <Button href="/admin/terms" variant="outline">Back to terms</Button>
    {/snippet}
  </PageHeader>

  {#if data.term && data.calendar}
    {#key data.term.id}
      <HolidayCalendarView calendar={data.calendar} canUpdate={data.canUpdate} {form} scope={data.scope} term={data.term} />
    {/key}
  {:else}
    <EmptyState
      description="A holiday sits inside a term. Set one term active, then add the dates."
      title="No active term"
    >
      {#snippet action()}
        <Button href="/admin/terms">Open the terms</Button>
      {/snippet}
    </EmptyState>
  {/if}
</div>
