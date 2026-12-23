<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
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
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatStatus } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { recovered?:string;error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	let busy = $state(false);
 let recovering=$state(false);

	let showCurrentPassword = $state(false);
	let showNewPassword = $state(false);
	let showConfirmPassword = $state(false);
</script>

<svelte:head>
	<title>Security · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Security" description="Change the password for the signed-in admin account." />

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

		<form novalidate method="POST" class="mt-5 flex flex-col gap-4" use:enhance={() => { busy = true; return async ({ formElement, result, update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } if (result.type === "success" || result.type === "redirect") { formElement.reset(); } }; }}>
			<Field>
				<FieldLabel for="currentPassword">Current password</FieldLabel>
				<div class="relative">
					<Input
						id="currentPassword"
						name="currentPassword"
						type={showCurrentPassword ? "text" : "password"}
						required
						autocomplete="current-password"
						placeholder="Current password"
						class="pr-24"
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
				{#if form?.fieldErrors?.["currentPassword"]}
					<FieldError>{form.fieldErrors["currentPassword"]}</FieldError>
				{/if}
			</Field>

			<Field>
				<FieldLabel for="newPassword">New password</FieldLabel>
				<div class="relative">
					<Input
						id="newPassword"
						name="newPassword"
						type={showNewPassword ? "text" : "password"}
						required
						autocomplete="new-password"
						placeholder="New password"
						class="pr-24"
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
				{#if form?.fieldErrors?.["newPassword"]}
					<FieldError>{form.fieldErrors["newPassword"]}</FieldError>
				{/if}
			</Field>

			<Field>
				<FieldLabel for="confirmPassword">Confirm new password</FieldLabel>
				<div class="relative">
					<Input
						id="confirmPassword"
						name="confirmPassword"
						type={showConfirmPassword ? "text" : "password"}
						required
						autocomplete="new-password"
						placeholder="Confirm new password"
						class="pr-24"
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
				{#if form?.fieldErrors?.["confirmPassword"]}
					<FieldError>{form.fieldErrors["confirmPassword"]}</FieldError>
				{/if}
			</Field>

			<div class="border-t border-border pt-4">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={KeyRoundIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Changing password…" : "Change password"}
				</Button>
			</div>
		</form>
	</section>
<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="recovery-title">
<h2 id="recovery-title" class="text-base font-semibold">Help someone recover an account</h2>
<p class="mt-2 text-sm text-muted-foreground">Confirm the request with the student, Adviser or Company Auditor. We will email a temporary password to their verified address. They have 15 minutes to replace it.</p>
{#if form?.recovered}<p role="status" class="mt-3 text-sm">We sent recovery instructions to {form.recovered}.</p>{/if}
<form class="mt-5 flex flex-col gap-4" method="POST" use:enhance={()=>{recovering=true; return async({update})=>{const outcome=await settle(()=>update());recovering=false;if(!outcome.ok){throw outcome.error;}}}}>
<input type="hidden" name="intent" value="recovery" />
<Field><FieldLabel for="recoveryEmail">Account email</FieldLabel><Input id="recoveryEmail" name="recoveryEmail" type="email" required autocomplete="off" />{#if form?.fieldErrors?.["recoveryEmail"]}<FieldError>{form.fieldErrors["recoveryEmail"]}</FieldError>{/if}</Field>
<Field><FieldLabel for="adminPassword">Your current Admin password</FieldLabel><Input id="adminPassword" name="adminPassword" type="password" required autocomplete="current-password"/>{#if form?.fieldErrors?.["adminPassword"]}<FieldError>{form.fieldErrors["adminPassword"]}</FieldError>{/if}</Field>
<Button class="min-h-11 sm:self-start" type="submit" disabled={recovering} aria-busy={recovering}>{recovering?"Sending recovery email…":"Send recovery email"}</Button>
</form>
</section>
</div>
