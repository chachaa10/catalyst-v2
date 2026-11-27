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

  const wordCount = $derived.by(() => {
    let total = 0;
    for (const section of sections) {
      const text = [
        section.title,
        ...(section.paragraphs ?? []),
        ...(section.bullets ?? []),
        section.note ?? "",
      ].join(" ");
      total += text.split(/\s+/u).filter(Boolean).length;
    }
    return total;
  });
  const readingMinutes = $derived(Math.max(1, Math.round(wordCount / 200)));

  let activeId = $state("");
  let progress = $state(0);

  const focusTarget = () => {
    const id = window.location.hash.replace("#", "");
    if (id.length > 0) {
      const target = document.querySelector<HTMLElement>(`#${id}`);
      target?.focus({ preventScroll: true });
      activeId = id;
    }
  };

  $effect(() => {
    const nodes = sections
      .map((section) => ({
        id: section.id,
        node: document.querySelector(`#${section.id}`),
      }))
      .filter(
        (entry): entry is { id: string; node: HTMLElement } =>
          entry.node instanceof HTMLElement
      );
    const firstId = sections[0]?.id ?? "";
    const lastId = sections.at(-1)?.id ?? firstId;

    const readPosition = () => {
      const line = Math.max(120, window.innerHeight * 0.35);
      let currentId = firstId;
      for (const entry of nodes) {
        if (entry.node.getBoundingClientRect().top <= line) {
          currentId = entry.id;
        }
      }

      // A short last section can never cross the reading line. The page end
      // marks it instead, so the last item still answers a click.
      const atEnd =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 8;
      activeId = atEnd ? lastId : currentId;

      const span = document.documentElement.scrollHeight - window.innerHeight;
      progress = span > 0 ? Math.min(1, window.scrollY / span) : 0;
    };

    readPosition();
    window.addEventListener("scroll", readPosition, { passive: true });
    window.addEventListener("resize", readPosition, { passive: true });
    window.addEventListener("hashchange", focusTarget);

    return () => {
      window.removeEventListener("scroll", readPosition);
      window.removeEventListener("resize", readPosition);
      window.removeEventListener("hashchange", focusTarget);
    };
  });

  const actionClass =
    "border-primary-foreground/70 bg-transparent text-primary-foreground hover:bg-primary-foreground hover:text-primary-ink";
</script>

<div class="doc-progress" aria-hidden="true">
  <span style="transform: scaleX({progress})"></span>
</div>

<header class="doc-hero">
  <div class="doc-frame">
    <div class="doc-topline">
      <a class="doc-wordmark" href="/">
        Catalyst<span>Internship Portal</span>
      </a>
      <p class="doc-school">La Concepcion College</p>
    </div>

    <div class="doc-hero-grid">
      <div class="doc-hero-copy">
        <h1>{heading}</h1>
        <p class="doc-lead">{lead}</p>
        <ul class="doc-meta">
          <li>Version {version}</li>
          <li>Updated {updated}</li>
          <li>{readingMinutes} minute read</li>
        </ul>
      </div>

      <div class="doc-actions">
        <Button
          class={actionClass}
          onclick={() => window.print()}
          size="lg"
          type="button"
          variant="outline"
        >
          Print this page
        </Button>
        <Button class={actionClass} href={siblingHref} size="lg" variant="outline">
          {siblingLabel}
        </Button>
      </div>
    </div>
  </div>
</header>

