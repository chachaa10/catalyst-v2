<script lang="ts">
	import { authClient } from '#lib/auth-client.ts';

	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let errorMessage = $state<string | null>(null);
	let successMessage = $state<string | null>(null);
	let saving = $state(false);
	let revoking = $state(false);
	let revokeMessage = $state<string | null>(null);

	const labelClass = 'mb-2 block text-sm font-semibold text-lcc-ink';
	const inputClass =
		'h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none transition placeholder:text-lcc-stone/55 focus:border-lcc-cobalt focus:ring-4 focus:ring-lcc-cobalt-soft/70';
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';

	const resetForm = () => {
		currentPassword = '';
		newPassword = '';
		confirmPassword = '';
	};

	const changePassword = async (event: SubmitEvent) => {
		event.preventDefault();
		errorMessage = null;
		successMessage = null;
		if (newPassword.length < 8) {
			errorMessage = 'The new password needs at least 8 characters.';
			return;
		}
		if (newPassword !== confirmPassword) {
			errorMessage = 'The new passwords do not match.';
			return;
		}
		saving = true;
		try {
			const result = await authClient.changePassword({
				currentPassword,
				newPassword,
				revokeOtherSessions: true
			});
			if (result.error) {
				errorMessage = 'The password did not change. Check the current password.';
			} else {
				successMessage = 'The password changed. Other sessions signed out.';
				resetForm();
			}
		} catch {
			errorMessage = 'The service is unavailable. Try again.';
		} finally {
			saving = false;
		}
	};

	const revokeOthers = async () => {
		errorMessage = null;
		revokeMessage = null;
		revoking = true;
		try {
			const result = await authClient.revokeSessions();
			if (result.error) {
				errorMessage = 'The sessions did not revoke. Try again.';
			} else {
				revokeMessage = 'All other sessions signed out.';
			}
		} catch {
			errorMessage = 'The service is unavailable. Try again.';
		} finally {
			revoking = false;
		}
	};
</script>

<svelte:head>
	<title>Security · Admin · Catalyst</title>
	<meta name="description" content="Admin security with password change and sessions." />
</svelte:head>

<div class="max-w-[720px] space-y-6">
	<div>
		<h1 class="text-2xl font-bold tracking-[-0.01em] text-lcc-ink">Security</h1>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			Change the password and manage sessions. Each admin changes the first password at
			first sign-in. MFA comes in a later release.
		</p>
	</div>

	<section
		aria-labelledby="password-change"
		class="rounded-xl border border-lcc-line bg-lcc-paper p-6"
	>
		<h2 id="password-change" class="text-base font-bold text-lcc-ink">Change password</h2>
		<form class="mt-5 space-y-5" onsubmit={changePassword}>
			<div>
				<label for="current-password" class={labelClass}>Current password</label>
				<input
					id="current-password"
					name="currentPassword"
					type="password"
					autocomplete="current-password"
					class={inputClass}
					bind:value={currentPassword}
				/>
			</div>
			<div>
				<label for="new-password" class={labelClass}>New password</label>
				<input
					id="new-password"
					name="newPassword"
					type="password"
					autocomplete="new-password"
					class={inputClass}
					bind:value={newPassword}
				/>
				<p class="mt-2 text-xs leading-5 text-lcc-stone">
					Use at least 8 characters. Password sign-in only. No MFA yet.
				</p>
			</div>
			<div>
				<label for="confirm-password" class={labelClass}>Confirm new password</label>
				<input
					id="confirm-password"
					name="confirmPassword"
					type="password"
					autocomplete="new-password"
					class={inputClass}
					bind:value={confirmPassword}
				/>
			</div>

			{#if errorMessage}
				<p class={errorClass} role="alert">{errorMessage}</p>
			{/if}
			{#if successMessage}
				<p class="mt-2 text-sm leading-5 text-lcc-success" role="status">{successMessage}</p>
			{/if}

			<button
				type="submit"
				disabled={saving}
				class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white transition hover:bg-lcc-cobalt-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt disabled:cursor-not-allowed disabled:opacity-50"
			>
				{saving ? 'Changing...' : 'Change password'}
			</button>
		</form>
	</section>

	<section
		aria-labelledby="active-sessions"
		class="rounded-xl border border-lcc-line bg-lcc-paper p-6"
	>
		<h2 id="active-sessions" class="text-base font-bold text-lcc-ink">Active sessions</h2>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			Changing the password already signs out other sessions. Use this action to sign them
			out at any time.
		</p>
		{#if revokeMessage}
			<p class="mt-3 text-sm leading-5 text-lcc-success" role="status">{revokeMessage}</p>
		{/if}
		<button
			type="button"
			onclick={revokeOthers}
			disabled={revoking}
			class="mt-4 inline-flex h-12 items-center justify-center rounded-lg border border-lcc-error/40 bg-lcc-paper px-5 text-sm font-semibold text-lcc-error transition hover:bg-lcc-error/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-error disabled:cursor-not-allowed disabled:opacity-50"
		>
			{revoking ? 'Signing out...' : 'Sign out other sessions'}
		</button>
	</section>
</div>
