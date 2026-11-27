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
    <div class="rail-card">
      <p class="rail-label">Official record</p>
      {#if data.notice}
        <p class="rail-text">
          The signed copy is the official record. This page explains the same
          handling of personal data.
        </p>
        <a class="rail-link" href={data.notice}>Read the signed copy</a>
        <p class="rail-hint">Opens outside Catalyst.</p>
      {:else}
        <p class="rail-text">
          The School did not add a signed copy. Ask the OJT office for the
          printed copy.
        </p>
      {/if}
    </div>
  {/snippet}
</DocumentShell>

<style>
  .rail-card {
    margin-block-start: 1.25rem;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--card);
  }

  .rail-label {
    font-size: 0.8125rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--primary-ink);
  }

  .rail-text {
    margin-block-start: 0.375rem;
    font-size: 1rem;
    line-height: 1.55;
  }

  .rail-link {
    display: inline-flex;
    min-block-size: 2.75rem;
    align-items: center;
    font-weight: 700;
    color: var(--primary-ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .rail-link:focus-visible {
    border-radius: var(--radius);
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }

  .rail-hint {
    font-size: 0.9375rem;
    color: var(--muted-foreground);
  }
</style>