<div class="doc-frame doc-layout">
  <aside class="doc-rail" aria-label="Document aids">
    <div class="doc-contents">
      {#if sections.length > 0}
        <details class="doc-disclosure">
          <summary>
            <span class="doc-rail-title">On this page</span>
            <span class="doc-contents-count">{sections.length} sections</span>
          </summary>
          <nav aria-label="On this page" class="doc-toc">
            <ol>
              {#each sections as section, index (section.id)}
                <li>
                  <a
                    aria-current={activeId === section.id ? "true" : undefined}
                    class="doc-toc-link"
                    href="#{section.id}"
                  >
                    <span class="doc-toc-number">{index + 1}</span>
                    <span>{section.title}</span>
                  </a>
                </li>
              {/each}
            </ol>
          </nav>
        </details>

        <div class="doc-links">
          <p class="doc-rail-title">On this page</p>
          <nav aria-label="On this page" class="doc-toc">
            <ol>
              {#each sections as section, index (section.id)}
                <li>
                  <a
                    aria-current={activeId === section.id ? "true" : undefined}
                    class="doc-toc-link"
                    href="#{section.id}"
                  >
                    <span class="doc-toc-number">{index + 1}</span>
                    <span>{section.title}</span>
                  </a>
                </li>
              {/each}
            </ol>
          </nav>
        </div>
      {/if}
    </div>
    {@render railExtra?.()}
  </aside>

  <main class="doc-body">
    {#if body}
      {@render body()}
    {:else}
      {#each sections as section, index (section.id)}
        <section class="doc-section" aria-labelledby={section.id}>
          <h2 id={section.id} tabindex="-1">
            <span class="doc-section-number">{String(index + 1).padStart(2, "0")}</span>
            <span>{section.title}</span>
          </h2>
          {#each section.paragraphs ?? [] as text (text)}
            <p>{text}</p>
          {/each}
          {#if section.bullets}
            <ul class="doc-list">
              {#each section.bullets as item (item)}
                <li>{item}</li>
              {/each}
            </ul>
          {/if}
          {#if section.note}
            <p class="doc-note">
              <span class="doc-note-label">{section.noteLabel ?? "Note"}</span>
              {section.note}
            </p>
          {/if}
        </section>
      {/each}
    {/if}

    {@render footerExtra?.()}
  </main>
</div>

<style>
  .doc-progress {
    position: fixed;
    inset-block-start: 0;
    inset-inline: 0;
    z-index: 40;
    block-size: 4px;
    background: color-mix(in srgb, var(--primary) 18%, transparent);
  }

  .doc-progress span {
    display: block;
    block-size: 100%;
    background: var(--attention);
    transform-origin: left center;
    transition: transform 80ms linear;
  }

  .doc-frame {
    inline-size: min(100% - 2rem, 72rem);
    margin-inline: auto;
  }

  .doc-hero {
    background: var(--primary);
    color: var(--primary-foreground);
    padding-block: 1.25rem clamp(2.5rem, 5vw, 4.5rem);
  }

  .doc-topline {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem 2rem;
    padding-block-end: 1rem;
    border-block-end: 1px solid
      color-mix(in srgb, var(--primary-foreground) 32%, transparent);
  }

  .doc-wordmark {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem;
    border-radius: var(--radius);
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: inherit;
  }

  .doc-wordmark span {
    font-size: 1rem;
    font-weight: 600;
  }

  .doc-wordmark:focus-visible {
    outline: 2px solid var(--primary-foreground);
    outline-offset: 4px;
  }

  .doc-school {
    font-size: 1rem;
    font-weight: 600;
  }

  .doc-hero-grid {
    display: grid;
    gap: 2rem;
    margin-block-start: clamp(2rem, 4vw, 3.5rem);
  }

  .doc-hero-copy h1 {
    max-inline-size: 24ch;
    overflow-wrap: break-word;
    font-size: clamp(2.25rem, 6vw, 4.25rem);
    font-weight: 800;
    line-height: 1.02;
    letter-spacing: -0.035em;
    text-wrap: balance;
  }

  .doc-lead {
    max-inline-size: 54ch;
    margin-block-start: 1.25rem;
    font-size: clamp(1.0625rem, 1.5vw, 1.3125rem);
    line-height: 1.55;
  }

  .doc-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-block-start: 1.75rem;
  }

  .doc-meta li {
    padding: 0.35rem 0.75rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-foreground) 16%, transparent);
    font-size: 0.9375rem;
    font-weight: 600;
  }

  .doc-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-self: end;
  }

  .doc-layout {
    display: grid;
    gap: 2rem;
    padding-block: clamp(2rem, 4vw, 3.5rem) 4rem;
  }

  .doc-links {
    display: none;
  }

  .doc-disclosure > summary {
    display: flex;
    min-block-size: 2.75rem;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    cursor: pointer;
    list-style: none;
  }

  .doc-disclosure > summary::-webkit-details-marker {
    display: none;
  }

  .doc-contents-count {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--muted-foreground);
  }

  .doc-disclosure > summary:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }

  .doc-rail-title {
    font-size: 0.8125rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted-foreground);
  }

  .doc-toc ol {
    margin-block-start: 0.75rem;
    border-block-start: 1px solid var(--border);
    padding-block-start: 0.75rem;
  }

  .doc-toc-link {
    display: grid;
    grid-template-columns: 1.75rem minmax(0, 1fr);
    align-items: baseline;
    gap: 0.5rem;
    min-block-size: 2.75rem;
    padding: 0.5rem 0.625rem;
    border-radius: calc(var(--radius) - 2px);
    color: var(--foreground);
    font-size: 1rem;
    line-height: 1.4;
    text-decoration: none;
    transition:
      background-color 160ms ease-out,
      color 160ms ease-out;
  }

  .doc-toc-number {
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    color: var(--muted-foreground);
  }

  .doc-toc-link:hover {
    background: color-mix(in srgb, var(--primary) 8%, transparent);
  }

  .doc-toc-link[aria-current="true"] {
    background: var(--primary-soft);
    color: var(--primary-ink);
    font-weight: 700;
  }

  .doc-toc-link[aria-current="true"] .doc-toc-number {
    color: var(--primary-ink);
  }

  .doc-toc-link:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }

  .doc-body {
    min-inline-size: 0;
  }

  .doc-section {
    padding-block: clamp(1.75rem, 3vw, 2.5rem);
    border-block-start: 1px solid var(--border);
  }

  .doc-section:first-child {
    padding-block-start: 0;
    border-block-start: 0;
  }

  .doc-section h2 {
    display: flex;
    align-items: baseline;
    gap: 0.875rem;
    scroll-margin-block-start: 6rem;
    outline-offset: 4px;
    font-size: clamp(1.5rem, 2.4vw, 1.875rem);
    font-weight: 800;
    line-height: 1.2;
    letter-spacing: -0.025em;
    text-wrap: balance;
  }

  .doc-section-number {
    font-size: 0.9375rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: var(--primary);
  }

  .doc-section p,
  .doc-list {
    max-inline-size: 40rem;
    margin-block-start: 0.875rem;
    font-size: 1.0625rem;
    line-height: 1.7;
  }

  .doc-list {
    display: grid;
    gap: 0.5rem;
    padding-inline-start: 1.25rem;
    list-style: disc;
  }

  .doc-list li::marker {
    color: var(--primary);
  }

  .doc-note {
    max-inline-size: 40rem;
    margin-block-start: 1.25rem;
    padding: 0.875rem 1rem;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--card);
    font-size: 1rem;
    line-height: 1.6;
  }

  .doc-note-label {
    display: block;
    margin-block-end: 0.125rem;
    font-size: 0.8125rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--primary-ink);
  }

  @media (min-width: 64rem) {
    .doc-hero-grid {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: 3rem;
    }

    .doc-layout {
      grid-template-columns: 17rem minmax(0, 1fr);
      gap: 3.5rem;
    }

    .doc-rail {
      position: sticky;
      inset-block-start: 1.5rem;
      align-self: start;
    }

    .doc-disclosure {
      display: none;
    }

    .doc-links {
      display: block;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .doc-hero-copy h1,
    .doc-lead,
    .doc-meta,
    .doc-actions {
      animation: doc-rise 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }

    .doc-lead {
      animation-delay: 60ms;
    }

    .doc-meta {
      animation-delay: 110ms;
    }

    .doc-actions {
      animation-delay: 160ms;
    }
  }

  @keyframes doc-rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }

    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media print {
    .doc-progress,
    .doc-actions {
      display: none;
    }

    .doc-hero {
      background: #fff;
      color: #000;
      padding-block: 0;
    }

    .doc-topline {
      border-block-end-color: #999;
    }

    .doc-meta li {
      background: none;
      padding-inline: 0;
    }

    .doc-layout {
      display: block;
    }

    .doc-rail {
      display: none;
    }

    .doc-section {
      break-inside: avoid;
    }
  }
</style>
