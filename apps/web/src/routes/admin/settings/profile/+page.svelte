<script lang="ts">
	import { authClient } from '#lib/auth-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let name = $state('');

	$effect(() => {
		name = data.user.name || '';
	});
	let errorMessage = $state<string | null>(null);
	let successMessage = $state<string | null>(null);
	let saving = $state(false);

	const labelClass = 'mb-2 block text-sm font-semibold text-lcc-ink';
	const inputClass =
		'h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none transition placeholder:text-lcc-stone/55 focus:border-lcc-cobalt focus:ring-4 focus:ring-lcc-cobalt-soft/70';
	const staticClass =
		'flex h-12 w-full items-center rounded-xl border border-lcc-line bg-lcc-chalk px-4 text-[15px] text-lcc-stone';
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';

	const saveName = async (event: SubmitEvent) => {
		event.preventDefault();
		errorMessage = null;
		successMessage = null;
		const next = name.trim();
		if (next.length === 0) {
			errorMessage = 'Enter a display name.';
			return;
		}
		saving = true;
		try {
			const result = await authClient.updateUser({ name: next });
			if (result.error) {
				errorMessage = 'The name did not save. Try again.';
			} else {
				successMessage = 'The name is saved.';
			}
		} catch {
			errorMessage = 'The service is unavailable. Try again.';
		} finally {
			saving = false;
		}
	};
</script>

<svelte:head>
	<title>Profile · Admin · Catalyst</title>
	<meta name="description" content="Admin profile with name, email, and role." />
</svelte:head>

<div class="max-w-[720px] space-y-6">
	<div>
		<h1 class="text-2xl font-bold tracking-[-0.01em] text-lcc-ink">Profile</h1>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			The admin name, email, and role. The email stays read-only. The name is editable.
		</p>
	</div>

	<section
		aria-labelledby="profile-details"
		class="rounded-xl border border-lcc-line bg-lcc-paper p-6"
	>
		<h2 id="profile-details" class="text-base font-bold text-lcc-ink">Account details</h2>
		<form class="mt-5 space-y-5" onsubmit={saveName}>
			<div>
				<label for="profile-name" class={labelClass}>Display name</label>
				<input
					id="profile-name"
					name="name"
					type="text"
					autocomplete="name"
					class={inputClass}
					bind:value={name}
				/>
			</div>
			<div>
				<span id="profile-email-label" class={labelClass}>Email</span>
				<p class={staticClass} id="profile-email">
					{data.user.email}
				</p>
				<p class="mt-2 text-xs leading-5 text-lcc-stone">
					The email is the signed-in admin email. It stays read-only.
				</p>
			</div>
			<div>
				<span id="profile-role-label" class={labelClass}>Role</span>
				<p class={staticClass} id="profile-role">
					<span class="capitalize">{data.actor.role}</span>
				</p>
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
				{saving ? 'Saving...' : 'Save name'}
			</button>
		</form>
	</section>
</div>
