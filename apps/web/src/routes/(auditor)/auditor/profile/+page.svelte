<script lang="ts">
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import ProfileSettings from "#lib/features/users/account/profile-settings.svelte";
	import { accountPathsFor } from "#lib/navigation/work-nav.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const paths = accountPathsFor("auditor");
</script>

<svelte:head>
	<title>Profile · Company Auditor · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="Profile" />
	<ProfileSettings
		account={data.account}
		form={form ?? undefined}
		profileHref={paths.profile}
		securityHref={paths.security}
	/>
</div>
