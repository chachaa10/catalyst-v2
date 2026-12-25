<script lang="ts">
	import AuthorityForm from "#lib/features/role-home/components/authority-form.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Company corrections · Student · Catalyst</title>
</svelte:head>

<section class="grid min-w-0 gap-4">
	<AuthorityForm
		hosts={data.hosts}
		message={form?.message ?? ""}
		query={data.query}
		student={true}
	/>
</section>
