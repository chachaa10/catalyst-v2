<script lang="ts">
	import ProfileSettings from "#lib/features/account/profile-settings.svelte";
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

<div class="mx-auto w-full max-w-3xl">
	<ProfileSettings
		account={data.account}
		form={form ?? undefined}
		profileHref={paths.profile}
		securityHref={paths.security}
	/>
</div>
