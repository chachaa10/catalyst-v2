<script lang="ts">
	import type { Snippet } from "svelte";

	import CatalogShell from "#lib/features/design-system/components/catalog-shell.svelte";

	import "@/app.css";

	let { children }: { children: Snippet } = $props();
</script>

<CatalogShell>
	{@render children()}
</CatalogShell>
