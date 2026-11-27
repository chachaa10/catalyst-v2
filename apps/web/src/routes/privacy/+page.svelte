<script lang="ts">
  import DocumentShell from "#lib/components/document-shell.svelte";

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
    You do not need a Catalyst account to read the Privacy Notice or ask about
    your data.
  </p>

  <section class="mt-8 border-t border-border pt-6">
    <h2 class="text-xl leading-[1.35] font-semibold">Read the Privacy Notice</h2>
    <p class="mt-2">
      The Privacy Notice explains what the school collects, why it collects it,
      who receives it, and how long the school keeps it.
    </p>
    {#if data.notice}
      <p class="mt-4">
        <a class={linkClass} href={data.notice}>
          Open the school’s Privacy Notice
        </a>
      </p>
      <p class="mt-1 text-muted-foreground">
        This link opens a page outside Catalyst.
      </p>
    {:else}
      <p class="mt-4 font-semibold">
        The school did not add the Privacy Notice link to Catalyst. Ask the OJT
        office for a copy.
      </p>
    {/if}
  </section>

  <section class="mt-8 border-t border-border pt-6">
    <h2 class="text-xl leading-[1.35] font-semibold">Ask about your data</h2>
    <p class="mt-2">
      The school’s Data Protection Officer answers privacy questions and takes
      data rights requests.
    </p>
    {#if data.requests}
      <p class="mt-4">
        <a class={linkClass} href={data.requests}>
          Contact the school’s Data Protection Officer
        </a>
      </p>
      <p class="mt-1 text-muted-foreground">
        This link opens a page outside Catalyst.
      </p>
    {:else}
      <p class="mt-4 font-semibold">
        The school did not add its privacy contact to Catalyst. Ask the OJT
        office who to contact.
      </p>
    {/if}
  </section>
</DocumentShell>
