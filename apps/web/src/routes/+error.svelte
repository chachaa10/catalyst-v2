<script lang="ts">
  import { page } from "$app/state";

  import { Button } from "#lib/components/ui/button/index.js";

  const status = $derived(page.status);
  const canRetry = $derived(status === 429 || status >= 500);

  const copy = $derived.by(() => {
    switch (status) {
      case 401: {
        return {
          body: "Sign in to Catalyst to open this page.",
          title: "Sign in to continue",
        };
      }

      case 403: {
        return {
          body: "Your account does not have access to this page.",
          title: "You cannot open this page",
        };
      }

      case 404: {
        return {
          body: "Check the address or go to Catalyst home to find what you need.",
          title: "Page not found",
        };
      }

      case 429: {
        return {
          body: "Wait a moment before you try again.",
          title: "Too many requests",
        };
      }

      case 503: {
        return {
          body: "Try again in a moment or go to Catalyst home.",
          title: "This page is temporarily unavailable",
        };
      }

      default: {
        return {
          body: canRetry
            ? "Try again in a moment or go to Catalyst home."
            : "Check the address or go to Catalyst home.",
          title: "We could not open this page",
        };
      }
    }
  });
</script>

<svelte:head>
  <title>{copy.title} | Catalyst</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main class="grid min-h-svh items-center bg-background px-5 py-12 text-foreground sm:px-10">
  <div class="mx-auto w-full max-w-2xl">
    <div class="border-b border-border pb-5">
      <p class="font-semibold text-primary-ink">Catalyst Internship Portal</p>
    </div>
    <h1 class="mt-8 max-w-[20ch] text-balance text-3xl font-bold tracking-tight sm:text-5xl">
      {copy.title}
    </h1>
    <p class="mt-4 max-w-[55ch] text-base leading-relaxed sm:text-lg">
      {copy.body}
    </p>
    <div class="mt-7 flex flex-wrap items-center gap-3">
      {#if canRetry}
        <Button href={`?${page.url.searchParams}`} size="lg" data-sveltekit-reload>
          Try again
        </Button>
      {:else if status === 401}
        <Button href="/login" size="lg">Sign in</Button>
      {/if}
      <Button href="/" size="lg" variant={canRetry || status === 401 ? "outline" : "default"}>
        Go to Catalyst home
      </Button>
    </div>
    <p class="mt-8 text-sm text-muted-foreground">Error {status}</p>
  </div>
</main>
