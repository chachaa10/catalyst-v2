<script lang="ts">
	import { resolve } from "$app/paths";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";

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

	const company = $derived(data.company);
	const archived = $derived(company.status === "archived");

	const statusLabel = (status: string) => {
		const match = Object.entries(data.statusLabels).find(
			([key]) => key === status
		);

		return match?.[1] ?? status;
	};

	const statusTone = $derived.by(() => {
		if (company.status === "verified") {
			return "success" as const;
		}

		if (company.status === "rejected") {
			return "danger" as const;
		}

		if (
			company.status === "pending_verification" ||
			company.status === "needs_revision"
		) {
			return "warning" as const;
		}

		return "neutral" as const;
	});

	const restrictions = $derived([
		...(company.suspended ? ["Suspended"] : []),
		...(company.postingTakedowns > 0
			? [`${company.postingTakedowns} active posting takedown${company.postingTakedowns === 1 ? "" : "s"}`]
			: []),
		...(company.evidenceRestricted ? ["Evidence restricted"] : []),
	]);

	const gapSummary = $derived(
		company.evidenceGaps
			.map((gap: { name: string; reason: string }) => `${gap.name} (${gap.reason})`)
			.join(", ")
	);

	const restoreDescription = $derived(
		company.evidenceGaps.length > 0
			? `Restoring ${company.name} requests only missing, expired, or outdated evidence: ${gapSummary}. Separate restrictions remain in place.`
			: `Restoring ${company.name} reuses the previous approval because all applicable evidence is valid. Separate restrictions remain in place.`
	);

	const formatDate = (value: string | null) => {
		if (value === null) {
			return "Not recorded";
		}

		return new Intl.DateTimeFormat("en-PH", {
			dateStyle: "medium",
			timeStyle: "short",
			timeZone: "Asia/Manila",
		}).format(new Date(value));
	};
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

		{#if form?.ok && form.message}
			<Alert>
				<AlertTitle>
					{archived ? "Company archived" : "Company restored"}
				</AlertTitle>
				<AlertDescription>{form.message}</AlertDescription>
			</Alert>
		{:else if form?.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>{form.error}</AlertDescription>
			</Alert>
		{/if}

		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-start justify-between gap-3">
					<h2 class="text-lg leading-6 font-semibold">Company status</h2>
					<StatusBadge label={statusLabel(company.status)} tone={statusTone} />
				</div>
			</CardHeader>
			<CardContent>
				<dl class="grid gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Last recruitment activity</dt>
						<dd class="font-medium">
							{company.lastRecruitmentActivityAt === null
								? "No recruitment activity yet"
								: formatDate(company.lastRecruitmentActivityAt)}
						</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Verified</dt>
						<dd class="font-medium">{formatDate(company.verifiedAt)}</dd>
					</div>
					{#if archived}
						<div>
							<dt class="text-muted-foreground">Archived</dt>
							<dd class="font-medium">
								{formatDate(company.archivedAt)}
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
							{#if restrictions.length === 0}
								<span class="text-muted-foreground">No separate restrictions recorded.</span>
							{:else}
								{#each restrictions as restriction (restriction)}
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
							description={restoreDescription}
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
										{formatDate(row.createdAt)}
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
								{#if row.value}
									<p class="mt-1 text-sm text-muted-foreground">
										State: {statusLabel(row.value)}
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
