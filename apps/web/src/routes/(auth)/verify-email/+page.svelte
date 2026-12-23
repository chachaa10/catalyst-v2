<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	let submitting = $state(false);

	const verified = $derived(Boolean(form?.verified));
	const token = $derived(data.token);

	const error = $derived(
		form?.error ??
			(token.length === 0
				? "Open the verification link from your email to continue."
				: undefined)
	);
</script>

<svelte:head>
	<title>Verify email · Catalyst</title>
	<meta
		name="description"
		content="Verify ownership of a new account email address."
	/>
</svelte:head>

<AuthShell
	title={verified ? "Email verified" : "Verify new email"}
	lead={verified
		? "Your authorized reviewer can now approve the email correction on your account."
		: "Confirm that you own the new email address before your authorized reviewer changes your account."}
	backHref={verified ? undefined : "/login"}
>
	{#if verified}
		<div class="flex flex-col gap-5">
			<AuthAlert tone="success">
				Your new email address is verified. Return to your account after your
				authorized reviewer records the approval.
			</AuthAlert>
			<Button href="/login" class="h-11 w-full text-base">
				Return to sign in
			</Button>
		</div>
	{:else}
		{#if error}
			<div class="mb-4">
				<AuthAlert>{error}</AuthAlert>
			</div>
		{/if}

		<form
			method="POST"
			class="flex flex-col gap-4"
			use:enhance={() => {
				submitting = true;

				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
		>
			<input type="hidden" name="token" value={token} />
			<Button
				type="submit"
				disabled={submitting || token.length === 0}
				aria-busy={submitting}
				class="h-11 w-full text-base"
			>
				{submitting ? "Verifying email…" : "Verify email address"}
			</Button>
		</form>
	{/if}
</AuthShell>
