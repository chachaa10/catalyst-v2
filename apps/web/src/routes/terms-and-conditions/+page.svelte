<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { Button } from "#lib/components/ui/button/index.js";
  import DocumentShell from "#lib/documents/document-shell.svelte";
  import { isCompleteCopy } from "#lib/documents/published-copy.js";
  import { schoolTerms } from "#lib/documents/terms.js";

  import type { PageProps } from "./$types";
  import { acceptTermsSchema } from "./schema";

  const { data }: PageProps = $props();
  const published = $derived(data.terms);
  // A short published copy is a placeholder. The page keeps the full document.
  const publishedIsComplete = $derived(isCompleteCopy(published?.body));
  const { enhance, errors, form, message, submitting } = untrack(() =>
    superForm(data.form, { validators: zod4Client(acceptTermsSchema) })
  );
</script>

<svelte:head>
  <title>Terms and Conditions | Catalyst</title>
  <meta
    name="description"
    content="The Terms and Conditions for the Catalyst Internship Portal of La Concepcion College."
  />
</svelte:head>

{#snippet publishedBody()}
  <div class="max-w-[40rem]">
    <p class="text-lg font-bold">Published version {published?.version}</p>
    <div class="mt-4 text-lg leading-[1.7] whitespace-pre-wrap">
      {published?.body}
    </div>
  </div>
{/snippet}

{#snippet acceptance()}
  {#if data.pending}
    <section class="accept-card" aria-labelledby="accept-terms">
      <h2 id="accept-terms">Accept the Terms</h2>
      <form method="POST" use:enhance class="mt-3">
        <p>Accept these Terms to continue to your workspace.</p>
        <p class="mt-2">
          Your acceptance does not give permission to share your records.
        </p>
        <input type="hidden" name="version" bind:value={$form.version} />
        {#if $message}
          <p class="accept-error" role="alert">{$message}</p>
        {:else if $errors.version}
          <p class="accept-error" role="alert">
            Reload this page and read the current Terms.
          </p>
        {/if}
        <Button type="submit" class="mt-5" size="lg" disabled={$submitting}>
          I accept the Terms
        </Button>
      </form>
    </section>
  {/if}
{/snippet}

<DocumentShell
  heading="Terms and Conditions"
  lead={schoolTerms.summary}
  updated={schoolTerms.updated}
  version={published?.version ?? schoolTerms.version}
  sections={publishedIsComplete ? [] : schoolTerms.sections}
  siblingHref="/privacy"
  siblingLabel="Read the Privacy Notice"
  body={publishedIsComplete ? publishedBody : undefined}
  footerExtra={acceptance}
>
  {#snippet railExtra()}
    <div class="rail-card">
      {#if data.termsUnavailable}
        <p class="rail-label">Published copy unavailable</p>
        <p class="rail-text">
          This page shows a draft for reference. You cannot accept the Terms now.
          Try again later or ask the OJT office for the signed copy.
        </p>
      {:else if publishedIsComplete}
        <p class="rail-label">Published copy</p>
        <p class="rail-text">
          Version {published?.version} is the current approved copy. This page
          shows that text.
        </p>
      {:else}
        <p class="rail-label">Awaiting School approval</p>
        <p class="rail-text">
          {published
            ? "The published copy in Catalyst is a placeholder. Ask the OJT office for the signed copy."
            : "The School has not published an approved version in Catalyst. Ask the OJT office for the signed copy."}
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

  .accept-card {
    max-inline-size: 40rem;
    margin-block-start: clamp(2rem, 4vw, 3rem);
    padding: clamp(1.25rem, 3vw, 2rem);
    border: 1px solid color-mix(in srgb, var(--primary) 32%, var(--border));
    border-radius: var(--radius-panel);
    background: var(--primary-soft);
  }

  .accept-card h2 {
    margin-block-start: 0.25rem;
    font-size: 1.375rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .accept-card p {
    font-size: 1.0625rem;
    line-height: 1.6;
  }

  .accept-error {
    margin-block-start: 1rem;
    font-weight: 700;
    color: var(--destructive);
  }
</style>
