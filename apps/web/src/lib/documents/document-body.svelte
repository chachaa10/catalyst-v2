<script lang="ts">
  import type { SchoolDocument } from "#lib/documents/document-content.js";

  let { document }: { document: SchoolDocument } = $props();

  const linkClass =
    "inline-flex min-h-11 items-center font-semibold text-primary-ink underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
</script>

<nav aria-label="On this page" class="mt-6 border-t border-border pt-6 print:hidden">
  <h2 class="text-xl leading-[1.35] font-semibold">On this page</h2>
  <ol class="mt-2 list-none">
    {#each document.sections as section, index (section.id)}
      <li>
        <a class={linkClass} href="#{section.id}">
          <span class="mr-2 tabular-nums text-muted-foreground"
            >{index + 1}.</span
          >{section.title}
        </a>
      </li>
    {/each}
  </ol>
</nav>

{#each document.sections as section, index (section.id)}
  <section
    class="mt-8 border-t border-border pt-6"
    aria-labelledby={section.id}
  >
    <h2
      id={section.id}
      class="scroll-mt-6 text-xl leading-[1.35] font-semibold"
    >
      {section.title}
    </h2>
    {#each section.paragraphs ?? [] as text (text)}
      <p class="mt-2">{text}</p>
    {/each}
    {#if section.bullets}
      <ul class="mt-2 list-disc space-y-1 pl-5">
        {#each section.bullets as item (item)}
          <li>{item}</li>
        {/each}
      </ul>
    {/if}
    {#if section.note}
      <div class="mt-3 rounded-lg border border-border bg-card px-3 py-2">
        <p class="font-semibold">
          {section.noteLabel ?? "Needs school input"}
        </p>
        <p class="mt-1 text-muted-foreground">{section.note}</p>
      </div>
    {/if}
  </section>
{/each}
