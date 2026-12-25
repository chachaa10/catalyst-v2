<script lang="ts">
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import AuthorityForm from "#lib/features/role-home/components/authority-form.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Company requests · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<AuthorityForm
		error={form?.error}
		fieldErrors={form?.fieldErrors}
		hosts={data.hosts}
		message={form?.message ?? ""}
		query={data.query}
		student={false}
	/>
</RoleHomeShell>
