<script lang="ts">
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { pageIconFor } from "#lib/navigation/work-nav-icons.ts";

	interface Props {
		description?: string | undefined;
		title: string;
		children?: Snippet | undefined;
	}

	let { description, title, children }: Props = $props();

	const icon = $derived(pageIconFor("admin", page.url.pathname));
</script>

{#if children}
	<PageHeader
		class="admin-page-header"
		{description}
		{icon}
		{title}
	>
		{@render children()}
	</PageHeader>
{:else}
	<PageHeader
		class="admin-page-header"
		{description}
		{icon}
		{title}
	/>
{/if}
