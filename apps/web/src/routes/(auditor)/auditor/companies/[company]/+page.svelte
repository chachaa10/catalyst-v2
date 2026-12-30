<script lang="ts">
	import { resolve } from "$app/paths";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { toast } from "svelte-sonner";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let toasted = $state("");

	const company = $derived(data.company);
	const archived = $derived(company.status === "archived");
	const representative = $derived(data.representative);

	$effect(() => {
		if (
			form?.ok &&
			"message" in form &&
			form.message &&
			form.message.length > 0 &&
			toasted !== form.message
		) {
			toasted = form.message;

			let toastTitle = "Company restored";

			if ("title" in form) {
				const { title } = form;

				if (title) {
					toastTitle = title;
				}
			} else if (archived) {
				toastTitle = "Company archived";
			}

			toast.success(toastTitle, {
				description: form.message,
			});
		}
	});
</script>

<svelte:head>
	<title>{company.name} · Company directory · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{company.name}</h1>
				<p class="text-sm text-muted-foreground">{company.industry}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<Button href={resolve("auditor/companies")} variant="outline">
					Company directory
				</Button>
				<Button href={resolve("auditor")} variant="outline">
					Back to home
				</Button>
			</div>
		</div>

		{#if form && "error" in form && form.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>
					<p>{form.error}</p>
					{#if "fieldErrors" in form && form.fieldErrors}
						<ul class="mt-2 list-disc pl-5">
							{#each Object.entries(form.fieldErrors) as [field, text] (field)}
								<li>{text}</li>
							{/each}
						</ul>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-start justify-between gap-3">
					<h2 class="text-lg leading-6 font-semibold">Company status</h2>
					<StatusBadge label={company.statusLabel} tone={company.statusTone} />
				</div>
			</CardHeader>
			<CardContent>
				<dl class="grid gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Last recruitment activity</dt>
						<dd class="font-medium">{data.lastActivityLabel}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Verified</dt>
						<dd class="font-medium">{data.verifiedAtLabel}</dd>
					</div>
					{#if archived}
						<div>
							<dt class="text-muted-foreground">Archived</dt>
							<dd class="font-medium">
								{data.archivedAtLabel}
								{#if company.archivedByName}
									by {company.archivedByName}
								{/if}
							</dd>
						</div>
						<div>
							<dt class="text-muted-foreground">Archive reason</dt>
							<dd class="font-medium">{company.archiveReason ?? "Not recorded"}</dd>
						</div>
					{/if}
					{#if company.restorationPending}
						<div class="sm:col-span-2">
							<dt class="text-muted-foreground">Restoration</dt>
							<dd class="font-medium">
								Waiting for requested evidence approval before restoring Verified.
							</dd>
						</div>
					{/if}
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Separate restrictions</dt>
						<dd class="mt-1 flex flex-wrap gap-2">
							{#if company.restrictions.length === 0}
								<span class="text-muted-foreground">No separate restrictions recorded.</span>
							{:else}
								{#each company.restrictions as restriction (restriction)}
									<span class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
										{restriction}
									</span>
								{/each}
							{/if}
						</dd>
					</div>
				</dl>
			</CardContent>
		</Card>

		{#if representative}
			<Card>
				<CardHeader>
					<div class="flex flex-wrap items-start justify-between gap-3">
						<h2 class="text-lg leading-6 font-semibold">Representative access</h2>
						{#if representative.vacantAt}
							<StatusBadge label="Representative vacancy" tone="warning" />
						{/if}
					</div>
				</CardHeader>
				<CardContent class="grid gap-4">
					{#if representative.vacantAt}
						<div class="grid gap-2">
							<p class="text-sm text-muted-foreground">
								Recruitment is paused until an eligible successor is approved.
								Company verification, placements and history stay intact.
							</p>
							{#if representative.vacancyReason}
								<p class="text-sm">Reason: {representative.vacancyReason}</p>
							{/if}
						</div>
					{:else if representative.userId}
						<div class="grid gap-2">
							<p class="text-sm font-medium">
								{representative.name ?? "Representative"} · {representative.email ??
									"No email"}
							</p>
							<p class="text-sm text-muted-foreground">
								Revoking access deactivates the representative account and sessions,
								pauses recruitment, cancels upcoming interviews and notifies affected
								students. Company verification, placements and history stay intact.
							</p>
						</div>
						{#if !archived}
							<div>
								<ConfirmAction
									action="?/vacateRepresentative"
									label="Vacate representative"
									title="Vacate this representative?"
									description="The representative loses access and recruitment pauses. Company verification, placements, applications and history stay intact."
									submitLabel="Vacate representative"
									fields={{ userId: representative.userId }}
									reasonLabel="Vacancy reason"
									reasonRequired
									variant="destructive"
								/>
							</div>
						{/if}
					{:else}
						<p class="text-sm text-muted-foreground">
							No active representative is recorded.
						</p>
					{/if}
				</CardContent>
			</Card>
		{/if}

		{#if archived}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Restore company</h2>
				</CardHeader>
				<CardContent class="grid gap-4">
					{#if company.evidenceGaps.length > 0}
						<div class="grid gap-2">
							<h3 class="text-sm font-medium">Evidence to request on restoration</h3>
							<ul class="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
								{#each company.evidenceGaps as gap (gap.name)}
									<li>{gap.message}</li>
								{/each}
							</ul>
						</div>
					{:else}
						<p class="text-sm text-muted-foreground">
							All applicable evidence remains valid for this previously approved company.
						</p>
					{/if}
					<div>
						<ConfirmAction
							action="?/restore"
							label="Restore company"
							title={`Restore ${company.name}`}
							description={data.restoreDescription}
							submitLabel="Restore company"
							reasonLabel="Restoration reason"
							reasonRequired
						/>
					</div>
				</CardContent>
			</Card>
		{:else if company.blockers.length > 0}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Archival blockers</h2>
				</CardHeader>
				<CardContent>
					<p class="text-sm text-muted-foreground">
						Resolve these commitments before archiving {company.name}.
					</p>
					<ul class="mt-3 list-disc space-y-1 pl-5 text-sm">
						{#each company.blockers as blocker (blocker)}
							<li>{data.blockerLabels[blocker]}</li>
						{/each}
					</ul>
				</CardContent>
			</Card>
		{:else if !company.restorationPending}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Archive company</h2>
				</CardHeader>
				<CardContent>
					<ConfirmAction
						action="?/archive"
						label="Archive company"
						title={`Archive ${company.name}`}
						description={`Archiving hides ${company.name} from discovery and new registration choices. Existing authorized history stays available and the company can be restored later.`}
						submitLabel="Archive company"
						reasonLabel="Archive reason"
						reasonRequired
						variant="destructive"
					/>
				</CardContent>
			</Card>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg leading-6 font-semibold">Company history</h2>
			</CardHeader>
			<CardContent>
				{#if company.history.length === 0}
					<p class="text-sm text-muted-foreground">
						No recorded lifecycle history.
					</p>
				{:else}
					<ol class="flex flex-col divide-y divide-border">
						{#each company.history as row (row.id)}
							<li class="py-3 first:pt-0 last:pb-0">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<p class="text-sm font-medium">{row.actionLabel}</p>
									<time class="text-xs text-muted-foreground" datetime={row.createdAt}>
										{row.createdAtLabel}
									</time>
								</div>
								<p class="mt-1 text-sm text-muted-foreground">
									{row.actorName ?? "System"}
									{#if row.actorRole}
										· {row.actorRole.replaceAll("_", " ")}
									{/if}
								</p>
								{#if row.reason}
									<p class="mt-1 text-sm">Reason: {row.reason}</p>
								{/if}
								{#if row.valueLabel}
									<p class="mt-1 text-sm text-muted-foreground">
										State: {row.valueLabel}
									</p>
								{/if}
							</li>
						{/each}
					</ol>
				{/if}
			</CardContent>
		</Card>
	</div>
</RoleHomeShell>
