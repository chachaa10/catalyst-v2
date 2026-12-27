<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import ApplicationsPage from "#lib/features/company/applications/applications-page.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Applications · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<ApplicationsPage {data} {form} />
</RoleHomeShell>
