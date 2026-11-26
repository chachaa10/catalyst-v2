<script lang="ts">
  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Privacy and data rights | Catalyst</title>
</svelte:head>

<article class="mx-auto max-w-3xl space-y-6 px-4 py-8 leading-relaxed sm:px-8 sm:py-12">
  <header class="space-y-2">
    <h1 class="text-3xl font-semibold tracking-tight">Privacy and data rights</h1>
    <p>You do not need a Catalyst account to read the Privacy Notice or ask about your data.</p>
  </header>

  <section class="space-y-2 border-t border-border pt-4">
    <h2 class="text-lg font-semibold">Privacy Notice</h2>
    {#if data.notice}
      <a class="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={data.notice}>
        Read the school’s Privacy Notice
      </a>
    {:else}
      <p>The school’s Privacy Notice is not available here.</p>
    {/if}
  </section>

  <section class="space-y-2 border-t border-border pt-4">
    <h2 class="text-lg font-semibold">Privacy questions and requests</h2>
    {#if data.requests}
      <a class="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={data.requests}>
        Contact the school’s Data Protection Officer
      </a>
    {:else}
      <p>The school did not add its privacy contact to Catalyst.</p>
    {/if}
  </section>
</article>
