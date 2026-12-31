<script lang="ts">
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import AuthorityForm from "#lib/features/role-home/components/authority-form.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Company requests · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Company requests" />

	<AuthorityForm
		error={form?.error}
		fieldErrors={form?.fieldErrors}
		hosts={data.hosts}
		message={form?.message ?? ""}
		query={data.query}
		student={false}
	/>
</div>
