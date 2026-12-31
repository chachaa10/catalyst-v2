<script lang="ts">
	import type { Snippet } from "svelte";

	import RoleShell from "./role-shell.svelte";

	interface Props {
		account: { email: string; name: string };
		children: Snippet;
	}

	let { account, children }: Props = $props();
</script>

<RoleShell {account} role="company_representative">
	{@render children()}
</RoleShell>
