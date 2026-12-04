<script lang="ts">
  import { Banner, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import WarEditor from "@/routes/(student)/student/war/war-editor.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>New weekly report · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Write the week, copy a private note if it helps, then print it for the supervisor signature."
    title="Create a weekly report"
  >
    {#snippet actions()}
      <Button href="/student/war" variant="outline">Back to the weeks</Button>
    {/snippet}
  </PageHeader>

  {#if data.placementFailure}
    <Banner
      description={data.placementFailure.message}
      title="The placement is not available"
      tone="warning"
    />
  {:else if data.placement === null}
    <Banner
      description="A weekly report needs a live placement. The adviser clears your initial folder first."
      title="No live placement"
      tone="warning"
    />
    <Button href="/student/placement">Open the initial folder</Button>
  {:else}
    <WarEditor
      action="?/saveDraft"
      form={data.form}
      journalNotes={data.journal}
      scope={data.scope}
      showDelete={false}
    />
  {/if}

  {#if data.journalFailure}
    <Banner
      description={data.journalFailure.message}
      title="The journal notes are not available"
      tone="info"
    />
  {/if}
</div>
