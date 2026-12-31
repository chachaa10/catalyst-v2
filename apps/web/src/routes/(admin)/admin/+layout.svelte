<script lang="ts">
	import type { Snippet } from "svelte";

	import AdminShell from "#lib/shell/admin-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<AdminShell
	account={data.user}
	failedNotices={data.failedNotices}
	flash={data.flash}
	term={data.term}
>
	{@render children()}
</AdminShell>
