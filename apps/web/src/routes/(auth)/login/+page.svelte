<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { tick, untrack } from "svelte";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";
	import PasswordField from "#lib/auth/password-field.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	let submitting = $state(false);
	let verifying = $state(false);
	let devSubmitting = $state(false);
	const initialDevLogin = untrack(() => loaded.devLogin);
	const initialDevRole = initialDevLogin?.roles[0]?.value ?? "";
	let devRole = $state(initialDevRole);

	let devAccount = $state(
		initialDevLogin?.accounts.find((account) => account.role === initialDevRole)?.slug ?? ""
	);

	let emailValue = $state(untrack(() => form?.email ?? ""));
	let passwordValue = $state("");
	let enrollmentCode = $state("");
	let submittedValues = $state<Record<string, string>>({});

	const enrollment = $derived(form?.enrollment);
	const enrollmentError = $derived(form?.errors?.code);
	const devRoles = $derived(loaded.devLogin?.roles ?? []);

	const devAccounts = $derived(
		(loaded.devLogin?.accounts ?? []).filter((account) => account.role === devRole)
	);

	const devAccountItems = $derived(
		devAccounts.map((account) => ({
			label: `${account.name} · ${account.email}`,
			value: account.slug,
		}))
	);

	const handleDevRoleChange = (nextRole: string) => {
		devAccount =
			(loaded.devLogin?.accounts ?? []).find((account) => account.role === nextRole)?.slug ?? "";
	};

	const currentValues: Record<string, string> = $derived({ email: emailValue, password: passwordValue });

	const errors = $derived.by(() => {
		const serverErrors = form?.errors;

		if (!serverErrors) {
			return;
		}

		return Object.fromEntries(
			Object.entries(serverErrors).filter(([field]) => {
				const submitted = submittedValues[field];

				return submitted === undefined || submitted === currentValues[field];
			})
		);
	});
</script>

<svelte:head>
	<title>Sign in · Catalyst</title>
	<meta
		name="description"
		content="Sign in to the Catalyst Internship Portal at La Concepcion College."
	/>
</svelte:head>

