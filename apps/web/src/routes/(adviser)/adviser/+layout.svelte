<script lang="ts">
	import type { Snippet } from "svelte";

	import RoleWorkspaceShell from "#lib/features/role-home/components/role-workspace-shell.svelte";

	import type { LayoutData } from "./$types";

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
</script>

<RoleWorkspaceShell account={data.account}>
	{@render children()}
</RoleWorkspaceShell>
