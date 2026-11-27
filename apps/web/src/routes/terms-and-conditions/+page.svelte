<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { Button } from "#lib/components/ui/button/index.js";
  import DocumentShell from "#lib/documents/document-shell.svelte";
  import { schoolTerms } from "#lib/documents/terms.js";

  import type { PageProps } from "./$types";
  import { acceptTermsSchema } from "./schema";

  const { data }: PageProps = $props();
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
    <p class="text-base font-semibold">Published version {data.terms?.version}</p>
    <div class="mt-4 whitespace-pre-wrap text-lg leading-[1.65]">
      {data.terms?.body}
    </div>
  </div>
{/snippet}

{#snippet acceptance()}
  {#if data.pending}
    <section
      class="mt-12 rounded-xl border border-border bg-card p-5 print:border-0 print:p-0"
      aria-labelledby="accept-terms"
    >
      <h2 id="accept-terms" class="text-xl leading-[1.3] font-bold">
        Accept the Terms
      </h2>
      <form method="POST" use:enhance class="mt-3 max-w-[60ch]">
        <p>Accept these Terms to continue to your workspace.</p>
        <p class="mt-2">
          Your acceptance does not give permission to share your records.
        </p>
        <input type="hidden" name="version" bind:value={$form.version} />
        {#if $message}
          <p class="mt-4 font-semibold text-destructive" role="alert">
            {$message}
          </p>
        {:else if $errors.version}
          <p class="mt-4 font-semibold text-destructive" role="alert">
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
  version={data.terms?.version ?? schoolTerms.version}
  sections={data.terms ? [] : schoolTerms.sections}
  siblingHref="/privacy"
  siblingLabel="Read the Privacy and data rights page"
  body={data.terms ? publishedBody : undefined}
  footerExtra={acceptance}
>
  {#snippet railExtra()}
    {#if !data.terms}
      <div class="mt-4 rounded-xl border border-border bg-card p-4">
        <p class="text-base font-bold">Awaiting school approval</p>
        <p class="mt-1 text-base">
          The school has not published an approved version in Catalyst yet. Ask
          the OJT office for the signed copy.
        </p>
      </div>
    {/if}
  {/snippet}
</DocumentShell>
