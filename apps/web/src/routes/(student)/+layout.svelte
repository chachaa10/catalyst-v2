<script lang="ts">
	import type { Snippet } from "svelte";

	import StudentShell from "#lib/shell/student-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<StudentShell
	account={data.account}
	flash={data.flash}
	graduated={Boolean(data.actor.graduated)}
	unreadNotices={data.unreadNotices}
>
	{@render children()}
</StudentShell>
