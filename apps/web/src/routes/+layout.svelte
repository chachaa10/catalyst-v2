<script lang="ts">
    import { QueryClientProvider } from '@tanstack/svelte-query';
    import { SvelteQueryDevtools } from '@tanstack/svelte-query-devtools';
    import { page } from '$app/state';
    import '../app.css';
    import { createQueryClient } from '#lib/orpc.ts';
    import Header from '../components/header.svelte';

    const { children } = $props();
    const queryClient = createQueryClient();
    const isAuth = $derived(
        page.url.pathname === '/login' ||
            page.url.pathname === '/forgot-password' ||
            page.url.pathname === '/reset-password'
    );
    const isEntry = $derived(page.url.pathname === '/');
    const isWorkspace = $derived(
        ['/admin', '/student', '/employer', '/auditor', '/adviser'].some(
            (prefix) =>
                page.url.pathname === prefix ||
                page.url.pathname.startsWith(`${prefix}/`)
        )
    );
    const shellClass = $derived.by(() => {
        if (isAuth) {
            return 'auth-shell';
        }
        if (isWorkspace) {
            return 'workspace-shell';
        }
        return isEntry ? 'min-h-svh' : 'app-shell';
    });
</script>

<QueryClientProvider client={queryClient}>
    <div class={shellClass}>
        {#if isAuth || isWorkspace || isEntry}
            {@render children()}
        {:else}
            <Header />
            <main class="overflow-y-auto">
                {@render children()}
            </main>
        {/if}
    </div>
    {#if !isEntry}
        <SvelteQueryDevtools />
    {/if}
</QueryClientProvider>
