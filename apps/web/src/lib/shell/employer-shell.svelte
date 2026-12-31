<script lang="ts">
	import type { Snippet } from "svelte";

	import type { ActionFeedback } from "#lib/feedback/action-toast-message.ts";

	import RoleShell from "./role-shell.svelte";

	interface Props {
		account: { email: string; name: string };
		children: Snippet;
		flash?: ActionFeedback | null | undefined;
	}

	let { account, children, flash }: Props = $props();
</script>

<RoleShell {account} {flash} role="company_representative">
	{@render children()}
</RoleShell>
