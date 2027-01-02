<script lang="ts">
	import { page } from "$app/state";
	import type { Snippet } from "svelte";

	import TermsAcceptanceDialog from "#lib/features/terms/terms-acceptance-dialog.svelte";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import AppProviders from "#lib/shell/app-providers.svelte";

	import type { LayoutData } from "./$types";

	import "@/app.css";

	interface Props {
		children: Snippet;
		data: LayoutData;
	}

	let { children, data }: Props = $props();

	const isLanding = $derived(page.route.id === "/");
</script>

{#if isLanding}
	{@render children()}
{:else}
	<AppProviders />
	<Tooltip.Provider delayDuration={200}>
		{@render children()}
	</Tooltip.Provider>
	<TermsAcceptanceDialog terms={data.termsHold ?? null} />
{/if}
