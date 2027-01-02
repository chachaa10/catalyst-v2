<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
	import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
	import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
	import LockKeyholeIcon from "@hugeicons/core-free-icons/LockKeyholeIcon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import AdminSettingsNav from "#lib/features/admin/components/admin-settings-nav.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStatus } from "#lib/features/admin/format.ts";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import { deviceLabel } from "#lib/features/student/account/security/helpers.ts";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: {
			recovered?: string;
			error?: string;
			fieldErrors?: Record<string, string>;
			formName?: string;
			recoveryCodes?: readonly string[];
			recoveryIntent?: string;
			replaced?: boolean;
		} | null;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const passwordErrors = $derived(
		form?.formName === undefined || form.formName === "changePassword"
			? (form?.fieldErrors ?? {})
			: {}
	);

	const recoveryCodeErrors = $derived(
		form?.formName === "recoveryCodes" ? (form.fieldErrors ?? {}) : {}
	);

	const assistedRecoveryErrors = $derived(
		form?.formName === "assistedRecovery" ? (form.fieldErrors ?? {}) : {}
	);

	let busy = $state(false);
	let recovering = $state(false);
	let recoveryBusy = $state(false);

	let showCurrentPassword = $state(false);
	let showNewPassword = $state(false);
	let showConfirmPassword = $state(false);

	const security = $derived(
		loaded.security.kind === "ready" ? loaded.security.value : null
	);

	const sessions = $derived(security?.sessions ?? []);

	const otherSessions = $derived(
		sessions.filter((session) => !session.isCurrent)
	);
</script>

