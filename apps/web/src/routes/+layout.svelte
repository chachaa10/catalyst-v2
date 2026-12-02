<script lang="ts">
    import { SvelteQueryDevtools } from '@tanstack/svelte-query-devtools';
    import { page } from '$app/state';
    import { ModeWatcher } from 'mode-watcher';
    import { onMount } from 'svelte';

    import '../app.css';
    import { Toaster } from '#lib/components/ui/sonner/index.js';
    import QueryScope from '#lib/query/scope.svelte';
    import Header from '../components/header.svelte';

    const { children } = $props();

    // The browser checks wait for this mark before the first interaction, so a
    // click never lands on server-rendered markup that has no handler yet.
    onMount(() => {
        document.documentElement.dataset.hydrated = 'true';
    });

    const actor = $derived(page.data.actor);
    const queryScope = $derived(actor ? JSON.stringify([actor.userId, actor.role, actor.assignmentId]) : 'anonymous');
    const isAuth = $derived(
        page.url.pathname === '/login' ||
            page.url.pathname === '/forgot-password' ||
            page.url.pathname === '/reset-password'
    );
    const isEntry = $derived(page.url.pathname === '/');
    // The school documents are public reading pages. They carry their own
    // masthead, so the workspace header stays out.
    const isDocument = $derived(
        page.url.pathname === '/privacy' ||
            page.url.pathname === '/terms-and-conditions'
    );
    const isBare = $derived(isEntry || isDocument || page.error !== null);
    const isWorkspace = $derived(
        ['/admin', '/student', '/employer', '/auditor', '/adviser'].some(
            (prefix) =>
                page.url.pathname === prefix ||
                page.url.pathname.startsWith(`${prefix}/`)
        )
    );
    const shellClass = $derived.by(() => {
        if (page.error) {
            return 'min-h-svh';
        }
        if (isAuth) {
            return 'auth-shell';
        }
        if (isWorkspace) {
            return 'workspace-shell';
        }
        return isBare ? 'min-h-svh' : 'app-shell';
    });
</script>

<ModeWatcher modeStorageKey="catalyst-theme" />

{#key queryScope}
<QueryScope>
    <div class={shellClass}>
        {#if isAuth || isWorkspace || isBare}
            {@render children()}
        {:else}
            <Header />
            <main class="overflow-y-auto">
                {@render children()}
            </main>
        {/if}
    </div>
    {#if !isBare}
        <SvelteQueryDevtools />
    {/if}
    <!-- One toaster for the whole app. An action outcome shows here, not inline. -->
    <Toaster
        closeButton
        gap={10}
        offset={20}
        mobileOffset={16}
        position="bottom-right"
        visibleToasts={3}
    />
</QueryScope>
{/key}
