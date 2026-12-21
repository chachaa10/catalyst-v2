<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import MailPlusIcon from "@hugeicons/core-free-icons/MailPlusIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatDate, formatStatus } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedRole = $state("");

	let busy = $state(false);
</script>

<svelte:head>
	<title>Invite staff · Admin · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="Invite staff" description="Create an invitation for a new adviser, company manager, or admin.">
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
				Copy the invitation token and send it to {form.invitation.name} ({form.invitation.email}). Role:
				{formatStatus(form.invitation.role)}. The token expires on {formatDate(form.invitation.expiresAt)}.
			</p>
			<p class="mt-3 overflow-x-auto rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm break-all text-foreground">
				{form.invitation.token}
			</p>
		</section>
	{/if}

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="invite-details-title">
		<h2 id="invite-details-title" class="text-base font-semibold">Invitation details</h2>

		<form novalidate method="POST" class="mt-5 grid gap-4 sm:grid-cols-2" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }}>
			<Field class="sm:col-span-2">
				<FieldLabel for="name">Name</FieldLabel>
				<Input id="name" name="name" required autocomplete="off" placeholder="Full name" />
			</Field>

			<Field>
				<FieldLabel for="email">Email</FieldLabel>
				<Input id="email" name="email" type="email" required autocomplete="off" placeholder="name@example.com" />
			</Field>

			<Field>
				<FieldLabel for="role">Role</FieldLabel>
				<Select.Root type="single" name="role" items={data.roles} required bind:value={selectedRole}>
					<Select.Trigger id="role" aria-label="Role">
						<Select.Value placeholder="Choose a role" />
					</Select.Trigger>
					<Select.Content>
						{#each data.roles as role (role.value)}
							<Select.Item value={role.value}>{role.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>

			<div class="border-t border-border pt-4 sm:col-span-2">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={MailPlusIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Creating invitation…" : "Create invitation"}
				</Button>
			</div>
		</form>
	</section>
</div>
