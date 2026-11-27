<script lang="ts">
  import DocumentShell from "#lib/components/document-shell.svelte";
  import DocumentBody from "#lib/documents/document-body.svelte";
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
  siblingHref="/terms-and-conditions"
  siblingLabel="Read the Terms and Conditions"
>
  <h1
    class="text-[1.75rem] leading-[1.2] font-bold tracking-[-0.02em] sm:text-4xl sm:leading-[1.15]"
  >
    Privacy and data rights
  </h1>
  <p class="mt-3 text-lg leading-[1.6] text-muted-foreground">
    {privacyNotice.summary}
  </p>
  <p class="mt-2 text-muted-foreground">
    Version {privacyNotice.version}. Updated {privacyNotice.updated}.
  </p>

  <div class="mt-6 border-t border-border pt-6">
    {#if data.notice}
      <p class="font-semibold">The school’s signed copy</p>
      <p class="mt-1">
        The signed Privacy Notice is the official record. This page explains the
        same handling of personal data.
      </p>
      <p class="mt-2">
        <a class={linkClass} href={data.notice}>
          Read the school’s signed Privacy Notice
        </a>
      </p>
      <p class="mt-1 text-muted-foreground">
        This link opens a page outside Catalyst.
      </p>
    {:else}
      <p class="font-semibold">
        The school did not add a signed copy to Catalyst. Ask the OJT office for
        the printed copy.
      </p>
    {/if}
  </div>

  <DocumentBody document={privacyNotice} />
</DocumentShell>
