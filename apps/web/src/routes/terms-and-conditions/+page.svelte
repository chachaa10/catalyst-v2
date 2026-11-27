<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { Button } from "#lib/components/ui/button/index.js";
  import DocumentShell from "#lib/components/document-shell.svelte";
  import DocumentBody from "#lib/documents/document-body.svelte";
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

<DocumentShell
  siblingHref="/privacy"
  siblingLabel="Read the Privacy and data rights page"
>
  <h1
    class="text-[1.75rem] leading-[1.2] font-bold tracking-[-0.02em] sm:text-4xl sm:leading-[1.15]"
  >
    Terms and Conditions
  </h1>
  <p class="mt-3 text-lg leading-[1.6] text-muted-foreground">
    {schoolTerms.summary}
  </p>
  {#if data.terms}
    <p class="mt-2 text-muted-foreground">Version {data.terms.version}</p>
    <div class="mt-6 border-t border-border pt-6 whitespace-pre-wrap">
      {data.terms.body}
    </div>
  {:else}
    <p class="mt-2 text-muted-foreground">
      Version {schoolTerms.version}. Updated {schoolTerms.updated}.
    </p>
    <p class="mt-4 font-semibold">
      The school has not published an approved version in Catalyst yet. Ask the
      OJT office for the signed copy.
    </p>
    <DocumentBody document={schoolTerms} />
  {/if}

  {#if data.pending}
    <section
      class="mt-8 border-t border-border pt-6"
      aria-labelledby="accept-terms"
    >
      <h2 id="accept-terms" class="text-xl leading-[1.35] font-semibold">
        Accept the Terms
      </h2>
      <form method="POST" use:enhance class="mt-3">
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
</DocumentShell>
