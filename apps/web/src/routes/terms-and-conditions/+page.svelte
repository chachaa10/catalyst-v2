<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { Button } from "#lib/components/ui/button/index.js";

  import type { PageProps } from "./$types";
  import { acceptTermsSchema } from "./schema";

  const { data }: PageProps = $props();
  const { enhance, errors, form, message, submitting } = untrack(() =>
    superForm(data.form, { validators: zod4Client(acceptTermsSchema) })
  );
</script>

<svelte:head>
  <title>Terms and Conditions | Catalyst</title>
</svelte:head>

<article class="mx-auto max-w-3xl space-y-6 px-4 py-8 leading-relaxed sm:px-8 sm:py-12">
  <header class="space-y-2">
    <h1 class="text-3xl font-semibold tracking-tight">Terms and Conditions</h1>
    {#if data.terms}
      <p class="text-muted-foreground">Version {data.terms.version}</p>
    {/if}
  </header>

  {#if data.terms}
    <div class="whitespace-pre-wrap [overflow-wrap:anywhere]">{data.terms.body}</div>
  {:else}
    <p>The school did not publish Terms and Conditions for Catalyst.</p>
  {/if}

  <a class="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href="/privacy">
    Privacy and data rights
  </a>

  {#if data.pending}
    <form method="POST" use:enhance class="space-y-4 border-t border-border pt-6">
      <p>Accept these Terms to continue to your workspace.</p>
      <p>Your acceptance does not give permission to share your records.</p>
      <input type="hidden" name="version" bind:value={$form.version} />
      {#if $message}
        <p class="text-destructive" role="alert">{$message}</p>
      {:else if $errors.version}
        <p class="text-destructive" role="alert">Reload this page and read the current Terms.</p>
      {/if}
      <Button type="submit" class="min-h-11" disabled={$submitting}>
        I accept the Terms
      </Button>
    </form>
  {/if}
</article>
