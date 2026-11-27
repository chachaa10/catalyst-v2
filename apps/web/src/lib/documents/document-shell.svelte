<script lang="ts">
  import type { Snippet } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import type { DocumentSection } from "#lib/documents/document-content.js";

  let {
    body,
    footerExtra,
    heading,
    lead,
    railExtra,
    sections,
    siblingHref,
    siblingLabel,
    updated,
    version,
  }: {
    /** Publishes a free text copy instead of the section list. */
    body?: Snippet;
    footerExtra?: Snippet;
    heading: string;
    lead: string;
    railExtra?: Snippet;
    sections: readonly DocumentSection[];
    siblingHref: string;
    siblingLabel: string;
    updated: string;
    version: string;
  } = $props();

  const tocLink =
    "flex min-h-11 items-center gap-2 rounded-md text-base leading-[1.4] font-medium text-primary-ink underline-offset-4 hover:underline hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-9";
  const actionClass =
    "border-primary-foreground/70 bg-transparent text-primary-foreground hover:bg-primary-foreground hover:text-primary-ink";
</script>

<header
  class="bg-primary text-primary-foreground print:bg-white print:text-foreground"
>
  <div
    class="mx-auto w-full max-w-[72rem] px-4 pt-5 pb-10 sm:px-8 sm:pt-6 lg:pb-14"
  >
    <div
      class="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-b border-primary-foreground/30 pb-4 print:border-border"
    >
      <a
        class="flex flex-wrap items-baseline gap-x-2 rounded-sm text-xl font-extrabold tracking-[-0.03em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-foreground print:text-primary-ink"
        href="/"
      >
        Catalyst<span class="text-base font-semibold">Internship Portal</span>
      </a>
      <p class="text-base font-semibold">La Concepcion College</p>
    </div>

    <div class="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-12">
      <div class="min-w-0">
        <h1
          class="max-w-[26ch] text-4xl leading-[1.05] font-extrabold tracking-[-0.03em] sm:text-5xl lg:text-6xl"
        >
          {heading}
        </h1>
        <p class="mt-5 max-w-[56ch] text-lg leading-[1.55] sm:text-xl">
          {lead}
        </p>
        <p class="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-base font-medium">
          <span>Version {version}</span>
          <span>Updated {updated}</span>
        </p>
      </div>

      <div class="flex flex-wrap gap-3 print:hidden">
        <Button
          class={actionClass}
          onclick={() => window.print()}
          size="lg"
          type="button"
          variant="outline"
        >
          Print this page
        </Button>
        <Button
          class={actionClass}
          href={siblingHref}
          size="lg"
          variant="outline"
        >
          {siblingLabel}
        </Button>
      </div>
    </div>
  </div>
</header>

<div class="mx-auto w-full max-w-[72rem] px-4 py-10 sm:px-8 lg:py-14">
  <div class="grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
    <aside
      class="min-w-0 print:hidden lg:sticky lg:top-6 lg:self-start"
      aria-label="Document aids"
    >
      <div class="rounded-xl border border-border bg-card p-4 lg:border-0 lg:bg-transparent lg:p-0">
        {#if sections.length > 0}
          <h2 class="text-base font-bold">On this page</h2>
          <nav aria-label="On this page" class="mt-2">
            <ol class="border-t border-border pt-3">
              {#each sections as section, index (section.id)}
                <li>
                  <a class={tocLink} href="#{section.id}">
                    <span class="w-4 shrink-0 tabular-nums text-muted-foreground"
                      >{index + 1}</span
                    >
                    <span class="underline-offset-4">{section.title}</span>
                  </a>
                </li>
              {/each}
            </ol>
          </nav>
        {/if}
      </div>
      {@render railExtra?.()}
    </aside>

    <div class="min-w-0 lg:border-l lg:border-border lg:pl-14 print:border-0 print:pl-0">
      {#if body}
        {@render body()}
      {:else}
        {#each sections as section, index (section.id)}
          <section
            class="mt-10 scroll-mt-6 border-t border-border pt-8 first:mt-0 first:border-t-0 first:pt-0"
            aria-labelledby={section.id}
          >
            <h2
              id={section.id}
              class="flex items-baseline gap-3 text-2xl leading-[1.25] font-bold tracking-[-0.02em]"
            >
              <span class="text-lg tabular-nums text-muted-foreground"
                >{index + 1}</span
              >
              <span>{section.title}</span>
            </h2>
            {#each section.paragraphs ?? [] as text (text)}
              <p class="mt-3 max-w-[40rem] text-lg leading-[1.65]">
                {text}
              </p>
            {/each}
            {#if section.bullets}
              <ul
                class="mt-3 max-w-[40rem] list-disc space-y-2 pl-5 text-lg leading-[1.65]"
              >
                {#each section.bullets as item (item)}
                  <li>{item}</li>
                {/each}
              </ul>
            {/if}
            {#if section.note}
              <div
                class="mt-5 rounded-lg border border-border bg-card px-4 py-3 print:bg-transparent"
              >
                <p class="text-base font-bold">
                  {section.noteLabel ?? "Needs school input"}
                </p>
                <p class="mt-1 text-base text-muted-foreground">
                  {section.note}
                </p>
              </div>
            {/if}
          </section>
        {/each}
      {/if}

      {@render footerExtra?.()}
    </div>
  </div>
</div>
