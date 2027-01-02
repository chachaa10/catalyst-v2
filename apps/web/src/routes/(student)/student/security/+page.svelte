<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import AccountSecurity from "#lib/features/student/account/security/account-security.svelte";
	import type { SecurityActionData } from "#lib/features/student/account/security/types.ts";
	import PageHeader from "#lib/components/shared/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const security = $derived(
		loaded.security.kind === "ready" ? loaded.security.value : null
	);

	const actionForm: SecurityActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Account security · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Account security"
		description="Review your sign-in email, verification, two-factor status and active sessions. Change your password and sign out sessions you no longer use."
	/>

	{#if loaded.security.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your account security"
			description={loaded.security.message}
			href="/student/security"
			actionLabel="Try again"
		/>
	{:else if security !== null}
		<AccountSecurity {security} form={actionForm} />
	{/if}
</div>
