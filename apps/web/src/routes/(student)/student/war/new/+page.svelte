<script lang="ts">
  import { Banner } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import WarEditor from "@/routes/(student)/student/war/war-editor.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>New weekly report · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    backHref="/student/war"
    backLabel="Back to the weeks"
    description="Write the week, copy a private note if it helps, then print it for the supervisor signature."
    title="Create a weekly report"
    titleClass="text-wallet-deep"
  />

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
    <div class="w-full max-w-[40rem]">
      <WarEditor
        action="?/saveDraft"
        form={data.form}
        journalNotes={data.journal}
        scope={data.scope}
        showDelete={false}
      />
    </div>
  {/if}

  {#if data.journalFailure}
    <Banner
      description={data.journalFailure.message}
      title="The journal notes are not available"
      tone="info"
    />
  {/if}
</div>
