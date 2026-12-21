<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatStatus } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let busy = $state(false);
</script>

<svelte:head>
	<title>Profile · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Profile" description="Your display name, email, and role. The email stays read-only." />

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="profile-details-title">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={UserRoundIcon} class="size-4.5" />
			</span>
			<h2 id="profile-details-title" class="text-base font-semibold">Account details</h2>
		</div>

		<form novalidate method="POST" class="mt-5 flex flex-col gap-4" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }}>
			<Field>
				<FieldLabel for="name">Display name</FieldLabel>
				<Input id="name" name="name" value={data.user.name} required autocomplete="name" placeholder="Display name" />
			</Field>

			<div class="flex flex-col gap-1.5">
				<p class="flex items-center gap-1.5 text-sm font-medium">
					<HugeiconsIcon icon={Mail01Icon} class="size-4 text-muted-foreground" aria-hidden="true" />
					Email
				</p>
				<p class="rounded-lg border border-border bg-muted/60 px-3 py-2 text-sm break-all">{data.user.email}</p>
				<p class="text-xs text-muted-foreground">The email is the signed-in admin email. It stays read-only.</p>
			</div>

			<div class="flex flex-col gap-1.5">
				<p class="flex items-center gap-1.5 text-sm font-medium">
					<HugeiconsIcon icon={ShieldCheckIcon} class="size-4 text-muted-foreground" aria-hidden="true" />
					Role
				</p>
				<div><StatusBadge label={formatStatus(data.role)} tone="neutral" /></div>
			</div>

			<div class="border-t border-border pt-4">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Saving name…" : "Save name"}
				</Button>
			</div>
		</form>
	</section>
</div>