<svelte:head>
	<title>Security · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Security" description="Change the password for the signed-in admin account." />
	<AdminSettingsNav active="security" />

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="account-title">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={UserRoundIcon} class="size-4.5" />
			</span>
			<h2 id="account-title" class="text-base font-semibold">Signed-in account</h2>
		</div>
		<dl class="mt-4 flex flex-col gap-3 text-sm">
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<dt class="flex items-center gap-1.5 font-medium">
					<HugeiconsIcon icon={UserRoundIcon} class="size-4 text-muted-foreground" aria-hidden="true" />
					Name
				</dt>
				<dd class="min-w-0 break-all">{data.user.name}</dd>
			</div>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<dt class="flex items-center gap-1.5 font-medium">
					<HugeiconsIcon icon={Mail01Icon} class="size-4 text-muted-foreground" aria-hidden="true" />
					Email
				</dt>
				<dd class="min-w-0 break-all">{data.user.email}</dd>
			</div>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<dt class="flex items-center gap-1.5 font-medium">
					<HugeiconsIcon icon={ShieldCheckIcon} class="size-4 text-muted-foreground" aria-hidden="true" />
					Role
				</dt>
				<dd><StatusBadge label={formatStatus(data.role)} tone="neutral" /></dd>
			</div>
		</dl>
	</section>

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="sessions-title">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 id="sessions-title" class="text-base font-semibold">Active sessions</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					Devices signed in to this admin account. This session is marked below. Sign out any other session you do not recognize.
				</p>
			</div>
			{#if otherSessions.length > 0}
				<ConfirmDialog
					action="?/revokeOtherSessions"
					label="Sign out other sessions"
					title="Sign out other sessions?"
					description={`Sign out ${otherSessions.length} other active ${otherSessions.length === 1 ? "session" : "sessions"}? This session stays signed in. Other devices must sign in again.`}
					submitLabel="Sign out other sessions"
					variant="destructive"
				/>
			{/if}
		</div>
		{#if security === null}
			<p class="mt-4 text-sm text-state-danger-ink" role="alert">{loaded.security.kind === "error" ? loaded.security.message : "Active sessions are unavailable."}</p>
		{:else}
			<p class="mt-3 text-sm text-muted-foreground">
				{sessions.length} active {sessions.length === 1 ? "session" : "sessions"} · {otherSessions.length} other
			</p>
			{#if sessions.length === 0}
				<p class="mt-3 text-sm text-muted-foreground">No active sessions were found for this account.</p>
			{:else}
				<ul class="mt-3 flex flex-col gap-3">
					{#each sessions as session (session.id)}
						<li class="rounded-lg border p-4 {session.isCurrent ? 'border-state-info-ink bg-state-info-soft' : 'border-border bg-background'}">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="min-w-0">
									<div class="flex flex-wrap items-center gap-2">
										<p class="text-sm font-medium break-words">{deviceLabel(session.userAgent)}</p>
										{#if session.isCurrent}
											<StatusBadge label="This session" tone="active" />
										{/if}
									</div>
									<dl class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
										<div><dt class="inline">IP address:</dt> <dd class="inline break-all tabular-nums">{session.ipAddress ?? "Not recorded"}</dd></div>
										<div><dt class="inline">Signed in:</dt> <dd class="inline tabular-nums">{formatStudentDateTime(session.createdAt)}</dd></div>
										<div><dt class="inline">Expires:</dt> <dd class="inline tabular-nums">{formatStudentDateTime(session.expiresAt)}</dd></div>
									</dl>
								</div>
								{#if !session.isCurrent}
									<ConfirmDialog
										action="?/revokeSession"
										label="Sign out"
										title="Sign out this session?"
										description={`Sign out the session on ${deviceLabel(session.userAgent)} at ${session.ipAddress ?? "an unrecorded IP address"}? That device must sign in again. This session stays signed in.`}
										submitLabel="Sign out session"
										variant="destructive"
										fields={{ sessionId: session.id }}
									/>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</section>

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="password-title">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={LockKeyholeIcon} class="size-4.5" />
			</span>
			<h2 id="password-title" class="text-base font-semibold">Change password</h2>
		</div>

		<form novalidate method="POST" action="?/save" class="mt-5 flex flex-col gap-4" use:enhance={() => { busy = true; return async ({ formElement, result, update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } if (result.type === "success" || result.type === "redirect") { formElement.reset(); } }; }}>
			<FormField
				error={passwordErrors["currentPassword"]}
				id="currentPassword"
				label="Current password"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<div class="relative">
						<Input
							{id}
							name="currentPassword"
							type={showCurrentPassword ? "text" : "password"}
							required
							autocomplete="current-password"
							placeholder="Current password"
							class="pr-24"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							class="absolute top-1/2 right-1 min-h-9 -translate-y-1/2"
							aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
							onclick={() => (showCurrentPassword = !showCurrentPassword)}
						>
							{#if showCurrentPassword}
								<HugeiconsIcon icon={EyeOffIcon} data-icon="inline-start" aria-hidden="true" />
								Hide
							{:else}
								<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
								Show
							{/if}
						</Button>
					</div>
				{/snippet}
			</FormField>

			<FormField error={passwordErrors["newPassword"]} id="newPassword" label="New password">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<div class="relative">
						<Input
							{id}
							name="newPassword"
							type={showNewPassword ? "text" : "password"}
							required
							autocomplete="new-password"
							placeholder="New password"
							class="pr-24"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							class="absolute top-1/2 right-1 min-h-9 -translate-y-1/2"
							aria-label={showNewPassword ? "Hide new password" : "Show new password"}
							onclick={() => (showNewPassword = !showNewPassword)}
						>
							{#if showNewPassword}
								<HugeiconsIcon icon={EyeOffIcon} data-icon="inline-start" aria-hidden="true" />
								Hide
							{:else}
								<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
								Show
							{/if}
						</Button>
					</div>
				{/snippet}
			</FormField>

			<FormField
				error={passwordErrors["confirmPassword"]}
				id="confirmPassword"
				label="Confirm new password"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<div class="relative">
						<Input
							{id}
							name="confirmPassword"
							type={showConfirmPassword ? "text" : "password"}
							required
							autocomplete="new-password"
							placeholder="Confirm new password"
							class="pr-24"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							class="absolute top-1/2 right-1 min-h-9 -translate-y-1/2"
							aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
							onclick={() => (showConfirmPassword = !showConfirmPassword)}
						>
							{#if showConfirmPassword}
								<HugeiconsIcon icon={EyeOffIcon} data-icon="inline-start" aria-hidden="true" />
								Hide
							{:else}
								<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
								Show
							{/if}
						</Button>
					</div>
				{/snippet}
			</FormField>

			<div class="border-t border-border pt-4">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={KeyRoundIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Changing password…" : "Change password"}
				</Button>
			</div>
		</form>
	</section>
<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="mfa-title">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-success-soft text-state-success-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={ShieldCheckIcon} class="size-4.5" />
			</span>
			<h2 id="mfa-title" class="text-base font-semibold">Authenticator app</h2>
		</div>
		<p class="mt-2 text-sm text-muted-foreground">
			Admin sign-in requires an authenticator app code. Two-factor authentication cannot be turned off.
		</p>
		<dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
			<div class="rounded-lg bg-muted/40 px-3 py-2.5">
				<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Authenticator</dt>
				<dd class="mt-1.5">
					<StatusBadge
						label={loaded.mfa.totpConfigured ? "Configured" : "Not configured"}
						tone={loaded.mfa.totpConfigured ? "success" : "warning"}
					/>
				</dd>
			</div>
			<div class="rounded-lg bg-muted/40 px-3 py-2.5">
				<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Recovery codes remaining</dt>
				<dd class="mt-1.5 font-medium">
					{loaded.mfa.recoveryCodesRemaining} of {loaded.mfa.recoveryCodesTotal}
				</dd>
			</div>
		</dl>
		<form
			novalidate
			method="POST"
			action="?/recoveryCodes"
			class="mt-5 flex flex-col gap-4"
			use:enhance={() => {
				recoveryBusy = true;
				return async ({ update }) => {
					const outcome = await settle(() => update({ reset: false }));
					recoveryBusy = false;
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			<FormField
				error={recoveryCodeErrors["currentPassword"]}
				id="recoveryCurrentPassword"
				label="Account password"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="currentPassword"
						type="password"
						required
						autocomplete="current-password"
						placeholder="Current password"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
			<FormField
				error={recoveryCodeErrors["totpCode"]}
				id="recoveryTotpCode"
				label="Authenticator code"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="totpCode"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxlength={6}
						required
						placeholder="6-digit code"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
			<p class="text-sm text-muted-foreground">
				Viewing recovery codes needs your password and a current authenticator code. Replacing codes makes all previous codes stop working.
			</p>
			<div class="flex flex-wrap gap-2 border-t border-border pt-4">
				<Button type="submit" name="intent" value="view" class="min-h-11" disabled={recoveryBusy} aria-busy={recoveryBusy}>
					{recoveryBusy ? "Checking…" : "View recovery codes"}
				</Button>
				<Button type="submit" name="intent" value="regenerate" variant="destructive" class="min-h-11" disabled={recoveryBusy} aria-busy={recoveryBusy}>
					{recoveryBusy ? "Replacing…" : "Replace recovery codes"}
				</Button>
			</div>
		</form>
		{#if form?.recoveryCodes}
			<div class="mt-4 rounded-lg border border-border bg-muted/50 p-4" role="status">
				<p class="text-sm font-medium">
					{form.replaced
						? "Recovery codes replaced. Previous codes no longer work."
						: "Current recovery codes"}
				</p>
				<ul class="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-3">
					{#each form.recoveryCodes as code (code)}
						<li>{code}</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>
	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="recovery-title">
<h2 id="recovery-title" class="text-base font-semibold">Help someone recover an account</h2>
<p class="mt-2 text-sm text-muted-foreground">Confirm the request with the student, Adviser, Company Auditor or Company Representative. We will email a temporary password to their verified address. They have 15 minutes to replace it.</p>
{#if form?.recovered}<p role="status" class="mt-3 text-sm">We sent recovery instructions to {form.recovered}.</p>{/if}
<form class="mt-5 flex flex-col gap-4" method="POST" action="?/save" use:enhance={()=>{recovering=true; return async({update})=>{const outcome=await settle(()=>update());recovering=false;if(!outcome.ok){throw outcome.error;}}}}>
<input type="hidden" name="intent" value="recovery" />
<FormField error={assistedRecoveryErrors["recoveryEmail"]} id="recoveryEmail" label="Account email">
	{#snippet children({ ariaInvalid, describedBy, id })}
		<Input
			{id}
			name="recoveryEmail"
			type="email"
			required
			autocomplete="off"
			aria-invalid={ariaInvalid}
			aria-describedby={describedBy}
		/>
	{/snippet}
</FormField>
<FormField error={assistedRecoveryErrors["adminPassword"]} id="adminPassword" label="Your current Admin password">
	{#snippet children({ ariaInvalid, describedBy, id })}
		<Input
			{id}
			name="adminPassword"
			type="password"
			required
			autocomplete="current-password"
			aria-invalid={ariaInvalid}
			aria-describedby={describedBy}
		/>
	{/snippet}
</FormField>
<FormField error={assistedRecoveryErrors["totpCode"]} id="recoveryAdminTotp" label="Your authenticator code">
	{#snippet children({ ariaInvalid, describedBy, id })}
		<Input
			{id}
			name="totpCode"
			inputmode="numeric"
			autocomplete="one-time-code"
			maxlength={6}
			required
			placeholder="6-digit code"
			aria-invalid={ariaInvalid}
			aria-describedby={describedBy}
		/>
	{/snippet}
</FormField>
<Button class="min-h-11 sm:self-start" type="submit" disabled={recovering} aria-busy={recovering}>{recovering?"Sending recovery email…":"Send recovery email"}</Button>
</form>
</section>
</div>
