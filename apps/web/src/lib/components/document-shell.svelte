<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    children,
    siblingHref,
    siblingLabel,
  }: {
    children: Snippet;
    siblingHref: string;
    siblingLabel: string;
  } = $props();

  const linkClass =
    "inline-flex min-h-11 items-center font-semibold text-primary-ink underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
</script>

<div class="min-h-svh bg-background text-foreground">
  <header class="border-b border-border bg-card">
    <div
      class="mx-auto flex w-full max-w-[40rem] flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6"
    >
      <a
        class="flex flex-wrap items-baseline gap-x-2 rounded-sm text-xl font-extrabold tracking-[-0.03em] text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        href="/"
      >
        Catalyst<span class="text-base font-semibold text-foreground"
          >Internship Portal</span
        >
      </a>
      <p class="text-base font-semibold">La Concepcion College</p>
    </div>
  </header>

  <main
    id="main-content"
    class="mx-auto w-full max-w-[40rem] px-4 py-8 sm:px-6 sm:py-12"
  >
    <article class="text-base leading-[1.6] wrap-anywhere">
      {@render children()}
    </article>

    <nav
      aria-label="School documents"
      class="mt-10 border-t border-border pt-4"
    >
      <a class={linkClass} href={siblingHref}>{siblingLabel}</a>
    </nav>
  </main>
</div>
