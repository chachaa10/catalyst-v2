<script lang="ts">
    import { QueryClientProvider } from '@tanstack/svelte-query';
    import { SvelteQueryDevtools } from '@tanstack/svelte-query-devtools';
    import { page } from '$app/state';
    import '../app.css';
    import { createQueryClient } from '#lib/orpc.ts';
    import Header from '../components/header.svelte';

    const { children } = $props();
    const queryClient = createQueryClient();
    const isAuth = $derived(page.url.pathname === '/login');
</script>

<QueryClientProvider client={queryClient}>
    <div class={isAuth ? 'auth-shell' : 'app-shell'}>
        {#if isAuth}
            {@render children()}
        {:else}
            <Header />
            <main class="overflow-y-auto">
                {@render children()}
            </main>
        {/if}
    </div>
    <SvelteQueryDevtools />
</QueryClientProvider>