<AuthShell title="Sign in" lead="Use the email linked to your Catalyst account.">
	{#if data.verify || data.reset || form?.error}
		<div class="mb-5 flex flex-col gap-3">
			{#if data.verify}
				<AuthAlert tone="warning">Verify your email, then sign in again.</AuthAlert>
			{/if}

			{#if data.reset}
				<AuthAlert tone="success">
					Password updated. Sign in with your new password.
				</AuthAlert>
			{/if}

			{#if form?.error}
				<AuthAlert>{form.error}</AuthAlert>
			{/if}
		</div>
	{/if}

	{#if enrollment}
		<div class="flex flex-col gap-5">
			<AuthAlert tone="warning">
				Set up an authenticator app before opening the admin workspace. Save the
				recovery codes now. They are only shown during setup.
			</AuthAlert>

			<div class="flex flex-col gap-2">
				<p class="text-sm font-medium">Scan the QR code</p>
				<img
					src={enrollment.qrCodeDataUrl}
					alt="QR code to add Catalyst OJT to your authenticator app"
					width="192"
					height="192"
					class="size-48 rounded-md border border-border bg-card p-2"
				/>
				<p class="text-sm text-muted-foreground">
					Scan this QR code with your authenticator app for Catalyst OJT. Then
					enter the 6-digit code below.
				</p>
			</div>

			<div class="flex flex-col gap-2">
				<p class="text-sm font-medium">Recovery codes</p>
				<ul
					class="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted p-3 font-mono text-sm"
				>
					{#each enrollment.backupCodes as code (code)}
						<li>{code}</li>
					{/each}
				</ul>
				<p class="text-sm text-muted-foreground">
					Each recovery code works once if you cannot use your authenticator app.
				</p>
			</div>

			<form
				novalidate
				method="POST"
				action="?/completeEnrollment"
				class="flex flex-col gap-4"
				use:enhance={() => {
					verifying = true;

					return async ({ update }) => {
						verifying = false;
						await update();
						enrollmentCode = "";
						await tick();
						focusFirstError();
					};
				}}
			>
				<FormField error={enrollmentError} id="enrollment-code" label="Authenticator code">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="code"
							inputmode="numeric"
							autocomplete="one-time-code"
							maxlength={6}
							required
							bind:value={enrollmentCode}
							placeholder="6-digit code"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
							class="h-10 text-base md:text-base"
						/>
					{/snippet}
				</FormField>

				<Button
					type="submit"
					disabled={verifying}
					aria-busy={verifying}
					class="h-11 w-full text-base"
				>
					{verifying ? "Verifying…" : "Verify and finish setup"}
				</Button>
			</form>

			<a
				href={resolve(toAppPath("login"))}
				class="text-center text-sm font-medium text-state-info-ink underline-offset-4 hover:underline"
			>
				Use a different account
			</a>
		</div>
	{:else}
		{#if loaded.devLogin && devRoles.length > 0}
			<div class="rounded-lg border border-border bg-muted/40 p-4">
				<div class="mb-4">
					<p class="text-sm font-medium">Development quick sign-in</p>
					<p class="text-sm text-muted-foreground">
						Choose a role and a seeded account. This panel appears only in
						development.
					</p>
				</div>
				<form
					method="POST"
					action="?/devSignIn"
					class="flex flex-col gap-3"
					use:enhance={() => {
						devSubmitting = true;

						return async ({ update }) => {
							devSubmitting = false;
							await update();
						};
					}}
				>
					<FormField id="dev-role" label="Role">
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Select.Root
								type="single"
								items={[...devRoles]}
								bind:value={devRole}
								onValueChange={handleDevRoleChange}
							>
								<Select.Trigger
									{id}
									class="min-h-10 w-full"
									aria-invalid={ariaInvalid}
									aria-describedby={describedBy}
								>
									<Select.Value placeholder="Choose a role" />
								</Select.Trigger>
								<Select.Content>
									<Select.Group>
										{#each devRoles as role (role.value)}
											<Select.Item value={role.value} label={role.label}>
												{role.label}
											</Select.Item>
										{/each}
									</Select.Group>
								</Select.Content>
							</Select.Root>
						{/snippet}
					</FormField>

					<FormField id="dev-account" label="Account">
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Select.Root
								type="single"
								name="account"
								required
								items={devAccountItems}
								bind:value={devAccount}
							>
								<Select.Trigger
									{id}
									class="min-h-10 w-full"
									aria-invalid={ariaInvalid}
									aria-describedby={describedBy}
								>
									<Select.Value placeholder="Choose an account" />
								</Select.Trigger>
								<Select.Content>
									<Select.Group>
										{#each devAccounts as account (account.slug)}
											<Select.Item
												value={account.slug}
												label={`${account.name} · ${account.email}`}
											>
												{account.name} · {account.email}
											</Select.Item>
										{/each}
									</Select.Group>
								</Select.Content>
							</Select.Root>
						{/snippet}
					</FormField>

					<Button
						type="submit"
						disabled={devSubmitting || devAccount === ""}
						aria-busy={devSubmitting}
						class="h-11 w-full text-base"
					>
						{devSubmitting ? "Signing in…" : "Sign in as selected account"}
					</Button>
				</form>
			</div>

			<div class="my-5 flex items-center gap-3">
				<div class="h-px flex-1 bg-border"></div>
				<span class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
					Or sign in manually
				</span>
				<div class="h-px flex-1 bg-border"></div>
			</div>
		{/if}

		<form
			novalidate
			method="POST"
			action="?/signIn"
			class="flex flex-col gap-4"
			use:enhance={() => {
				submittedValues = { ...currentValues };
				submitting = true;

				return async ({ update }) => {
					submitting = false;
					await update();
					passwordValue = "";
					await tick();
					focusFirstError();
				};
			}}
		>
			<FormField error={errors?.["email"]} id="email" label="Email">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="email"
						type="email"
						autocomplete="username"
						spellcheck={false}
						required
						bind:value={emailValue}
						placeholder="you@example.com"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
						class="h-10 text-base md:text-base"
					/>
				{/snippet}
			</FormField>

			<PasswordField
				id="password"
				name="password"
				label="Password"
				autocomplete="current-password"
				placeholder="Your password"
				error={errors?.["password"]}
				bind:value={passwordValue}
			>
				{#snippet labelAction()}
					<a
						href={resolve(toAppPath("forgot-password"))}
						class="inline-flex min-h-9 items-center text-sm font-medium text-state-info-ink underline-offset-4 hover:underline"
					>
						Forgot password?
					</a>
				{/snippet}
			</PasswordField>

			<Button
				type="submit"
				disabled={submitting}
				aria-busy={submitting}
				class="h-11 w-full text-base"
			>
				{submitting ? "Signing in…" : "Sign in"}
				{#if !submitting}
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-5" aria-hidden="true" />
				{/if}
			</Button>
		</form>

		<p class="auth-secondary">
			New Company Representative?
			<a href={resolve(toAppPath("sign-up/company-representative"))}>
				Create an account
			</a>
		</p>
	{/if}
</AuthShell>
