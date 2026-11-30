<script lang="ts">
  import { goto } from '$app/navigation';
  import { authClient } from '#lib/auth-client.ts';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const signOut = async () => {
    await authClient.signOut();
    await goto('/login');
  };
</script>

<svelte:head><title>Dashboard · Catalyst</title></svelte:head>

<div class="mx-auto flex min-h-[70svh] max-w-3xl items-center px-6 py-16">
  <section
    class="w-full rounded-2xl border border-border bg-card p-8 shadow-sm sm:p-12"
  >
    <p class="text-xs font-semibold uppercase tracking-[0.2em] text-link">
      Dashboard
    </p>
    <h1 class="mt-3 text-3xl font-semibold tracking-tight text-foreground">
      No role assigned yet.
    </h1>
    <p class="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
      Your account is active. It does not have a role yet. Ask an administrator
      to assign your student, employer, auditor, adviser, or admin role.
    </p>
    <p class="mt-3 text-xs text-muted-foreground">
      Signed in as {data.user.name} · {data.user.email}
    </p>
    <div class="mt-8 flex flex-wrap gap-3">
      <button
        type="button"
        class="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover"
        onclick={signOut}
      >
        Sign out
      </button>
      <a
        href="/"
        class="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary hover:text-link"
      >
        Back to home
      </a>
    </div>
  </section>
</div>
