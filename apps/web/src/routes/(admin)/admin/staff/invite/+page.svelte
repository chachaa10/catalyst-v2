<script lang="ts">
	import { enhance } from "$app/forms";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import MailPlusIcon from "@hugeicons/core-free-icons/MailPlusIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import { formatStatus } from "#lib/features/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedRole = $state("");

	let busy = $state(false);
	let replacing = $state(false);
</script>

<svelte:head>
	<title>Invite staff · Admin · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="Invite staff" description="Invite an OJT Adviser or Company Auditor.">
		<Button href="/admin/staff" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to staff accounts
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	{#if form?.invitation}
		<section class="rounded-xl border border-state-success-ink/40 bg-state-success-soft px-5 py-5 shadow-sm sm:px-6" aria-live="polite" aria-labelledby="invitation-created-title">
			<div class="flex items-center gap-3 text-state-success-ink">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-card" aria-hidden="true">
					<HugeiconsIcon icon={BadgeCheckIcon} class="size-4.5" />
				</span>
				<h2 id="invitation-created-title" class="text-base font-semibold">Invitation created</h2>
			</div>
			<p class="mt-3 text-sm text-state-success-ink">
				{form.invitation.name} ({form.invitation.email}) · {formatStatus(form.invitation.role)}.
        {#if form.invitation.delivery === "accepted"}
          The email provider accepted the invitation. The activation link expires in three days.
        {:else if form.invitation.delivery === "failed" || form.invitation.delivery === "uncertain"}
          Delivery needs review. Check the provider before sending another invitation.
        {:else}
          The invitation is queued for delivery.
        {/if}
			</p>
		</section>
	{/if}

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="invite-details-title">
		<h2 id="invite-details-title" class="text-base font-semibold">Invitation details</h2>

		<form novalidate method="POST" class="mt-5 grid gap-4 sm:grid-cols-2" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }}>
			<FormField class="sm:col-span-2" id="name" label="Name">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="name"
						required
						autocomplete="off"
						placeholder="Full name"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField id="email" label="Email">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="email"
						type="email"
						required
						autocomplete="off"
						placeholder="name@example.com"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField id="role" label="Role">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="role" items={data.roles} required bind:value={selectedRole}>
						<Select.Trigger
							{id}
							aria-label="Role"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose a role" />
						</Select.Trigger>
						<Select.Content>
							{#each data.roles as role (role.value)}
								<Select.Item value={role.value}>{role.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField
				class="sm:col-span-2"
				hint="Leave blank to send now. Run daily jobs after the selected time to release queued mail."
				id="releaseAt"
				label="Release after, Philippine time"
				optional
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="releaseAt"
						type="datetime-local"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
			<div class="border-t border-border pt-4 sm:col-span-2">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={MailPlusIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Creating invitation…" : "Create invitation"}
				</Button>
			</div>
		</form>
	</section>
	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="reissue-title">
		<h2 id="reissue-title" class="text-base font-semibold">Replace a student or staff invitation</h2>
		<p class="mt-2 text-sm text-muted-foreground">The previous link will stop working. Leave the corrected email blank to keep the current address.</p>
		{#if form?.replacement}
			<p class="mt-3 text-sm" role="status">
				Previous link revoked for {form.replacement.email}.
				{#if form.replacement.delivery === "accepted"}
					The provider accepted the replacement for {form.replacement.correctedEmail}.
				{:else if form.replacement.delivery === "uncertain" || form.replacement.delivery === "failed"}
					Check delivery to {form.replacement.correctedEmail} before trying again.
				{:else}
					The replacement is queued for {form.replacement.correctedEmail}.
				{/if}
			</p>
		{/if}
		<form method="POST" class="mt-5 grid gap-4 sm:grid-cols-2" use:enhance={() => { replacing = true; return async ({ update }) => { const outcome = await settle(() => update()); replacing = false; if (!outcome.ok) { throw outcome.error; } }; }}>
			<input type="hidden" name="operation" value="reissue" />
			<FormField id="originalEmail" label="Current invitation email">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="originalEmail"
						type="email"
						required
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
			<FormField id="correctedEmail" label="Corrected email" optional>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="correctedEmail"
						type="email"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
			<Button type="submit" variant="outline" class="min-h-11 sm:w-fit" disabled={replacing} aria-busy={replacing}>
				{replacing ? "Replacing invitation…" : "Replace invitation"}
			</Button>
		</form>
	</section>
</div>
