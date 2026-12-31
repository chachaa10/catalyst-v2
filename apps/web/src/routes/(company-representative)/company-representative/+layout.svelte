<script lang="ts">
	import type { Snippet } from "svelte";

	import EmployerShell from "#lib/shell/employer-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<EmployerShell account={data.account} flash={data.flash}>
	{@render children()}
</EmployerShell>
