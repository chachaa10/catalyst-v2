<script lang="ts">
	import type { Snippet } from "svelte";

	import AuditorShell from "#lib/shell/auditor-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<AuditorShell account={data.account} flash={data.flash}>
	{@render children()}
</AuditorShell>
