<script lang="ts">
	import CompanyProfilePage from "#lib/features/student/recruitment/discovery/company-profile-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Company profile · Student · Catalyst</title>
</svelte:head>

<CompanyProfilePage {data} />
