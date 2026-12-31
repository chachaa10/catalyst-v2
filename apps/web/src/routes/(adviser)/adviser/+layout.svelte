<script lang="ts">
	import type { Snippet } from "svelte";

	import AdviserShell from "#lib/shell/adviser-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<AdviserShell account={data.account} flash={data.flash}>
	{@render children()}
</AdviserShell>
