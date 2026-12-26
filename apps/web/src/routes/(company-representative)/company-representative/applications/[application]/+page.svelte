<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import ApplicationDetailPage from "#lib/features/company/applications/application-detail-page.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.application.postingTitle} · Applicant · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<ApplicationDetailPage {data} {form} />
</RoleHomeShell>
