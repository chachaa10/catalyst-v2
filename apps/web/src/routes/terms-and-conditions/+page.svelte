<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import DocumentShell from "#lib/documents/document-shell.svelte";
  import { isCompleteCopy } from "#lib/documents/published-copy.js";
  import { schoolTerms } from "#lib/documents/terms.js";

  import type { PageProps } from "./$types";
  import { postAction, stateOf } from "@/routes/login/form-transport.js";
  import { acceptTermsSchema } from "./schema";

  let { data, form }: PageProps = $props();
  const published = $derived(data.terms);
  
  const publishedIsComplete = $derived(isCompleteCopy(published?.body));

  const bodyProps = (body: Snippet | undefined) => {
    const props = body === undefined ? {} : { body };

    return props satisfies { body?: Snippet };
  };

  interface TermsFormState {
    error?: string;
  }

  const isTermsFormState = (value: unknown): value is TermsFormState =>
    typeof value === "object" &&
    value !== null &&
    (!("error" in value) || typeof value.error === "string");

  const initial = untrack(() =>
    form !== null && isTermsFormState(form) ? form : null
  );

  let failure = $state(initial?.error ?? "");
  let status = $state("");

  const termsForm = createForm(() => ({
    defaultValues: { version: data.version },
    onSubmit: async ({ value }) => {
      failure = "";
      status = "Saving acceptance…";
      const outcome = await postAction("accept", value);

      if (!outcome.ok) {
        failure = outcome.error ?? "";
        status = "";

        return;
      }

      const state = outcome.result ? stateOf(outcome.result) : null;

      if (state?.error) {
        failure = state.error;
        status = "";
      }
    },
    validators: { onBlur: acceptTermsSchema, onSubmit: acceptTermsSchema },
  }));

  const submitting = termsForm.useSelector((state) => state.isSubmitting);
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
    <section
      aria-labelledby="accept-terms"
      class="mt-10 grid max-w-[40rem] gap-3 rounded-xl border border-border bg-card p-5 text-card-foreground sm:p-6"
    >
      <h2 class="text-xl font-bold" id="accept-terms">Accept the Terms</h2>
      <termsForm.Field name="version">
        {#snippet children(field)}
          <form
            action="?/accept"
            class="grid gap-3"
            method="post"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              if (!submitting.current) {
                void termsForm.handleSubmit();
              }
            }}
          >
            <input name={field.name} type="hidden" value={field.state.value} />
            <p>Accept these Terms to continue to your workspace.</p>
            <p>Your acceptance does not give permission to share your records.</p>
            {#if failure}
              <p class="font-bold text-destructive" role="alert">{failure}</p>
            {/if}
            <Button class="mt-2" disabled={submitting.current} size="lg" type="submit">
              {submitting.current ? "Saving…" : "I accept the Terms"}
            </Button>
          </form>
        {/snippet}
      </termsForm.Field>
      <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>
    </section>
  {/if}
{/snippet}

<DocumentShell
  {...bodyProps(publishedIsComplete ? publishedBody : undefined)}
  heading="Terms and Conditions"
  lead={schoolTerms.summary}
  updated={schoolTerms.updated}
  version={published?.version ?? schoolTerms.version}
  sections={publishedIsComplete ? [] : schoolTerms.sections}
  siblingHref="/privacy"
  siblingLabel="Read the Privacy Notice"
  footerExtra={acceptance}
>
  {#snippet railExtra()}
    <div class="mt-5 grid gap-1 rounded-xl border border-border bg-card p-4 text-card-foreground">
      {#if data.termsUnavailable}
        <p class="text-[0.8125rem] font-extrabold tracking-[0.08em] uppercase text-primary-ink">Published copy unavailable</p>
        <p class="text-base leading-relaxed">
          This page shows a draft for reference. You cannot accept the Terms now.
          Try again later or ask the OJT office for the signed copy.
        </p>
      {:else if publishedIsComplete}
        <p class="text-[0.8125rem] font-extrabold tracking-[0.08em] uppercase text-primary-ink">Published copy</p>
        <p class="text-base leading-relaxed">
          Version {published?.version} is the current approved copy. This page
          shows that text.
        </p>
      {:else}
        <p class="text-[0.8125rem] font-extrabold tracking-[0.08em] uppercase text-primary-ink">Awaiting School approval</p>
        <p class="text-base leading-relaxed">
          {published
            ? "The published copy in Catalyst is a placeholder. Ask the OJT office for the signed copy."
            : "The School has not published an approved version in Catalyst. Ask the OJT office for the signed copy."}
        </p>
      {/if}
    </div>
  {/snippet}
</DocumentShell>
