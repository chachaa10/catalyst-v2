<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import AccountSecurity from "#lib/features/student/account/security/account-security.svelte";
	import type { SecurityActionData } from "#lib/features/student/account/security/types.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const security = $derived(
		data.security.kind === "ready" ? data.security.value : null
	);
	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as SecurityActionData)
	);
</script>

<svelte:head>
	<title>Account security · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Account security"
		description="Review your sign-in email, verification, two-factor status and active sessions. Change your password and sign out sessions you no longer use."
	/>

	{#if data.security.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your account security"
			description={data.security.message}
			href="/student/security"
			actionLabel="Try again"
		/>
	{:else if security !== null}
		<AccountSecurity {security} form={actionForm} />
	{/if}
</div>
