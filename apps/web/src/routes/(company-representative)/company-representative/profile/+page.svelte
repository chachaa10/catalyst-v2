<script lang="ts">
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import CompanyProfileSettings from "#lib/features/companies/company-profile-settings.svelte";
	import ProfileSettings from "#lib/features/users/account/profile-settings.svelte";
	import { accountPathsFor } from "#lib/navigation/work-nav.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);
	const paths = accountPathsFor("company_representative");

	const companyForm = $derived(
		form && ("message" in form || "error" in form) ? form : undefined
	);
</script>

<svelte:head>
	<title>Profile · Company Representative · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="Profile" />

	<ProfileSettings
		account={data.account}
		form={form && !companyForm ? form : undefined}
		profileHref={paths.profile}
		securityHref={paths.security}
	/>
	{#if loaded.company}
		<CompanyProfileSettings company={loaded.company} form={companyForm} />
	{/if}
</div>
