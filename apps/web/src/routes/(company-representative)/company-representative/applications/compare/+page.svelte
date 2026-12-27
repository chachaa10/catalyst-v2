<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import ApplicationComparePage from "#lib/features/company/applications/application-compare-page.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Compare candidates · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<ApplicationComparePage {data} />
</RoleHomeShell>
