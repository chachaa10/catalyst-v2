<script lang="ts">
	import type { Snippet } from "svelte";

	import AppProviders from "#lib/shell/app-providers.svelte";

	import "@/app.css";

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
</script>

<AppProviders />
{@render children()}
