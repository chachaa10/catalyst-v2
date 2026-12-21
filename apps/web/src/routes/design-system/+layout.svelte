<script lang="ts">
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import CatalogShell from "#lib/features/design-system/components/catalog-shell.svelte";
	import Preview from "#lib/features/student-preview/preview.svelte";

	import "@/app.css";

	let { children }: { children: Snippet } = $props();

	let isStudentPreview = $derived(page.url.searchParams.get("student") === "1");
</script>

{#if isStudentPreview}
	<Preview />
{:else}
	<CatalogShell>
		{@render children()}
	</CatalogShell>
{/if}
