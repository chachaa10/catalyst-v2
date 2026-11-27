<script lang="ts">
  import DocumentShell from "#lib/documents/document-shell.svelte";
  import { privacyNotice } from "#lib/documents/privacy-notice.js";

  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();

  const linkClass =
    "inline-flex min-h-11 items-center font-semibold text-primary-ink underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
</script>

<svelte:head>
  <title>Privacy and data rights | Catalyst</title>
  <meta
    name="description"
    content="How La Concepcion College handles personal data in the Catalyst Internship Portal, and how to ask about your data."
  />
</svelte:head>

<DocumentShell
  heading="Privacy and data rights"
  lead={privacyNotice.summary}
  updated={privacyNotice.updated}
  version={privacyNotice.version}
  sections={privacyNotice.sections}
  siblingHref="/terms-and-conditions"
  siblingLabel="Read the Terms and Conditions"
>
  {#snippet railExtra()}
    <div class="mt-4 rounded-xl border border-border bg-card p-4">
      <p class="text-base font-bold">The school’s signed copy</p>
      {#if data.notice}
        <p class="mt-1 text-base text-muted-foreground">
          The signed copy is the official record.
        </p>
        <p>
          <a class={linkClass} href={data.notice}>Read the signed copy</a>
        </p>
        <p class="text-base text-muted-foreground">
          Opens outside Catalyst.
        </p>
      {:else}
        <p class="mt-1 text-base">
          The school did not add a signed copy. Ask the OJT office for the
          printed copy.
        </p>
      {/if}
    </div>
  {/snippet}
</DocumentShell>
